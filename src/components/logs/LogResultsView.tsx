import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Database,
  FileCode2,
  GitBranch,
  Search,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import {
  GdTraceAnalysisResult,
  LogRecord,
  RootCauseConfidence,
  TimelineEventKind,
} from '../../types/logs';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/SegmentedControl';
import { openGreenDataCardById } from '../../utils/greenDataErrorDetector';

interface LogResultsViewProps {
  result: GdTraceAnalysisResult;
  sourceFile: File | null;
  onSelectCandidate: (candidateId: string) => void;
  onOpenExportModal: () => void;
}

const CONFIDENCE_META: Record<
  RootCauseConfidence,
  { label: string; variant: 'success' | 'warning' | 'danger' }
> = {
  high: { label: 'Высокая достоверность', variant: 'success' },
  medium: { label: 'Средняя достоверность', variant: 'warning' },
  low: { label: 'Низкая достоверность', variant: 'danger' },
};

const KIND_BADGE: Record<TimelineEventKind, { label: string; color: string }> = {
  request: { label: 'Запрос', color: 'bg-gd-accent-light text-accent-800' },
  algorithm: { label: 'Алгоритм', color: 'bg-sky-500/12 text-sky-700' },
  nested_algorithm: { label: 'Вложенный', color: 'bg-violet-500/12 text-violet-700' },
  object_op: { label: 'Операция', color: 'bg-gd-fill text-slate-700' },
  sql: { label: 'SQL', color: 'bg-slate-500/12 text-slate-600' },
  warning: { label: 'WARN', color: 'bg-amber-500/15 text-amber-800' },
  error: { label: 'ERROR', color: 'bg-rose-500/15 text-rose-700' },
  rollback_only: { label: 'rollback-only', color: 'bg-amber-500/15 text-amber-800' },
  tx_end: { label: 'Откат', color: 'bg-rose-500/15 text-rose-700' },
};

export const LogResultsView: React.FC<LogResultsViewProps> = ({
  result,
  sourceFile,
  onSelectCandidate,
  onOpenExportModal,
}) => {
  const [showSqlInTimeline, setShowSqlInTimeline] = useState(false);
  const [expandedTimelineIds, setExpandedTimelineIds] = useState<Set<string>>(new Set());
  const [expandedAnomalyIds, setExpandedAnomalyIds] = useState<Set<string>>(new Set());
  const [expandedRecordIds, setExpandedRecordIds] = useState<Set<number>>(new Set());
  const [contextFilter, setContextFilter] = useState<'all' | 'errors' | 'sql'>('all');
  const [includeNoise, setIncludeNoise] = useState(false);
  const [contextSearch, setContextSearch] = useState('');
  const [copiedQuick, setCopiedQuick] = useState(false);
  const [surroundingSnippet, setSurroundingSnippet] = useState<{
    recordId: number;
    text: string;
  } | null>(null);

  const { rootCause, context, timeline, anomalies, candidates } = result;
  const confMeta = CONFIDENCE_META[rootCause.confidence];

  const visibleTimeline = useMemo(() => {
    const filtered = showSqlInTimeline ? timeline : timeline.filter((e) => e.kind !== 'sql');
    return filtered.slice(0, 150);
  }, [timeline, showSqlInTimeline]);

  const displayedRecords = useMemo(() => {
    const base: LogRecord[] = includeNoise
      ? [...result.contextRecords, ...result.noiseRecords.slice(0, 200)]
      : result.contextRecords;

    const q = contextSearch.trim().toLowerCase();
    return base
      .filter((rec) => {
        if (contextFilter === 'errors') {
          return rec.level === 'ERROR' || rec.level === 'WARN' || Boolean(rec.exceptionClass);
        }
        if (contextFilter === 'sql') {
          return Boolean(rec.isSql);
        }
        return true;
      })
      .filter((rec) => (!q ? true : rec.rawText.toLowerCase().includes(q)))
      .slice(0, 200);
  }, [result.contextRecords, result.noiseRecords, includeNoise, contextFilter, contextSearch]);

  const toggleSet = <T,>(setter: React.Dispatch<React.SetStateAction<Set<T>>>, key: T) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleLoadSurrounding = async (rec: LogRecord) => {
    if (!sourceFile || /\.(zip)$/i.test(sourceFile.name)) return;
    if (surroundingSnippet?.recordId === rec.id) {
      setSurroundingSnippet(null);
      return;
    }
    try {
      const start = Math.max(0, rec.byteOffset - 2500);
      const end = Math.min(sourceFile.size, rec.byteOffset + 4500);
      const text = await sourceFile.slice(start, end).text();
      setSurroundingSnippet({ recordId: rec.id, text });
    } catch {
      // ignore
    }
  };

  const handleQuickCopy = () => {
    onOpenExportModal();
    setCopiedQuick(true);
    setTimeout(() => setCopiedQuick(false), 1200);
  };

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Сводка прохода и экспорт */}
      <div className="gd-group p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11.5px] text-gd-muted space-y-0.5">
          <div className="font-semibold text-slate-800">
            Проанализировано строк: <span className="font-mono">{result.totalLines.toLocaleString('ru-RU')}</span> ·
            исключений: <span className="font-mono">{result.totalExceptions}</span>
          </div>
          <div>
            Поток: <span className="font-mono text-slate-700">[{context.thread}]</span> · Пользователь:{' '}
            <span className="font-mono text-slate-700">{context.user}</span>
            {result.excludedCount > 0 && ` · отфильтровано шума: ${result.excludedCount}`}
          </div>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={handleQuickCopy}
          leftIcon={copiedQuick ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        >
          Скопировать выжимку для AI / Jira
        </Button>
      </div>

      {/* Переключатель кандидатов инцидента */}
      {candidates.length > 1 && (
        <div>
          <div className="gd-section-title">
            <span>Кандидаты инцидента · {candidates.length}</span>
          </div>
          <div className="gd-group p-2 flex flex-wrap gap-1.5">
            {candidates.map((cand) => {
              const active = cand.id === result.selectedCandidateId;
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => onSelectCandidate(cand.id)}
                  title={`${cand.summary}\nСовпадения: ${cand.matchedSignals.join(', ')}`}
                  className={`gd-chip !h-auto py-1 px-2.5 text-left ${
                    active ? '!bg-gd-accent !text-white' : ''
                  }`}
                >
                  <span className="font-mono text-[10.5px] font-semibold">{cand.title}</span>
                  <span className={`text-[10px] ${active ? 'text-white/80' : 'text-gd-muted'}`}>
                    [{cand.thread}] · {cand.score}б
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 1. Первопричина (Root Cause) */}
      <div>
        <div className="gd-section-title">
          <span className="inline-flex items-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-gd-accent" />
            Первопричина (Root Cause)
          </span>
          <Badge variant={confMeta.variant} size="xs">
            {confMeta.label}
          </Badge>
        </div>

        <div className="gd-group p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[13.5px] font-bold text-slate-900">
              {rootCause.exceptionClass}
            </span>
            {rootCause.algorithmId && (
              <button
                type="button"
                onClick={() => void openGreenDataCardById(rootCause.algorithmId!)}
                title={`Открыть карточку алгоритма ${rootCause.algorithmId} в GreenData`}
                className="cursor-pointer"
              >
                <Badge variant="info" size="xs" className="font-mono hover:opacity-80">
                  Алгоритм {rootCause.algorithmId} ↗
                </Badge>
              </button>
            )}
            {rootCause.objectId && (
              <button
                type="button"
                onClick={() => void openGreenDataCardById(rootCause.objectId!)}
                title={`Открыть карточку объекта ${rootCause.objectId} в GreenData`}
                className="cursor-pointer"
              >
                <Badge variant="default" size="xs" className="font-mono hover:opacity-80">
                  Объект {rootCause.objectId} ↗
                </Badge>
              </button>
            )}
          </div>

          <div className="rounded-xl bg-rose-500/[0.08] border border-rose-500/20 px-3 py-2 font-mono text-[11.5px] text-rose-900 break-words">
            {rootCause.exceptionMessage}
          </div>

          {(rootCause.scriptName || rootCause.classMethod) && (
            <div className="flex flex-wrap gap-2 text-[11px] font-mono text-slate-700">
              {rootCause.scriptName && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-gd-fill px-2 py-0.5">
                  <FileCode2 className="w-3 h-3 text-gd-accent" />
                  {rootCause.scriptName}
                  {rootCause.scriptLine ? `:${rootCause.scriptLine}` : ''}
                </span>
              )}
              {rootCause.classMethod && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-gd-fill px-2 py-0.5 truncate max-w-full">
                  {rootCause.classMethod}
                </span>
              )}
            </div>
          )}

          <p className="text-[12.5px] leading-relaxed text-slate-800">
            {rootCause.explanation}
          </p>

          <p className="text-[11px] text-gd-muted">
            {rootCause.confidenceReason} ({context.correlationBasis})
          </p>
        </div>
      </div>

      {/* 2. Хронология транзакции */}
      <div>
        <div className="gd-section-title">
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5 text-gd-accent" />
            Хронология транзакции ({visibleTimeline.length})
          </span>
          {result.sqlCount > 0 && (
            <button
              type="button"
              onClick={() => setShowSqlInTimeline((v) => !v)}
              className="normal-case tracking-normal text-[11.5px] font-semibold text-accent-700 cursor-pointer"
            >
              {showSqlInTimeline ? 'Скрыть SQL' : `Показать SQL (${result.sqlCount})`}
            </button>
          )}
        </div>

        <div className="gd-group">
          {visibleTimeline.length === 0 ? (
            <div className="gd-row text-[12px] text-gd-muted justify-center">
              События хронологии не выделены
            </div>
          ) : (
            visibleTimeline.map((ev) => {
              const isOpen = expandedTimelineIds.has(ev.id);
              const badge = KIND_BADGE[ev.kind];
              return (
                <div key={ev.id} className="gd-row !flex-col !items-stretch !gap-1.5 !py-2">
                  <button
                    type="button"
                    onClick={() => toggleSet(setExpandedTimelineIds, ev.id)}
                    className="flex items-start gap-2 text-left w-full cursor-pointer"
                    style={{ paddingLeft: `${Math.min(ev.depth, 4) * 12}px` }}
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-gd-faint mt-0.5 flex-shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-gd-faint mt-0.5 flex-shrink-0" />
                    )}
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold flex-shrink-0 ${badge.color}`}>
                      {badge.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-slate-900 truncate">
                          {ev.title}
                        </span>
                        {ev.timestamp && (
                          <span className="text-[10px] font-mono text-gd-faint flex-shrink-0 inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {ev.timestamp.slice(11, 23) || ev.timestamp}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gd-muted truncate">{ev.detail}</p>
                    </div>
                  </button>
                  {isOpen && (
                    <pre className="ml-5 rounded-xl bg-white/80 border border-gd-border-subtle p-2 font-mono text-[10.5px] text-slate-800 overflow-x-auto whitespace-pre-wrap break-words">
                      {ev.rawText}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 3. Сопутствующие аномалии */}
      {anomalies.length > 0 && (
        <div>
          <div className="gd-section-title">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-gd-warn" />
              Сопутствующие аномалии ({anomalies.length})
            </span>
          </div>
          <div className="gd-group">
            {anomalies.map((anom) => {
              const isOpen = expandedAnomalyIds.has(anom.id);
              return (
                <div key={anom.id} className="gd-row !flex-col !items-stretch !gap-1.5 !py-2">
                  <button
                    type="button"
                    onClick={() => toggleSet(setExpandedAnomalyIds, anom.id)}
                    className="flex items-start justify-between gap-2 text-left w-full cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-semibold text-slate-900">{anom.title}</div>
                      <div className="text-[11px] text-gd-muted">{anom.description}</div>
                    </div>
                    <span className="text-[10px] font-mono text-gd-faint flex-shrink-0">
                      {anom.location}
                    </span>
                  </button>
                  {isOpen && (
                    <pre className="rounded-xl bg-white/80 border border-gd-border-subtle p-2 font-mono text-[10.5px] text-slate-800 overflow-x-auto whitespace-pre-wrap break-words">
                      {anom.rawText}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Исходный контекст */}
      <div>
        <div className="gd-section-title">
          <span className="inline-flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5 text-gd-accent" />
            Исходный контекст ({displayedRecords.length})
          </span>
          <button
            type="button"
            onClick={() => setIncludeNoise((v) => !v)}
            className="normal-case tracking-normal text-[11.5px] font-semibold text-accent-700 cursor-pointer"
          >
            {includeNoise ? 'Скрыть посторонние потоки' : 'Показать посторонние потоки'}
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gd-faint" />
              <input
                type="text"
                value={contextSearch}
                onChange={(e) => setContextSearch(e.target.value)}
                placeholder="Поиск по записям контекста"
                className="gd-field !pl-8 !pr-7 !py-1.5 !text-[12px]"
              />
              {contextSearch && (
                <button
                  type="button"
                  onClick={() => setContextSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gd-faint hover:text-slate-700 cursor-pointer"
                  aria-label="Очистить поиск"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <SegmentedControl<'all' | 'errors' | 'sql'>
              size="xs"
              value={contextFilter}
              onChange={setContextFilter}
              options={[
                { value: 'all', label: 'Все' },
                { value: 'errors', label: 'ERROR/WARN' },
                { value: 'sql', label: 'SQL' },
              ]}
            />
          </div>

          <div className="gd-group max-h-[360px] overflow-y-auto">
            {displayedRecords.length === 0 ? (
              <div className="gd-row justify-center text-[12px] text-gd-muted">
                Нет записей по выбранному фильтру
              </div>
            ) : (
              displayedRecords.map((rec) => {
                const isOpen = expandedRecordIds.has(rec.id);
                const canPeekFile = Boolean(sourceFile && !/\.zip$/i.test(sourceFile.name));
                return (
                  <div key={rec.id} className="gd-row !flex-col !items-stretch !gap-1.5 !py-2">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSet(setExpandedRecordIds, rec.id)}
                        className="flex items-start gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold flex-shrink-0 ${
                            rec.level === 'ERROR'
                              ? 'bg-rose-500/15 text-rose-700'
                              : rec.level === 'WARN'
                              ? 'bg-amber-500/15 text-amber-800'
                              : rec.isSql
                              ? 'bg-slate-500/12 text-slate-600'
                              : 'bg-gd-fill text-slate-600'
                          }`}
                        >
                          {rec.level}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[11.5px] font-mono text-slate-800 truncate">
                            {rec.message}
                          </div>
                          <div className="text-[10px] font-mono text-gd-faint">
                            L{rec.lineStart} · {rec.timestamp || '—'} · [{rec.thread || '—'}]
                          </div>
                        </div>
                      </button>
                      {canPeekFile && (
                        <button
                          type="button"
                          onClick={() => void handleLoadSurrounding(rec)}
                          title="Показать соседние строки в исходном файле"
                          className="text-[10.5px] text-accent-700 hover:underline flex-shrink-0 cursor-pointer"
                        >
                          <Database className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {isOpen && (
                      <pre className="rounded-xl bg-white/80 border border-gd-border-subtle p-2 font-mono text-[10.5px] text-slate-800 overflow-x-auto whitespace-pre-wrap break-words">
                        {rec.rawText}
                      </pre>
                    )}

                    {surroundingSnippet?.recordId === rec.id && (
                      <pre className="rounded-xl bg-gd-accent-light/50 border border-gd-border-accent p-2 font-mono text-[10px] text-slate-800 overflow-x-auto whitespace-pre-wrap break-words max-h-48">
                        {surroundingSnippet.text}
                      </pre>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
