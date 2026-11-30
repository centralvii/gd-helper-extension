import {
  ExecutionContextSummary,
  GdTraceAnalysisResult,
  IncidentCandidate,
  LogAnomaly,
  LogRecord,
  RootCauseConfidence,
  RootCauseReport,
  ShortLogSignals,
  TimelineEvent,
  TimelineEventKind,
} from '../../types/logs';
import { normalizeLogMessage } from './shortLogParser';

const NON_PRIMARY_WRAPPER_EXCEPTIONS = new Set([
  'UnexpectedRollbackException',
  'TransactionSystemException',
  'UndeclaredThrowableException',
  'InvocationTargetException',
]);

function extractClassMethod(record: LogRecord): string | undefined {
  for (const frame of record.stackTrace) {
    const m = frame.match(/at\s+([a-zA-Z0-9_$.]+\.[a-zA-Z0-9_$]+)\(/);
    if (m && !m[1].startsWith('java.') && !m[1].startsWith('sun.') && !m[1].startsWith('org.springframework.aop')) {
      return m[1];
    }
  }
  return record.logger || undefined;
}

/**
 * Finds and ranks incident candidates in the parsed log records.
 */
export function findIncidentCandidates(
  records: LogRecord[],
  signals: ShortLogSignals
): IncidentCandidate[] {
  const hasSignals =
    signals.exceptionClasses.length > 0 ||
    signals.normalizedMessages.length > 0 ||
    signals.scriptNames.length > 0 ||
    signals.algorithmIds.length > 0 ||
    signals.objectIds.length > 0 ||
    signals.stackFrames.length > 0 ||
    signals.keywords.length > 0;

  const scored: Array<{ record: LogRecord; score: number; matched: string[] }> = [];

  for (const rec of records) {
    if (rec.isBackgroundNoise && !hasSignals) continue;
    let score = 0;
    const matched: string[] = [];
    const lowerRaw = rec.rawText.toLowerCase();

    if (hasSignals) {
      for (const cls of signals.exceptionClasses) {
        if (rec.exceptionClass === cls || rec.rawText.includes(cls)) {
          score += 40;
          matched.push(`Исключение: ${cls}`);
          break;
        }
      }

      const normRecMsg = normalizeLogMessage(rec.exceptionMessage || rec.message);
      for (const normSig of signals.normalizedMessages) {
        if (normRecMsg.includes(normSig) || normalizeLogMessage(rec.rawText).includes(normSig)) {
          score += 30;
          matched.push('Совпадение сообщения');
          break;
        }
      }

      for (const script of signals.scriptNames) {
        if (rec.scriptName === script || rec.rawText.includes(script)) {
          score += 25;
          matched.push(`Скрипт: ${script}`);
          break;
        }
      }

      for (const algId of signals.algorithmIds) {
        if (rec.algorithmId === algId || rec.rawText.includes(algId)) {
          score += 20;
          matched.push(`Алгоритм: ${algId}`);
          break;
        }
      }

      for (const objId of signals.objectIds) {
        if (rec.objectId === objId || rec.rawText.includes(objId)) {
          score += 20;
          matched.push(`Объект: ${objId}`);
          break;
        }
      }

      for (const frame of signals.stackFrames) {
        if (rec.rawText.includes(frame)) {
          score += 15;
          matched.push(`Стек: ${frame.split('.').slice(-2).join('.')}`);
          break;
        }
      }

      for (const ts of signals.timestamps) {
        if (rec.timestamp.startsWith(ts.slice(0, 19))) {
          score += 10;
          matched.push(`Время: ${ts}`);
          break;
        }
      }

      if (score > 0 && rec.level === 'ERROR') {
        score += 8;
      }

      if (score === 0 && signals.keywords.length > 0) {
        let kwHits = 0;
        for (const kw of signals.keywords) {
          if (lowerRaw.includes(kw.toLowerCase())) {
            kwHits++;
          }
        }
        if (kwHits >= 2) {
          score += kwHits * 5;
          matched.push(`Ключевые слова (${kwHits})`);
        }
      }
    } else {
      // No short log provided: rank real errors & rollback incidents
      if (rec.level === 'ERROR' || rec.exceptionClass || rec.isRollbackOnly) {
        score = 15;
        if (rec.exceptionClass) {
          score += 25;
          matched.push(`Исключение: ${rec.exceptionClass}`);
        }
        if (rec.isRollbackOnly) {
          score += 20;
          matched.push('Откат транзакции (rollback-only)');
        }
        if (rec.scriptName || rec.algorithmId) {
          score += 10;
          matched.push(rec.scriptName || `Алгоритм ${rec.algorithmId}`);
        }
        if (rec.stackTrace.length > 0) {
          score += 5;
        }
      }
    }

    if (score > 0) {
      scored.push({ record: rec, score, matched });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.record.id - b.record.id);

  // Deduplicate candidates belonging to the same thread within 30s
  const candidates: IncidentCandidate[] = [];
  const seenBuckets = new Set<string>();

  for (const item of scored) {
    const rec = item.record;
    const timeBucket = rec.timestampMs !== null ? Math.floor(rec.timestampMs / 30000) : Math.floor(rec.lineStart / 200);
    const bucketKey = `${rec.thread || 'no-thread'}::${timeBucket}`;
    if (seenBuckets.has(bucketKey)) continue;
    seenBuckets.add(bucketKey);

    candidates.push({
      id: `cand-${rec.id}`,
      anchorRecordId: rec.id,
      score: item.score,
      matchedSignals: item.matched,
      thread: rec.thread || 'Не определён',
      user: rec.user || 'Не определён',
      sid: rec.sid,
      txId: rec.txId,
      timestamp: rec.timestamp || `Строка ${rec.lineStart}`,
      title: rec.exceptionClass || (rec.isRollbackOnly ? 'Rollback-Only' : rec.level),
      summary: (rec.exceptionMessage || rec.message).slice(0, 180),
    });

    if (candidates.length >= 15) break;
  }

  return candidates;
}

/**
 * Correlates log records strictly belonging to the anchor's execution context
 * (matching thread / txId / sid, never by line proximity alone).
 */
export function correlateContext(
  records: LogRecord[],
  anchor: LogRecord
): {
  contextRecords: LogRecord[];
  noiseRecords: LogRecord[];
  excludedCount: number;
  summary: ExecutionContextSummary;
} {
  const anchorIdx = records.findIndex((r) => r.id === anchor.id);
  const effectiveAnchorIdx = anchorIdx === -1 ? 0 : anchorIdx;

  // Determine request window boundaries around anchor within the same thread
  const hasThread = Boolean(anchor.thread);
  const hasTx = Boolean(anchor.txId);
  const hasSid = Boolean(anchor.sid);

  const isSameContext = (rec: LogRecord): boolean => {
    if (hasTx && rec.txId && rec.txId === anchor.txId) return true;
    if (hasThread && rec.thread === anchor.thread) {
      if (anchor.timestampMs !== null && rec.timestampMs !== null) {
        return Math.abs(rec.timestampMs - anchor.timestampMs) <= 120_000;
      }
      return Math.abs(rec.lineStart - anchor.lineStart) <= 1500;
    }
    if (!hasThread && hasSid && rec.sid && rec.sid === anchor.sid) {
      return true;
    }
    if (!hasThread && !hasTx && !hasSid && anchor.user && rec.user === anchor.user) {
      if (anchor.timestampMs !== null && rec.timestampMs !== null) {
        return Math.abs(rec.timestampMs - anchor.timestampMs) <= 30_000;
      }
    }
    return rec.id === anchor.id;
  };

  // Find start of the current HTTP/algorithm request in the same thread before anchor
  let windowStartIdx = 0;
  for (let i = effectiveAnchorIdx - 1; i >= 0; i--) {
    const r = records[i];
    if (!isSameContext(r)) continue;
    const isReqStart = /\b(?:POST|GET|PUT|DELETE|PATCH)\s+\/api\//i.test(r.message) || /Started\s+processing/i.test(r.message);
    if (isReqStart) {
      windowStartIdx = i;
      break;
    }
    // Stop if previous request completed before this one
    if (i < effectiveAnchorIdx - 1 && /\b(?:Transaction committed|Completed request|Finished in)\b/i.test(r.message)) {
      windowStartIdx = i + 1;
      break;
    }
  }

  let windowEndIdx = records.length - 1;
  for (let i = effectiveAnchorIdx + 1; i < records.length; i++) {
    const r = records[i];
    if (!isSameContext(r)) continue;
    if (/\b(?:POST|GET|PUT|DELETE|PATCH)\s+\/api\//i.test(r.message)) {
      windowEndIdx = i - 1;
      break;
    }
  }

  const contextRecords: LogRecord[] = [];
  const noiseRecords: LogRecord[] = [];

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    if (i >= windowStartIdx && i <= windowEndIdx && isSameContext(rec)) {
      contextRecords.push(rec);
    } else {
      noiseRecords.push(rec);
    }
  }

  // Enrich user/sid/txId from correlated records if anchor missed them
  const user = anchor.user || contextRecords.find((r) => r.user)?.user || 'Не определён';
  const sid = anchor.sid || contextRecords.find((r) => r.sid)?.sid || '';
  const txId = anchor.txId || contextRecords.find((r) => r.txId)?.txId || '';

  const startTime = contextRecords[0]?.timestamp || anchor.timestamp || '';
  const endTime = contextRecords[contextRecords.length - 1]?.timestamp || anchor.timestamp || '';

  let correlationConfidence: RootCauseConfidence = 'low';
  const basisParts: string[] = [];
  if (hasThread) basisParts.push(`поток [${anchor.thread}]`);
  if (txId) basisParts.push(`транзакция ${txId}`);
  if (sid) basisParts.push(`SID ${sid}`);
  if (user !== 'Не определён') basisParts.push(`пользователь ${user}`);

  if (hasThread && (txId || sid || user !== 'Не определён')) {
    correlationConfidence = 'high';
  } else if (hasThread || txId) {
    correlationConfidence = 'medium';
  }

  return {
    contextRecords,
    noiseRecords,
    excludedCount: noiseRecords.length,
    summary: {
      thread: anchor.thread || 'Не определён',
      user,
      sid,
      txId,
      startTime,
      endTime,
      correlationConfidence,
      correlationBasis:
        basisParts.length > 0
          ? `Корреляция по: ${basisParts.join(', ')}`
          : 'Идентификаторы потока и транзакции отсутствуют — показана только опорная запись',
    },
  };
}

function classifyTimelineEvent(rec: LogRecord, currentDepth: number): { kind: TimelineEventKind; nextDepth: number; title: string } {
  const msg = rec.message;
  if (/\b(?:POST|GET|PUT|DELETE|PATCH)\s+\/api\//i.test(msg)) {
    return { kind: 'request', nextDepth: 0, title: 'REST-запрос' };
  }
  if (rec.isRollbackOnly && rec.exceptionClass === 'UnexpectedRollbackException') {
    return { kind: 'tx_end', nextDepth: 0, title: 'Откат транзакции (UnexpectedRollbackException)' };
  }
  if (rec.isRollbackOnly) {
    return { kind: 'rollback_only', nextDepth: Math.max(0, currentDepth), title: 'Транзакция помечена rollback-only' };
  }
  if (rec.exceptionClass || rec.level === 'ERROR') {
    return {
      kind: 'error',
      nextDepth: currentDepth,
      title: rec.exceptionClass ? `Ошибка: ${rec.exceptionClass}` : 'Ошибка выполнения',
    };
  }
  if (rec.level === 'WARN') {
    return { kind: 'warning', nextDepth: currentDepth, title: 'Предупреждение' };
  }
  if (rec.isSql) {
    return {
      kind: 'sql',
      nextDepth: currentDepth,
      title: `SQL ${rec.sqlMeta?.operation || 'QUERY'}${rec.sqlMeta?.table ? ` · ${rec.sqlMeta.table}` : ''}`,
    };
  }
  if (/life\s*cycle|жизненн|nested|вычисляем|updateValuesFromExpressions/i.test(msg)) {
    return { kind: 'nested_algorithm', nextDepth: Math.min(currentDepth + 1, 4), title: 'Вложенный алгоритм / вычисление' };
  }
  if (rec.scriptName || rec.algorithmId || /\bevaluate\b|алгоритм/i.test(msg)) {
    return { kind: 'algorithm', nextDepth: Math.min(currentDepth + 1, 3), title: 'Выполнение алгоритма' };
  }
  if (/\b(?:copyAndSave|save|update|delete|edit|create)\b/i.test(msg)) {
    return { kind: 'object_op', nextDepth: currentDepth, title: 'Операция над объектом' };
  }
  return { kind: 'object_op', nextDepth: currentDepth, title: 'Событие контекста' };
}

/**
 * Analyzes correlated context records to prove the true root cause,
 * build the chronological execution timeline, and separate non-causal anomalies.
 */
export function detectRootCauseAndTimeline(
  contextRecords: LogRecord[],
  anchor: LogRecord,
  contextSummary: ExecutionContextSummary
): {
  rootCause: RootCauseReport;
  timeline: TimelineEvent[];
  anomalies: LogAnomaly[];
  sqlCount: number;
} {
  const errorRecords = contextRecords.filter(
    (r) => r.level === 'ERROR' || Boolean(r.exceptionClass) || r.isRollbackOnly
  );
  const rollbackRecord =
    contextRecords.find((r) => /marked as rollback|rollback-only/i.test(r.rawText)) ||
    contextRecords.find((r) => r.isRollbackOnly);
  const finalError =
    [...errorRecords].reverse().find((r) => r.id === anchor.id) ||
    errorRecords[errorRecords.length - 1] ||
    anchor;

  // Look for an earlier substantive exception before a wrapper/rollback-only failure
  const isFinalWrapper =
    Boolean(finalError.exceptionClass && NON_PRIMARY_WRAPPER_EXCEPTIONS.has(finalError.exceptionClass)) ||
    Boolean(finalError.isRollbackOnly);

  const substantiveErrors = errorRecords.filter(
    (r) =>
      r.exceptionClass &&
      !NON_PRIMARY_WRAPPER_EXCEPTIONS.has(r.exceptionClass) &&
      r.id <= finalError.id
  );

  let primaryRecord = finalError;
  let causalChainProven = false;

  if (isFinalWrapper && substantiveErrors.length > 0) {
    // Prefer the substantive error closest to rollback-only or the first substantive error in this tx
    primaryRecord = substantiveErrors[0];
    causalChainProven = Boolean(rollbackRecord) || contextSummary.correlationConfidence !== 'low';
  } else if (substantiveErrors.length > 0) {
    primaryRecord = substantiveErrors[0];
    causalChainProven = Boolean(primaryRecord.stackTrace.length > 0 || primaryRecord.scriptName || primaryRecord.algorithmId);
  }

  let confidence: RootCauseConfidence = 'low';
  let confidenceReason = '';
  if (primaryRecord.exceptionClass && !NON_PRIMARY_WRAPPER_EXCEPTIONS.has(primaryRecord.exceptionClass)) {
    if (
      contextSummary.correlationConfidence === 'high' &&
      (causalChainProven || primaryRecord.stackTrace.length > 0 || Boolean(primaryRecord.scriptName))
    ) {
      confidence = 'high';
      confidenceReason =
        primaryRecord.id !== finalError.id
          ? 'Доказана связь исходного исключения с переводом транзакции в rollback-only и итоговым откатом в том же потоке.'
          : 'Обнаружено прямое исключение со стеком вызовов и контекстом выполнения.';
    } else if (contextSummary.correlationConfidence !== 'low') {
      confidence = 'medium';
      confidenceReason = 'Найдена вероятная причина в том же потоке, но часть связующих идентификаторов отсутствует.';
    } else {
      confidence = 'low';
      confidenceReason = 'Идентификаторы потока и транзакции неполные — связь событий подтверждена частично.';
    }
  } else if (primaryRecord.isRollbackOnly) {
    confidence = 'low';
    confidenceReason =
      'Обнаружен откат транзакции (rollback-only), но предшествующее перехваченное исключение в доступном контексте не найдено.';
  } else {
    confidence = 'low';
    confidenceReason = 'В анализируемом фрагменте не найдено подтверждённое исключение с полным контекстом.';
  }

  const evidenceIds = Array.from(
    new Set([primaryRecord.id, rollbackRecord?.id, finalError.id].filter((v): v is number => v !== undefined))
  );

  let explanation = '';
  if (primaryRecord.id !== finalError.id && primaryRecord.exceptionClass) {
    explanation =
      `Во время выполнения операции в потоке [${contextSummary.thread}] возникло исходное исключение ${primaryRecord.exceptionClass}` +
      `${primaryRecord.scriptName ? ` (${primaryRecord.scriptName}${primaryRecord.scriptLine ? `:${primaryRecord.scriptLine}` : ''})` : ''}. ` +
      `Ошибка была перехвачена, транзакция получила статус rollback-only, после чего при завершении транзакции возникла итоговая ошибка ${finalError.exceptionClass || 'отката'}.`;
  } else if (primaryRecord.exceptionClass) {
    explanation =
      `В потоке [${contextSummary.thread}] зафиксировано исключение ${primaryRecord.exceptionClass}: ` +
      `${primaryRecord.exceptionMessage || primaryRecord.message}.`;
  } else {
    explanation =
      'Достоверную первопричину установить не удалось: в выбранном контексте отсутствуют детализированные исключения или трассировка стека.';
  }

  const rootCause: RootCauseReport = {
    confidence,
    confidenceReason,
    exceptionClass: primaryRecord.exceptionClass || (primaryRecord.isRollbackOnly ? 'RollbackOnly' : 'Не определено'),
    exceptionMessage: primaryRecord.exceptionMessage || primaryRecord.message,
    finalExceptionClass: finalError.id !== primaryRecord.id ? finalError.exceptionClass : undefined,
    finalExceptionMessage: finalError.id !== primaryRecord.id ? (finalError.exceptionMessage || finalError.message) : undefined,
    algorithmId: primaryRecord.algorithmId || contextRecords.find((r) => r.algorithmId)?.algorithmId,
    scriptName: primaryRecord.scriptName || contextRecords.find((r) => r.scriptName)?.scriptName,
    scriptLine: primaryRecord.scriptLine,
    objectId: primaryRecord.objectId,
    objectType: primaryRecord.objectType,
    classMethod: extractClassMethod(primaryRecord),
    explanation,
    evidenceRecordIds: evidenceIds,
  };

  // Build timeline
  let depth = 0;
  let sqlCount = 0;
  const timeline: TimelineEvent[] = [];

  for (const rec of contextRecords) {
    if (rec.isSql) sqlCount++;
    const classified = classifyTimelineEvent(rec, depth);
    depth = classified.nextDepth;

    timeline.push({
      id: `tl-${rec.id}`,
      recordId: rec.id,
      kind: classified.kind,
      depth,
      timestamp: rec.timestamp,
      thread: rec.thread,
      title: classified.title,
      detail: rec.exceptionMessage || rec.message,
      classMethod: extractClassMethod(rec),
      algorithmId: rec.algorithmId,
      scriptName: rec.scriptName,
      scriptLine: rec.scriptLine,
      objectId: rec.objectId,
      objectType: rec.objectType,
      operation: rec.sqlMeta?.operation,
      outcome: rec.level === 'ERROR' ? 'Ошибка' : rec.isRollbackOnly ? 'rollback-only' : undefined,
      rawText: rec.rawText,
    });
  }

  // Extract non-causal anomalies
  const anomalies: LogAnomaly[] = [];
  const algCounts = new Map<string, number>();

  for (const rec of contextRecords) {
    if (rec.algorithmId) {
      algCounts.set(rec.algorithmId, (algCounts.get(rec.algorithmId) || 0) + 1);
    }
    if (evidenceIds.includes(rec.id)) continue;

    if (/return(?:ed|ing)?\s+"0"|value\s+"0".*OBJECT/i.test(rec.rawText)) {
      anomalies.push({
        id: `anom-${rec.id}`,
        recordId: rec.id,
        title: 'Возврат "0" вместо null для OBJECT-атрибута',
        description: 'Выражение вернуло строковый "0", что может вызывать сбой преобразования ссылки на объект.',
        location: rec.scriptName || rec.logger || `Строка ${rec.lineStart}`,
        rawText: rec.rawText,
      });
    } else if (/empty\s+compiled|пустой\s+скомпилированн/i.test(rec.rawText)) {
      anomalies.push({
        id: `anom-${rec.id}`,
        recordId: rec.id,
        title: 'Алгоритм с пустым скомпилированным кодом',
        description: 'Обнаружено упоминание пустого скомпилированного скрипта алгоритма.',
        location: rec.scriptName || (rec.algorithmId ? `Алгоритм ${rec.algorithmId}` : `Строка ${rec.lineStart}`),
        rawText: rec.rawText,
      });
    } else if (rec.level === 'WARN' || (rec.exceptionClass && rec.id > primaryRecord.id && rec.id !== finalError.id)) {
      anomalies.push({
        id: `anom-${rec.id}`,
        recordId: rec.id,
        title: rec.exceptionClass ? `Перехваченное исключение: ${rec.exceptionClass}` : 'Предупреждение в потоке',
        description: (rec.exceptionMessage || rec.message).slice(0, 220),
        location: rec.scriptName || rec.logger || `Строка ${rec.lineStart}`,
        rawText: rec.rawText,
      });
    }
  }

  for (const [algId, count] of algCounts.entries()) {
    if (count >= 5) {
      const sample = contextRecords.find((r) => r.algorithmId === algId);
      if (sample) {
        anomalies.push({
          id: `anom-repeat-${algId}`,
          recordId: sample.id,
          title: `Повторные вызовы алгоритма ${algId} (${count} раз)`,
          description: 'Высокая частота вызовов одного алгоритма в рамках одной операции.',
          location: sample.scriptName || `Алгоритм ${algId}`,
          rawText: sample.rawText,
        });
      }
    }
  }

  return {
    rootCause,
    timeline,
    anomalies: anomalies.slice(0, 20),
    sqlCount,
  };
}

export function buildAnalysisResult(params: {
  fileName: string;
  fileSize: number;
  zipEntryName?: string;
  totalLines: number;
  totalRecords: number;
  totalExceptions: number;
  durationMs: number;
  shortLogSignals: ShortLogSignals;
  records: LogRecord[];
  selectedCandidateId?: string;
}): GdTraceAnalysisResult {
  const candidates = findIncidentCandidates(params.records, params.shortLogSignals);
  const selected =
    candidates.find((c) => c.id === params.selectedCandidateId) ||
    candidates[0] || {
      id: 'cand-fallback',
      anchorRecordId: params.records[0]?.id ?? 0,
      score: 0,
      matchedSignals: [],
      thread: params.records[0]?.thread || 'Не определён',
      user: params.records[0]?.user || 'Не определён',
      sid: '',
      txId: '',
      timestamp: params.records[0]?.timestamp || '',
      title: 'Инцидент не выделен',
      summary: 'В файле не обнаружено явных исключений',
    };

  const anchor =
    params.records.find((r) => r.id === selected.anchorRecordId) ||
    params.records[0] || {
      id: 0,
      lineStart: 1,
      lineEnd: 1,
      byteOffset: 0,
      timestamp: '',
      timestampMs: null,
      level: 'UNKNOWN' as const,
      thread: '',
      user: '',
      sid: '',
      txId: '',
      logger: '',
      message: 'Подходящие записи не найдены',
      rawText: 'Подходящие записи не найдены',
      stackTrace: [],
    };

  const { contextRecords, noiseRecords, excludedCount, summary } = correlateContext(params.records, anchor);
  const { rootCause, timeline, anomalies, sqlCount } = detectRootCauseAndTimeline(contextRecords, anchor, summary);

  return {
    fileName: params.fileName,
    fileSize: params.fileSize,
    zipEntryName: params.zipEntryName,
    totalLines: params.totalLines,
    totalRecords: params.totalRecords,
    totalExceptions: params.totalExceptions,
    durationMs: params.durationMs,
    shortLogSignals: params.shortLogSignals,
    candidates,
    selectedCandidateId: selected.id,
    context: summary,
    rootCause,
    timeline,
    anomalies,
    contextRecords,
    noiseRecords,
    excludedCount,
    sqlCount,
  };
}
