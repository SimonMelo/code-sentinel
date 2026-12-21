FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY packages ./packages
COPY apps/api ./apps/api
RUN npm install && npm run build -w @cs/core && npm run build -w @cs/api
USER node
EXPOSE 4000
# Sincroniza o schema do banco e sobe a API
CMD ["sh", "-c", "cd packages/core && npx prisma db push --skip-generate && cd /app && node apps/api/dist/main.js"]
