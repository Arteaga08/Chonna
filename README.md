# Chonna Estudio Creativo

Sitio de la agencia (@chonna.ec, Durango, MX), API y panel admin. Monorepo pnpm:

| Ruta | Qué es |
|---|---|
| `apps/api` | API Express 5 + TypeScript estricto + Mongoose 9 (`/api/v1`) |
| `apps/web` | Next.js 16 (App Router) + Tailwind v4: sitio público y panel admin |
| `packages/shared` | Contrato tipado compartido (`ApiResponse`, `ListQuery`, `ErrorCode`, tipos de dominio, etiquetas en español, tags de caché) |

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
| `ENCRYPTION_KEY` | requerida | requerida | ≥ 32 caracteres (cifra el secreto 2FA con AES-256-GCM) |
| `AUDIT_IP_HMAC_KEY` | requerida | requerida | ≥ 32 caracteres, distinta de las demás (la IP del audit se guarda como HMAC) |
| `MONGODB_URI` | requerida | requerida | Con nombre de base antes del `?`; contraseña URL-encoded |
| `CLIENT_URL` | opcional (`http://localhost:3000`) | requerida | Origen del web (CORS + `verifyOrigin`) |
| `TRUST_PROXY_HOPS` | opcional (0) | requerida | Saltos de proxy de confianza; confirmar con `x-forwarded-for` en el primer deploy |
| `RATE_LIMIT_ENABLED` | opcional (`false`) | opcional (`true`) | Interruptor explícito del rate limit |
| `COOKIE_SECURE` | opcional (`false`) | opcional (`true`) | Flag `Secure` de las cookies de sesión; en producción `false` aborta el arranque |
| `COOKIE_DOMAIN` | no fijar | no fijar | Con el proxy del panel (M4) las cookies son de primera parte del web: se dejan host-only. Solo haría falta si el navegador llamara a `api.` directo |
| `INTERNAL_API_TOKEN` | opcional | **requerida** | ≥ 48 caracteres, el mismo valor que en `apps/web`. Solo con él se confía en `x-client-ip` del servidor web (el proxy del panel lo manda siempre) |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | opcionales (sin ellas, subir medios responde 503) | requeridas | La subida de imágenes es un flujo central: sin ellas la API no arranca en producción |
| `CLOUDINARY_FOLDER` | opcional (`chonna/development`) | opcional (`chonna/production`) | Carpeta raíz de los medios en Cloudinary |
| `RESEND_API_KEY` | opcional | opcional | Correo de avisos de leads. Sin ella el aviso solo queda en el log (fail-soft) |
| `RESEND_FROM_EMAIL` | opcional (`onboarding@resend.dev`) | opcional | En producción, un remitente de un dominio verificado en Resend |
| `ADMIN_ALERT_EMAIL` | opcional | opcional | Destinatarios del aviso de lead, separados por coma |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | opcionales | opcionales | Aviso de lead por Telegram (bot de BotFather). Sin ellas, `warn` al arrancar y el aviso solo queda en el log |
| `WEB_REVALIDATE_URL` | opcional | opcional | URL de `POST /api/revalidate` del web (p. ej. `https://www.dominio.mx/api/revalidate`) |
| `REVALIDATE_SECRET` | opcional | opcional | ≥ 48 caracteres, **idéntica** en api y web. Sin ella (o sin la URL) el sitio no se revalida al editar |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_FIRST_NAME`, `SEED_ADMIN_PATERNAL_LAST_NAME`, `SEED_ADMIN_MATERNAL_LAST_NAME` | solo para el seed | solo para el seed | La contraseña: ≥ 12 caracteres, ≤ 72 bytes, sin tu correo. Quítalas del entorno después del seed |

**`apps/web`** (todas solo del servidor, nunca `NEXT_PUBLIC_*`; se leen al primer request, no en el build)

| Variable | Dev | Prod | Notas |
|---|---|---|---|
| `API_INTERNAL_URL` | requerida (`http://localhost:4000`) | requerida | Base de la API para el proxy `/api/v1/*` y las lecturas de los Server Components. En Railway, la URL privada del servicio `api` |
| `INTERNAL_API_TOKEN` | opcional | **requerida** | ≥ 48 caracteres, igual que en la API. Sin ella la API ve la IP del servidor web, no la del visitante |
| `TRUST_PROXY_HOPS` | opcional (0) | **requerida** | Proxies de confianza delante del web (Railway = 1). Define qué entrada de `x-forwarded-for` es la IP del visitante |
| `REVALIDATE_SECRET` | opcional | opcional | La misma que en la API (≥ 48); habilita `POST /api/revalidate` |
| `NEXT_PUBLIC_API_URL` | opcional | opcional | Pública por diseño; se fija en build (`ARG` + redeploy). El panel no la usa: habla con la API por el proxy del mismo origen |

Con el proxy, las cookies de sesión son de primera parte del dominio del web: **`COOKIE_DOMAIN` no se fija** ni en dev ni en prod. Nunca secretos en `NEXT_PUBLIC_*`.

## Despliegue en Railway (runbook)
Un proyecto, dos servicios (`api`, `web`) desde el mismo repo, raíz del repo como contexto de build.

| Ajuste | api | web |
|---|---|---|
| Root Directory | `/` (vacío) | `/` (vacío) |
| `RAILWAY_DOCKERFILE_PATH` | `apps/api/Dockerfile` | `apps/web/Dockerfile` |
| Custom Start Command | **vacío** | **vacío** |
| Healthcheck | `/api/v1/health/ready` | `/api/health` |
| Restart policy | On failure | On failure |

Orden: (1) Atlas: usuario dedicado `readWrite`, URI con nombre de base. (2) Generar secretos tú mismo y pegarlos en el dashboard, nunca por chat. (3) **Hacer push** antes de desplegar (Railway construye lo que hay en GitHub). (4) Desplegar la API y esperar el healthcheck. (5) DNS: `api.` DNS-only (sin proxy) y `www.` al web, mismo dominio registrable por la cookie `SameSite=strict`. (6) Confirmar `TRUST_PROXY_HOPS`. (7) **Pre-deploy Command de la API: `node dist/scripts/sync-indexes.js`** (crea los índices únicos y TTL antes de cortar tráfico; si falla, el deploy se aborta). (8) Servicios iniciales: `railway run node dist/scripts/seed-services.js`. (9) Primer admin: con las variables `SEED_ADMIN_*` puestas, `railway run node dist/scripts/seed-admin.js --force`; el admin enrola su 2FA en el primer login. **Entrega las credenciales y enrola de inmediato** (tras un seed o un `2fa:reset-admin`, quien conozca la contraseña primero puede registrar su propio 2FA). Notas de campo completas: `~/.claude/standards/RAILWAY_DEPLOYMENT_NOTES.md`.

## Scripts de admin (API)
Todos corren sobre `dist/` en producción (`railway run …`) y con `tsx` en local (`pnpm --filter @chonna/api <script>:dev`).

| Script | Qué hace |
|---|---|
| `seed:admin` / `seed:admin:prod` | Crea el admin desde `SEED_ADMIN_*`. Idempotente: en producción exige `--force` y, si el admin ya existe, `--overwrite-existing` (que además revoca sus sesiones) |
| `2fa:reset-admin` | `--email=…` borra el 2FA de un admin y revoca sus sesiones (dispositivo perdido o cuenta bloqueada); enrola de nuevo en su siguiente login |
| `2fa:revoke-admins-without` | Cierra de inmediato las sesiones de admins sin 2FA (correr después de desplegar, nunca antes) |
| `sync-indexes` | `createIndexes()` + reporte de índices sobrantes; solo con `--prune` los borra |
| `seed:services` / `seed:services:prod` | Carga los 5 servicios actuales. Idempotente y no destructivo: solo inserta los que no existen (por slug) y nunca pisa lo editado en el panel, por eso no pide `--force` |

## Pendientes de despliegue
- Cuentas y dominio: Atlas, Railway, DNS, Cloudinary, Resend (dominio verificado), bot de Telegram; Sentry queda para un milestone posterior.
- Configurar el Pre-deploy Command `node dist/scripts/sync-indexes.js` en el servicio de la API (ya existe el script).
- Confirmar `TRUST_PROXY_HOPS` con logs reales.
- Backups de Atlas (el plan gratuito no los trae).
- Plan de Railway elegido antes de lanzar (el trial se apaga).
