'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { SeverityCounts } from '@/components/SeverityBar';
import { api } from '@/lib/api';
import { STATUS_LABEL, timeAgo } from '@/lib/format';
import type { AvailableRepo, Repo } from '@/lib/types';

export default function ReposPage() {
  const [monitored, setMonitored] = useState<Repo[]>([]);
  const [available, setAvailable] = useState<AvailableRepo[]>([]);
  const [installUrl, setInstallUrl] = useState<string>('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMonitored = useCallback(async () => {
    setMonitored(await api<Repo[]>('/repos'));
  }, []);

  const loadAvailable = useCallback(async () => {
    const res = await api<{ installUrl: string; repositories: AvailableRepo[] }>('/repos/available');
    setAvailable(res.repositories);
    setInstallUrl(res.installUrl);
  }, []);

  useEffect(() => {
    Promise.all([loadMonitored(), loadAvailable()])
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [loadMonitored, loadAvailable]);

  // Atualiza enquanto houver varredura em andamento
  const anyRunning = monitored.some((r) => r.lastScan && ['queued', 'running'].includes(r.lastScan.status));
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(() => loadMonitored().catch(() => undefined), 5000);
    return () => clearInterval(t);
  }, [anyRunning, loadMonitored]);

  async function act(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await Promise.all([loadMonitored(), loadAvailable()]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const candidates = useMemo(
    () =>
      available
        .filter((r) => !r.monitoredId || !monitored.some((m) => m.id === r.monitoredId))
        .filter((r) => r.fullName.toLowerCase().includes(filter.toLowerCase())),
    [available, monitored, filter],
  );

  if (loading) return <p className="muted">Carregando…</p>;

  return (
    <>
      {error && <div className="alert">{error}</div>}

      <section className="card">
        <div className="card-head">
          <h2>Repositórios monitorados</h2>
        </div>
        {monitored.length === 0 ? (
          <p className="muted">Nenhum ainda. Escolha abaixo quais repositórios quer analisar.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Repositório</th>
                <th>Última varredura</th>
                <th>Crít · Alta · Méd · Baixa</th>
                <th>Gate</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {monitored.map((r) => {
                const s = r.lastScan;
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/repos/${r.id}`} className="repo-link">
                        {r.fullName}
                      </Link>
                      {r.private && <span className="pill">privado</span>}
                    </td>
                    <td>
                      {s ? (
                        <>
                          <span className={`status status-${s.status}`}>{STATUS_LABEL[s.status]}</span>{' '}
                          <span className="muted small">{timeAgo(s.createdAt)}</span>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>{s?.summary ? <SeverityCounts counts={s.summary.bySeverity} /> : <span className="muted">—</span>}</td>
                    <td>
                      {s?.conclusion ? (
                        <span className={`gate gate-${s.conclusion}`}>{s.conclusion === 'success' ? 'Passou' : s.conclusion === 'failure' ? 'Reprovado' : 'Neutro'}</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td className="actions">
                      <button
                        className="btn small"
                        disabled={busy !== null}
                        onClick={() => act(`scan-${r.id}`, () => api(`/repos/${r.id}/scans`, { method: 'POST' }))}
                      >
                        {busy === `scan-${r.id}` ? 'Enfileirando…' : 'Escanear agora'}
                      </button>
                      <Link href={`/repos/${r.id}`} className="btn small ghost">
                        Achados
                      </Link>
                      <button
                        className="btn small ghost danger"
                        disabled={busy !== null}
                        onClick={() => {
                          if (confirm(`Parar de monitorar ${r.fullName}? O histórico é mantido.`))
                            act(`off-${r.id}`, () => api(`/repos/${r.id}`, { method: 'DELETE' }));
                        }}
                      >
                        Parar
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Adicionar repositórios</h2>
          {installUrl && (
            <a className="btn small ghost" href={installUrl} target="_blank" rel="noreferrer">
              Instalar / escolher repos no GitHub ↗
            </a>
          )}
        </div>
        <p className="muted small">
          Aparecem aqui os repositórios onde o GitHub App foi instalado. Não achou algum? Use o botão acima para liberar o acesso.
        </p>
        <input className="input" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <ul className="repo-list">
          {candidates.map((r) => (
            <li key={r.githubId}>
              <div>
                <strong>{r.fullName}</strong>
                <span className="muted small">
                  {' '}
                  · {r.language ?? 'sem linguagem'} · {r.defaultBranch}
                  {r.private ? ' · privado' : ''}
                </span>
              </div>
              <button
                className="btn small primary"
                disabled={busy !== null}
                onClick={() =>
                  act(`add-${r.githubId}`, () =>
                    api('/repos', { method: 'POST', body: JSON.stringify({ githubId: r.githubId, installationId: r.installationId }) }),
                  )
                }
              >
                {busy === `add-${r.githubId}` ? 'Ativando…' : 'Monitorar'}
              </button>
            </li>
          ))}
          {candidates.length === 0 && <li className="muted">Nada para adicionar.</li>}
        </ul>
      </section>
    </>
  );
}
