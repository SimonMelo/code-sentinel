'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { SeverityBadge, SeverityCounts } from '@/components/SeverityBar';
import { api } from '@/lib/api';
import { STATUS_LABEL, TAG_GROUPS, timeAgo, TRIAGE_LABEL } from '@/lib/format';
import type { Finding, Repo, Scan, TriageStatus } from '@/lib/types';

export default function RepoPage() {
  const { id } = useParams<{ id: string }>();
  const [repo, setRepo] = useState<Repo | null>(null);
  const [scans, setScans] = useState<Scan[]>([]);
  const [scanId, setScanId] = useState<string | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [onlyNew, setOnlyNew] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRepo = useCallback(async () => {
    const res = await api<{ repository: Repo; scans: Scan[] }>(`/repos/${id}`);
    setRepo(res.repository);
    setScans(res.scans);
    setScanId((current) => current ?? (res.scans.find((s) => s.status === 'completed') ?? res.scans[0])?.id ?? null);
  }, [id]);

  useEffect(() => {
    loadRepo().catch((e: Error) => setError(e.message));
  }, [loadRepo]);

  const anyRunning = scans.some((s) => s.status === 'queued' || s.status === 'running');
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(() => loadRepo().catch(() => undefined), 5000);
    return () => clearInterval(t);
  }, [anyRunning, loadRepo]);

  const scan = scans.find((s) => s.id === scanId) ?? null;

  useEffect(() => {
    if (!scanId || scan?.status !== 'completed') {
      setFindings([]);
      return;
    }
    api<{ findings: Finding[] }>(`/scans/${scanId}/findings`)
      .then((r) => setFindings(r.findings))
      .catch((e: Error) => setError(e.message));
  }, [scanId, scan?.status]);

  const visible = useMemo(() => {
    const q = query.toLowerCase();
    return findings.filter(
      (f) =>
        (showClosed || (f.triageStatus !== 'false_positive' && f.triageStatus !== 'fixed')) &&
        (!onlyNew || f.isNew) &&
        selected.every((t) => f.tags.includes(t)) &&
        (!q || `${f.title} ${f.message} ${f.file ?? ''} ${f.ruleId}`.toLowerCase().includes(q)),
    );
  }, [findings, selected, query, onlyNew, showClosed]);

  // Contagem de tags dentro do que está filtrado (drill-down)
  const facets = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of visible) for (const t of f.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const t of selected) if (!counts.has(t)) counts.set(t, 0);
    return TAG_GROUPS.map((g) => ({
      ...g,
      tags: [...counts.entries()].filter(([t]) => t.startsWith(`${g.prefix}:`)).sort((a, b) => b[1] - a[1]),
    })).filter((g) => g.tags.length > 0);
  }, [visible, selected]);

  const toggleTag = (tag: string) =>
    setSelected((cur) => (cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag]));

  async function triage(f: Finding, status: TriageStatus) {
    try {
      await api(`/repos/${id}/findings/${f.fingerprint}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setFindings((cur) => cur.map((x) => (x.fingerprint === f.fingerprint ? { ...x, triageStatus: status } : x)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function scanNow() {
    try {
      const s = await api<Scan>(`/repos/${id}/scans`, { method: 'POST' });
      setScanId(s.id);
      await loadRepo();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!repo) return <p className="muted">{error ?? 'Carregando…'}</p>;

  const summary = scan?.summary;

  return (
    <>
      <div className="page-head">
        <div>
          <Link href="/repos" className="muted small">
            ← Repositórios
          </Link>
          <h1>{repo.fullName}</h1>
        </div>
        <button className="btn primary" onClick={scanNow} disabled={anyRunning}>
          {anyRunning ? 'Varredura em andamento…' : 'Escanear agora'}
        </button>
      </div>

      {error && <div className="alert">{error}</div>}

      <div className="layout">
        <aside className="card scans">
          <h3>Varreduras</h3>
          <ul>
            {scans.map((s) => (
              <li key={s.id} className={s.id === scanId ? 'active' : ''} onClick={() => setScanId(s.id)}>
                <div>
                  <span className={`status status-${s.status}`}>{STATUS_LABEL[s.status]}</span>
                  <span className="muted small"> {timeAgo(s.createdAt)}</span>
                </div>
                <div className="small">
                  {s.prNumber ? `PR #${s.prNumber}` : s.ref} · <code>{s.sha.slice(0, 7)}</code>
                </div>
                {s.summary && <SeverityCounts counts={s.summary.bySeverity} />}
              </li>
            ))}
          </ul>
        </aside>

        <section className="content">
          {scan?.status === 'failed' && (
            <div className="alert">
              <strong>A varredura falhou:</strong> <code>{scan.error}</code>
            </div>
          )}
          {scan && scan.status !== 'completed' && scan.status !== 'failed' && (
            <div className="card muted">Analisando o commit {scan.sha.slice(0, 7)}… isso pode levar alguns minutos.</div>
          )}

          {summary && (
            <div className="card summary">
              <div className="stat">
                <span className="stat-n">{summary.total}</span>
                <span className="muted small">achados</span>
              </div>
              <div className="stat">
                <span className="stat-n">{summary.newCount}</span>
                <span className="muted small">novos</span>
              </div>
              <div className="stat">
                <span className={`stat-n ${summary.blockingCount ? 'danger-text' : ''}`}>{summary.blockingCount}</span>
                <span className="muted small">bloqueantes</span>
              </div>
              <div className="stat">
                <span className={`gate gate-${summary.conclusion}`}>
                  {summary.conclusion === 'success' ? 'Gate: passou' : summary.conclusion === 'failure' ? 'Gate: reprovado' : 'Gate: neutro'}
                </span>
                {summary.qualityGate && <span className="muted small">SonarQube: {summary.qualityGate}</span>}
              </div>
              <div className="tools">
                {Object.entries(summary.tools).map(([tool, t]) => (
                  <span key={tool} className={`tool tool-${t.status}`} title={t.detail ?? ''}>
                    {tool}: {t.status === 'ok' ? t.count : t.status === 'skipped' ? 'pulado' : 'erro'}
                  </span>
                ))}
              </div>
              {summary.publish.errors.length > 0 && (
                <div className="small danger-text">Falhas ao publicar no GitHub: {summary.publish.errors.join(' | ')}</div>
              )}
            </div>
          )}

          {scan?.status === 'completed' && (
            <>
              <div className="card filters">
                <div className="filter-row">
                  <input className="input" placeholder="Buscar por título, arquivo, regra…" value={query} onChange={(e) => setQuery(e.target.value)} />
                  <label className="check">
                    <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} /> só novos
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> mostrar falsos positivos e corrigidos
                  </label>
                  {selected.length > 0 && (
                    <button className="btn small ghost" onClick={() => setSelected([])}>
                      Limpar tags
                    </button>
                  )}
                </div>
                {facets.map((g) => (
                  <div key={g.prefix} className="facet">
                    <span className="facet-label">{g.label}</span>
                    {g.tags.map(([tag, n]) => (
                      <button key={tag} className={`chip ${selected.includes(tag) ? 'on' : ''} ${tag.startsWith('severity:') ? `sev-${tag.split(':')[1]}` : ''}`} onClick={() => toggleTag(tag)}>
                        {tag.slice(g.prefix.length + 1)} <span className="chip-n">{n}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="card-head">
                  <h3>
                    {visible.length} de {findings.length} achados
                  </h3>
                </div>
                <table className="table findings">
                  <tbody>
                    {visible.map((f) => (
                      <tr key={f.id} className={expanded === f.id ? 'open' : ''}>
                        <td className="sev-col">
                          <SeverityBadge severity={f.severity} />
                          {f.isNew && <span className="pill new">novo</span>}
                        </td>
                        <td>
                          <button className="link title" onClick={() => setExpanded(expanded === f.id ? null : f.id)}>
                            {f.title}
                          </button>
                          <div className="small muted">
                            {f.file ? (
                              <a href={`https://github.com/${repo.fullName}/blob/${scan.sha}/${f.file}${f.line ? `#L${f.line}` : ''}`} target="_blank" rel="noreferrer">
                                {f.file}
                                {f.line ? `:${f.line}` : ''}
                              </a>
                            ) : (
                              'sem arquivo'
                            )}{' '}
                            · {f.tool} · <code>{f.ruleId}</code>
                          </div>
                          {expanded === f.id && (
                            <div className="detail">
                              <p>{f.message}</p>
                              {f.helpUrl && (
                                <a href={f.helpUrl} target="_blank" rel="noreferrer">
                                  Documentação da regra ↗
                                </a>
                              )}
                            </div>
                          )}
                          <div className="tags">
                            {f.tags.map((t) => (
                              <button key={t} className={`tag ${selected.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)}>
                                {t}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="triage-col">
                          <select value={f.triageStatus} onChange={(e) => triage(f, e.target.value as TriageStatus)}>
                            {(Object.keys(TRIAGE_LABEL) as TriageStatus[]).map((s) => (
                              <option key={s} value={s}>
                                {TRIAGE_LABEL[s]}
                              </option>
                            ))}
                          </select>
                          {f.issueNumber && (
                            <a className="small" href={`https://github.com/${repo.fullName}/issues/${f.issueNumber}`} target="_blank" rel="noreferrer">
                              issue #{f.issueNumber}
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                    {visible.length === 0 && (
                      <tr>
                        <td className="muted">Nenhum achado com esses filtros. 🎉</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
