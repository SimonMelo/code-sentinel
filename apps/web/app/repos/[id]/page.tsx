'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Tooltip,
  Typography,
} from 'antd';
import { PageLoading } from '@/components/PageLoading';
import { Pill } from '@/components/Pill';
import { SeverityBadge, SeverityCounts } from '@/components/SeverityBar';
import { api } from '@/lib/api';
import { STATUS_LABEL, TAG_GROUPS, timeAgo, TRIAGE_LABEL } from '@/lib/format';
import { gateColor, palette, statusColor, toolColor } from '@/lib/theme';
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

  if (!repo) return error ? <Alert type="error" message={error} showIcon /> : <PageLoading />;

  const summary = scan?.summary;

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div className="page-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <Link href="/repos" className="nav-link">
            ← Repositórios
          </Link>
          <Typography.Title level={2} style={{ margin: 0 }}>
            {repo.fullName}
          </Typography.Title>
        </div>
        <Button type="primary" onClick={scanNow} disabled={anyRunning}>
          {anyRunning ? 'Varredura em andamento…' : 'Escanear agora'}
        </Button>
      </div>

      {error && <Alert type="error" message={error} showIcon closable onClose={() => setError(null)} />}

      <Row gutter={20}>
        <Col xs={24} md={7} lg={6}>
          <Card title="Varreduras" styles={{ body: { padding: 8 } }}>
            <Space direction="vertical" size={4} style={{ width: '100%' }}>
              {scans.map((s) => (
                <div key={s.id} className={`scan-item ${s.id === scanId ? 'active' : ''}`} onClick={() => setScanId(s.id)}>
                  <Space size={6}>
                    <Pill color={statusColor[s.status]}>{STATUS_LABEL[s.status]}</Pill>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {timeAgo(s.createdAt)}
                    </Typography.Text>
                  </Space>
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    {s.prNumber ? `PR #${s.prNumber}` : s.ref} · <code>{s.sha.slice(0, 7)}</code>
                  </div>
                  {s.summary && (
                    <div style={{ marginTop: 6 }}>
                      <SeverityCounts counts={s.summary.bySeverity} />
                    </div>
                  )}
                </div>
              ))}
            </Space>
          </Card>
        </Col>

        <Col xs={24} md={17} lg={18}>
          <Space direction="vertical" size={20} style={{ width: '100%' }}>
            {scan?.status === 'failed' && (
              <Alert type="error" showIcon message="A varredura falhou" description={<code>{scan.error}</code>} />
            )}
            {scan && scan.status !== 'completed' && scan.status !== 'failed' && (
              <Alert type="info" showIcon message={`Analisando o commit ${scan.sha.slice(0, 7)}… isso pode levar alguns minutos.`} />
            )}

            {summary && (
              <Card>
                <Row gutter={24} align="middle">
                  <Col>
                    <Statistic title="achados" value={summary.total} />
                  </Col>
                  <Col>
                    <Statistic title="novos" value={summary.newCount} />
                  </Col>
                  <Col>
                    <Statistic
                      title="bloqueantes"
                      value={summary.blockingCount}
                      valueStyle={summary.blockingCount ? { color: 'var(--critical)' } : undefined}
                    />
                  </Col>
                  <Col flex="auto">
                    <Space direction="vertical" size={4}>
                      <Pill color={gateColor[summary.conclusion]}>
                        {summary.conclusion === 'success' ? 'Gate: passou' : summary.conclusion === 'failure' ? 'Gate: reprovado' : 'Gate: neutro'}
                      </Pill>
                      {summary.qualityGate && <Typography.Text type="secondary" style={{ fontSize: 12 }}>SonarQube: {summary.qualityGate}</Typography.Text>}
                    </Space>
                  </Col>
                  <Col>
                    <Space size={6} wrap>
                      {Object.entries(summary.tools).map(([tool, t]) => {
                        const pill = (
                          <Pill color={toolColor[t.status]}>
                            {tool}: {t.status === 'ok' ? t.count : t.status === 'skipped' ? 'pulado' : 'erro'}
                          </Pill>
                        );
                        return t.detail ? (
                          <Tooltip key={tool} title={t.detail}>
                            <span>{pill}</span>
                          </Tooltip>
                        ) : (
                          <span key={tool}>{pill}</span>
                        );
                      })}
                    </Space>
                  </Col>
                </Row>
                {summary.publish.errors.length > 0 && (
                  <Typography.Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 10 }}>
                    Falhas ao publicar no GitHub: {summary.publish.errors.join(' | ')}
                  </Typography.Text>
                )}
              </Card>
            )}

            {scan?.status === 'completed' && (
              <>
                <Card>
                  <Space wrap style={{ marginBottom: facets.length > 0 ? 10 : 0 }}>
                    <Input.Search
                      placeholder="Buscar por título, arquivo, regra…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      style={{ width: 280 }}
                      allowClear
                    />
                    <Checkbox checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)}>
                      só novos
                    </Checkbox>
                    <Checkbox checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)}>
                      mostrar falsos positivos e corrigidos
                    </Checkbox>
                    {selected.length > 0 && (
                      <Button size="small" type="link" onClick={() => setSelected([])}>
                        Limpar tags
                      </Button>
                    )}
                  </Space>
                  {facets.map((g) => (
                    <div key={g.prefix} className="facet">
                      <span className="facet-label">{g.label}</span>
                      {g.tags.map(([tag, n]) => (
                        <button key={tag} className={`chip ${selected.includes(tag) ? 'on' : ''}`} onClick={() => toggleTag(tag)}>
                          {tag.slice(g.prefix.length + 1)} <span className="chip-n">{n}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </Card>

                <Card title={`${visible.length} de ${findings.length} achados`} styles={{ body: { padding: '0 20px' } }}>
                  {visible.length === 0 ? (
                    <Typography.Text type="secondary">Nenhum achado com esses filtros. 🎉</Typography.Text>
                  ) : (
                    visible.map((f) => (
                      <div key={f.id} className="finding-row">
                        <Row gutter={12} wrap={false}>
                          <Col flex="110px">
                            <Space direction="vertical" size={4}>
                              <SeverityBadge severity={f.severity} />
                              {f.isNew && <Pill color={palette.accent}>novo</Pill>}
                            </Space>
                          </Col>
                          <Col flex="auto">
                            <Button type="link" style={{ padding: 0, height: 'auto', fontWeight: 600 }} onClick={() => setExpanded(expanded === f.id ? null : f.id)}>
                              {f.title}
                            </Button>
                            <div>
                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                {f.file ? (
                                  <a
                                    className="ext-link"
                                    href={`https://github.com/${repo.fullName}/blob/${scan.sha}/${f.file}${f.line ? `#L${f.line}` : ''}`}
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    {f.file}
                                    {f.line ? `:${f.line}` : ''}
                                  </a>
                                ) : (
                                  'sem arquivo'
                                )}{' '}
                                · {f.tool} · <code>{f.ruleId}</code>
                              </Typography.Text>
                            </div>
                            {expanded === f.id && (
                              <div style={{ margin: '8px 0' }}>
                                <Typography.Paragraph style={{ marginBottom: 8 }}>{f.message}</Typography.Paragraph>
                                {f.helpUrl && (
                                  <a className="ext-link" href={f.helpUrl} target="_blank" rel="noreferrer" style={{ display: 'block', marginBottom: 8 }}>
                                    Documentação da regra ↗
                                  </a>
                                )}
                                <div className="tags">
                                  {f.tags.map((t) => (
                                    <button key={t} className={`tag ${selected.includes(t) ? 'on' : ''}`} onClick={() => toggleTag(t)}>
                                      {t}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </Col>
                          <Col flex="180px">
                            <Space direction="vertical" size={4} align="end" style={{ width: '100%' }}>
                              <Select
                                size="small"
                                value={f.triageStatus}
                                style={{ width: 160 }}
                                onChange={(value) => triage(f, value as TriageStatus)}
                                options={(Object.keys(TRIAGE_LABEL) as TriageStatus[]).map((s) => ({ value: s, label: TRIAGE_LABEL[s] }))}
                              />
                              {f.issueNumber && (
                                <a
                                  className="ext-link"
                                  href={`https://github.com/${repo.fullName}/issues/${f.issueNumber}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ fontSize: 12 }}
                                >
                                  issue #{f.issueNumber}
                                </a>
                              )}
                            </Space>
                          </Col>
                        </Row>
                      </div>
                    ))
                  )}
                </Card>
              </>
            )}
          </Space>
        </Col>
      </Row>
    </Space>
  );
}
