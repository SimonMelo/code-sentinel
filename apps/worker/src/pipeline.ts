import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  envBool,
  getInstallationToken,
  meetsSeverity,
  NormalizedFinding,
  parseSeverity,
  Prisma,
  prisma,
  ScanSummary,
} from '@cs/core';
import { cloneAtSha } from './git';
import { completeCheckRun, createCheckRun, publishReview, RepoClient, ScanFinding, summaryMarkdown, syncIssues } from './publish';
import { gitleaks, Scanner, semgrep, sonarqube, trivy } from './scanners';

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function processScan(scanId: string): Promise<void> {
  const scan = await prisma.scan.findUnique({ where: { id: scanId }, include: { repository: true } });
  if (!scan) return;
  const { repository: repo } = scan;
  const isPr = scan.prNumber != null;

  await prisma.scan.update({ where: { id: scanId }, data: { status: 'running', startedAt: new Date(), error: null } });

  const token = await getInstallationToken(repo.installationId);
  const gh = new RepoClient(token, repo.fullName);
  const publishErrors: string[] = [];

  let checkRunId: number | undefined;
  try {
    checkRunId = await createCheckRun(gh, scan.sha);
  } catch (e) {
    publishErrors.push(`check run: ${errorMessage(e)}`);
  }

  const work = await mkdtemp(join(process.env.WORK_DIR || tmpdir(), 'cs-'));
  const src = join(work, 'src');
  const out = join(work, 'out');

  try {
    await mkdir(src);
    await mkdir(out);
    await cloneAtSha(repo.fullName, scan.sha, token, src);

    // SonarQube Community analisa só uma branch: por padrão não roda em PR para não sobrescrever a análise da principal
    const scanners: Scanner[] = [semgrep, trivy, gitleaks];
    if (!isPr || envBool('SONAR_ON_PULL_REQUESTS', false)) scanners.push(sonarqube);

    const ctx = { src, out, fullName: repo.fullName };
    const results = await Promise.allSettled(scanners.map((s) => s.run(ctx)));

    const tools: ScanSummary['tools'] = {};
    const byFingerprint = new Map<string, NormalizedFinding>();
    let qualityGate: string | undefined;
    results.forEach((r, i) => {
      const { tool } = scanners[i];
      if (r.status === 'rejected') {
        tools[tool] = { status: 'error', count: 0, detail: errorMessage(r.reason) };
        return;
      }
      if (r.value.skipped) {
        tools[tool] = { status: 'skipped', count: 0, detail: r.value.skipped };
        return;
      }
      tools[tool] = { status: 'ok', count: r.value.findings.length };
      if (r.value.qualityGate) qualityGate = r.value.qualityGate;
      for (const f of r.value.findings) byFingerprint.set(f.fingerprint, f);
    });
    if (isPr && !scanners.includes(sonarqube)) {
      tools.sonarqube = { status: 'skipped', count: 0, detail: 'PR (SONAR_ON_PULL_REQUESTS=false)' };
    }

    // "Novo" = não estava no último scan concluído da branch principal
    const baseline = await prisma.scan.findFirst({
      where: { repositoryId: repo.id, prNumber: null, status: 'completed', id: { not: scan.id } },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    const known = new Set(
      baseline
        ? (await prisma.finding.findMany({ where: { scanId: baseline.id }, select: { fingerprint: true } })).map((f) => f.fingerprint)
        : [],
    );
    const findings: ScanFinding[] = [...byFingerprint.values()].map((f) => ({ ...f, isNew: !known.has(f.fingerprint) }));

    for (let i = 0; i < findings.length; i += 1000) {
      await prisma.finding.createMany({
        data: findings.slice(i, i + 1000).map((f) => ({
          scanId: scan.id,
          repositoryId: repo.id,
          fingerprint: f.fingerprint,
          tool: f.tool,
          ruleId: f.ruleId,
          title: f.title,
          message: f.message,
          severity: f.severity,
          type: f.type,
          file: f.file,
          line: f.line,
          endLine: f.endLine,
          cwe: f.cwe,
          owasp: f.owasp,
          tags: f.tags,
          helpUrl: f.helpUrl,
          isNew: f.isNew,
        })),
      });
    }

    // Falsos positivos marcados na triagem não bloqueiam nem geram comentário/issue
    const ignored = new Set(
      (
        await prisma.findingTriage.findMany({
          where: { repositoryId: repo.id, status: 'false_positive' },
          select: { fingerprint: true },
        })
      ).map((t) => t.fingerprint),
    );
    const active = findings.filter((f) => !ignored.has(f.fingerprint));

    const failOn = parseSeverity(process.env.GATE_FAIL_ON, 'high');
    const blocking = active.filter((f) => f.isNew && meetsSeverity(f.severity, failOn));
    const conclusion = blocking.length > 0 || qualityGate === 'ERROR' ? 'failure' : 'success';

    const count = (key: 'severity' | 'type') =>
      active.reduce<Record<string, number>>((acc, f) => ((acc[f[key]] = (acc[f[key]] ?? 0) + 1), acc), {});

    const summary: ScanSummary = {
      total: active.length,
      newCount: active.filter((f) => f.isNew).length,
      blockingCount: blocking.length,
      bySeverity: count('severity'),
      byType: count('type'),
      tools,
      qualityGate,
      conclusion,
      publish: { errors: publishErrors },
    };

    // Publicação no GitHub: falhas aqui não derrubam o scan
    if (checkRunId) {
      try {
        const title =
          conclusion === 'failure'
            ? `${blocking.length} achado(s) novo(s) com severidade ≥ ${failOn}${qualityGate === 'ERROR' ? ' · quality gate reprovado' : ''}`
            : `${active.length} achado(s), nenhum bloqueante`;
        await completeCheckRun(gh, checkRunId, conclusion, title, summaryMarkdown(repo, summary), active);
      } catch (e) {
        publishErrors.push(`check run: ${errorMessage(e)}`);
      }
    }
    if (isPr) {
      try {
        summary.publish.reviewComments = await publishReview(gh, repo, scan, active, ignored);
      } catch (e) {
        publishErrors.push(`review: ${errorMessage(e)}`);
      }
    } else {
      try {
        const allToolsOk = Object.values(tools).every((t) => t.status !== 'error');
        const { created, closed } = await syncIssues(gh, repo, scan, active, ignored, allToolsOk);
        summary.publish.issuesCreated = created;
        summary.publish.issuesClosed = closed;
      } catch (e) {
        publishErrors.push(`issues: ${errorMessage(e)}`);
      }
    }

    await prisma.scan.update({
      where: { id: scan.id },
      data: {
        status: 'completed',
        finishedAt: new Date(),
        checkRunId: checkRunId != null ? BigInt(checkRunId) : null,
        qualityGate,
        conclusion,
        summary: summary as unknown as Prisma.InputJsonValue,
      },
    });
  } catch (e) {
    const message = errorMessage(e);
    await prisma.scan.update({
      where: { id: scan.id },
      data: {
        status: 'failed',
        finishedAt: new Date(),
        checkRunId: checkRunId != null ? BigInt(checkRunId) : null,
        conclusion: 'neutral',
        error: message,
      },
    });
    if (checkRunId) {
      await completeCheckRun(gh, checkRunId, 'neutral', 'A varredura falhou', `\`\`\`\n${message}\n\`\`\``).catch(() => undefined);
    }
    throw e;
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}
