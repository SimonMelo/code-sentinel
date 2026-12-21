import { extractClassifications, finalizeFinding, FindingType, NormalizedFinding, Severity, severityRank } from './findings';

/* eslint-disable @typescript-eslint/no-explicit-any */

const LEGACY_SEVERITY: Record<string, Severity> = {
  BLOCKER: 'critical',
  CRITICAL: 'high',
  MAJOR: 'medium',
  MINOR: 'low',
  INFO: 'info',
};

const IMPACT_SEVERITY: Record<string, Severity> = {
  BLOCKER: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
  INFO: 'info',
};

function fileFromComponent(component: unknown, projectKey: string): string | undefined {
  return typeof component === 'string' && component.startsWith(`${projectKey}:`)
    ? component.slice(projectKey.length + 1)
    : undefined;
}

function ruleUrl(publicUrl: string, rule: string): string {
  return `${publicUrl.replace(/\/$/, '')}/coding_rules?open=${encodeURIComponent(rule)}&rule_key=${encodeURIComponent(rule)}`;
}

/** Issue do SonarQube (/api/issues/search) → modelo único. Suporta o modelo antigo (type/severity) e o novo (impacts). */
export function mapSonarIssue(issue: any, projectKey: string, publicUrl: string): NormalizedFinding {
  const impacts: any[] = issue.impacts ?? [];
  let severity: Severity = LEGACY_SEVERITY[issue.severity] ?? 'medium';
  if (impacts.length) {
    severity = impacts
      .map((i) => IMPACT_SEVERITY[i.severity] ?? 'medium')
      .sort((a, b) => severityRank(b) - severityRank(a))[0];
  }

  let type: FindingType = 'code-smell';
  if (issue.type === 'VULNERABILITY' || impacts.some((i) => i.softwareQuality === 'SECURITY')) type = 'vulnerability';
  else if (issue.type === 'BUG' || impacts.some((i) => i.softwareQuality === 'RELIABILITY')) type = 'bug';

  const tags: string[] = issue.tags ?? [];
  const { cwe, owasp } = extractClassifications(tags);

  return finalizeFinding({
    tool: 'sonarqube',
    ruleId: issue.rule,
    title: String(issue.message ?? issue.rule).slice(0, 300),
    message: issue.message ?? issue.rule,
    severity,
    type,
    file: fileFromComponent(issue.component, projectKey),
    line: issue.line ?? issue.textRange?.startLine,
    endLine: issue.textRange?.endLine ?? issue.line,
    cwe,
    owasp,
    helpUrl: ruleUrl(publicUrl, issue.rule),
    fingerprintHint: issue.hash ?? issue.key,
  });
}

/** Security hotspot do SonarQube (/api/hotspots/search) → modelo único. */
export function mapSonarHotspot(hotspot: any, projectKey: string, publicUrl: string): NormalizedFinding {
  const probability: Record<string, Severity> = { HIGH: 'high', MEDIUM: 'medium', LOW: 'low' };
  const ruleId = hotspot.ruleKey ?? hotspot.rule?.key ?? 'hotspot';
  return finalizeFinding({
    tool: 'sonarqube',
    ruleId,
    title: `Security hotspot: ${hotspot.securityCategory ?? ruleId}`,
    message: hotspot.message ?? ruleId,
    severity: probability[hotspot.vulnerabilityProbability] ?? 'medium',
    type: 'security-hotspot',
    file: fileFromComponent(hotspot.component, projectKey),
    line: hotspot.line ?? hotspot.textRange?.startLine,
    endLine: hotspot.textRange?.endLine ?? hotspot.line,
    cwe: [],
    owasp: [],
    helpUrl: `${publicUrl.replace(/\/$/, '')}/security_hotspots?id=${encodeURIComponent(projectKey)}&hotspots=${encodeURIComponent(hotspot.key)}`,
    fingerprintHint: hotspot.key,
  });
}
