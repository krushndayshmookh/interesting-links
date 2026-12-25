# syntax=docker/dockerfile:1
# One image: Express API (backend/) that also serves the Quasar SPA (frontend/dist/spa).

# ---- base: node + pnpm (via corepack) ----
FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm CI=true
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate
WORKDIR /app

# ---- build: all deps, then frontend (quasar build) and backend (tsc) ----
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/.npmrc frontend/
# --ignore-scripts here because frontend's postinstall (`quasar prepare`) needs the
# sources; it is run explicitly below.
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY backend backend
COPY frontend frontend
RUN pnpm rebuild esbuild \
 && pnpm --filter frontend exec quasar prepare \
 && pnpm --filter frontend build \
 && pnpm --filter backend build

# ---- prod-deps: backend runtime dependencies only ----
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter backend

# ---- runtime ----
FROM node:22-alpine
# Secrets (MONGODB_URI, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, JWT_SECRET) come from the
# environment at start. With NODE_ENV=production the server refuses to start without a
# real JWT_SECRET.
ENV NODE_ENV=production PORT=4000 HOST=0.0.0.0
WORKDIR /app
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/backend/node_modules ./backend/node_modules
COPY --from=build --chown=node:node /app/backend/package.json ./backend/package.json
COPY --from=build --chown=node:node /app/backend/dist ./backend/dist
# backend/dist/server.js serves ../../frontend/dist/spa by default (FRONTEND_DIR)
COPY --from=build --chown=node:node /app/frontend/dist/spa ./frontend/dist/spa
USER node
WORKDIR /app/backend
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=8s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
