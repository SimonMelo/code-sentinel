# Worker com todos os scanners instalados.
# Ajuste as versões abaixo se quiser atualizar (confira os releases oficiais de cada ferramenta).
FROM node:22-bookworm

ARG TRIVY_VERSION=0.77.0
ARG GITLEAKS_VERSION=8.21.2
ARG SONAR_SCANNER_VERSION=6.2.1.4610

RUN apt-get update \
 && apt-get install -y --no-install-recommends git curl unzip ca-certificates python3 python3-pip openssl \
 && rm -rf /var/lib/apt/lists/*

# Semgrep (SAST)
RUN pip3 install --no-cache-dir --break-system-packages semgrep

# Trivy (dependências / misconfig)
RUN curl -sSfL "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/trivy_${TRIVY_VERSION}_Linux-64bit.tar.gz" \
  | tar -xz -C /usr/local/bin trivy

# Gitleaks (segredos)
RUN curl -sSfL "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz" \
  | tar -xz -C /usr/local/bin gitleaks

# SonarScanner CLI (com JRE embutido)
RUN curl -sSfLo /tmp/sonar-scanner.zip "https://binaries.sonarsource.com/Distribution/sonar-scanner-cli/sonar-scanner-cli-${SONAR_SCANNER_VERSION}-linux-x64.zip" \
 && unzip -q /tmp/sonar-scanner.zip -d /opt \
 && ln -s "/opt/sonar-scanner-${SONAR_SCANNER_VERSION}-linux-x64/bin/sonar-scanner" /usr/local/bin/sonar-scanner \
 && rm /tmp/sonar-scanner.zip

WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/worker ./apps/worker
RUN npm install && npm run build -w @cs/core && npm run build -w @cs/worker

RUN mkdir -p /cache/trivy /work && chown -R node:node /cache /work
USER node

CMD ["node", "apps/worker/dist/index.js"]
