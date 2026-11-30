import { isLogRecordStart, parseLogRecord } from '../core/logs/logLineParser';
import { buildAnalysisResult } from '../core/logs/rootCauseAnalyzer';
import { parseShortLog } from '../core/logs/shortLogParser';
import {
  GdTraceAnalysisResult,
  LogAnalysisProgress,
  LogRecord,
  ShortLogSignals,
  ZipLogEntryInfo,
} from '../types/logs';
import { openZipEntryStream } from '../utils/zipStream';

const MAX_RETAINED_RECORDS = 18_000;

interface AnalyzeRequest {
  type: 'analyze';
  file: File;
  shortLog: string;
  zipEntry?: ZipLogEntryInfo;
}

interface SelectCandidateRequest {
  type: 'select_candidate';
  candidateId: string;
}

type WorkerRequest = AnalyzeRequest | SelectCandidateRequest;

type WorkerResponse =
  | { type: 'progress'; progress: LogAnalysisProgress }
  | { type: 'result'; result: GdTraceAnalysisResult }
  | { type: 'error'; message: string };

let lastContext: {
  fileName: string;
  fileSize: number;
  zipEntryName?: string;
  totalLines: number;
  totalRecords: number;
  totalExceptions: number;
  shortLogSignals: ShortLogSignals;
  records: LogRecord[];
} | null = null;

function isRecordRelevant(rec: LogRecord, signals: ShortLogSignals): boolean {
  if (rec.level === 'ERROR' || rec.level === 'WARN' || rec.exceptionClass || rec.isRollbackOnly) {
    return true;
  }
  if (!rec.isBackgroundNoise && (rec.scriptName || rec.algorithmId || rec.isSql)) {
    return true;
  }
  if (
    !rec.isBackgroundNoise &&
    /\b(?:POST|GET|PUT|DELETE|PATCH)\s+\/api\/|copyAndSave|save\(|evaluate|Transaction|rollback|commit/i.test(
      rec.message
    )
  ) {
    return true;
  }
  for (const kw of signals.keywords) {
    if (rec.rawText.includes(kw)) return true;
  }
  return false;
}

function retainRecordBounded(retained: LogRecord[], rec: LogRecord, signals: ShortLogSignals): void {
  const highPriority =
    rec.level === 'ERROR' || Boolean(rec.exceptionClass) || Boolean(rec.isRollbackOnly);

  if (retained.length < MAX_RETAINED_RECORDS) {
    if (highPriority || isRecordRelevant(rec, signals) || retained.length < 4000) {
      retained.push(rec);
    }
    return;
  }

  // If buffer is full, only keep high-priority or signal-matching records by evicting an older low-priority entry
  if (highPriority) {
    const evictIdx = retained.findIndex(
      (r) => r.level !== 'ERROR' && !r.exceptionClass && !r.isRollbackOnly
    );
    if (evictIdx !== -1) {
      retained.splice(evictIdx, 1);
      retained.push(rec);
    }
  }
}

function emit(msg: WorkerResponse): void {
  self.postMessage(msg);
}

async function runStreamingAnalysis(req: AnalyzeRequest): Promise<void> {
  const startedAt = performance.now();
  const shortLogSignals = parseShortLog(req.shortLog);

  const stream = req.zipEntry
    ? await openZipEntryStream(req.file, req.zipEntry)
    : req.file.stream();

  const totalBytes = req.zipEntry ? req.zipEntry.uncompressedSize || req.file.size : req.file.size;
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');

  let leftover = '';
  let currentLines: string[] = [];
  let currentLineStart = 1;
  let currentByteOffset = 0;
  let bytesRead = 0;
  let totalLines = 0;
  let totalRecords = 0;
  let totalExceptions = 0;
  let lastProgressAt = 0;
  const retainedRecords: LogRecord[] = [];

  const flushRecord = () => {
    if (currentLines.length === 0) return;
    totalRecords++;
    const rec = parseLogRecord(currentLines, currentLineStart, currentByteOffset, totalRecords);
    if (rec.exceptionClass || rec.level === 'ERROR') {
      totalExceptions++;
    }
    retainRecordBounded(retainedRecords, rec, shortLogSignals);
    currentLines = [];
  };

  const processLine = (line: string, lineByteLen: number) => {
    totalLines++;
    if (isLogRecordStart(line)) {
      flushRecord();
      currentLineStart = totalLines;
      currentByteOffset = Math.max(0, bytesRead - lineByteLen);
      currentLines = [line];
    } else if (currentLines.length > 0) {
      if (currentLines.length < 180) {
        currentLines.push(line);
      }
    } else if (line.trim().length > 0) {
      currentLineStart = totalLines;
      currentByteOffset = Math.max(0, bytesRead - lineByteLen);
      currentLines = [line];
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    bytesRead += value.byteLength;
    const chunkText = leftover + decoder.decode(value, { stream: true });
    const lines = chunkText.split(/\r?\n/);
    leftover = lines.pop() ?? '';

    for (const line of lines) {
      processLine(line, line.length + 1);
    }

    const now = performance.now();
    if (now - lastProgressAt >= 140) {
      lastProgressAt = now;
      const pct = totalBytes > 0 ? Math.min(96, Math.round((bytesRead / totalBytes) * 100)) : null;
      emit({
        type: 'progress',
        progress: {
          phase: 'reading',
          label: req.zipEntry ? `Потоковое чтение ${req.zipEntry.name}…` : 'Потоковое чтение лога…',
          percent: pct,
          bytesRead,
          totalBytes,
          totalLines,
          totalExceptions,
        },
      });
    }
  }

  const tail = leftover + decoder.decode();
  if (tail.length > 0) {
    processLine(tail, tail.length);
  }
  flushRecord();

  emit({
    type: 'progress',
    progress: {
      phase: 'correlating',
      label: 'Корреляция потоков и поиск первопричины…',
      percent: 98,
      bytesRead,
      totalBytes,
      totalLines,
      totalExceptions,
    },
  });

  const durationMs = Math.round(performance.now() - startedAt);
  lastContext = {
    fileName: req.file.name,
    fileSize: req.file.size,
    zipEntryName: req.zipEntry?.name,
    totalLines,
    totalRecords,
    totalExceptions,
    shortLogSignals,
    records: retainedRecords,
  };

  const result = buildAnalysisResult({
    ...lastContext,
    durationMs,
  });

  emit({ type: 'result', result });
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  try {
    if (data.type === 'analyze') {
      await runStreamingAnalysis(data);
    } else if (data.type === 'select_candidate' && lastContext) {
      const result = buildAnalysisResult({
        ...lastContext,
        durationMs: 0,
        selectedCandidateId: data.candidateId,
      });
      emit({ type: 'result', result });
    }
  } catch (err) {
    emit({
      type: 'error',
      message: err instanceof Error ? err.message : 'Ошибка анализа лога',
    });
  }
};
