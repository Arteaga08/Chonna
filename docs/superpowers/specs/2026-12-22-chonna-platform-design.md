# Chonna Estudio Creativo — Diseño de la plataforma (spec)

Fecha: 2026-12-22 · Estado: pendiente de revisión del usuario

## Contexto
Sitio para la agencia **Chonna Estudio Creativo** (@chonna.ec, Durango, MX). Muestra sus servicios
(Marketing, Campañas UGC, Branding, Manejo de redes sociales, Desarrollo web) con un portafolio de
casos por servicio, recibe prospectos (WhatsApp/redes + formulario) y tiene un panel admin para
administrar servicios, portafolio, leads y datos de contacto. El repo está vacío (solo `README.md`).
Se trabaja **por fases y sección por sección**, nunca todo de golpe. El diseño visual parte de fotos de
inspiración que mandará el usuario, siempre adaptadas al manual de identidad. Orden confirmado:
estructura → backend + seguridad → panel → frontend público.

Estándares aplicados (leídos completos): PROJECT, BACKEND_ARCHITECTURE, BACKEND_SECURITY, FRONTEND,
DASHBOARD, ECOMMERCE (solo stack, monorepo, cadena de middleware, hardening, notificaciones, uploads;
nada de órdenes/pagos/inventario) y RAILWAY_DEPLOYMENT_NOTES.

## Identidad de marca (manual de identidad, 2026-11-09)
- Colores: azul `#0B369A` (primario), naranja `#FF9417`, magenta `#DB0E9B`, crema `#F7E9D7` (fondo claro), negro `#010000`.
- Tipografías: Lemon Display (títulos), StoryBook Rough (acentos manuscritos), Sailors (etiquetas en mayúsculas),
  Yanone Kaffeesatz (texto condensado). Regla: **máximo 2 familias por pieza**.
- Elementos: mancha ondulada (forma del logo), bloques píldora, destellos de 4 puntas, hélices y doodles,
  subrayados y encerrados a mano. Maximalista, colores vivos.
- Logo: "chonna." en la mancha azul; monograma "c." (naranja/azul/magenta); isotipo cactus-cámara
  (3 brazos = 3 mentes, cactus = raíces mexicanas, cámara = contenido). Mínimo 180 px en digital,
  zona libre = alto de la estrella, sin deformar, sin sombras ni efectos.
- Voz: algo casual, atrevida, ingeniosa, muy expresiva, juvenil sin ser infantil.
- Se documenta en `DESIGN.md` del repo (tokens), como piden FRONTEND_GUIDELINES.

## Stack (bloqueado por estándares)
Monorepo pnpm: `apps/api` (Node + **Express 5**, TS strict + `noUncheckedIndexedAccess`, capas estrictas),
`apps/web` (**Next.js App Router** + Tailwind v4: grupos `(site)` público y `admin` panel),
`packages/shared` (contrato: tipos, enums, `ApiResponse`, etiquetas en español).
MongoDB Atlas + Mongoose · Cloudinary (+ `sharp`) · Resend (correo) · Telegram (alertas internas) ·
Sentry · pino · Joi `stripUnknown` · Vitest + supertest + mongodb-memory-server · Railway (2 servicios + Dockerfiles).

## Decisiones confirmadas
| Tema | Decisión |
|---|---|
| Portafolio | **Caso de estudio flexible**, un solo modelo para los 5 servicios; se ajustan campos con las referencias del frontend |
| Servicios | **Editables desde el panel**; los 5 actuales entran por seed |
| Admins | Cuentas **inyectadas por script** (sin registro), todos con el mismo rol, **2FA TOTP obligatorio** |
| Videos | **Cloudinary** (subida firmada directa desde el navegador) |
| Contacto | Botones WhatsApp/redes **+** formulario con bandeja en el panel |
| Datos de contacto | **Editables** en un documento singleton de Ajustes |
| Leads | Ver + estado `new → contacted → archived` |
| Aviso de lead | **Telegram + correo** a bandeja interna, fail-soft |

## Arquitectura backend (`apps/api/src`)
Capas: `config/` (env `loadEnv` fail-fast congelado, db con retry, logger pino con redacción, cors, cloudinary, sentry)
· `routes/v1` · `controllers/` · `services/` · `models/` · `validators/` (Joi, mensajes en español)
· `middlewares/` · `utils/` (AppError, asyncHandler, sendResponse, parseListQuery/buildMeta, slugify, crypto, client-ip)
· `scripts/` · `app.ts` (`buildApp()`) / `server.ts` (graceful shutdown + handlers de proceso).

Cadena de middlewares: `helmet → cors(whitelist+credentials) → express.json({limit:'10kb'}) → cookieParser →
mongoSanitize → sanitizeInput (xss) → verifyOrigin → rateLimit global → routers → notFound → errorHandler`.

### Auth admin (portar de `~/Documents/esencia_glow/apps/api/src/`, solo el subconjunto admin)
- `scripts/seed-admin.ts` (idempotente, `--force` en prod, `--overwrite-existing`), `scripts/reset-admin-two-factor.ts`,
  `scripts/revoke-admins-without-2fa.ts`, `scripts/sync-indexes.ts`.
- `services/two-factor.service.ts` (secreto AES-256-GCM `select:false`, enrolamiento forzado en dos pasos,
  bloqueo por intentos, anti-replay con `lastUsedStep`), `services/auth.service.ts` (login → reto 2FA o enrolamiento),
  `services/session.service.ts` (access corto + refresh rotativo atómico, revocación por familia, logout-all).
- `middlewares/protect.ts`, `middlewares/rate-limit.ts`, `utils/crypto.ts`, `utils/client-ip.ts`,
  `models/{user,session,audit-log}.model.ts`, `services/audit.service.ts`.
- Se quitan: registro, verificación de correo, recuperación de contraseña, direcciones, wishlist, campos de cliente.

### Modelos de dominio
- **Service**: `name`, `slug` (derivado), `tagline`, `description`, `coverImage: MediaAsset?`, `order`, `isActive`.
- **Project** (caso de estudio): `title`, `slug` (derivado, único), `services: ObjectId[]` (≥1), `client { name, logo?: MediaAsset }`,
  `year`, `summary`, `challenge`, `solution`, `results`, `metrics: [{label, value}]` (máx. 6),
  `cover: MediaAsset` (imagen o video), `gallery: MediaItem[]` (acotado, ordenado; `image | video | link`),
  `externalUrl?` (https), `status: draft | published | archived`, `featured`, `publishedAt`.
  Índices: `{slug}` único, `{status, services, publishedAt:-1}`, `{featured, status}`.
- **MediaAsset** (subdoc): `publicId`, `resourceType: image | video`, `url`, `width`, `height`, `format`, `bytes`,
  `duration?`, `alt` (requerido para imágenes, a11y).
- **Lead**: `name`, `email`, `phone?`, `company?`, `service?` (ref), `message`, `status` (+ `statusHistory` acotado con actor),
  `privacyAcceptedAt` (requerido; aviso de privacidad, LFPDPPP). Sin IP cruda guardada.
- **Settings** (singleton): sección `contact { whatsapp, email, instagram, tiktok, … }`, un endpoint de escritura por sección
  y una entrada de auditoría por sección.

### Medios (adapter `MediaProvider`, basado en `esencia_glow/apps/api/src/services/{media-provider,cloudinary-provider,upload.service}.ts`)
- **Imágenes**: vía API con multer, límite de tamaño, magic bytes (`utils/image-signature.ts`), `sharp` (resize/webp), `upload_stream`.
- **Videos**: `POST /admin/media/video-signature` (solo admin, firma con folder/tipo/límite fijados en el servidor) → el navegador
  sube directo a Cloudinary → `POST /admin/media/videos` registra el `publicId` **solo después de verificarlo contra la Admin API de
  Cloudinary** (resource_type video, peso ≤ límite configurable, duración, folder esperado). Plan gratis: 100 MB por archivo.
- Borrado de assets reemplazados o huérfanos best-effort.

### Endpoints (`/api/v1`)
- Públicos: `GET /health`, `/health/ready` · `GET /services`, `/services/:slug` · `GET /projects?service=&featured=&page=`, `/projects/:slug`
  (solo `published`) · `GET /settings/public` · `POST /leads` (rate limit ~10/15 min, honeypot, Joi + xss).
- Auth: `POST /auth/login`, `/auth/2fa/verify`, `/auth/2fa/enroll/begin`, `/auth/2fa/enroll/complete`, `/auth/refresh`,
  `/auth/logout`, `/auth/logout-all`, `GET /auth/me` (login 5/15 min).
- Admin (`router.use(protect, restrictTo('admin'))`, sin rate limit): CRUD + reordenar servicios; CRUD de proyectos
  + publicar/archivar + ordenar galería; medios (imagen, firma de video, registro de video, borrar);
  leads (lista paginada/filtrada, detalle, `PATCH` estado); `PATCH /admin/settings/contact`; `GET /admin/audit-logs`.
- Revalidación: al publicar o editar contenido público, la API llama `POST /api/revalidate` del web con **secreto compartido**
  (no cookie), fail-soft.

### Notificaciones
Factories `createMailer()` (Resend) / `createNotifier()` (Telegram, `fetch` con timeout de 5 s). Stub que loguea si faltan credenciales;
ambos opcionales incluso en prod (fail-soft), cada envío con su `.catch()` propio; el lead se guarda siempre.

## Panel admin (`apps/web/src/app/admin`) — DASHBOARD_GUIDELINES re-skineado con los tokens de Chonna
Login + reto 2FA + enrolamiento con QR · shell (Sidebar, TopBar, Breadcrumbs, guard server-side contra `/auth/me`, `noindex`)
· Servicios · Proyectos (editor de caso + gestor de galería con subida de imagen/video y orden) · Leads (tabla/cards + estado)
· Ajustes (contacto) · Actividad (audit log). UI en español, errores inline en lenguaje normal, `cursor: pointer` global.

## Frontend público (`apps/web/src/app/(site)`)
Se diseña **sección por sección** con las fotos de inspiración del usuario y el flujo de skills de UI
(brainstorming → impeccable/emil-design-eng → senior-frontend → SEO). RSC + ISR revalidado por la API.
Rutas base previstas: inicio, `/servicios/[slug]`, `/portafolio`, `/portafolio/[slug]`, contacto. Detalle por sección en su propio ciclo.

## Milestones (cada fase es un milestone)
**Regla de trabajo:** cada milestone se ejecuta con **contexto fresco** (sesión nueva). Cada uno tiene su propio plan
(`docs/superpowers/plans/`), se implementa, se verifica y cierra con una nota de traspaso (`docs/milestones/Mx-handoff.md`: qué quedó
hecho, decisiones, comandos de verificación y lo pendiente) para que el siguiente arranque solo con spec + plan + traspaso.
No se avanza sin verificar el anterior.
1. **Cimientos**: monorepo pnpm, tsconfig/eslint/prettier, `packages/shared`, esqueleto de API (env, db, logger, middlewares,
   utils, health, errorHandler), infraestructura de tests, Dockerfiles, `.env.*.example`, README con runbook, `DESIGN.md`.
2. **Auth + seguridad**: User/Session/AuditLog, login + 2FA + sesiones, scripts de admin. **TDD obligatorio.**
3. **Dominio**: Settings, Services (+ seed), Projects, Medios (imagen/video), Leads + notificaciones + revalidación.
4. **Panel admin**.
5. **Sitio público**, sección por sección.

## Pendientes no bloqueantes (se resuelven en la fase que los necesita)
- Archivos de fuente con licencia web de **Sailors** y **StoryBook Rough** (Lemon y Yanone Kaffeesatz están en Google Fonts). Fase 4/5.
- Logo, isotipo y monograma en SVG. Fase 4.
- Texto del aviso de privacidad. Fase 5.
- Dominio y cuentas de Atlas, Cloudinary, Resend, Telegram y Railway. Para el deploy.

## Verificación
- Spec: sin placeholders ni contradicciones; cada decisión de la tabla aparece reflejada.
- Por fase (en sus planes): `pnpm -r typecheck` (`tsc --noEmit`), `pnpm -r lint`, `pnpm -r test` (Vitest + supertest +
  mongodb-memory-server), `pnpm -r build`, `pnpm audit --prod` sin high/critical. Fase 2 además: tests de login, 2FA
  (enrolamiento, bloqueo, replay), rotación de refresh y revocación. Fase 1: `GET /api/v1/health` responde con el servidor levantado.
