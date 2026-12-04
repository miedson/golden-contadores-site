FROM node:20-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN pnpm build

FROM base AS reviews-sync-deps
WORKDIR /app/packages/reviews-sync
COPY packages/reviews-sync/package.json ./package.json
COPY packages/reviews-sync/pnpm-lock.yaml ./pnpm-lock.yaml
RUN pnpm install --prod --frozen-lockfile

FROM base AS reviews-sync
WORKDIR /app/packages/reviews-sync
ENV NODE_ENV=production
ENV GOOGLE_REVIEWS_FILE_PATH=/app/runtime-data/google-reviews.json
COPY --from=reviews-sync-deps --chown=node:node /app/packages/reviews-sync/node_modules ./node_modules
COPY --chown=node:node scripts/ensure-google-reviews-file.mjs /app/scripts/ensure-google-reviews-file.mjs
COPY --chown=node:node google-reviews.ts /app/google-reviews.ts
RUN mkdir -p /app/runtime-data && chown -R node:node /app
USER node

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV GOOGLE_REVIEWS_FILE_PATH=/app/runtime-data/google-reviews.json
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/data ./data
COPY --from=builder --chown=node:node /app/scripts ./scripts
COPY --from=builder --chown=node:node /app/google-reviews.ts ./google-reviews.ts
RUN mkdir -p /app/runtime-data && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["sh", "-lc", "node ./scripts/ensure-google-reviews-file.mjs && node server.js"]
