export * from './env';
export * from './crypto';
export * from './findings';
export * from './sarif';
export * from './sonar';
export * from './github';
export * from './db';

export const SCAN_QUEUE = 'scans';
export interface ScanJobData {
  scanId: string;
}

/** Resumo gravado em Scan.summary e exibido no dashboard / check run. */
export interface ScanSummary {
  total: number;
  newCount: number;
  blockingCount: number;
  bySeverity: Record<string, number>;
  byType: Record<string, number>;
  tools: Record<string, { status: 'ok' | 'error' | 'skipped'; count: number; detail?: string }>;
  qualityGate?: string;
  conclusion: 'success' | 'failure' | 'neutral';
  publish: { reviewComments?: number; issuesCreated?: number; issuesClosed?: number; errors: string[] };
}
