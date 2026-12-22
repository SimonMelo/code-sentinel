# Code Sentinel

Plataforma para analisar **segurança, vulnerabilidades e qualidade** dos seus repositórios do GitHub, com login pelo GitHub, varredura automática a cada push/PR e achados classificados por **tags**.

Projeto aberto e em evolução — sugestões, issues e PRs são bem-vindos.

## Stack

| Camada | Tecnologia |
|---|---|
| Dashboard | Next.js (App Router) + React |
| API | NestJS |
| Fila | BullMQ + Redis |
| Banco | PostgreSQL + Prisma |
| Worker | Node.js em Docker (Semgrep, Trivy, Gitleaks, SonarScanner) |
| Autenticação | GitHub App (OAuth + webhooks assinados) |

## Arquitetura

```
                ┌──────────────┐  OAuth / webhooks  ┌──────────────┐
  Navegador ──▶ │  Next.js     │ ── /api/* proxy ──▶ │  NestJS API  │◀── GitHub (push, pull_request)
   :3000        │  dashboard   │                     │   :4000      │
                └──────────────┘                     └──────┬───────┘
                                                            │ fila BullMQ (Redis)
                                                            ▼
                         ┌───────────────────────────────────────────────────┐
                         │ Worker (Docker)                                    │
                         │  git clone do commit → Semgrep · Trivy · Gitleaks  │
                         │                        · SonarQube                 │
                         │  normaliza + tags → Postgres                       │
                         │  publica: check run · review no PR · issues        │
                         └───────────────────────────────────────────────────┘
```

## O que cada ferramenta cobre

| Ferramenta | Cobre | Tipo (`type:`) |
|---|---|---|
| **Semgrep** | SAST: injeção, XSS, crypto fraca, OWASP Top 10, más práticas | `vulnerability`, `bug`, `code-smell`, `performance` |
| **Trivy** | CVEs em dependências (npm, NuGet, pip, Maven, Go...) e misconfig em Dockerfile/K8s/Terraform | `dependency`, `misconfiguration` |
| **Gitleaks** | Segredos commitados (tokens, chaves, senhas), sempre com o segredo mascarado | `secret` |
| **SonarQube** | Bugs, code smells, vulnerabilidades, security hotspots e quality gate | `bug`, `code-smell`, `vulnerability`, `security-hotspot` |

## Tags

Todo achado recebe tags padronizadas. Elas são usadas nos filtros do dashboard, nos comentários de PR e (um subconjunto) como **labels nas issues**:

| Prefixo | Exemplos | Para quê |
|---|---|---|
| `severity:` | `critical`, `high`, `medium`, `low`, `info` | Priorizar |
| `type:` | `vulnerability`, `dependency`, `secret`, `misconfiguration`, `security-hotspot`, `bug`, `code-smell`, `performance` | Natureza do problema |
| `area:` | `security`, `quality` | Separar segurança de melhoria de código |
| `tool:` | `semgrep`, `trivy`, `gitleaks`, `sonarqube` | Origem |
| `owasp:` | `A03:2021` | Categoria OWASP Top 10 |
| `cwe:` | `CWE-89` | Classificação CWE |
| `lang:` | `typescript`, `csharp`, `python`... | Linguagem do arquivo |

Labels criadas nas issues: `code-sentinel`, `severity:*`, `type:*`, `owasp:*` (com cores por severidade).

## Onde os achados aparecem

- **Check run "Code Sentinel"** em cada commit/PR, com resumo e até 50 anotações inline. Ele **reprova** quando há achado *novo* com severidade ≥ `GATE_FAIL_ON` (padrão `high`) ou quando o quality gate do SonarQube reprova. Marque o check como obrigatório nas *branch protection rules* para bloquear o merge.
- **Code review no PR**: comentários linha a linha, só nas linhas alteradas, com severidade ≥ `PR_REVIEW_MIN_SEVERITY` (no máximo 30 por scan, sem repetir comentários).
- **Issues com labels** (só na branch principal): para achados ≥ `ISSUE_MIN_SEVERITY`. Quando o problema some, a issue é **fechada sozinha**, desde que todos os scanners tenham rodado sem erro.
- **Dashboard**: histórico de varreduras, filtros por tag com contagem, busca, "só novos" e triagem (*aberto / triado / falso positivo / corrigido*). Um falso positivo deixa de bloquear o gate e de gerar comentário ou issue nas próximas varreduras.

---

## Como rodar (Windows + Docker Desktop)

Pré-requisitos: **Node.js 20+**, **Docker Desktop** e uma conta no GitHub.

### 1. Configuração inicial

```powershell
cd C:\Users\https\Project\code-sentinel
copy .env.example .env
npm install
```

Gere o `SESSION_SECRET` e cole no `.env`:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Suba a infraestrutura

```powershell
docker compose up -d postgres redis sonar-db sonarqube
```

### 3. SonarQube

1. Abra http://localhost:9000 (o primeiro boot leva 1 a 2 minutos). Entre com `admin` / `admin` e troque a senha.
2. Vá em **My Account → Security** e gere um **User Token**.
3. Cole o token em `SONAR_TOKEN` no `.env`.

### 4. Canal de webhook para desenvolvimento local

O GitHub não alcança o seu `localhost`, então use o [smee.io](https://smee.io):

1. Acesse https://smee.io/new e copie a URL do canal.
2. Deixe rodando num terminal:
   ```powershell
   npx smee-client --url https://smee.io/SEU_CANAL --target http://localhost:4000/api/webhooks/github
   ```

### 5. Crie o GitHub App

Em **GitHub → Settings → Developer settings → GitHub Apps → New GitHub App**:

| Campo | Valor |
|---|---|
| Homepage URL | `http://localhost:3000` |
| Callback URL | `http://localhost:3000/api/auth/github/callback` |
| Expire user authorization tokens | ✅ (padrão) |
| Webhook → Active | ✅ |
| Webhook URL | a URL do smee |
| Webhook secret | uma string aleatória (a mesma vai em `GITHUB_WEBHOOK_SECRET`) |

**Permissões de repositório:**

| Permissão | Acesso |
|---|---|
| Contents | Read-only |
| Metadata | Read-only |
| Pull requests | Read & write |
| Checks | Read & write |
| Issues | Read & write |

**Eventos (Subscribe to events):** `Pull request` e `Push`.

Depois de criar:

- Copie **App ID**, **Client ID** e o **slug** (o final da URL `github.com/apps/<slug>`).
- Gere um **Client secret**.
- Em **Private keys → Generate a private key**, salve o arquivo `.pem` na raiz do projeto como `github-app.private-key.pem`.
- Preencha os campos `GITHUB_APP_*` no `.env`.

### 6. Banco, worker, API e dashboard

```powershell
npm run build:core       # gera o Prisma Client e compila o pacote compartilhado
npm run db:push          # cria as tabelas no Postgres
docker compose up -d --build worker   # worker com Semgrep, Trivy, Gitleaks e SonarScanner
```

Em dois terminais:

```powershell
npm run dev:api
npm run dev:web
```

Abra http://localhost:3000 → **Entrar com GitHub** → **Instalar / escolher repos no GitHub** → escolha os repositórios → clique em **Monitorar**. A primeira varredura começa na hora.

> Para rodar tudo em containers: `docker compose --profile full up -d --build`.

Logs do worker: `docker compose logs -f worker`.

### 7. Dados de demonstração (opcional)

Para ver o dashboard populado sem precisar rodar uma varredura real, após já ter feito login pelo menos uma vez:

```powershell
npm run seed:demo
```

Isso cria um repositório fictício com varreduras e achados de exemplo, vinculado à sua conta.

---

## Estrutura

```
packages/core     modelo de achados, normalização SARIF/Sonar, tags, cliente GitHub App, Prisma
apps/api          NestJS: login OAuth, repositórios, scans, triagem, webhooks
apps/worker       BullMQ: clone, scanners, gate, check run, review de PR, issues
apps/web          Next.js: login, seleção de repositórios, dashboard com filtros por tag
```

## Segurança da própria plataforma

- O token do usuário fica **criptografado** (AES-256-GCM) no banco. A sessão é um cookie httpOnly assinado.
- Os webhooks são validados por **HMAC SHA-256**.
- O worker usa tokens de instalação de curta duração e **nunca executa o código do repositório** (nada de `npm install` ou build). O token não aparece em logs nem na lista de processos (passado via variável de ambiente, não como argumento de linha de comando).
- Os relatórios do Gitleaks são gerados com `--redact`, então o segredo nunca é gravado no banco.

## Limitações conhecidas e próximos passos

- **SonarQube Community analisa uma branch só.** Por isso ele não roda em PRs (`SONAR_ON_PULL_REQUESTS=false`); nos PRs ficam Semgrep, Trivy e Gitleaks. Para ter Sonar por PR, use uma edição paga ou o SonarCloud.
- **C#/.NET no SonarQube** exige o `dotnet-sonarscanner` com build do projeto. Isso não está incluído porque compilar código de terceiros executa código arbitrário (precisaria de um sandbox). Semgrep e Trivy já cobrem C# e NuGet.
- **Java no SonarQube** roda sem bytecode (análise parcial).
- Ideias para a próxima versão:
  - Revisão por LLM para sugestões de melhoria
  - Varredura do histórico git com o Gitleaks
  - Notificações
  - Deploy em produção com HTTPS
  - Observabilidade (logs estruturados, métricas)

## Contribuindo

Issues, sugestões e pull requests são bem-vindos. Antes de abrir um PR grande, vale abrir uma issue descrevendo a mudança proposta.
