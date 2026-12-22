'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Col, Row, Typography } from 'antd';
import { BrandMark } from '@/components/BrandMark';

const { Title, Paragraph } = Typography;

const FEATURES = [
  { title: 'SAST', desc: 'injeção, XSS, crypto fraca, OWASP Top 10' },
  { title: 'Dependências', desc: 'CVEs em pacotes npm, NuGet, pip, Maven…' },
  { title: 'Segredos', desc: 'tokens e chaves commitados' },
  { title: 'Qualidade', desc: 'bugs, code smells e quality gate do SonarQube' },
];

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' }).then((r) => {
      if (r.ok) router.replace('/repos');
    });
  }, [router]);

  return (
    <section className="hero">
      <div className="hero-brand">
        <BrandMark size={36} />
        <span>Code Sentinel</span>
      </div>
      <Title level={1}>Segurança e qualidade de código, direto no seu fluxo do GitHub</Title>
      <Paragraph type="secondary">
        Conecte seus repositórios e o Code Sentinel roda Semgrep, Trivy, Gitleaks e SonarQube a cada push e pull request.
        Os achados viram comentários de code review, check runs e issues com tags.
      </Paragraph>
      <Row gutter={[14, 14]} className="feature-grid">
        {FEATURES.map((f) => (
          <Col xs={24} sm={12} key={f.title}>
            <Card size="small">
              <strong>{f.title}</strong>
              <div className="feature-desc">{f.desc}</div>
            </Card>
          </Col>
        ))}
      </Row>
      <Button type="primary" size="large" href="/api/auth/github/login" className="hero-cta">
        Entrar com GitHub
      </Button>
    </section>
  );
}
