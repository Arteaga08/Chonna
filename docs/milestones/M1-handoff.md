# M1 — Cimientos: traspaso a M2 (Auth + 2FA)

Rama: `feat/m1-foundations` (sin commitear al momento de escribir esto).

## Qué quedó hecho
- **Monorepo pnpm** (`@chonna/api`, `@chonna/web`, `@chonna/shared`), Node 22, pnpm 11.18, TS estricto + `noUncheckedIndexedAccess`, ESLint flat, Prettier, `.editorconfig`, `.dockerignore`.
- **`packages/shared`**: `ApiResponse*`, `PaginationMeta`, `ListQuery`, `ErrorCode` (solo `ORIGIN_NOT_ALLOWED`).
- **`apps/api`**: `buildEnv()`/`env` fail-fast congelado, db con retry/backoff, pino con redacción, CORS con whitelist única, cadena de middleware completa (`helmet → log → cors → json 10kb → cookieParser → mongoSanitize → sanitizeInput → verifyOrigin → rateLimit → /api/v1 → notFound → errorHandler`), utils (`AppError`, `asyncHandler`, `sendResponse`, `parseListQuery`/`buildMeta`/`escapeRegex`, `replaceRequestQuery`), `GET /api/v1/health` y `/health/ready`, `server.ts` con graceful shutdown.
- **Tests**: Vitest + supertest + mongodb-memory-server, 36 tests en 6 archivos.
- **`apps/web`**: shell Next 16 + Tailwind v4 con los tokens de color de `DESIGN.md`, `cursor: pointer` global, `/api/health` para Railway.
- **Dockerfiles** de api y web (Railway), `README.md` con runbook y tabla de variables, `PRODUCT.md` (impeccable teach, registro `brand`).

## Decisiones
| Tema | Decisión |
|---|---|
| Hosting | Railway, 2 servicios con Dockerfile, raíz del repo como contexto |
| Archivos env | Solo `.env.*.local` ignorados (api y web, dev y prod); **sin `.example`**; las variables se documentan en la tabla del README |
| `loadEnv` | Ya exige `JWT_SECRET`/`JWT_REFRESH_SECRET` (≥48) y `ENCRYPTION_KEY` (≥32); `MONGODB_URI` con nombre de base explícito; `CLIENT_URL` y `TRUST_PROXY_HOPS` en prod; `RATE_LIMIT_ENABLED` explícito |
| Mongoose | **9.x**, no 8: `pnpm audit` marcaba crítico/alto/moderado en el `mongodb` 6.x que trae Mongoose 8 y el parche solo existe en `mongodb` ≥ 7.8 |
| Sentry | Fuera de M1 |
| Joi / `validate` | Fuera de M1 (ningún endpoint recibe input); entra con el primer endpoint de M2 |
| Tests de Mongo | `MongoMemoryServer` standalone; cambiar a `MongoMemoryReplSet` si M2/M3 usan transacciones |
| Web | Solo tokens de color; sin fuentes ni diseño de secciones |
| Express 5 | Parser de query "simple": no anida, `price[$gt]` queda como clave plana inerte |

## Verificación (resultados reales)
`pnpm typecheck` ✔ · `pnpm lint` ✔ · `pnpm test` ✔ (36/36) · `pnpm build` ✔ · `pnpm format:check` ✔ · `pnpm audit --prod` → sin vulnerabilidades conocidas · `docker build` de ambas imágenes ✔ (la de la API falla rápido sin `JWT_SECRET`) · API real contra mongod efímero: `/health` 200, `/health/ready` 200, 404 en ruta inexistente, apagado ordenado con SIGTERM · web `standalone`: `/api/health` 200 y `/` 200 · `git check-ignore` confirma los cuatro `.env.*.local` ignorados · `grep` de `<select`/`type="date"`/`<details` vacío.

Para repetir: `pnpm install && pnpm verify && pnpm audit --prod`.

## Pendientes para M2 y siguientes
- **M2**: `validators/` + middleware `validate` (Joi `stripUnknown`), modelos `User`/`Session`/`AuditLog`, `protect`/`restrictTo`, `utils/crypto.ts` (AES-256-GCM), `utils/client-ip.ts`, limiter de login, scripts de admin y `sync-indexes` (más el pre-deploy en Railway). TDD obligatorio. Ampliar `ErrorCode` y la lista de redacción del logger (`twoFactorCode` ya está).
- Sentry (`config/sentry.ts` + hook de logger) cuando se decida.
- Fuentes web: Lemon Display y Yanone Kaffeesatz (Google Fonts); Sailors y StoryBook Rough esperan licencia web. Logo/isotipo en SVG.
- `DESIGN.md` y `PRODUCT.md` quedaron fuera de Prettier (`.prettierignore`); `pnpm format` los reescribiría.
- Pendientes de despliegue: ver el README.
