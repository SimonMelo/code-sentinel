FROM node:22-bookworm-slim
ARG API_URL=http://api:4000
ENV API_URL=${API_URL}
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY apps/web ./apps/web
RUN npm install -w @cs/web && npm run build -w @cs/web
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@cs/web"]
