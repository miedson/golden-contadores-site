FROM node:24.23.0-alpine3.24 AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk upgrade --no-cache && apk add --no-cache libc6-compat openssl
RUN corepack enable

FROM node:24.23.0-alpine3.24 AS runtime-base
ENV NEXT_TELEMETRY_DISABLED=1
RUN apk upgrade --no-cache \
    && apk add --no-cache libc6-compat openssl \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /usr/local/bin/pnpm /usr/local/bin/pnpx /usr/local/bin/yarn /usr/local/bin/yarnpkg

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
COPY pnpm-workspace.yaml ./
COPY packages/database-migrations/package.json ./packages/database-migrations/package.json
COPY packages/job-worker/package.json ./packages/job-worker/package.json
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
ARG NEXT_PUBLIC_SITE_URL=https://goldencontadores.com.br
ARG SITE_STAGE=staging
ARG SITE_INDEXING_ENABLED=false
ARG INSTITUTIONAL_METRICS_CONFIRMED=false
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    SITE_STAGE=${SITE_STAGE} \
    SITE_INDEXING_ENABLED=${SITE_INDEXING_ENABLED} \
    INSTITUTIONAL_METRICS_CONFIRMED=${INSTITUTIONAL_METRICS_CONFIRMED}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm prisma generate
RUN pnpm build

FROM deps AS worker-builder
WORKDIR /app
COPY . .
RUN pnpm prisma generate \
    && pnpm exec tsc -p tsconfig.worker.json

FROM base AS migrations-deps
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/database-migrations/package.json ./packages/database-migrations/package.json
COPY packages/job-worker/package.json ./packages/job-worker/package.json
RUN pnpm --filter=@golden-contadores/database-migrations deploy /migration-runtime --prod

FROM base AS worker-deps
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/database-migrations/package.json ./packages/database-migrations/package.json
COPY packages/job-worker/package.json ./packages/job-worker/package.json
RUN pnpm --filter=@golden-contadores/job-worker deploy /worker-runtime --prod --no-optional

FROM base AS reviews-sync-deps
WORKDIR /app/packages/reviews-sync
COPY packages/reviews-sync/package.json ./package.json
COPY packages/reviews-sync/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --prod --frozen-lockfile

FROM runtime-base AS reviews-sync
WORKDIR /app/packages/reviews-sync
ENV NODE_ENV=production
ENV GOOGLE_REVIEWS_FILE_PATH=/app/runtime-data/google-reviews.json
COPY --from=reviews-sync-deps --chown=node:node /app/packages/reviews-sync/node_modules ./node_modules
COPY --chown=node:node scripts/ensure-google-reviews-file.mjs /app/scripts/ensure-google-reviews-file.mjs
COPY --chown=node:node google-reviews.ts /app/google-reviews.ts
RUN mkdir -p /app/runtime-data && chown -R node:node /app
USER node

FROM runtime-base AS migrations
WORKDIR /app
ENV NODE_ENV=production
COPY --from=migrations-deps --chown=node:node /migration-runtime/node_modules ./node_modules
COPY --chown=node:node prisma ./prisma
COPY --chown=node:node prisma.config.ts ./prisma.config.ts
COPY --chown=node:node src/config/database-env.ts ./src/config/database-env.ts
USER node
CMD ["node", "./node_modules/prisma/build/index.js", "migrate", "deploy", "--config", "./prisma.config.ts"]

FROM runtime-base AS worker
WORKDIR /app
ENV NODE_ENV=production
COPY --from=worker-deps --chown=node:node /worker-runtime/package.json ./package.json
COPY --from=worker-deps --chown=node:node /worker-runtime/node_modules ./node_modules
COPY --from=worker-builder --chown=node:node /app/dist ./dist
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 CMD ["node", "/app/dist/src/worker/healthcheck.js"]
CMD ["node", "dist/src/worker/index.js"]

FROM runtime-base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV GOOGLE_REVIEWS_FILE_PATH=/app/runtime-data/google-reviews.json
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
RUN mkdir -p /app/runtime-data && chown node:node /app/runtime-data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "-e", "const host = process.env.HOSTNAME === '0.0.0.0' ? '127.0.0.1' : process.env.HOSTNAME; fetch('http://' + host + ':' + (process.env.PORT || '3000') + '/').then((response) => process.exit(response.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "server.js"]
