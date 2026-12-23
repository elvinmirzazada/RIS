# syntax=docker/dockerfile:1
# One image, configured only by environment variables (see docs/deployment.md).
# Targets: runner (default, the app) and tools (migrations and the admin seed).

FROM node:24-alpine AS base
RUN npm install -g pnpm@12.22.0
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The postinstall step generates the Prisma client and copies the zxing wasm, so its inputs come first.
COPY prisma ./prisma
COPY prisma.config.ts ./
COPY scripts/copy-zxing-wasm.mjs ./scripts/copy-zxing-wasm.mjs
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# The build only needs DATABASE_URL to be present; nothing connects to it.
RUN pnpm exec prisma generate && DATABASE_URL=mysql://build:build@localhost:3306/build pnpm build

# Migrations and seed: docker-compose --profile tools run --rm tools pnpm exec prisma migrate deploy
FROM build AS tools
ENV NODE_ENV=production
USER node

FROM node:24-alpine AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    PHOTO_STORAGE_DIR=/data/photos
WORKDIR /app
RUN mkdir -p /data/photos && chown -R node:node /data /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "server.js"]
