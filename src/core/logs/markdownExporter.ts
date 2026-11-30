import { GdTraceAnalysisResult, RootCauseConfidence } from '../../types/logs';

const CONFIDENCE_LABELS: Record<RootCauseConfidence, string> = {
  high: 'Высокая',
  medium: 'Средняя',
  low: 'Низкая',
};

/**
 * Generates a compact Markdown technical report (typically <= 8.5 KB)
 * for Jira or AI analysis, preserving proven root cause and evidence records.
 */
export function buildGdTraceReportMarkdown(
  result: GdTraceAnalysisResult,
  maxChars: number = 8500
): string {
  const { rootCause, context, timeline, anomalies, contextRecords } = result;
  const parts: string[] = [];

  parts.push(`## GD-Trace: Технический отчёт (${result.fileName})`);
  parts.push('');
  parts.push('### 1. Первопричина');
  parts.push(`- **Исключение:** \`${rootCause.exceptionClass}\``);
  parts.push(`- **Сообщение:** ${rootCause.exceptionMessage}`);
  if (rootCause.finalExceptionClass) {
    parts.push(`- **Итоговый сбой:** \`${rootCause.finalExceptionClass}\` — ${rootCause.finalExceptionMessage || ''}`);
  }
  if (rootCause.algorithmId) parts.push(`- **ID алгоритма:** \`${rootCause.algorithmId}\``);
  if (rootCause.scriptName) {
    parts.push(
      `- **Скрипт:** \`${rootCause.scriptName}${rootCause.scriptLine ? `:${rootCause.scriptLine}` : ''}\``
    );
  }
  if (rootCause.objectId) {
    parts.push(
      `- **Объект:** \`${rootCause.objectId}\`${rootCause.objectType ? ` (${rootCause.objectType})` : ''}`
    );
  }
  if (rootCause.classMethod) parts.push(`- **Класс/метод:** \`${rootCause.classMethod}\``);
  parts.push(`- **Достоверность:** ${CONFIDENCE_LABELS[rootCause.confidence]} (${rootCause.confidenceReason})`);
  parts.push('');
  parts.push(`**Вывод:** ${rootCause.explanation}`);
  parts.push('');

  parts.push('### 2. Контекст выполнения');
  parts.push(`- **Поток:** \`${context.thread}\``);
  parts.push(`- **Пользователь:** \`${context.user}\``);
  if (context.txId) parts.push(`- **Транзакция:** \`${context.txId}\``);
  if (context.sid) parts.push(`- **SID:** \`${context.sid}\``);
  if (context.startTime || context.endTime) {
    parts.push(`- **Интервал:** ${context.startTime || '—'} → ${context.endTime || '—'}`);
  }
  parts.push('');

  // Key timeline events (exclude raw SQL noise unless error)
  const keyTimeline = timeline.filter((e) => e.kind !== 'sql').slice(0, 18);
  if (keyTimeline.length > 0) {
    parts.push('### 3. Ключевая хронология');
    for (const ev of keyTimeline) {
      const indent = '  '.repeat(Math.min(ev.depth, 3));
      const loc = ev.scriptName ? ` (${ev.scriptName}${ev.scriptLine ? `:${ev.scriptLine}` : ''})` : '';
      parts.push(`${indent}- \`${ev.timestamp || '—'}\` **${ev.title}**${loc}: ${ev.detail.slice(0, 160)}`);
    }
    parts.push('');
  }

  // Evidence records (must never be dropped)
  const evidenceRecords = contextRecords.filter((r) => rootCause.evidenceRecordIds.includes(r.id));
  const evidenceSection: string[] = [];
  if (evidenceRecords.length > 0) {
    evidenceSection.push('### 4. Подтверждающие записи и Stack Trace');
    for (const rec of evidenceRecords) {
      evidenceSection.push('```text');
      const lines = rec.rawText.split(/\r?\n/).slice(0, 14);
      evidenceSection.push(lines.join('\n'));
      evidenceSection.push('```');
    }
    evidenceSection.push('');
  }

  // Anomalies (optional if within budget)
  const anomalyLines: string[] = [];
  if (anomalies.length > 0) {
    anomalyLines.push('### 5. Сопутствующие аномалии');
    for (const anom of anomalies.slice(0, 6)) {
      anomalyLines.push(`- **${anom.title}** (${anom.location}): ${anom.description}`);
    }
    anomalyLines.push('');
  }

  let output = [...parts, ...evidenceSection, ...anomalyLines].join('\n').trim();

  // Trim secondary anomalies first if over budget; never remove evidenceSection
  if (output.length > maxChars) {
    output = [...parts, ...evidenceSection].join('\n').trim();
  }
  if (output.length > maxChars) {
    output = output.slice(0, maxChars - 24) + '\n\n...(сокращено по лимиту)';
  }

  return output;
}
