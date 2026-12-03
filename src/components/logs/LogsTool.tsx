import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  FileArchive,
  FileText,
  Play,
  Sparkles,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  GdTraceAnalysisResult,
  LogAnalysisProgress,
  ZipLogEntryInfo,
} from '../../types/logs';
import { listZipLogEntries } from '../../utils/zipStream';
import { buildGdTraceReportMarkdown } from '../../core/logs/markdownExporter';
import { detectGreenDataErrorOnActiveTab } from '../../utils/greenDataErrorDetector';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { LogResultsView } from './LogResultsView';
import { LogReportModal } from './LogReportModal';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

export const LogsTool: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [zipEntries, setZipEntries] = useState<ZipLogEntryInfo[]>([]);
  const [selectedZipEntryName, setSelectedZipEntryName] = useState<string>('');
  const [shortLog, setShortLog] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState<LogAnalysisProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detectHint, setDetectHint] = useState<string | null>(null);
  const [result, setResult] = useState<GdTraceAnalysisResult | null>(null);
  const [isExportOpen, setIsExportOpen] = useState(false);

  const handlePullErrorFromTab = async () => {
    setDetectHint(null);
    const detected = await detectGreenDataErrorOnActiveTab();
    if (detected.found && detected.errorText) {
      setShortLog(detected.errorText);
      const sourceLabel =
        detected.source === 'api-failures'
          ? 'Сбои объекта (API)'
          : detected.source === 'toast'
          ? 'Уведомление об ошибке'
          : 'Окно ошибки';
      setDetectHint(`${sourceLabel} перенесено со вкладки (${detected.detectedAt})`);
    } else {
      setDetectHint('Ошибки или сбои GreenData на активной вкладке не найдены');
    }
    setTimeout(() => setDetectHint(null), 5000);
  };

  const terminateWorker = useCallback(() => {
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => terminateWorker();
  }, [terminateWorker]);

  const handleSelectFile = useCallback(async (file: File | null) => {
    setErrorMsg(null);
    setResult(null);
    setZipEntries([]);
    setSelectedZipEntryName('');

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'log' && ext !== 'txt' && ext !== 'zip') {
      setErrorMsg('Поддерживаются только файлы .log, .txt и .zip');
      return;
    }

    setSelectedFile(file);

    if (ext === 'zip') {
      try {
        const entries = await listZipLogEntries(file);
        if (entries.length === 0) {
          setErrorMsg('В ZIP-архиве не найдены файлы .log или .txt');
          return;
        }
        setZipEntries(entries);
        setSelectedZipEntryName(entries[0].name);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось прочитать оглавление ZIP-архива');
      }
    }
  }, []);

  const handleCancel = () => {
    terminateWorker();
    setIsAnalyzing(false);
    setProgress(null);
  };

  const handleRunAnalysis = () => {
    if (!selectedFile) {
      setErrorMsg('Загрузите полный лог GreenData (.log, .txt или .zip)');
      return;
    }

    const isZip = /\.zip$/i.test(selectedFile.name);
    const chosenEntry = isZip
      ? zipEntries.find((e) => e.name === selectedZipEntryName) || zipEntries[0]
      : undefined;

    if (isZip && !chosenEntry) {
      setErrorMsg('Выберите файл лога внутри ZIP-архива');
      return;
    }

    terminateWorker();
    setErrorMsg(null);
    setResult(null);
    setIsAnalyzing(true);
    setProgress({
      phase: 'reading',
      label: 'Инициализация потокового анализа…',
      percent: 0,
      bytesRead: 0,
      totalBytes: chosenEntry ? chosenEntry.uncompressedSize || selectedFile.size : selectedFile.size,
      totalLines: 0,
      totalExceptions: 0,
    });

    const worker = new Worker(
      new URL('../../workers/logAnalyzer.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (data.type === 'progress') {
        setProgress(data.progress);
      } else if (data.type === 'result') {
        setResult(data.result);
        setIsAnalyzing(false);
        setProgress(null);
      } else if (data.type === 'error') {
        setErrorMsg(data.message || 'Ошибка при разборе лога');
        setIsAnalyzing(false);
        setProgress(null);
      }
    };

    worker.onerror = (err) => {
      setErrorMsg(err.message || 'Внутренняя ошибка обработчика логов');
      setIsAnalyzing(false);
      setProgress(null);
    };

    worker.postMessage({
      type: 'analyze',
      file: selectedFile,
      shortLog,
      zipEntry: chosenEntry,
    });
  };

  const handleSelectCandidate = (candidateId: string) => {
    if (!workerRef.current) return;
    workerRef.current.postMessage({
      type: 'select_candidate',
      candidateId,
    });
  };

  const reportMarkdown = useMemo(() => {
    if (!result) return '';
    return buildGdTraceReportMarkdown(result);
  }, [result]);

  const fileExt = selectedFile?.name.split('.').pop()?.toUpperCase() || '';

  return (
    <div className="space-y-4">
      {/* Вводные данные */}
      <div className="gd-group p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[14px] font-bold text-slate-900">GD-Trace · локальный анализатор</h2>
            <p className="text-[11.5px] text-gd-muted">
              Потоковый поиск первопричин, rollback-only и цепочек алгоритмов без отправки данных в сеть.
            </p>
          </div>
          <Badge variant="info" size="xs">Локально</Badge>
        </div>

        {/* Зона загрузки полного лога */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".log,.txt,.zip"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            void handleSelectFile(file);
            e.target.value = '';
          }}
        />

        {!selectedFile ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const file = e.dataTransfer.files?.[0] || null;
              void handleSelectFile(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-gd-accent bg-gd-accent-light/60'
                : 'border-gd-border-subtle bg-white/60 hover:border-gd-accent/60'
            }`}
          >
            <UploadCloud className="w-7 h-7 text-gd-accent mx-auto mb-1.5" />
            <div className="text-[12.5px] font-semibold text-slate-800">
              Перетащите полный лог GreenData или нажмите для выбора
            </div>
            <div className="text-[11px] text-gd-muted mt-0.5">
              Форматы: <span className="font-mono">.log</span>, <span className="font-mono">.txt</span>,{' '}
              <span className="font-mono">.zip</span> (поддерживаются крупные файлы)
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-white/80 border border-gd-border-subtle p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                {fileExt === 'ZIP' ? (
                  <FileArchive className="w-4 h-4 text-gd-accent flex-shrink-0" />
                ) : (
                  <FileText className="w-4 h-4 text-gd-accent flex-shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-mono font-semibold text-slate-900 truncate">
                    {selectedFile.name}
                  </div>
                  <div className="text-[10.5px] text-gd-muted font-mono">
                    {formatBytes(selectedFile.size)} · {fileExt}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isAnalyzing}
                >
                  Заменить
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    handleCancel();
                    void handleSelectFile(null);
                  }}
                  title="Удалить файл"
                  className="icon-btn icon-btn--plain !w-7 !h-7 hover:text-gd-red"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {zipEntries.length > 1 && (
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-slate-700">
                  Файл внутри ZIP-архива
                </label>
                <Select
                  size="sm"
                  value={selectedZipEntryName}
                  onChange={setSelectedZipEntryName}
                  options={zipEntries.map((entry) => ({
                    value: entry.name,
                    label: `${entry.name} (${formatBytes(entry.uncompressedSize)})`,
                  }))}
                />
              </div>
            )}
          </div>
        )}

        {/* Короткий лог ошибки из интерфейса GreenData */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11.5px] font-semibold text-slate-700">
              Короткий лог ошибки из GreenData (необязательно)
            </label>
            <button
              type="button"
              onClick={() => void handlePullErrorFromTab()}
              title="Извлечь текст ошибки из открытого окна GreenData на активной вкладке"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-gd-accent hover:underline cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>С активной вкладки</span>
            </button>
          </div>
          <Textarea
            value={shortLog}
            onChange={(e) => setShortLog(e.target.value)}
            rows={4}
            placeholder={`Произошла ошибка при выполнении алгоритма:\nНомер строки: null\n\norg.springframework.transaction.UnexpectedRollbackException: ...`}
            className="font-mono text-[11.5px]"
          />
          {detectHint && (
            <p className="text-[11px] text-gd-muted animate-fade-in">{detectHint}</p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2">
          {isAnalyzing ? (
            <Button
              variant="danger"
              size="sm"
              onClick={handleCancel}
              leftIcon={<Square className="w-3.5 h-3.5" />}
            >
              Отменить
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={handleRunAnalysis}
              disabled={!selectedFile}
              leftIcon={<Play className="w-3.5 h-3.5" />}
            >
              Найти первопричину
            </Button>
          )}
        </div>
      </div>

      {/* Прогресс обработки */}
      {isAnalyzing && progress && (
        <div className="gd-group p-3.5 space-y-2 animate-fade-in">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold text-slate-800">{progress.label}</span>
            <span className="font-mono text-gd-accent font-semibold">
              {progress.percent !== null ? `${progress.percent}%` : '…'}
            </span>
          </div>
          <div className="w-full bg-gd-fill rounded-full h-2 overflow-hidden">
            <div
              className="h-full rounded-full bg-gd-accent transition-all duration-200"
              style={{ width: `${progress.percent ?? 35}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-gd-muted">
            <span>Строк: {progress.totalLines.toLocaleString('ru-RU')}</span>
            <span>Исключений: {progress.totalExceptions}</span>
          </div>
        </div>
      )}

      {/* Ошибка */}
      {errorMsg && (
        <div className="gd-group p-3 border-rose-500/25 bg-rose-500/[0.08] flex items-start gap-2 text-xs text-rose-800">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
          <span className="flex-1 break-words">{errorMsg}</span>
        </div>
      )}

      {/* Результаты анализа */}
      {result && (
        <LogResultsView
          result={result}
          sourceFile={selectedFile}
          onSelectCandidate={handleSelectCandidate}
          onOpenExportModal={() => setIsExportOpen(true)}
        />
      )}

      <LogReportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        markdown={reportMarkdown}
      />
    </div>
  );
};
