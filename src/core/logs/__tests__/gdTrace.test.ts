import { describe, it, expect } from 'vitest';
import { parseShortLog } from '../shortLogParser';
import { isLogRecordStart, parseLogRecord } from '../logLineParser';
import { buildAnalysisResult } from '../rootCauseAnalyzer';
import { buildGdTraceReportMarkdown } from '../markdownExporter';
import { LogRecord } from '../../../types/logs';

describe('GD-Trace core engine', () => {
  it('extracts signals from GreenData short error log', () => {
    const shortLog = `Произошла ошибка при выполнении алгоритма:
Номер строки: 15

org.springframework.transaction.UnexpectedRollbackException:
Transaction silently rolled back because it has been marked as rollback-only
at Script_algorithm_9310898.groovy:15
object 9866796`;

    const signals = parseShortLog(shortLog);
    expect(signals.exceptionClasses).toContain('UnexpectedRollbackException');
    expect(signals.scriptNames).toContain('Script_algorithm_9310898.groovy');
    expect(signals.algorithmIds).toContain('9310898');
    expect(signals.lineNumbers).toContain(15);
    expect(signals.objectIds).toContain('9866796');
  });

  it('detects root cause behind rollback-only and filters parallel thread noise', () => {
    const rawBlocks = [
      [
        '2026-11-30 14:31:40.100 INFO [pool-9-thread-2] com.gd.Timer - Background cleanup started',
      ],
      [
        '2026-11-30 14:31:41.000 ERROR [XNIO-1 task-99] com.gd.Other - Unrelated error User:b.petrov',
        'java.lang.NullPointerException: unrelated',
      ],
      [
        '2026-11-30 14:31:42.010 INFO [XNIO-1 task-15] com.gd.Api - POST /api/sys/algorithms/9310898/evaluate User:a.grishina SID:sid-77 txId=tx-555',
      ],
      [
        '2026-11-30 14:31:42.120 DEBUG [XNIO-1 task-15] SimpleQueryLoggingListener - update gd_contract set status = 2 where id = 9866796 txId=tx-555',
      ],
      [
        '2026-11-30 14:31:42.200 WARN [XNIO-1 task-15] com.gd.Expr - returning "0" for attribute of type OBJECT txId=tx-555',
      ],
      [
        '2026-11-30 14:31:42.310 ERROR [XNIO-1 task-15] com.gd.Access - ForbiddenEditObjectException: Not enough rights to edit the object 9866796 txId=tx-555',
        'at Script_algorithm_9310898.groovy:15',
      ],
      [
        '2026-11-30 14:31:42.350 WARN [XNIO-1 task-15] o.s.t.JpaTransactionManager - Transaction marked as rollback-only txId=tx-555',
      ],
      [
        '2026-11-30 14:31:42.500 ERROR [XNIO-1 task-15] o.s.t.UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only txId=tx-555',
        'at org.springframework.transaction.support.AbstractPlatformTransactionManager.commit(AbstractPlatformTransactionManager.java:700)',
      ],
    ];

    const records: LogRecord[] = rawBlocks.map((lines, idx) => {
      expect(isLogRecordStart(lines[0])).toBe(true);
      return parseLogRecord(lines, idx * 10 + 1, idx * 200, idx + 1);
    });

    const signals = parseShortLog(
      'org.springframework.transaction.UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only'
    );

    const analysis = buildAnalysisResult({
      fileName: 'system.log',
      fileSize: 2048,
      totalLines: 80,
      totalRecords: records.length,
      totalExceptions: 3,
      durationMs: 12,
      shortLogSignals: signals,
      records,
    });

    expect(analysis.context.thread).toBe('XNIO-1 task-15');
    expect(analysis.context.user).toBe('a.grishina');
    expect(analysis.context.txId).toBe('tx-555');
    expect(analysis.excludedCount).toBe(2);
    expect(analysis.sqlCount).toBe(1);

    expect(analysis.rootCause.exceptionClass).toBe('ForbiddenEditObjectException');
    expect(analysis.rootCause.finalExceptionClass).toBe('UnexpectedRollbackException');
    expect(analysis.rootCause.scriptName).toBe('Script_algorithm_9310898.groovy');
    expect(analysis.rootCause.scriptLine).toBe(15);
    expect(analysis.rootCause.objectId).toBe('9866796');
    expect(analysis.rootCause.confidence).toBe('high');

    expect(analysis.anomalies.some((a) => a.title.includes('"0"'))).toBe(true);

    const md = buildGdTraceReportMarkdown(analysis);
    expect(md).toContain('ForbiddenEditObjectException');
    expect(md).toContain('Script_algorithm_9310898.groovy:15');
    expect(md).toContain('UnexpectedRollbackException');
    expect(md).not.toContain('b.petrov');
  });
});
