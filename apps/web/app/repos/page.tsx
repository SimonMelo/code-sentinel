'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Input, List, Space, Typography } from 'antd';
import { PageLoading } from '@/components/PageLoading';
import { Pill } from '@/components/Pill';
import { SeverityCounts } from '@/components/SeverityBar';
import { api } from '@/lib/api';
import { STATUS_LABEL, timeAgo } from '@/lib/format';
import { gateColor, statusColor } from '@/lib/theme';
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

  if (loading) return <PageLoading />;

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      {error && <Alert type="error" message={error} showIcon closable onClose={() => setError(null)} />}

      <Card title="Repositórios monitorados">
        {monitored.length === 0 ? (
          <Typography.Text type="secondary">Nenhum ainda. Escolha abaixo quais repositórios quer analisar.</Typography.Text>
        ) : (
          <List
            itemLayout="horizontal"
            dataSource={monitored}
            renderItem={(r) => {
              const s = r.lastScan;
              return (
                <List.Item
                  actions={[
                    <Button
                      key="scan"
                      size="small"
                      loading={busy === `scan-${r.id}`}
                      onClick={() => act(`scan-${r.id}`, () => api(`/repos/${r.id}/scans`, { method: 'POST' }))}
                    >
                      {busy === `scan-${r.id}` ? 'Enfileirando…' : 'Escanear agora'}
                    </Button>,
                    <Link key="open" href={`/repos/${r.id}`} className="nav-link">
                      Achados
                    </Link>,
                    <Button
                      key="off"
                      size="small"
                      danger
                      type="text"
                      loading={busy === `off-${r.id}`}
                      onClick={() => {
                        if (confirm(`Parar de monitorar ${r.fullName}? O histórico é mantido.`))
                          act(`off-${r.id}`, () => api(`/repos/${r.id}`, { method: 'DELETE' }));
                      }}
                    >
                      Parar
                    </Button>,
                  ]}
                >
                  <List.Item.Meta
                    title={
                      <Space>
                        <Link href={`/repos/${r.id}`} className="nav-link" style={{ fontSize: 15 }}>
                          {r.fullName}
                        </Link>
                        {r.private && <Pill color="#8d90b8">privado</Pill>}
                        {s && <Pill color={statusColor[s.status]}>{STATUS_LABEL[s.status]}</Pill>}
                        {s?.conclusion && (
                          <Pill color={gateColor[s.conclusion]}>
                            {s.conclusion === 'success' ? 'Gate: passou' : s.conclusion === 'failure' ? 'Gate: reprovado' : 'Gate: neutro'}
                          </Pill>
                        )}
                      </Space>
                    }
                    description={
                      <Space size={12}>
                        {s && <Typography.Text type="secondary">{timeAgo(s.createdAt)}</Typography.Text>}
                        {s?.summary && <SeverityCounts counts={s.summary.bySeverity} />}
                      </Space>
                    }
                  />
                </List.Item>
              );
            }}
          />
        )}
      </Card>

      <Card
        title="Adicionar repositórios"
        extra={
          installUrl && (
            <a className="ext-link" href={installUrl} target="_blank" rel="noreferrer">
              Instalar / escolher repos no GitHub ↗
            </a>
          )
        }
      >
        <Typography.Paragraph type="secondary">
          Aparecem aqui os repositórios onde o GitHub App foi instalado. Não achou algum? Use o link acima para liberar o acesso.
        </Typography.Paragraph>
        <Input placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ marginBottom: 12 }} />
        <List
          dataSource={candidates}
          locale={{ emptyText: 'Nada para adicionar.' }}
          renderItem={(r) => (
            <List.Item
              actions={[
                <Button
                  key="add"
                  type="primary"
                  size="small"
                  loading={busy === `add-${r.githubId}`}
                  onClick={() =>
                    act(`add-${r.githubId}`, () =>
                      api('/repos', { method: 'POST', body: JSON.stringify({ githubId: r.githubId, installationId: r.installationId }) }),
                    )
                  }
                >
                  {busy === `add-${r.githubId}` ? 'Ativando…' : 'Monitorar'}
                </Button>,
              ]}
            >
              <List.Item.Meta
                title={r.fullName}
                description={`${r.language ?? 'sem linguagem'} · ${r.defaultBranch}${r.private ? ' · privado' : ''}`}
              />
            </List.Item>
          )}
        />
      </Card>
    </Space>
  );
}
