export type LogLevel = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG' | 'TRACE' | 'SQL' | 'UNKNOWN';

export type RootCauseConfidence = 'high' | 'medium' | 'low';

export interface ShortLogSignals {
  rawText: string;
  exceptionClasses: string[];
  exceptionMessages: string[];
  normalizedMessages: string[];
  stackFrames: string[];
  scriptNames: string[];
  algorithmIds: string[];
  lineNumbers: number[];
  objectIds: string[];
  timestamps: string[];
  keywords: string[];
}

export interface SqlMetadata {
  operation: string;
  table?: string;
  objectIds: string[];
}

export interface LogRecord {
  id: number;
  lineStart: number;
  lineEnd: number;
  byteOffset: number;
  timestamp: string;
  timestampMs: number | null;
  level: LogLevel;
  thread: string;
  user: string;
  sid: string;
  txId: string;
  logger: string;
  message: string;
  rawText: string;
  stackTrace: string[];
  exceptionClass?: string;
  exceptionMessage?: string;
  algorithmId?: string;
  scriptName?: string;
  scriptLine?: number;
  objectId?: string;
  objectType?: string;
  isRollbackOnly?: boolean;
  isSql?: boolean;
  sqlMeta?: SqlMetadata;
  isBackgroundNoise?: boolean;
}

export interface IncidentCandidate {
  id: string;
  anchorRecordId: number;
  score: number;
  matchedSignals: string[];
  thread: string;
  user: string;
  sid: string;
  txId: string;
  timestamp: string;
  title: string;
  summary: string;
}

export type TimelineEventKind =
  | 'request'
  | 'algorithm'
  | 'object_op'
  | 'sql'
  | 'nested_algorithm'
  | 'warning'
  | 'error'
  | 'rollback_only'
  | 'tx_end';

export interface TimelineEvent {
  id: string;
  recordId: number;
  kind: TimelineEventKind;
  depth: number;
  timestamp: string;
  thread: string;
  title: string;
  detail: string;
  classMethod?: string;
  algorithmId?: string;
  scriptName?: string;
  scriptLine?: number;
  objectId?: string;
  objectType?: string;
  operation?: string;
  outcome?: string;
  rawText: string;
}

export interface RootCauseReport {
  confidence: RootCauseConfidence;
  confidenceReason: string;
  exceptionClass: string;
  exceptionMessage: string;
  finalExceptionClass?: string;
  finalExceptionMessage?: string;
  algorithmId?: string;
  scriptName?: string;
  scriptLine?: number;
  objectId?: string;
  objectType?: string;
  classMethod?: string;
  explanation: string;
  evidenceRecordIds: number[];
}

export interface LogAnomaly {
  id: string;
  recordId: number;
  title: string;
  description: string;
  location: string;
  rawText: string;
}

export interface ExecutionContextSummary {
  thread: string;
  user: string;
  sid: string;
  txId: string;
  startTime: string;
  endTime: string;
  correlationConfidence: RootCauseConfidence;
  correlationBasis: string;
}

export interface GdTraceAnalysisResult {
  fileName: string;
  fileSize: number;
  zipEntryName?: string;
  totalLines: number;
  totalRecords: number;
  totalExceptions: number;
  durationMs: number;
  shortLogSignals: ShortLogSignals;
  candidates: IncidentCandidate[];
  selectedCandidateId: string;
  context: ExecutionContextSummary;
  rootCause: RootCauseReport;
  timeline: TimelineEvent[];
  anomalies: LogAnomaly[];
  contextRecords: LogRecord[];
  noiseRecords: LogRecord[];
  excludedCount: number;
  sqlCount: number;
}

export interface ZipLogEntryInfo {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  localHeaderOffset: number;
}

export interface LogAnalysisProgress {
  phase: 'reading' | 'correlating' | 'analyzing';
  label: string;
  percent: number | null;
  bytesRead: number;
  totalBytes: number;
  totalLines: number;
  totalExceptions: number;
}
