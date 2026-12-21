import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env, mapSonarHotspot, mapSonarIssue, NormalizedFinding, parseSarif, Tool } from '@cs/core';
import { run, tail } from './exec';

export interface ScannerOutput {
  findings: NormalizedFinding[];
  qualityGate?: string;
  skipped?: string;
}

export interface ScanContext {
  /** Código clonado */
  src: string;
  /** Pasta para relatórios (fora do código, para não ser escaneada) */
  out: string;
  fullName: string;
}

export type Scanner = { tool: Tool; run: (ctx: ScanContext) => Promise<ScannerOutput> };

async function readSarif(tool: Tool, file: string): Promise<NormalizedFinding[]> {
  return parseSarif(tool, JSON.parse(await readFile(file, 'utf8')));
}

/** SAST: injeção, XSS, crypto fraca, OWASP Top 10... */
export const semgrep: Scanner = {
  tool: 'semgrep',
  async run({ src, out }) {
    const report = join(out, 'semgrep.sarif');
    const configs = (process.env.SEMGREP_CONFIGS ?? 'p/default,p/owasp-top-ten')
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const r = await run(
      'semgrep',
      ['scan', ...configs.flatMap((c) => ['--config', c]), '--sarif', '--output', report, '--metrics', 'off', '--quiet', '--timeout', '30', '.'],
      { cwd: src, timeoutMs: 20 * 60_000 },
    );
    if (r.code !== 0 && r.code !== 1) throw new Error(`semgrep saiu com código ${r.code}: ${tail(r.stderr)}`);
    return { findings: await readSarif('semgrep', report) };
  },
};

/** Dependências com CVE + misconfigurações (Dockerfile, Kubernetes, Terraform...). */
export const trivy: Scanner = {
  tool: 'trivy',
  async run({ src, out }) {
    const report = join(out, 'trivy.sarif');
    const r = await run(
      'trivy',
      ['fs', '--quiet', '--scanners', 'vuln,misconfig', '--format', 'sarif', '--output', report, '.'],
      { cwd: src, timeoutMs: 20 * 60_000 },
    );
    if (r.code !== 0) throw new Error(`trivy saiu com código ${r.code}: ${tail(r.stderr)}`);
    return { findings: await readSarif('trivy', report) };
  },
};

/** Segredos (tokens, chaves, senhas) commitados no código. */
export const gitleaks: Scanner = {
  tool: 'gitleaks',
  async run({ src, out }) {
    const report = join(out, 'gitleaks.sarif');
    const r = await run(
      'gitleaks',
      ['dir', '.', '--report-format', 'sarif', '--report-path', report, '--redact', '--exit-code', '0', '--no-banner'],
      { cwd: src, timeoutMs: 10 * 60_000 },
    );
    if (r.code !== 0) throw new Error(`gitleaks saiu com código ${r.code}: ${tail(r.stderr)}`);
    return { findings: await readSarif('gitleaks', report) };
  },
};

/* ---------------------------------- SonarQube ---------------------------------- */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* eslint-disable @typescript-eslint/no-explicit-any */
async function sonarGet(path: string): Promise<any> {
  const res = await fetch(`${env('SONAR_HOST_URL').replace(/\/$/, '')}${path}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${env('SONAR_TOKEN')}:`).toString('base64')}` },
  });
  if (!res.ok) throw new Error(`SonarQube ${path.split('?')[0]} → ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function sonarPaginate(path: string, key: string): Promise<any[]> {
  const all: any[] = [];
  for (let p = 1; p <= 20; p++) {
    const data = await sonarGet(`${path}&ps=500&p=${p}`);
    const items: any[] = data[key] ?? [];
    all.push(...items);
    const total = data.paging?.total ?? data.total ?? 0;
    if (items.length < 500 || all.length >= total) break;
  }
  return all;
}

/** Bugs, code smells, duplicação, vulnerabilidades e security hotspots + quality gate. */
export const sonarqube: Scanner = {
  tool: 'sonarqube',
  async run({ src, out, fullName }) {
    if (!process.env.SONAR_TOKEN) return { findings: [], skipped: 'SONAR_TOKEN não configurado' };

    const projectKey = fullName.replace('/', '_');
    const workDir = join(out, 'scannerwork');
    const emptyBinaries = join(out, 'empty-binaries');
    await mkdir(emptyBinaries, { recursive: true });

    const r = await run(
      'sonar-scanner',
      [
        `-Dsonar.projectKey=${projectKey}`,
        `-Dsonar.projectName=${fullName}`,
        '-Dsonar.sources=.',
        `-Dsonar.host.url=${env('SONAR_HOST_URL')}`,
        `-Dsonar.token=${env('SONAR_TOKEN')}`,
        `-Dsonar.working.directory=${workDir}`,
        '-Dsonar.scm.disabled=true',
        '-Dsonar.exclusions=**/node_modules/**,**/dist/**,**/build/**,**/bin/**,**/obj/**,**/*.min.js',
        // Projetos Java exigem esta propriedade; sem build, apontamos para uma pasta vazia
        `-Dsonar.java.binaries=${emptyBinaries}`,
      ],
      { cwd: src, timeoutMs: 30 * 60_000 },
    );
    if (r.code !== 0) throw new Error(`sonar-scanner saiu com código ${r.code}: ${tail(r.stdout + r.stderr)}`);

    const reportTask = await readFile(join(workDir, 'report-task.txt'), 'utf8');
    const ceTaskId = /ceTaskId=(\S+)/.exec(reportTask)?.[1];
    if (!ceTaskId) throw new Error('report-task.txt sem ceTaskId');

    // Espera o processamento do relatório no servidor
    const deadline = Date.now() + 15 * 60_000;
    for (;;) {
      const { task } = await sonarGet(`/api/ce/task?id=${encodeURIComponent(ceTaskId)}`);
      if (task.status === 'SUCCESS') break;
      if (task.status === 'FAILED' || task.status === 'CANCELED') throw new Error(`Processamento no SonarQube: ${task.status}`);
      if (Date.now() > deadline) throw new Error('Tempo esgotado aguardando o SonarQube');
      await sleep(3000);
    }

    const publicUrl = process.env.SONAR_PUBLIC_URL || env('SONAR_HOST_URL');
    const key = encodeURIComponent(projectKey);
    const [issues, hotspots, gate] = await Promise.all([
      sonarPaginate(`/api/issues/search?componentKeys=${key}&resolved=false`, 'issues'),
      sonarPaginate(`/api/hotspots/search?projectKey=${key}&status=TO_REVIEW`, 'hotspots').catch(() => []),
      sonarGet(`/api/qualitygates/project_status?projectKey=${key}`).catch(() => null),
    ]);

    return {
      findings: [
        ...issues.map((i) => mapSonarIssue(i, projectKey, publicUrl)),
        ...hotspots.map((h) => mapSonarHotspot(h, projectKey, publicUrl)),
      ],
      qualityGate: gate?.projectStatus?.status,
    };
  },
};
