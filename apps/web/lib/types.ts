export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type TriageStatus = 'open' | 'triaged' | 'false_positive' | 'fixed';
export type ScanStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface Me {
  id: string;
  login: string;
  name: string | null;
  avatarUrl: string | null;
  installUrl: string;
}

export interface ScanSummary {
  total: number;
  newCount: number;
  blockingCount: number;
  bySeverity: Partial<Record<Severity, number>>;
  byType: Record<string, number>;
  tools: Record<string, { status: 'ok' | 'error' | 'skipped'; count: number; detail?: string }>;
  qualityGate?: string;
  conclusion: 'success' | 'failure' | 'neutral';
  publish: { reviewComments?: number; issuesCreated?: number; issuesClosed?: number; errors: string[] };
}

export interface Scan {
  id: string;
  repositoryId: string;
  ref: string;
  sha: string;
  prNumber: number | null;
  trigger: string;
  status: ScanStatus;
  conclusion: string | null;
  qualityGate: string | null;
  summary: ScanSummary | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface Repo {
  id: string;
  githubId: number;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  lastScan?: Scan | null;
}

export interface AvailableRepo {
  githubId: number;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  language: string | null;
  installationId: number;
  account?: string;
  monitoredId: string | null;
}

export interface Finding {
  id: string;
  fingerprint: string;
  tool: string;
  ruleId: string;
  title: string;
  message: string;
  severity: Severity;
  type: string;
  file: string | null;
  line: number | null;
  tags: string[];
  helpUrl: string | null;
  isNew: boolean;
  triageStatus: TriageStatus;
  issueNumber: number | null;
}
