# Chonna Estudio Creativo

Sitio de la agencia (@chonna.ec, Durango, MX), API y panel admin. Monorepo pnpm:

| Ruta | Qué es |
|---|---|
| `apps/api` | API Express 5 + TypeScript estricto + Mongoose 9 (`/api/v1`) |
| `apps/web` | Next.js 16 (App Router) + Tailwind v4: sitio público y panel admin |
| `packages/shared` | Contrato tipado compartido (`ApiResponse`, `ListQuery`, `ErrorCode`) |

Diseño y decisiones: [spec](docs/superpowers/specs/2026-12-22-chonna-platform-design.md) · marca: [DESIGN.md](DESIGN.md) · producto: [PRODUCT.md](PRODUCT.md) · traspasos: `docs/milestones/`.

## Requisitos
Node 22 (`.nvmrc`), pnpm 11 (`corepack enable`), Docker (solo para probar las imágenes).

## Arranque local
```bash
pnpm install                       # compila packages/shared en el postinstall
# crea apps/api/.env.development.local y apps/web/.env.development.local (ver tabla de variables)
pnpm dev                           # api :4000 + web :3000
curl localhost:4000/api/v1/health  # 200
```

## Scripts (raíz)
`pnpm typecheck` · `pnpm lint` · `pnpm test` · `pnpm build` · `pnpm format:check` · `pnpm verify` (typecheck + lint + build + test).
Los tests de la API usan Mongo real en memoria (`mongodb-memory-server`); la primera corrida descarga el binario.

## Variables de entorno
No se versiona ningún `.env*` ni `.example`: cada quien crea sus `.env.*.local` (ignorados por git) con esta tabla. Secretos: `openssl rand -base64 48`.

**`apps/api`**

| Variable | Dev | Prod | Notas |
|---|---|---|---|
| `NODE_ENV` | requerida | requerida | `development` \| `production` \| `test` |
| `PORT` | opcional (4000) | la inyecta Railway | |
| `JWT_SECRET` | requerida | requerida | ≥ 48 caracteres |
| `JWT_REFRESH_SECRET` | requerida | requerida | ≥ 48 caracteres, distinta de la anterior |
| `ENCRYPTION_KEY` | requerida | requerida | ≥ 32 caracteres (cifra el secreto 2FA en M2) |
| `MONGODB_URI` | requerida | requerida | Con nombre de base antes del `?`; contraseña URL-encoded |
| `CLIENT_URL` | opcional (`http://localhost:3000`) | requerida | Origen del web (CORS + `verifyOrigin`) |
| `TRUST_PROXY_HOPS` | opcional (0) | requerida | Saltos de proxy de confianza; confirmar con `x-forwarded-for` en el primer deploy |
| `RATE_LIMIT_ENABLED` | opcional (`false`) | opcional (`true`) | Interruptor explícito del rate limit |

**`apps/web`**: `NEXT_PUBLIC_API_URL` (pública por diseño; se fija en build, exige `ARG` y redeploy para cambiarla). Nunca secretos en `NEXT_PUBLIC_*`.

## Despliegue en Railway (runbook)
Un proyecto, dos servicios (`api`, `web`) desde el mismo repo, raíz del repo como contexto de build.

| Ajuste | api | web |
|---|---|---|
| Root Directory | `/` (vacío) | `/` (vacío) |
| `RAILWAY_DOCKERFILE_PATH` | `apps/api/Dockerfile` | `apps/web/Dockerfile` |
| Custom Start Command | **vacío** | **vacío** |
| Healthcheck | `/api/v1/health/ready` | `/api/health` |
| Restart policy | On failure | On failure |

Orden: (1) Atlas: usuario dedicado `readWrite`, URI con nombre de base. (2) Generar secretos tú mismo y pegarlos en el dashboard, nunca por chat. (3) **Hacer push** antes de desplegar (Railway construye lo que hay en GitHub). (4) Desplegar la API y esperar el healthcheck. (5) DNS: `api.` DNS-only (sin proxy) y `www.` al web, mismo dominio registrable por la cookie `SameSite=strict`. (6) Confirmar `TRUST_PROXY_HOPS`. Notas de campo completas: `~/.claude/standards/RAILWAY_DEPLOYMENT_NOTES.md`.

## Pendientes de despliegue
- Cuentas y dominio: Atlas, Railway, DNS, y después Cloudinary, Resend, Telegram y Sentry (según milestone).
- Pre-deploy `sync-indexes` de la API (se agrega con el primer modelo, M2).
- Confirmar `TRUST_PROXY_HOPS` con logs reales.
- Backups de Atlas (el plan gratuito no los trae).
- Plan de Railway elegido antes de lanzar (el trial se apaga).
