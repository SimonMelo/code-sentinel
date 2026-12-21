import {
  extractClassifications,
  finalizeFinding,
  FindingType,
  NormalizedFinding,
  Severity,
  severityFromScore,
  Tool,
} from './findings';

/* eslint-disable @typescript-eslint/no-explicit-any */

function normalizePath(uri?: string): string | undefined {
  if (!uri) return undefined;
  let p = uri.replace(/^file:\/\//, '');
  try {
    p = decodeURIComponent(p);
  } catch {
    /* empty */
  }
  return p.replace(/^\.\//, '');
}

function firstValue(obj: Record<string, string> | undefined): string | undefined {
  return obj ? Object.values(obj).find((v) => typeof v === 'string' && v.trim() !== '') : undefined;
}

function humanize(ruleId: string): string {
  const last = ruleId.split('.').pop() ?? ruleId;
  const text = last.replace(/[-_]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function sarifSeverity(tool: Tool, result: any, rule: any, tags: string[]): Severity {
  if (tool === 'gitleaks') return 'critical';
  const score = parseFloat(rule?.properties?.['security-severity'] ?? result?.properties?.['security-severity']);
  if (!Number.isNaN(score)) return severityFromScore(score);
  const upper = tags.map((t) => t.toUpperCase());
  for (const s of ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const) {
    if (upper.includes(s)) return s.toLowerCase() as Severity;
  }
  const level = result?.level ?? rule?.defaultConfiguration?.level;
  if (level === 'error') return 'high';
  if (level === 'warning') return 'medium';
  if (level === 'note') return 'low';
  return 'info';
}

function sarifType(tool: Tool, ruleId: string, tags: string[], hasCwe: boolean): FindingType {
  const lower = tags.map((t) => t.toLowerCase());
  if (tool === 'gitleaks') return 'secret';
  if (tool === 'trivy') {
    if (lower.includes('misconfiguration')) return 'misconfiguration';
    if (lower.includes('secret')) return 'secret';
    if (lower.includes('vulnerability') || /^(CVE|GHSA|GO|PYSEC|RUSTSEC|OSV)-/i.test(ruleId)) return 'dependency';
    return 'misconfiguration';
  }
  if (lower.includes('security') || hasCwe) return 'vulnerability';
  if (lower.includes('performance')) return 'performance';
  if (lower.includes('correctness')) return 'bug';
  return 'code-smell';
}

export function parseSarif(tool: Tool, log: any): NormalizedFinding[] {
  const findings: NormalizedFinding[] = [];
  const fallbackOrdinal = new Map<string, number>();
  for (const run of log?.runs ?? []) {
    const rules: any[] = run?.tool?.driver?.rules ?? [];
    const byId = new Map<string, any>(rules.map((r) => [r.id, r]));

    for (const result of run?.results ?? []) {
      const rule = (typeof result.ruleIndex === 'number' ? rules[result.ruleIndex] : undefined) ?? byId.get(result.ruleId) ?? {};
      const ruleId: string = result.ruleId ?? rule.id ?? 'unknown';
      const location = result.locations?.[0]?.physicalLocation;
      const file = normalizePath(location?.artifactLocation?.uri);
      const line: number | undefined = location?.region?.startLine;
      const endLine: number | undefined = location?.region?.endLine ?? line;
      const tags: string[] = [...(rule.properties?.tags ?? []), ...(result.properties?.tags ?? [])];
      const { cwe, owasp } = extractClassifications(tags);
      const message: string = result.message?.text ?? rule.fullDescription?.text ?? ruleId;
      const title: string =
        tool === 'semgrep' ? humanize(ruleId) : (rule.shortDescription?.text ?? rule.name ?? humanize(ruleId));

      const stableHint =
        firstValue(result.partialFingerprints) ??
        firstValue(result.fingerprints) ??
        (tool !== 'gitleaks' ? location?.region?.snippet?.text?.trim() : undefined);
      let fingerprintHint = stableHint;
      if (!fingerprintHint) {
        const key = `${ruleId}:${file ?? ''}:${line ?? ''}:${message}`;
        const ordinal = fallbackOrdinal.get(key) ?? 0;
        fallbackOrdinal.set(key, ordinal + 1);
        fingerprintHint = `${line}:${message}:${ordinal}`;
      }

      findings.push(
        finalizeFinding({
          tool,
          ruleId,
          title: title.slice(0, 300),
          message,
          severity: sarifSeverity(tool, result, rule, tags),
          type: sarifType(tool, ruleId, tags, cwe.length > 0),
          file,
          line,
          endLine,
          cwe,
          owasp,
          helpUrl: rule.helpUri,
          fingerprintHint,
        }),
      );
    }
  }
  return findings;
}
