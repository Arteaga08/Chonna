# syntax=docker/dockerfile:1

# Web image (public site + admin panel, one Next app). Build with the REPO ROOT as
# context: `docker build -f apps/web/Dockerfile .`. bookworm-slim, not alpine.
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable

# --- deps: manifests only, so this layer caches until dependencies change ---
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@chonna/web..."

# --- build ------------------------------------------------------------------
FROM deps AS build
WORKDIR /app
COPY . .
# NEXT_PUBLIC_* is inlined at build time; Railway only passes declared ARGs. Public values only.
ARG NEXT_PUBLIC_API_URL
RUN pnpm --filter @chonna/shared build && pnpm --filter @chonna/web build

# --- runtime ----------------------------------------------------------------
# `standalone` does not copy .next/static or public/: add them by hand.
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
