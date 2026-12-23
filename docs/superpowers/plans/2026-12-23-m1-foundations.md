# M1 Foundations — Implementation Plan

> **For agentic workers:** execute task by task, verifying each step (verification-before-completion) before moving on.

**Goal:** monorepo pnpm + API skeleton + test infra + Dockerfiles + web shell for Chonna.
**Architecture:** apps/api (Express 5, strict layers), apps/web (Next 16 App Router + Tailwind v4), packages/shared (typed contract).
**Tech stack:** Node 22, pnpm 11, TypeScript strict, Express 5, Mongoose 8, pino, Vitest + supertest + mongodb-memory-server, Next 16, Tailwind v4, Docker (Railway).

---


Tamaño: **grande**. Arma el monorepo, la API, el web, los tests y la infraestructura desde cero, y todo lo que viene después se construye encima.

## Contexto
El repo solo tiene `README.md`, `DESIGN.md`, `.gitignore` y el spec (`docs/superpowers/specs/2026-12-22-chonna-platform-design.md`). Este milestone deja los cimientos para que M2 (Auth + 2FA) solo tenga que agregar dominio: monorepo pnpm con tooling, contrato compartido, el esqueleto completo de la API con su cadena de seguridad, tests con Mongo real en memoria, Dockerfiles para Railway, runbook y un shell mínimo del web con los tokens de color. No incluye auth ni dominio.

## Decisiones tomadas en esta sesión
| Tema | Decisión |
|---|---|
| Hosting | **Railway**, 2 servicios (api, web), cada uno con su Dockerfile y la raíz del repo como contexto (RAILWAY_DEPLOYMENT_NOTES). |
| Archivos env | **Solo `.local` reales** con placeholders: `apps/api/.env.development.local`, `apps/api/.env.production.local`, `apps/web/.env.development.local`, `apps/web/.env.production.local`. **No se crean `.env.*.example`**. Las variables se documentan en una tabla del README. |
| loadEnv M1 | Además de lo de M1, ya exige los secretos de auth: `JWT_SECRET` (≥48), `JWT_REFRESH_SECRET` (≥48), `ENCRYPTION_KEY` (≥32). |
| Sentry | Fuera de M1 (se anota en pendientes del handoff). El logger no lleva hook. |
| Web shell | Solo **tokens de color** de DESIGN.md en `@theme` de Tailwind v4. Fuentes y tipografía en la fase 4/5. |
| Doc de impeccable | Se corre `impeccable teach` para escribir `PRODUCT.md` (con entrevista). `DESIGN.md` **no se reescribe** sin tu confirmación. |
| Validador Joi / `validate` | Fuera de M1: ningún endpoint de M1 recibe input. Entra en M2 con el primer endpoint que lo use. |
| Mongo en tests | `MongoMemoryServer` standalone. Si M2/M3 necesita transacciones, se cambia a `MongoMemoryReplSet`. |
| Nombres de paquetes | `@chonna/api`, `@chonna/web`, `@chonna/shared`. Node 22, `packageManager: pnpm@11.18.0` (las versiones instaladas). |

## Rama
`git checkout -b feat/m1-foundations` en la carpeta principal (no worktree). Sin `git add`/`commit`/`push`: al final entrego `git status`, `git diff --stat` y los comandos.

## Pasos

### 0. Plan versionado
Escribir este plan en formato `writing-plans` en `docs/superpowers/plans/2026-12-23-m1-foundations.md`.

### 1. Raíz del monorepo (portado de `~/Documents/esencia_glow`)
- `package.json`: private, `type: module`, engines node ≥22 y pnpm ≥10, `packageManager`. Scripts: `build`/`typecheck`/`lint`/`test` (`pnpm -r …`), `dev` (concurrently api+web), `dev:api`, `dev:web`, `format`, `format:check`, `verify`, y `postinstall` que compila shared.
- `pnpm-workspace.yaml`: `apps/*`, `packages/*`, más `allowBuilds` (esbuild, mongodb-memory-server, sharp, unrs-resolver).
- `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, NodeNext), `eslint.config.js` (flat, typescript-eslint, `consistent-type-imports`), `.prettierrc.json`, `.prettierignore`, `.editorconfig`, `.nvmrc` (22), `.dockerignore` (excluye `**/.env*`, tests, `.git`, etc.).
- `.gitignore`: **no se reemplaza**. Ya cubre `.env.*`, `*.local`, builds y `next-env.d.ts`; solo se amplía si el scaffolding genera algo nuevo.

### 2. `packages/shared`
`src/types/api-response.ts` (`ApiStatus`, `ApiSuccessResponse`, `ApiErrorResponse`, `ApiResponse`, `PaginationMeta`), `src/types/list-query.ts` (`SortDirection`, `ListSort`, `ListQuery`), `src/enums/error-code.ts` (solo `ORIGIN_NOT_ALLOWED` por ahora) y `src/index.ts` con los exports al final. `composite` + `declaration`, sin script de test.

### 3. `apps/api` — esqueleto (portado de esencia_glow/apps/api/src, recortado a M1)
- `config/env.ts`: función pura `buildEnv(source)` (testeable) más `env = Object.freeze(buildEnv(process.env))`. Valida `NODE_ENV` ∈ {development, production, test}, `PORT`, y `MONGODB_URI` requerida y **con nombre de base explícito en el path**. Exige también los tres secretos de auth. `CLIENT_URL` y `TRUST_PROXY_HOPS` son requeridas en producción. `RATE_LIMIT_ENABLED` es una variable explícita (BACKEND_SECURITY §9) que por default queda activa salvo en development/test. Carga con `dotenv` vía `DOTENV_CONFIG_PATH`.
- `config/db.ts`: `connectDatabase()` con retry y backoff exponencial (5 intentos), `strictQuery`, `autoIndex` apagado en prod; también `disconnectDatabase()`.
- `config/logger.ts`: pino con redacción (cookie, authorization, `set-cookie`, `*.password`, `*.token`, `*.secret`, `*.email`, `*.phone`, …), `debug` solo en dev y pino-pretty en dev. `config/http-logger.ts`: pino-http que ignora `/api/v1/health*`.
- `config/cors.ts`: whitelist única (`allowedOrigins`) que comparten CORS y `verifyOrigin`; `localhost:3000` solo fuera de prod.
- `utils/`: `app-error.ts`, `async-handler.ts`, `send-response.ts`, `parse-list-query.ts` (`parseListQuery`, `buildMeta`, `escapeRegex`), `replace-request-query.ts` (lo necesita mongoSanitize en Express 5).
- `middlewares/`: `mongo-sanitize.ts`, `sanitize-input.ts` (xss, preserva campos de credencial), `verify-origin.ts`, `rate-limit.ts` (factory `createRateLimiter` + `globalRateLimiter` 300/15 min que exime `/health`; no-op si `rateLimitEnabled` es false), `not-found.ts`, `error-handler.ts` (normaliza AppError, ValidationError/CastError de Mongoose, duplicate key y JSON malformado → 400; en prod no expone ni stack ni mensaje de un 500). Los mensajes al cliente van en español.
- `controllers/health.controller.ts` (liveness pura; readiness con `readyState` + `admin().ping()` → 503), `routes/health.routes.ts`, `routes/index.ts` (`v1Router`).
- `app.ts` `buildApp()`: `trust proxy` → `disable x-powered-by` → `helmet` → httpLogger → `cors` → `express.json({limit:'10kb'})` → `cookieParser` → `mongoSanitize` → `sanitizeInput` → `verifyOrigin` → `globalRateLimiter` → `/api/v1` → `notFound` → `errorHandler`.
- `server.ts`: carga env → `connectDatabase` → `listen`. Graceful shutdown en SIGINT/SIGTERM con guarda de doble señal, `closeIdleConnections`, timeout de 10 s y handlers de `unhandledRejection`/`uncaughtException`.
- `package.json` scripts: `dev` (tsx watch con `.env.development.local`), `build`, `start`, `typecheck`, `lint`, `test`. `tsconfig.json` con `declaration: false` y referencia a shared.
- `Dockerfile` (portado): base `node:22-bookworm-slim` + corepack, multi-stage deps → build → `pnpm deploy --prod --legacy` → runtime como usuario `node`, `CMD ["node","dist/server.js"]`.
- `.env.development.local` y `.env.production.local` con placeholders (`<openssl-rand-base64-48>` y similares), nunca con valores reales.

### 4. Tests de la API (Vitest + supertest + mongodb-memory-server)
- `vitest.config.ts`, `tests/setup.ts` (fija env de test antes de importar la app, Mongo en memoria y limpieza de colecciones entre tests), `tests/helpers/serve-app.ts` (servidor en 127.0.0.1 por el problema de puertos en macOS).
- Casos: `GET /health` 200 con la envoltura; `/health/ready` 200, 503 por readyState y 503 por ping fallido; ruta inexistente 404 `fail`; `buildEnv` (falta var, secreto corto, NODE_ENV inválido, URI sin nombre de base, prod sin CLIENT_URL o TRUST_PROXY_HOPS); `errorHandler` (AppError, ValidationError, CastError, 11000, JSON malformado → 400, 500 genérico en prod); `mongoSanitize` (claves `$` y `.`, arrays anidados, `__proto__`); `sanitizeInput` (escapa scripts y deja intacto `password`); `verifyOrigin` (permitido, no permitido → 403, sin Origin, GET); `parseListQuery`/`buildMeta`.

### 5. `apps/web` — shell mínimo (Next.js 16 App Router + Tailwind v4)
- Antes de escribir el web: **`impeccable teach`**, con entrevista de 2 rondas (register, usuarios/propósito, personalidad, anti-referencias, accesibilidad), para escribir `PRODUCT.md` en la raíz. Si propone reformatear `DESIGN.md`, te pregunto primero.
- `package.json` (`next`, `react`, `react-dom`, `@chonna/shared`; dev: tailwind v4, `@tailwindcss/postcss`, `eslint-config-next`), `tsconfig.json` (Bundler, `@/*`), `eslint.config.js` (base sin plugins + next, como en esencia_glow), `postcss.config.mjs`, `next.config.ts` (`output: "standalone"`, `outputFileTracingRoot` en la raíz del monorepo, `poweredByHeader: false`, `reactStrictMode`).
- `src/app/globals.css`: `@import "tailwindcss"`, `@theme` con `--color-blue/orange/magenta/cream/black` de DESIGN.md y una capa base con `cursor: pointer` en lo clicable y `not-allowed` en lo deshabilitado.
- `src/app/layout.tsx` (`lang="es"`, metadata básica en español), `src/app/(site)/page.tsx` (placeholder mínimo, sin diseño de secciones) y `src/app/api/health/route.ts` (liveness para el healthcheck de Railway).
- `Dockerfile` (portado): standalone, copia `.next/static` y `public/`, `ARG NEXT_PUBLIC_API_URL`, `HOSTNAME=0.0.0.0` y usuario `node`. `public/.gitkeep` para que el `COPY` no falle.
- `.env.development.local` y `.env.production.local` con `NEXT_PUBLIC_API_URL`.

### 6. Documentación
- `README.md`: qué es, requisitos (Node 22, pnpm 11, Docker), setup, scripts, **tabla de variables por app** (requerida/opcional por entorno y cómo generar secretos) para suplir la falta de `.example`, runbook de Railway (de RAILWAY_DEPLOYMENT_NOTES: 2 servicios, `RAILWAY_DOCKERFILE_PATH`, healthchecks `/api/v1/health/ready` y `/api/health`, start command vacío, Atlas con nombre de base y `TRUST_PROXY_HOPS`) y la lista de **pendientes de despliegue**.
- `docs/milestones/M1-handoff.md`: qué quedó hecho, decisiones (tabla de arriba), comandos de verificación con sus resultados, y lo pendiente para M2 (Joi/`validate`, `client-ip`, `sync-indexes`, crypto, Sentry, fuentes, el posible cambio a ReplSet).
- Memoria: actualizar al cerrar (milestone, rama, pendientes).

## Verificación (verification-before-completion)
1. `pnpm install` limpio (lockfile generado).
2. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`: todos en verde, con la salida real reportada.
3. `pnpm audit --prod`: sin high ni critical.
4. Runtime: levantar un mongod efímero con mongodb-memory-server desde un script del scratchpad y luego correr `node apps/api/dist/server.js` con variables de prueba en la línea de comando. Comprobar `curl /api/v1/health` (200) y `/api/v1/health/ready` (200). Apagar **por puerto** (`lsof -tiTCP:4000 -sTCP:LISTEN | xargs kill`) y confirmar en el log el apagado ordenado. Lo mismo con `next start` y `curl /api/health`, apagando por su puerto.
5. `docker build -f apps/api/Dockerfile .` y `docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=… .` compilan.
6. `git check-ignore -v` sobre los cuatro `.env.*.local`: deben quedar ignorados. `git status` no debe listar ningún env.
7. `grep -rn "<select\|type=\"date\"\|<details" apps/web/src` vacío.
8. Entregar `git status`, `git diff --stat` y el bloque de comandos (`cd`, `git add` con rutas relativas, `git commit -m` en una línea, sin Co-Authored-By) más el bloque de merge a `main`.
