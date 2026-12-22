const { PrismaClient } = require('@prisma/client');
require('dotenv').config({ path: require('node:path').join(__dirname, '..', '.env') });

const prisma = new PrismaClient();

const FINDINGS = [
  {
    tool: 'semgrep',
    ruleId: 'javascript.express.security.sql-injection',
    title: 'Possível injeção de SQL na consulta de pedidos',
    message: 'A entrada do usuário é concatenada diretamente na query SQL sem parametrização, permitindo injeção de SQL.',
    severity: 'critical',
    type: 'vulnerability',
    file: 'src/routes/orders.ts',
    line: 42,
    endLine: 44,
    cwe: ['CWE-89'],
    owasp: ['A03:2021'],
    tags: ['severity:critical', 'type:vulnerability', 'tool:semgrep', 'area:security', 'cwe:CWE-89', 'owasp:A03:2021', 'lang:typescript'],
    isNew: true,
    triage: null,
    issueNumber: 142,
  },
  {
    tool: 'semgrep',
    ruleId: 'javascript.jwt.security.hardcoded-secret',
    title: 'Segredo do JWT com valor padrão fixo no código',
    message: 'A assinatura do token usa um valor padrão hardcoded como fallback quando a variável de ambiente não está definida.',
    severity: 'high',
    type: 'vulnerability',
    file: 'src/auth/jwt.ts',
    line: 12,
    endLine: 12,
    cwe: ['CWE-798'],
    owasp: ['A07:2021'],
    tags: ['severity:high', 'type:vulnerability', 'tool:semgrep', 'area:security', 'cwe:CWE-798', 'owasp:A07:2021', 'lang:typescript'],
    isNew: true,
    triage: null,
    issueNumber: 143,
  },
  {
    tool: 'semgrep',
    ruleId: 'javascript.crypto.security.insecure-randomness',
    title: 'Geração de token de redefinição com fonte de aleatoriedade fraca',
    message: 'Math.random() não é seguro criptograficamente; use crypto.randomBytes para tokens sensíveis.',
    severity: 'medium',
    type: 'vulnerability',
    file: 'src/auth/reset-password.ts',
    line: 30,
    endLine: 30,
    cwe: ['CWE-330'],
    owasp: [],
    tags: ['severity:medium', 'type:vulnerability', 'tool:semgrep', 'area:security', 'cwe:CWE-330', 'lang:typescript'],
    isNew: false,
    triage: { status: 'triaged', note: 'Confirmado — entra na próxima sprint.' },
    issueNumber: null,
  },
  {
    tool: 'trivy',
    ruleId: 'CVE-2024-28849',
    title: 'axios: vazamento de header Proxy-Authorization em redirecionamento cross-host',
    message: 'Versão instalada de axios (1.6.2) é vulnerável a vazamento de credenciais em redirects entre hosts diferentes.',
    severity: 'critical',
    type: 'dependency',
    file: 'package-lock.json',
    line: null,
    endLine: null,
    cwe: ['CWE-200'],
    owasp: [],
    tags: ['severity:critical', 'type:dependency', 'tool:trivy', 'area:security', 'cwe:CWE-200', 'lang:javascript'],
    isNew: true,
    triage: null,
    issueNumber: 144,
  },
  {
    tool: 'trivy',
    ruleId: 'CVE-2023-39962',
    title: 'jsonwebtoken: validação insuficiente do algoritmo em versões antigas',
    message: 'Versão instalada permite confusão de algoritmo em cenários específicos de verificação.',
    severity: 'high',
    type: 'dependency',
    file: 'package-lock.json',
    line: null,
    endLine: null,
    cwe: ['CWE-347'],
    owasp: [],
    tags: ['severity:high', 'type:dependency', 'tool:trivy', 'area:security', 'cwe:CWE-347', 'lang:javascript'],
    isNew: false,
    triage: null,
    issueNumber: 145,
  },
  {
    tool: 'trivy',
    ruleId: 'DS002',
    title: 'Dockerfile executa o processo como usuário root',
    message: 'Nenhuma diretiva USER foi encontrada; o container roda com privilégios de root por padrão.',
    severity: 'medium',
    type: 'misconfiguration',
    file: 'Dockerfile',
    line: 1,
    endLine: 1,
    cwe: [],
    owasp: [],
    tags: ['severity:medium', 'type:misconfiguration', 'tool:trivy', 'area:security'],
    isNew: true,
    triage: null,
    issueNumber: null,
  },
  {
    tool: 'gitleaks',
    ruleId: 'aws-access-token',
    title: 'Chave de acesso AWS commitada no repositório',
    message: 'Segredo detectado e mascarado automaticamente. Revogue a credencial imediatamente.',
    severity: 'critical',
    type: 'secret',
    file: '.env.backup',
    line: 7,
    endLine: 7,
    cwe: [],
    owasp: [],
    tags: ['severity:critical', 'type:secret', 'tool:gitleaks', 'area:security'],
    isNew: true,
    triage: null,
    issueNumber: 146,
  },
  {
    tool: 'gitleaks',
    ruleId: 'stripe-access-token',
    title: 'Chave da Stripe commitada em arquivo de configuração',
    message: 'Segredo detectado e mascarado automaticamente.',
    severity: 'high',
    type: 'secret',
    file: 'config/payments.sample.json',
    line: 3,
    endLine: 3,
    cwe: [],
    owasp: [],
    tags: ['severity:high', 'type:secret', 'tool:gitleaks', 'area:security'],
    isNew: false,
    triage: { status: 'false_positive', note: 'Chave de teste (sk_test_), não é uma credencial real.' },
    issueNumber: null,
  },
  {
    tool: 'sonarqube',
    ruleId: 'typescript:S2259',
    title: 'Possível desreferência de ponteiro nulo',
    message: 'A variável pode ser null neste ponto; acessar propriedades sem checagem prévia pode lançar uma exceção.',
    severity: 'high',
    type: 'bug',
    file: 'src/services/payment.ts',
    line: 88,
    endLine: 88,
    cwe: [],
    owasp: [],
    tags: ['severity:high', 'type:bug', 'tool:sonarqube', 'area:quality', 'lang:typescript'],
    isNew: false,
    triage: null,
    issueNumber: 147,
  },
  {
    tool: 'sonarqube',
    ruleId: 'typescript:S3776',
    title: 'Complexidade cognitiva muito alta na função de checkout',
    message: 'A complexidade cognitiva da função é 32, acima do limite recomendado de 15. Considere extrair sub-funções.',
    severity: 'medium',
    type: 'code-smell',
    file: 'src/services/checkout.ts',
    line: 20,
    endLine: 95,
    cwe: [],
    owasp: [],
    tags: ['severity:medium', 'type:code-smell', 'tool:sonarqube', 'area:quality', 'lang:typescript'],
    isNew: false,
    triage: null,
    issueNumber: null,
  },
  {
    tool: 'sonarqube',
    ruleId: 'typescript:S4790',
    title: 'Uso de algoritmo de hash fraco (MD5)',
    message: 'MD5 é considerado criptograficamente quebrado; use SHA-256 ou superior para dados sensíveis.',
    severity: 'medium',
    type: 'security-hotspot',
    file: 'src/utils/hash.ts',
    line: 15,
    endLine: 15,
    cwe: ['CWE-327'],
    owasp: [],
    tags: ['severity:medium', 'type:security-hotspot', 'tool:sonarqube', 'area:security', 'cwe:CWE-327', 'lang:typescript'],
    isNew: true,
    triage: null,
    issueNumber: null,
  },
  {
    tool: 'sonarqube',
    ruleId: 'typescript:S4144',
    title: 'Bloco de código duplicado',
    message: 'Este bloco de código é idêntico a outro trecho em src/utils/format.ts.',
    severity: 'low',
    type: 'code-smell',
    file: 'src/utils/validators.ts',
    line: 50,
    endLine: 68,
    cwe: [],
    owasp: [],
    tags: ['severity:low', 'type:code-smell', 'tool:sonarqube', 'area:quality', 'lang:typescript'],
    isNew: false,
    triage: { status: 'fixed', note: null },
    issueNumber: null,
  },
];

function buildSummary(findings) {
  const active = findings.filter((f) => f.triage?.status !== 'false_positive');
  const bySeverity = {};
  const byType = {};
  for (const f of active) {
    bySeverity[f.severity] = (bySeverity[f.severity] ?? 0) + 1;
    byType[f.type] = (byType[f.type] ?? 0) + 1;
  }
  const blocking = active.filter((f) => f.isNew && ['critical', 'high'].includes(f.severity));
  return {
    total: active.length,
    newCount: active.filter((f) => f.isNew).length,
    blockingCount: blocking.length,
    bySeverity,
    byType,
    tools: {
      semgrep: { status: 'ok', count: findings.filter((f) => f.tool === 'semgrep').length },
      trivy: { status: 'ok', count: findings.filter((f) => f.tool === 'trivy').length },
      gitleaks: { status: 'ok', count: findings.filter((f) => f.tool === 'gitleaks').length },
      sonarqube: { status: 'ok', count: findings.filter((f) => f.tool === 'sonarqube').length },
    },
    qualityGate: 'ERROR',
    conclusion: blocking.length > 0 ? 'failure' : 'success',
    publish: { reviewComments: 0, issuesCreated: 5, issuesClosed: 1, errors: [] },
  };
}

async function main() {
  const user = await prisma.user.findFirst();
  if (!user) {
    console.error('Nenhum usuário encontrado. Faça login no dashboard pelo menos uma vez antes de rodar este script.');
    process.exit(1);
  }

  const repo = await prisma.repository.upsert({
    where: { githubId: 999000111 },
    create: {
      githubId: 999000111,
      fullName: `${user.login}/checkout-service`,
      installationId: 87654321,
      defaultBranch: 'main',
      private: false,
      enabled: true,
    },
    update: {},
  });

  await prisma.repositoryAccess.upsert({
    where: { userId_repositoryId: { userId: user.id, repositoryId: repo.id } },
    create: { userId: user.id, repositoryId: repo.id },
    update: {},
  });

  const now = Date.now();
  const scanOld = await prisma.scan.create({
    data: {
      repositoryId: repo.id,
      ref: 'main',
      sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
      trigger: 'push',
      status: 'completed',
      checkRunId: BigInt('157120003344'),
      qualityGate: 'OK',
      conclusion: 'success',
      summary: {
        total: 2,
        newCount: 0,
        blockingCount: 0,
        bySeverity: { low: 2 },
        byType: { 'code-smell': 2 },
        tools: {
          semgrep: { status: 'ok', count: 0 },
          trivy: { status: 'ok', count: 0 },
          gitleaks: { status: 'ok', count: 0 },
          sonarqube: { status: 'ok', count: 2 },
        },
        qualityGate: 'OK',
        conclusion: 'success',
        publish: { reviewComments: 0, issuesCreated: 0, issuesClosed: 0, errors: [] },
      },
      createdAt: new Date(now - 26 * 60 * 60 * 1000),
      startedAt: new Date(now - 26 * 60 * 60 * 1000),
      finishedAt: new Date(now - 26 * 60 * 60 * 1000 + 60 * 1000),
    },
  });

  const summary = buildSummary(FINDINGS);
  const scanNew = await prisma.scan.create({
    data: {
      repositoryId: repo.id,
      ref: 'main',
      sha: 'f9e8d7c6b5a4039281726354f1e0d9c8b7a6f5e4',
      trigger: 'push',
      status: 'completed',
      checkRunId: BigInt('157134480362'),
      qualityGate: summary.qualityGate,
      conclusion: summary.conclusion,
      summary,
      createdAt: new Date(now - 2 * 60 * 60 * 1000),
      startedAt: new Date(now - 2 * 60 * 60 * 1000),
      finishedAt: new Date(now - 2 * 60 * 60 * 1000 + 3 * 60 * 1000),
    },
  });

  for (const f of FINDINGS) {
    await prisma.finding.create({
      data: {
        scanId: scanNew.id,
        repositoryId: repo.id,
        fingerprint: `demo-${f.tool}-${f.ruleId}-${f.file ?? 'nofile'}-${f.line ?? 0}`,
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
        isNew: f.isNew,
      },
    });
    if (f.triage) {
      await prisma.findingTriage.upsert({
        where: { repositoryId_fingerprint: { repositoryId: repo.id, fingerprint: `demo-${f.tool}-${f.ruleId}-${f.file ?? 'nofile'}-${f.line ?? 0}` } },
        create: {
          repositoryId: repo.id,
          fingerprint: `demo-${f.tool}-${f.ruleId}-${f.file ?? 'nofile'}-${f.line ?? 0}`,
          status: f.triage.status,
          note: f.triage.note,
          issueNumber: f.issueNumber,
        },
        update: {},
      });
    } else if (f.issueNumber) {
      await prisma.findingTriage.upsert({
        where: { repositoryId_fingerprint: { repositoryId: repo.id, fingerprint: `demo-${f.tool}-${f.ruleId}-${f.file ?? 'nofile'}-${f.line ?? 0}` } },
        create: {
          repositoryId: repo.id,
          fingerprint: `demo-${f.tool}-${f.ruleId}-${f.file ?? 'nofile'}-${f.line ?? 0}`,
          issueNumber: f.issueNumber,
        },
        update: {},
      });
    }
  }

  const scanRunning = await prisma.scan.create({
    data: {
      repositoryId: repo.id,
      ref: 'main',
      sha: '0011223344556677889900aabbccddeeff0011',
      trigger: 'push',
      status: 'running',
      createdAt: new Date(now - 30 * 1000),
      startedAt: new Date(now - 20 * 1000),
    },
  });

  console.log(`Pronto. Repositório de demonstração: ${repo.fullName} (id ${repo.id})`);
  console.log(`Scans criados: ${scanOld.id} (antigo, ok), ${scanNew.id} (recente, com achados), ${scanRunning.id} (em andamento)`);
  console.log('Abra http://localhost:3000/repos e entre com GitHub para ver os dados.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
