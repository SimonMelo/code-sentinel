import type { ScanStatus, Severity, TriageStatus } from './types';

export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: 'Crítica',
  high: 'Alta',
  medium: 'Média',
  low: 'Baixa',
  info: 'Info',
};

export const STATUS_LABEL: Record<ScanStatus, string> = {
  queued: 'Na fila',
  running: 'Analisando…',
  completed: 'Concluído',
  failed: 'Falhou',
};

export const TRIAGE_LABEL: Record<TriageStatus, string> = {
  open: 'Aberto',
  triaged: 'Triado',
  false_positive: 'Falso positivo',
  fixed: 'Corrigido',
};

export const TAG_GROUPS: Array<{ prefix: string; label: string }> = [
  { prefix: 'severity', label: 'Severidade' },
  { prefix: 'type', label: 'Tipo' },
  { prefix: 'area', label: 'Área' },
  { prefix: 'tool', label: 'Ferramenta' },
  { prefix: 'owasp', label: 'OWASP' },
  { prefix: 'cwe', label: 'CWE' },
  { prefix: 'lang', label: 'Linguagem' },
];

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return `há ${Math.floor(s / 86400)} d`;
}
