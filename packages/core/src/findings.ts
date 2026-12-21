import { createHash } from 'node:crypto';

export const SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const FINDING_TYPES = [
  'vulnerability',
  'dependency',
  'secret',
  'misconfiguration',
  'security-hotspot',
  'bug',
  'code-smell',
  'performance',
  'test-coverage',
] as const;
export type FindingType = (typeof FINDING_TYPES)[number];

export const SECURITY_TYPES: readonly FindingType[] = [
  'vulnerability',
  'dependency',
  'secret',
  'misconfiguration',
  'security-hotspot',
];

export type Tool = 'semgrep' | 'trivy' | 'gitleaks' | 'sonarqube';

/** Modelo único para qualquer achado, venha de qual ferramenta vier. */
export interface NormalizedFinding {
  fingerprint: string;
  tool: Tool;
  ruleId: string;
  title: string;
  message: string;
  severity: Severity;
  type: FindingType;
  file?: string;
  line?: number;
  endLine?: number;
  cwe: string[];
  owasp: string[];
  helpUrl?: string;
  tags: string[];
}

export type FindingInput = Omit<NormalizedFinding, 'tags' | 'fingerprint'> & {
  /** Algo estável para identificar o achado entre commits (hash do trecho, chave da ferramenta...). */
  fingerprintHint?: string;
};

/** critical = 5 ... info = 1 */
export function severityRank(severity: Severity): number {
  return SEVERITIES.length - SEVERITIES.indexOf(severity);
}

export function meetsSeverity(severity: Severity, min: Severity): boolean {
  return severityRank(severity) >= severityRank(min);
}

export function parseSeverity(value: string | undefined, fallback: Severity): Severity {
  return (SEVERITIES as readonly string[]).includes(value ?? '') ? (value as Severity) : fallback;
}

/** Converte nota CVSS (0–10) em severidade. */
export function severityFromScore(score: number): Severity {
  if (score >= 9) return 'critical';
  if (score >= 7) return 'high';
  if (score >= 4) return 'medium';
  if (score > 0) return 'low';
  return 'info';
}

const LANG_BY_EXT: Record<string, string> = {
  ts: 'typescript', tsx: 'typescript', js: 'javascript', jsx: 'javascript', mjs: 'javascript',
  cjs: 'javascript', py: 'python', java: 'java', kt: 'kotlin', cs: 'csharp', go: 'go', rb: 'ruby',
  php: 'php', rs: 'rust', sql: 'sql', yml: 'yaml', yaml: 'yaml', json: 'json', tf: 'terraform',
  html: 'html', vue: 'vue', swift: 'swift', dart: 'dart',
};

export function languageOf(file?: string): string | undefined {
  if (!file) return undefined;
  const base = (file.split('/').pop() ?? '').toLowerCase();
  if (base === 'dockerfile' || base.startsWith('dockerfile.')) return 'docker';
  const ext = base.includes('.') ? base.split('.').pop() ?? '' : '';
  return LANG_BY_EXT[ext];
}

function normalizeOwasp(category: string, year?: string): string {
  const n = category.slice(1).padStart(2, '0');
  return year ? `A${n}:${year}` : `A${n}`;
}

/** Extrai CWE e categorias OWASP de tags/textos das ferramentas (ex.: "CWE-89: ...", "OWASP-A03:2021", "owasp-a3"). */
export function extractClassifications(texts: Array<string | undefined>): { cwe: string[]; owasp: string[] } {
  const cwe = new Set<string>();
  const owasp = new Set<string>();
  for (const text of texts) {
    if (!text) continue;
    for (const m of text.matchAll(/CWE[-_ ]?(\d{1,4})/gi)) cwe.add(`CWE-${m[1]}`);
    for (const m of text.matchAll(/OWASP[-_ ]?(A\d{1,2})(?::(\d{4}))?/gi)) owasp.add(normalizeOwasp(m[1].toUpperCase(), m[2]));
  }
  return { cwe: [...cwe], owasp: [...owasp] };
}

/** Tags padronizadas usadas no dashboard, nos comentários de PR e como labels nas issues. */
export function buildTags(f: Omit<NormalizedFinding, 'tags' | 'fingerprint'>): string[] {
  const tags = [`severity:${f.severity}`, `type:${f.type}`, `tool:${f.tool}`];
  tags.push(SECURITY_TYPES.includes(f.type) ? 'area:security' : 'area:quality');
  for (const c of f.cwe) tags.push(`cwe:${c}`);
  for (const o of f.owasp) tags.push(`owasp:${o}`);
  const lang = languageOf(f.file);
  if (lang) tags.push(`lang:${lang}`);
  return tags;
}

export function makeFingerprint(parts: Array<string | number | undefined>): string {
  return createHash('sha256').update(parts.map((p) => String(p ?? '')).join('|')).digest('hex').slice(0, 32);
}

export function finalizeFinding(input: FindingInput): NormalizedFinding {
  const { fingerprintHint, ...rest } = input;
  return {
    ...rest,
    tags: buildTags(rest),
    fingerprint: makeFingerprint([rest.tool, rest.ruleId, rest.file, fingerprintHint ?? rest.line]),
  };
}

const LABEL_COLORS: Record<string, string> = {
  'severity:critical': 'b60205',
  'severity:high': 'd93f0b',
  'severity:medium': 'fbca04',
  'severity:low': '0e8a16',
  'severity:info': 'c5def5',
  'code-sentinel': '000000',
};

export function labelColor(name: string): string {
  if (LABEL_COLORS[name]) return LABEL_COLORS[name];
  if (name.startsWith('type:')) return '5319e7';
  if (name.startsWith('owasp:')) return '1d76db';
  if (name.startsWith('cwe:')) return '0052cc';
  return 'ededed';
}

/** Labels aplicadas nas issues do GitHub (subconjunto das tags, para não poluir o repositório). */
export function issueLabels(f: NormalizedFinding): string[] {
  return ['code-sentinel', `severity:${f.severity}`, `type:${f.type}`, ...f.owasp.map((o) => `owasp:${o}`)].map((l) =>
    l.slice(0, 50),
  );
}
