# M2 — Auth + seguridad: traspaso a M3 (Dominio)

Rama: `feat/m2-auth` (sin commitear al momento de escribir esto). Plan: `docs/superpowers/plans/2026-12-23-m2-auth.md`.

## Qué quedó hecho
- **Modelos**: `User` (solo admins, nombre en tres campos, `password` y `twoFactor.secret` con `select:false`, bcrypt 12), `Session` (refresh guardado como HMAC, TTL por `expiresAt`, `familyId`, `compromisedAt`), `AuditLog` (append-only: update/replace/delete lanzan). `models/index.ts` lista los tres para `sync-indexes`.
- **Login en dos pasos, sin sesión hasta el TOTP**: `POST /auth/login` solo entrega una cookie pendiente (5 min). `pending_2fa` (cuenta con 2FA) y `pending_2fa_setup` (cuenta sin 2FA) son `purpose` distintos a propósito: el segundo nunca sirve para responder un reto ni el primero para reenrolar.
- **2FA**: secreto AES-256-GCM, enrolamiento en dos pasos con QR (`/auth/2fa/enroll/begin|complete`), `begin` idempotente 15 min; bloqueo por cuenta (5 intentos/15 min → 15 min, el 6º bloquea incluso con el código correcto), reserva atómica del intento con update en pipeline, anti-replay con `lastUsedStep`.
- **Sesiones**: access JWT 15 min (HS256 fijo), refresh opaco 30 días deslizante; rotación atómica con `findOneAndUpdate`; reuso de un token rotado compromete la familia entera (+ audit `SESSION_REUSE_DETECTED`, una vez por incidente); `logout`, `logout-all` (sube `sessionVersion`, mata los access vivos), `GET /auth/me`.
- **Middlewares**: `protect` (cookie → JWT → usuario → `sessionVersion` → 2FA activo), `restrictTo`, `validate` (Joi `stripUnknown`, mensajes en español, cuerpo ausente = 400), rate limiters (login por IP 10, por correo+IP 5, techo por correo 30, 2FA 10 por cuenta del token pendiente; solo cuentan fallos en login).
- **Utils**: `crypto`, `jwt`, `cookies`, `client-ip`. **Audit**: best-effort, sin correo ni IP en claro (IP como HMAC), `userAgent` ≤ 200.
- **Scripts** (`apps/api/src/scripts`): `seed-admin`, `reset-admin-two-factor`, `revoke-admins-without-2fa`, `sync-indexes`, con scripts en `package.json` y sección en el README. Pre-deploy de `sync-indexes` agregado al runbook de Railway.
- **`packages/shared`**: `UserRole`, `AuthAction`, `ErrorCode` ampliado, tipos `PublicUser`, `LoginResponse`, `TwoFactorEnrollment`, `AuthSessionResponse`.

## Decisiones
| Tema | Decisión |
|---|---|
| TTL | Access 15 min · refresh 30 días deslizante (constantes en `env`, no variables) |
| Contraseña | ≥ 12, ≤ 72 bytes, sin composición, sin la parte local del correo. Solo la exige el seed |
| Bloqueo 2FA | 5 intentos / 15 min → bloqueo 15 min; código reusado cuenta como fallo |
| Tests | `MongoMemoryServer` standalone (la rotación es atómica por documento, no hay transacciones) |
| Audit login | Éxitos y fallos; correo inexistente = evento sin actor; sin correo ni IP en claro |
| Refresh en BD | HMAC con `JWT_REFRESH_SECRET` |
| otplib | **v13** (no v12 de la referencia): `epoch` en **segundos**, `verifySync` → `{valid, delta, timeStep}` |
| Carrera de dos refresh | Pueden rechazarse **ambos** (el perdedor compromete la familia y el ganador lo detecta antes de responder). Es el resultado seguro; el invariante probado es: máximo un éxito, ninguna sesión viva |
| Nuevas variables | `AUDIT_IP_HMAC_KEY` (requerida), `COOKIE_SECURE`, `COOKIE_DOMAIN`, `INTERNAL_API_TOKEN` (opcionales), `SEED_ADMIN_*` |
| pnpm | `bcrypt` agregado a `allowBuilds` en `pnpm-workspace.yaml` (módulo nativo) |

## Revisión de código (hallazgos)
Revisor independiente: sin bypass de 2FA ni de sesión. Corregido con test primero: (1) un refresh en carrera con logout-all / reset de 2FA / seed podía dejar una sesión viva → `Session.sessionVersion` y `refreshSession` la rechaza si ya no coincide con la del usuario; (2) `enableTwoFactor` ahora exige la ventana de 15 min y se ata al secreto verificado (filtro por ciphertext; sin test de carrera propio, solo el de ventana); (3) `Cache-Control: no-store` en todo `/auth`; runbook: entregar credenciales y enrolar de inmediato.

Decidido no tocar (menores): `redact` del logger cubre un solo nivel (`*.x`) y hoy nada loguea cuerpos; logout seguido de refresh con el mismo token se audita como reuso (falso positivo seguro); el refresh deslizante no tiene tope absoluto de vida (decisión tomada, ver tabla).

## Verificación (resultados reales)
`pnpm typecheck` ✔ · `pnpm lint` ✔ · `pnpm build` ✔ · `pnpm format:check` ✔ · `pnpm audit --prod` → sin vulnerabilidades · API: 27 archivos / **198 tests** ✔ (suite completa estable en corridas repetidas; la imagen Docker se verificó antes de los últimos cambios de la revisión, que no tocan dependencias) · `docker build` de la API ✔ y `bcrypt` carga dentro de la imagen · prueba manual contra mongod efímero (login → QR → enrolar → `/me` → refresh → reuso del refresh viejo → login con 2FA → replay → logout-all → access previo muerto) ✔; en el log no aparecen correo, contraseña, claves ni JWT, y la auditoría no guarda correo ni IP.

Para repetir: `pnpm install && pnpm verify && pnpm format:check && pnpm audit --prod`.

Nota honesta: una vez, corriendo 4 copias de `session.service.test.ts` a la vez, fallaron 2 tests por corrida y no volvió a reproducirse (ni 4 en paralelo, ni la suite completa ×3). No se encontró causa; si reaparece, revisar primero timeouts por carga.

## Para M3 (Dominio) y M4 (Panel)
- Rutas admin: `router.use(protect, restrictTo(UserRole.ADMIN))`, sin rate limit (lo dice el spec). `req.user = { id, role }` está tipado en `src/types/express.d.ts`.
- Auditar acciones de dominio: ampliar `AuthAction` (o crear un enum de dominio) y el enum del modelo `AuditLog`; hoy `recordAudit` fija `module: "auth"`, hay que parametrizarlo para `GET /admin/audit-logs`.
- Si M3 usa transacciones, pasar los tests a `MongoMemoryReplSet`.
- **M4 / web en otro host**: con web en `www.` y API en `api.` hay que fijar `COOKIE_DOMAIN`; el proxy de Next debe mandar `x-internal-token` + `x-client-ip` y entonces `INTERNAL_API_TOKEN` pasa a ser requerida. El guard del panel valida contra `GET /auth/me` con `cache: "no-store"`. El flujo del login es: `login` → `data.next` (`twoFactor` o `twoFactorSetup`) → `2fa/verify` o `2fa/enroll/begin` (QR y `manualEntryKey`) + `2fa/enroll/complete`. Errores con `code` estable (`ErrorCode`) y `errors` por campo en español.
- Rate limiter en `MemoryStore`: válido con una sola instancia; migrar a Redis antes de escalar.
- Sentry sigue fuera (decisión pendiente). Fuentes y logo siguen pendientes de M4/M5.

## Pendientes de despliegue
Ver el README: pre-deploy `node dist/scripts/sync-indexes.js`, primer admin con `seed-admin.js --force` (y quitar `SEED_ADMIN_*` del entorno después), `TRUST_PROXY_HOPS` por confirmar con logs reales.
