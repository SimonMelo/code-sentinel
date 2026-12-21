'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' }).then((r) => {
      if (r.ok) router.replace('/repos');
    });
  }, [router]);

  return (
    <section className="hero">
      <h1>Segurança e qualidade de código, direto no seu fluxo do GitHub</h1>
      <p className="muted">
        Conecte seus repositórios e o Code Sentinel roda Semgrep, Trivy, Gitleaks e SonarQube a cada push e pull request.
        Os achados viram comentários de code review, check runs e issues com tags.
      </p>
      <ul className="features">
        <li><strong>SAST</strong> injeção, XSS, crypto fraca, OWASP Top 10</li>
        <li><strong>Dependências</strong> CVEs em pacotes npm, NuGet, pip, Maven…</li>
        <li><strong>Segredos</strong> tokens e chaves commitados</li>
        <li><strong>Qualidade</strong> bugs, code smells e quality gate do SonarQube</li>
      </ul>
      {/* Navegação completa (não fetch): o GitHub precisa receber o redirect */}
      <a className="btn primary large" href="/api/auth/github/login">
        Entrar com GitHub
      </a>
    </section>
  );
}
