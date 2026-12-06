FROM oven/bun:1.4.4 AS dependencies

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1.4.4-slim AS production-dependencies

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

FROM oven/bun:1.4.4-slim AS migrate

WORKDIR /app

COPY --from=dependencies --chown=bun:bun /app/node_modules ./node_modules
COPY --chown=bun:bun package.json drizzle.config.ts ./
COPY --chown=bun:bun src/db/schema.ts ./src/db/schema.ts

RUN mkdir -p /data && chown bun:bun /data

ENV DB_FILE_NAME=file:/data/bay-interlock.sqlite

USER bun

CMD ["bun", "run", "db:push"]

FROM oven/bun:1.4.4-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    DB_FILE_NAME=/data/bay-interlock.sqlite

COPY --from=production-dependencies --chown=bun:bun /app/node_modules ./node_modules
COPY --chown=bun:bun package.json ./
COPY --chown=bun:bun src ./src
COPY --chown=bun:bun public ./public

RUN mkdir -p /data && chown bun:bun /data

USER bun

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD ["bun", "-e", "const port = Bun.env.PORT ?? '3000'; fetch('http://127.0.0.1:' + port + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["bun", "run", "src/index.ts"]
