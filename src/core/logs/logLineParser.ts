import { LogLevel, LogRecord, SqlMetadata } from '../../types/logs';

const LOG_START_RE =
  /^(\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?|\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\b/;

export function isLogRecordStart(line: string): boolean {
  return LOG_START_RE.test(line);
}

function parseTimestampMs(ts: string): number | null {
  if (!ts) return null;
  const isoCandidate = ts.includes('.') && /^\d{2}\./.test(ts)
    ? ts.replace(/^(\d{2})\.(\d{2})\.(\d{4})\s+/, '$3-$2-$1T').replace(',', '.')
    : ts.replace(' ', 'T').replace(',', '.');
  const parsed = Date.parse(isoCandidate);
  return Number.isNaN(parsed) ? null : parsed;
}

function parseLevel(headerRest: string, fullText: string): LogLevel {
  const lvlMatch = headerRest.match(/\b(ERROR|WARN|WARNING|INFO|DEBUG|TRACE)\b/i);
  if (lvlMatch) {
    const up = lvlMatch[1].toUpperCase();
    if (up === 'WARNING') return 'WARN';
    if (up === 'ERROR' || up === 'WARN' || up === 'INFO' || up === 'DEBUG' || up === 'TRACE') {
      return up;
    }
  }
  if (/SimpleQueryLoggingListener|\b(?:SELECT|INSERT|UPDATE|DELETE)\b\s+(?:INTO|FROM|SET)?/i.test(fullText)) {
    return 'SQL';
  }
  return 'UNKNOWN';
}

function extractSqlMetadata(text: string): SqlMetadata | undefined {
  const isSql =
    text.includes('SimpleQueryLoggingListener') ||
    /\b(?:select\s+.+?\s+from|insert\s+into|update\s+\S+\s+set|delete\s+from)\b/i.test(text);
  if (!isSql) return undefined;

  let operation = 'QUERY';
  let table: string | undefined;

  const insertMatch = text.match(/\binsert\s+into\s+([a-zA-Z0-9_."`]+)/i);
  const updateMatch = text.match(/\bupdate\s+([a-zA-Z0-9_."`]+)\s+set\b/i);
  const deleteMatch = text.match(/\bdelete\s+from\s+([a-zA-Z0-9_."`]+)/i);
  const selectMatch = text.match(/\bfrom\s+([a-zA-Z0-9_."`]+)/i);

  if (insertMatch) {
    operation = 'INSERT';
    table = insertMatch[1];
  } else if (updateMatch) {
    operation = 'UPDATE';
    table = updateMatch[1];
  } else if (deleteMatch) {
    operation = 'DELETE';
    table = deleteMatch[1];
  } else if (selectMatch) {
    operation = 'SELECT';
    table = selectMatch[1];
  }

  const objectIds = Array.from(
    new Set(Array.from(text.matchAll(/\b(\d{6,})\b/g)).map((m) => m[1]))
  ).slice(0, 10);

  return { operation, table, objectIds };
}

/**
 * Parses a multi-line log entry (header + stacktrace/continuation lines) into a structured LogRecord.
 */
export function parseLogRecord(
  lines: string[],
  lineStart: number,
  byteOffset: number,
  id: number
): LogRecord {
  const header = lines[0] || '';
  const rawText = lines.join('\n');

  const tsMatch = header.match(LOG_START_RE);
  const timestamp = tsMatch ? tsMatch[1] : '';
  const timestampMs = parseTimestampMs(timestamp);
  const afterTs = tsMatch ? header.slice(tsMatch[0].length).trim() : header;

  const level = parseLevel(afterTs, rawText);

  // Thread: [XNIO-1 task-15] or [pool-9-thread-2]
  const threadMatch = afterTs.match(/\[([^\]]+)\]/);
  const thread = threadMatch ? threadMatch[1].trim() : '';

  // User: User:a.grishina or user=a.grishina
  const userMatch = rawText.match(/(?:User:|user[=:\s]+)([a-zA-Z0-9_.-]+)/);
  const user = userMatch ? userMatch[1] : '';

  // SID: SID:abc123 or sid=abc123
  const sidMatch = rawText.match(/(?:\bSID[=:\s]+|\bsessionId[=:\s]+)([a-zA-Z0-9_.-]+)/i);
  const sid = sidMatch ? sidMatch[1] : '';

  // Transaction ID (require explicit separator = / : / # after "transaction" to avoid matching prose like "Transaction marked")
  const txMatch = rawText.match(/(?:\btxId\s*[=:]\s*|\bxid\s*[=:]\s*|\btransaction(?:Id)?\s*[=:#]\s*)([a-zA-Z0-9_.-]+)/i);
  const txId = txMatch ? txMatch[1] : '';

  // Logger name (e.g. o.s.t.UnexpectedRollback or SimpleQueryLoggingListener)
  let logger = '';
  if (threadMatch) {
    const afterThread = afterTs.slice((threadMatch.index ?? 0) + threadMatch[0].length).trim();
    const loggerMatch = afterThread.match(/^([a-zA-Z0-9_.$]+)\s*(?:-|–|:|\s)/);
    if (loggerMatch) logger = loggerMatch[1];
  }

  // Stack trace lines
  const stackTrace = lines.slice(1).filter((l) => /^\s*(at\s+|Caused by:|\.\.\.\s+\d+\s+more)/.test(l));

  // Exception class & message (prefer Caused by if present, else primary exception)
  let exceptionClass: string | undefined;
  let exceptionMessage: string | undefined;
  for (const l of lines) {
    const m = l.match(
      /(?:^|:\s*|Caused by:\s*|-\s+|\s+)((?:[a-zA-Z_][\w$]*\.)*[A-Z][\w$]*(?:Exception|Error|Throwable))(?::\s*(.*))?$/
    );
    if (m) {
      const fullCls = m[1];
      exceptionClass = fullCls.includes('.') ? fullCls.slice(fullCls.lastIndexOf('.') + 1) : fullCls;
      if (m[2]?.trim()) {
        exceptionMessage = m[2].trim();
      }
      // Keep scanning to catch Caused by? Actually keep primary unless Caused by has a more specific class
      if (!l.trim().startsWith('Caused by:')) break;
    }
  }

  // Script & line number
  const scriptMatch = rawText.match(/(Script_algorithm_(\d+)\.groovy)(?::(\d+))?/i);
  const scriptName = scriptMatch ? scriptMatch[1] : undefined;
  let algorithmId = scriptMatch ? scriptMatch[2] : undefined;
  let scriptLine = scriptMatch && scriptMatch[3] ? parseInt(scriptMatch[3], 10) : undefined;

  if (!algorithmId) {
    const algMatch = rawText.match(/(?:\/algorithms\/|algorithm(?:Id)?[=:\s]+)(\d{4,})/i);
    if (algMatch) algorithmId = algMatch[1];
  }

  if (scriptLine === undefined) {
    const lineNumMatch = rawText.match(/(?:Номер строки|строк[аеи]|line)\s*[:=#]?\s*(\d+)/i);
    if (lineNumMatch) scriptLine = parseInt(lineNumMatch[1], 10);
  }

  // Object ID & Type
  const objMatch = rawText.match(/(?:object(?:Id)?|объект[ауе]?)\s*[=:\s#]*(\d{5,})/i);
  const objectId = objMatch ? objMatch[1] : undefined;
  const typeMatch = rawText.match(/(?:objectType|тип объекта|type)[=:\s"']+([a-zA-Zа-яА-Я0-9_.-]+)/i);
  const objectType = typeMatch ? typeMatch[1] : undefined;

  const isRollbackOnly =
    /rollback-only|UnexpectedRollbackException|Transaction silently rolled back|marked as rollback/i.test(rawText);

  const sqlMeta = extractSqlMetadata(rawText);
  const isSql = Boolean(sqlMeta) || logger.includes('SimpleQueryLoggingListener');

  const isBackgroundNoise =
    /^pool-\d+-thread-/i.test(thread) ||
    /^(?:Quartz|Scheduler|Timer|Async-)/i.test(thread);

  // Compact message (first line minus timestamp/level/thread)
  const msgClean = afterTs
    .replace(/\b(?:ERROR|WARN|WARNING|INFO|DEBUG|TRACE)\b\s*/i, '')
    .replace(/\[[^\]]+\]\s*/, '')
    .trim();

  return {
    id,
    lineStart,
    lineEnd: lineStart + lines.length - 1,
    byteOffset,
    timestamp,
    timestampMs,
    level: isSql && level === 'UNKNOWN' ? 'SQL' : level,
    thread,
    user,
    sid,
    txId,
    logger,
    message: msgClean || rawText.slice(0, 200),
    rawText,
    stackTrace,
    exceptionClass,
    exceptionMessage,
    algorithmId,
    scriptName,
    scriptLine,
    objectId,
    objectType,
    isRollbackOnly,
    isSql,
    sqlMeta,
    isBackgroundNoise,
  };
}
