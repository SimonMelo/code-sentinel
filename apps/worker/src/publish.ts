import {
  envBool,
  envInt,
  GitHubError,
  githubPaginate,
  githubRequest,
  issueLabels,
  labelColor,
  meetsSeverity,
  NormalizedFinding,
  parseSeverity,
  prisma,
  Repository,
  Scan,
  ScanSummary,
  Severity,
  severityRank,
} from '@cs/core';

const SEVERITY_EMOJI: Record<Severity, string> = { critical: '🟥', high: '🟧', medium: '🟨', low: '🟩', info: '⬜' };
const SEVERITY_PT: Record<Severity, string> = { critical: 'Crítica', high: 'Alta', medium: 'Média', low: 'Baixa', info: 'Info' };

export type ScanFinding = NormalizedFinding & { isNew: boolean };

export class RepoClient {
  constructor(
    private readonly token: string,
    readonly fullName: string,
  ) {}

  req<T = any>(method: string, path: string, body?: unknown) { // eslint-disable-line @typescript-eslint/no-explicit-any
    return githubRequest<T>(this.token, method, `/repos/${this.fullName}${path}`, body);
  }

  paginate<T>(path: string) {
    return githubPaginate<T>(this.token, `/repos/${this.fullName}${path}`);
  }
}

const tagsMd = (f: NormalizedFinding) => f.tags.map((t) => `\`${t}\``).join(' ');
const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const bySeverity = (a: NormalizedFinding, b: NormalizedFinding) => severityRank(b.severity) - severityRank(a.severity);
const dashboardUrl = (repo: Repository) => (process.env.WEB_URL ? `${process.env.WEB_URL}/repos/${repo.id}` : undefined);

/* ---------------------------------- Check run ---------------------------------- */

export async function createCheckRun(gh: RepoClient, sha: string): Promise<number> {
  const res = await gh.req<{ id: number }>('POST', '/check-runs', {
    name: 'Code Sentinel',
    head_sha: sha,
    status: 'in_progress',
    started_at: new Date().toISOString(),
    output: { title: 'Varredura em andamento', summary: 'Semgrep, Trivy, Gitleaks e SonarQube estão analisando este commit.' },
  });
  return res.id;
}

export function summaryMarkdown(repo: Repository, summary: ScanSummary): string {
  const sevRows = (['critical', 'high', 'medium', 'low', 'info'] as Severity[])
    .map((s) => `| ${SEVERITY_EMOJI[s]} ${SEVERITY_PT[s]} | ${summary.bySeverity[s] ?? 0} |`)
    .join('\n');
  const typeRows = Object.entries(summary.byType)
    .sort((a, b) => b[1] - a[1])
    .map(([t, n]) => `| \`type:${t}\` | ${n} |`)
    .join('\n');
  const toolRows = Object.entries(summary.tools)
    .map(([t, s]) => `| ${t} | ${s.status === 'ok' ? '✅' : s.status === 'skipped' ? '⏭️' : '❌'} ${s.status} | ${s.count} | ${s.detail ? truncate(s.detail, 120) : ''} |`)
    .join('\n');
  const link = dashboardUrl(repo);
  return [
    `**${summary.total}** achados · **${summary.newCount}** novos · **${summary.blockingCount}** bloqueantes` +
      (summary.qualityGate ? ` · Quality gate SonarQube: **${summary.qualityGate}**` : ''),
    '',
    '| Severidade | Qtd |\n|---|---|\n' + sevRows,
    '',
    typeRows ? '| Tipo | Qtd |\n|---|---|\n' + typeRows : '',
    '',
    '| Ferramenta | Status | Achados | Detalhe |\n|---|---|---|---|\n' + toolRows,
    link ? `\n[Abrir no dashboard](${link})` : '',
  ].join('\n');
}

export async function completeCheckRun(
  gh: RepoClient,
  checkRunId: number,
  conclusion: 'success' | 'failure' | 'neutral',
  title: string,
  summary: string,
  findings: ScanFinding[] = [],
) {
  const annotations = findings
    .filter((f) => f.file && f.line)
    .sort((a, b) => Number(b.isNew) - Number(a.isNew) || bySeverity(a, b))
    .slice(0, 50)
    .map((f) => ({
      path: f.file!,
      start_line: f.line!,
      end_line: Math.max(f.endLine ?? f.line!, f.line!),
      annotation_level: meetsSeverity(f.severity, 'high') ? 'failure' : f.severity === 'medium' ? 'warning' : 'notice',
      title: truncate(`[${f.tool}] ${f.title}`, 255),
      message: truncate(`${f.message}\n\n${f.tags.join(' ')}`, 64000),
    }));
  await gh.req('PATCH', `/check-runs/${checkRunId}`, {
    status: 'completed',
    conclusion,
    completed_at: new Date().toISOString(),
    output: { title, summary: truncate(summary, 65000), annotations },
  });
}

/* ------------------------------ Review no Pull Request ------------------------------ */

/** Linhas adicionadas (lado RIGHT) de cada arquivo do PR — só nelas o GitHub aceita comentário. */
function addedLines(patch?: string): Set<number> {
  const lines = new Set<number>();
  if (!patch) return lines;
  let current = 0;
  for (const l of patch.split('\n')) {
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(l);
    if (hunk) {
      current = Number(hunk[1]);
      continue;
    }
    if (l.startsWith('+')) lines.add(current++);
    else if (l.startsWith('-') || l.startsWith('\\')) continue;
    else current++;
  }
  return lines;
}

function reviewComment(f: NormalizedFinding): string {
  return [
    `${SEVERITY_EMOJI[f.severity]} **${f.title}** — severidade ${SEVERITY_PT[f.severity].toLowerCase()} (${f.tool})`,
    '',
    f.message,
    '',
    tagsMd(f),
    f.helpUrl ? `\n[Saiba mais](${f.helpUrl})` : '',
  ].join('\n');
}

export async function publishReview(
  gh: RepoClient,
  repo: Repository,
  scan: Scan,
  findings: ScanFinding[],
  ignored: Set<string>,
): Promise<number> {
  if (!scan.prNumber || !envBool('PR_REVIEW_COMMENTS', true)) return 0;
  const files = await gh.paginate<{ filename: string; patch?: string }>(`/pulls/${scan.prNumber}/files`);
  const changed = new Map(files.map((f) => [f.filename, addedLines(f.patch)]));
  const already = new Set(
    (await prisma.prComment.findMany({ where: { repositoryId: repo.id, prNumber: scan.prNumber } })).map((c) => c.fingerprint),
  );
  const min = parseSeverity(process.env.PR_REVIEW_MIN_SEVERITY, 'medium');

  const selected = findings
    .filter(
      (f) =>
        f.file &&
        f.line &&
        changed.get(f.file)?.has(f.line) &&
        meetsSeverity(f.severity, min) &&
        !already.has(f.fingerprint) &&
        !ignored.has(f.fingerprint),
    )
    .sort(bySeverity)
    .slice(0, 30);
  if (!selected.length) return 0;

  const link = dashboardUrl(repo);
  await gh.req('POST', `/pulls/${scan.prNumber}/reviews`, {
    commit_id: scan.sha,
    event: 'COMMENT',
    body:
      `🛡️ **Code Sentinel** encontrou ${selected.length} ponto(s) nas linhas alteradas deste PR.` +
      (link ? ` [Ver todos os achados](${link})` : ''),
    comments: selected.map((f) => ({ path: f.file, line: f.line, side: 'RIGHT', body: reviewComment(f) })),
  });
  await prisma.prComment.createMany({
    data: selected.map((f) => ({ repositoryId: repo.id, prNumber: scan.prNumber!, fingerprint: f.fingerprint })),
    skipDuplicates: true,
  });
  return selected.length;
}

/* ------------------------------ Issues com labels ------------------------------ */

async function ensureLabels(gh: RepoClient, names: string[], cache: Set<string>) {
  for (const name of names) {
    if (cache.has(name)) continue;
    try {
      await gh.req('GET', `/labels/${encodeURIComponent(name)}`);
    } catch (e) {
      if (!(e instanceof GitHubError) || e.status !== 404) throw e;
      try {
        await gh.req('POST', '/labels', { name, color: labelColor(name), description: 'Code Sentinel' });
      } catch (err) {
        if (!(err instanceof GitHubError) || err.status !== 422) throw err; // 422 = já existe
      }
    }
    cache.add(name);
  }
}

function issueBody(repo: Repository, scan: Scan, f: NormalizedFinding): string {
  const location = f.file
    ? `[\`${f.file}${f.line ? `:${f.line}` : ''}\`](https://github.com/${repo.fullName}/blob/${scan.sha}/${f.file}${f.line ? `#L${f.line}` : ''})`
    : '—';
  return [
    `### ${SEVERITY_EMOJI[f.severity]} ${f.title}`,
    '',
    f.message,
    '',
    '| Campo | Valor |',
    '|---|---|',
    `| Local | ${location} |`,
    `| Severidade | ${SEVERITY_PT[f.severity]} |`,
    `| Tipo | ${f.type} |`,
    `| Ferramenta | ${f.tool} (\`${f.ruleId}\`) |`,
    f.cwe.length ? `| CWE | ${f.cwe.join(', ')} |` : '',
    f.owasp.length ? `| OWASP | ${f.owasp.join(', ')} |` : '',
    `| Commit | ${scan.sha.slice(0, 7)} |`,
    '',
    `**Tags:** ${tagsMd(f)}`,
    f.helpUrl ? `\n[Documentação da regra](${f.helpUrl})` : '',
    '',
    '_Issue criada automaticamente pelo Code Sentinel. Ela é fechada sozinha quando o problema deixar de ser detectado na branch principal._',
    `<!-- code-sentinel:fingerprint=${f.fingerprint} -->`,
  ]
    .filter((l) => l !== '')
    .join('\n');
}

/**
 * Na branch principal: abre issues para achados graves sem issue,
 * e fecha as issues cujos achados não aparecem mais (só se todos os scanners rodaram com sucesso).
 */
export async function syncIssues(
  gh: RepoClient,
  repo: Repository,
  scan: Scan,
  findings: ScanFinding[],
  ignored: Set<string>,
  allToolsOk: boolean,
): Promise<{ created: number; closed: number }> {
  if (scan.prNumber || !envBool('CREATE_ISSUES', true)) return { created: 0, closed: 0 };

  const min = parseSeverity(process.env.ISSUE_MIN_SEVERITY, 'high');
  const max = envInt('MAX_ISSUES_PER_SCAN', 20);
  const triage = await prisma.findingTriage.findMany({ where: { repositoryId: repo.id } });
  const triageByFp = new Map(triage.map((t) => [t.fingerprint, t]));
  const labelCache = new Set<string>();

  let created = 0;
  const candidates = findings
    .filter((f) => meetsSeverity(f.severity, min) && !ignored.has(f.fingerprint) && !triageByFp.get(f.fingerprint)?.issueNumber)
    .sort(bySeverity)
    .slice(0, max);

  for (const f of candidates) {
    const labels = issueLabels(f);
    await ensureLabels(gh, labels, labelCache);
    const issue = await gh.req<{ number: number }>('POST', '/issues', {
      title: truncate(`[${SEVERITY_PT[f.severity]}] ${f.title}${f.file ? ` — ${f.file}` : ''}`, 250),
      body: issueBody(repo, scan, f),
      labels,
    });
    await prisma.findingTriage.upsert({
      where: { repositoryId_fingerprint: { repositoryId: repo.id, fingerprint: f.fingerprint } },
      create: { repositoryId: repo.id, fingerprint: f.fingerprint, issueNumber: issue.number },
      update: { issueNumber: issue.number },
    });
    created++;
  }

  let closed = 0;
  if (allToolsOk) {
    const present = new Set(findings.map((f) => f.fingerprint));
    const stale = triage.filter((t) => t.issueNumber && (t.status === 'open' || t.status === 'triaged') && !present.has(t.fingerprint));
    for (const t of stale.slice(0, 20)) {
      await gh.req('POST', `/issues/${t.issueNumber}/comments`, {
        body: `✅ Não detectado mais na varredura do commit ${scan.sha.slice(0, 7)}. Fechando automaticamente.`,
      });
      await gh.req('PATCH', `/issues/${t.issueNumber}`, { state: 'closed', state_reason: 'completed' });
      await prisma.findingTriage.update({ where: { id: t.id }, data: { status: 'fixed' } });
      closed++;
    }
  }
  return { created, closed };
}
