# Production container for @soyarik/api (Fastify + Drizzle + WebSocket chat)
FROM node:22-alpine AS base

WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

# Copy workspace manifests first for layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages/tsconfig/package.json packages/tsconfig/
COPY packages/contracts/package.json packages/contracts/
COPY packages/domain/package.json packages/domain/
COPY packages/db/package.json packages/db/
COPY packages/i18n/package.json packages/i18n/
COPY apps/api/package.json apps/api/

RUN pnpm install --frozen-lockfile --filter @soyarik/api...

# Copy source needed by @soyarik/api and its workspace packages
COPY packages/tsconfig packages/tsconfig
COPY packages/contracts packages/contracts
COPY packages/domain packages/domain
COPY packages/db packages/db
COPY apps/api apps/api

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3001

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/health || exit 1

CMD ["pnpm", "--filter", "@soyarik/api", "start"]
