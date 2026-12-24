# M3 — Dominio: traspaso a M4 (Panel admin)

Rama: `feat/m3-domain` (sin commitear al momento de escribir esto). Plan: `docs/superpowers/plans/2026-12-23-m3-domain.md`.

## Qué quedó hecho
- **Settings** (singleton `_id: "global"`): sección `contact` (whatsapp, email, instagram, tiktok, facebook, linkedin). La lectura nunca escribe. `PATCH /admin/settings/contact` es parcial: `null` o `""` limpian un campo. Cada escritura genera una entrada de audit con `section` y los **nombres** de los campos (sin valores) y revalida `settings`.
- **Services**:
  - CRUD y reordenamiento (permutación exacta o 409 `ORDER_MISMATCH`). La portada sale del registro de medios.
  - El slug se deriva al crear y **no cambia al renombrar**.
  - Borrado: 409 `SERVICE_IN_USE` si un proyecto o lead lo usa (para ocultarlo, `isActive=false`).
  - Seed idempotente `seed:services` con los 5 servicios (solo inserta los que faltan; nunca pisa lo editado en el panel).
- **Projects** (caso de estudio):
  - Estados `draft | published | archived`.
  - Publicar exige title, services ≥1 (y que existan), client.name, year, summary y cover. Si falta algo, 422 `PROJECT_NOT_PUBLISHABLE` con `errors` por campo.
  - Mientras está **publicado**, una edición que lo deje incompleto también responde 422 (hay que archivarlo antes).
  - `publishedAt` se fija solo la primera vez. El slug sigue al título hasta la primera publicación y luego se congela.
  - Borrado solo en draft o archived.
  - Galería: imagen, video o link; máximo 30; agregar, quitar y reordenar por permutación exacta.
  - Todas las transiciones son un update condicional atómico.
- **Medios**:
  - Colección `Media` = registro de lo subido o verificado. Services y Projects reciben `{ mediaId, alt }` y el servidor copia el `MediaAsset`; nunca se acepta una URL del cliente.
  - Imágenes por API: multer en memoria con máx. 10 MB → magic bytes (JPG/PNG/WEBP) → sharp (rotate, sin EXIF, máx. 2400 px, WEBP calidad 82, techo de 40 MP) → Cloudinary → registro.
  - Videos: `POST /admin/media/video-signature` firma `public_id` (UUID generado por el servidor en `<CLOUDINARY_FOLDER>/projects/videos/`), `allowed_formats` y `overwrite=false`. Luego `POST /admin/media/videos` verifica contra la Admin API (tipo, publicId, MP4/MOV/WEBM, ≤ 100 MB, ≤ 180 s). Si falla, borra best-effort y responde 422.
  - `DELETE /admin/media/:id` responde 409 `MEDIA_IN_USE` si algo lo usa.
- **Leads**:
  - `POST /leads` público: limiter 10/15 min por IP (antes de validar), Joi `stripUnknown` + xss global, honeypot `website` (mismo 201, sin guardar ni avisar). El servicio debe existir y estar activo. Sin IP guardada.
  - Admin: lista paginada con filtros status, service, from/to y búsqueda escapada en nombre, correo y empresa; orden `-createdAt` (por defecto) o `createdAt`.
  - Detalle con `statusHistory` (actor y fecha, tope de 50).
  - `PATCH /admin/leads/:id/status`: new→contacted→archived→new, atómico; cualquier otro salto da 409.
- **Notificaciones**:
  - Telegram (`createNotifier`, fetch con 5 s de timeout, texto plano, recorte a 4096) y correo Resend (`sendEmail`) a `ADMIN_ALERT_EMAIL` (lista separada por comas).
  - **Ambos llevan el lead completo** más el enlace `CLIENT_URL/admin/leads/:id`.
  - Fail-soft: cada canal con su propio `.catch()`. Sin credenciales, el stub loguea solo el tipo de aviso. El token de Telegram nunca llega al log.
- **Revalidación**:
  - La API llama `WEB_REVALIDATE_URL` con el header `x-revalidate-secret` (fire-and-forget, 5 s, nunca lanza).
  - El web tiene `POST /api/revalidate`: secreto comparado con sha256 + `timingSafeEqual`, lista cerrada de tags (`services`, `projects`, `settings`, `project:<slug>`, máx. 20) y `revalidateTag(tag, { expire: 0 })`.
- **Audit**: `recordAudit` recibe `module` (`AuditModule`) como requerido. `AdminAction` cubre el dominio. `GET /admin/audit-logs` es paginado, con filtros module, action, actorId y from/to, y nunca expone `ipHash` ni userAgent.
- **Router admin**: `routes/admin/index.ts` aplica `protect + restrictTo(ADMIN)` y `Cache-Control: no-store`, sin rate limit. Body JSON de 64 kb solo bajo `/api/v1/admin`; el resto sigue en 10 kb.
- **`packages/shared`**:
  - Enums: `ProjectStatus`, `LeadStatus`, `MediaResourceType`, `MediaItemType`, `ImageFolder`, `AuditModule`, `AdminAction`, y `ErrorCode` ampliado.
  - Tipos de dominio (`Public*`/`Admin*`, `MediaAsset`, `MediaItem`, `VideoUploadSignature`, `AuditLogEntry`…).
  - `PROJECT_STATUS_LABELS`, `LEAD_STATUS_LABELS`, `MEDIA_LIMITS`, `CacheTag`, `projectTag`, `isValidCacheTag`.

## Decisiones
| Tema | Decisión |
|---|---|
| Campos de Project | Los del spec, sin cambios |
| Límites | Imagen 10 MB → 2400 px WEBP; video MP4/MOV/WEBM ≤ 100 MB y ≤ 180 s; galería ≤ 30; métricas ≤ 6 |
| Huérfanos | Al reemplazar, quitar o borrar al dueño, cada asset que ya nadie usa sale del registro y de Cloudinary (best-effort, después de escribir en BD; si falla, solo `warn` con el publicId). Sin job de limpieza |
| Avisos | Telegram y correo con el lead completo; nada al prospecto |
| Borrado | Servicio restringido (409 si está en uso); proyecto solo draft/archived |
| Tests | `MongoMemoryServer` standalone: no hay transacciones (todo es atómico por documento) |
| Sentry | Fuera |
| Fechas `from`/`to` | Una fecha sola (`YYYY-MM-DD`) se lee en hora de México (UTC−6): `from` = inicio del día, `to` = fin del día. Un ISO completo pasa tal cual |
| Variables nuevas | Cloudinary requerida en prod (`CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET`, `CLOUDINARY_FOLDER` opcional). Opcionales siempre: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ADMIN_ALERT_EMAIL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `WEB_REVALIDATE_URL`, `REVALIDATE_SECRET` (≥ 48, igual en api y web). Al arrancar hay un `warn` por cada canal faltante |
| Dependencias | `cloudinary`, `multer` (+`@types/multer`), `sharp`, `resend` |

## Revisión de código (hallazgos)
Hubo un revisor independiente. Lo que salió bien: visibilidad pública, medios solo del registro, verificación de videos, orden honeypot/limiter, secreto de revalidación y transiciones atómicas.

Corregido con test primero:
1. **Crítico:** editar un proyecto publicado podía dejarlo sin portada o año, y el listado público respondía 500. Ahora es 422 mientras está publicado. Además, el listado público omite y loguea un documento malformado en vez de fallar entero.
2. Se firma `overwrite=false`: la misma firma ya no puede reemplazar un video después de verificado.
3. La edición es un update condicionado a `status` + `publishedAt`. Si alguien publicó o archivó en medio, responde 409 (cierra la carrera que podía cambiar el slug después de publicar).
4. `to=YYYY-MM-DD` excluía todo ese día; ahora incluye el día completo.
5. Un multipart truncado respondía 500; ahora responde 400 `MEDIA_INVALID_FILE`.

Decidido no tocar y anotado:
- **Carrera al liberar assets:** si un admin asigna el medio X en una pestaña mientras en otra lo quita del último lugar donde se usaba (o lo borra), X puede quedar referenciado pero borrado. Con un solo equipo es improbable. Si se vuelve real, re-verificar `Media.exists` después de escribir, o dar un periodo de gracia antes de borrar.
- **Doble escape:** el sanitizador xss global (política de M1) guarda `<` como `&lt;`, así que en Telegram y en el panel se ve la entidad literal y en el correo queda doble escapado. Es seguro pero feo. Decidir en M4 si el texto libre de leads se exime del xss de entrada y se escapa solo al renderizar.
- Borrar un servicio es check-then-delete (ventana mínima para una referencia colgante; el DTO filtra nulos y publicar la detecta).
- Dos creaciones simultáneas con el mismo título: el índice único responde 409 «Ya existe un registro con ese slug».
- Un bot que llena el honeypot con datos inválidos recibe el 400 de validación (validar va antes del honeypot).

## Verificación (resultados reales)
- `pnpm verify` (typecheck, lint, build y test) ✔ · `pnpm format:check` ✔ · `pnpm audit --prod` → sin vulnerabilidades.
- API: 41 archivos / **339 tests** ✔ (eran 198).
- Prueba manual con la API compilada en `NODE_ENV=production`, contra un mongod efímero:
  - `sync-indexes`; `seed:services` (5 creados, la segunda corrida 0); seed de admin.
  - Login → enrolar 2FA → crear borrador → público 404 → publicar (repetir da 409) → lista pública filtrada por servicio → borrar un publicado da 409 → ajustes de contacto → firma de video → lead (201) → honeypot (201 sin guardar) → lead a contacted (y regresar a new da 409) → audit-logs → 12º envío desde la misma IP da 429 → admin sin sesión da 401.
  - En el log no aparece ningún correo, teléfono, contraseña, mensaje ni secreto.
- Ruta web `/api/revalidate` con `next start` y curl: 401 sin secreto o con secreto incorrecto, 400 con tag inválido o JSON roto, 200 con tags válidos.
- Todo se apagó por puerto.
- **No verificado en vivo** (no hay credenciales en `.env.development.local`): Cloudinary (subida real, firma aceptada por Cloudinary, campo `duration` de la Admin API para videos), Resend y Telegram. Están cubiertos con dobles en los tests. Antes de M4, con cuentas reales:
  - subir una imagen;
  - subir un video directo con la firma (enviando `public_id`, `allowed_formats`, `overwrite=false`, `timestamp`, `api_key` y `signature`) y registrarlo;
  - enviar un lead y ver que llegan los dos avisos.
- **Si `duration` no viene en la respuesta de la Admin API**, todo registro de video falla (fail-closed): revisar `cloudinary-provider.ts#getVideoResource`.

Para repetir: `pnpm install && pnpm verify && pnpm format:check && pnpm audit --prod`.

## Para M4 (Panel)
- **Flujo de medios**:
  1. `POST /admin/media/images` (multipart: `file` + `folder` ∈ services|projects|clients) devuelve un `MediaRecord`.
  2. Para videos: firma → subir directo a `uploadUrl` con exactamente los campos firmados → `POST /admin/media/videos { publicId }`.
  3. Luego se asocia con `{ mediaId, alt }` en el servicio o proyecto (`alt` es obligatorio para imágenes; el error llega en `errors["cover.alt"]`, etc.).
  4. Los límites para validar antes de subir están en `MEDIA_LIMITS` de shared.
- **Errores**: siempre `{ code, errors }`, con mensajes en español listos para mostrar inline. Códigos nuevos: `RESOURCE_NOT_FOUND`, `INVALID_STATUS_TRANSITION`, `PROJECT_NOT_PUBLISHABLE`, `SERVICE_IN_USE`, `MEDIA_*`, `GALLERY_FULL`, `ORDER_MISMATCH`. Ante `ORDER_MISMATCH`, o el 409 de «cambió mientras editabas», recargar la vista.
- **Listados**: `meta { total, page, limit, pages }`. Leads: filtros status, service, from/to (fecha sola en hora de México), search, sort. Proyectos: status, service, featured, search. Audit: module, action, actorId, from/to.
- **Panel de leads**: transiciones válidas new→contacted, contacted→archived, archived→new (ofrecer solo esas). Etiquetas en `LEAD_STATUS_LABELS`.
- **Enlace de los avisos**: apunta a `/admin/leads/:id`; esa ruta debe existir en el panel.

## Para M5 (Sitio público) — riesgos y contratos
- **Tags de caché**: el web debe etiquetar sus fetch con los tags de `CacheTag`. El detalle de un proyecto lleva **`projects` y `project:<slug>`**, porque los cambios de servicios solo revalidan `projects` y `services`.
- **Rate limit global vs. ISR**: todas las lecturas server-side del web salen de la IP del servidor web y comparten el limiter global de 300/15 min. El web debe mandar `x-internal-token` + `x-client-ip`, o hay que eximir esas llamadas.
- **Formulario de contacto**:
  - Enviar `privacyAccepted: true` y el campo `website` oculto (vacío).
  - Tomar los servicios de `GET /services` (id).
  - Mostrar el mensaje del 201 tal cual.
  - El aviso de privacidad sigue pendiente (M5).

## Pendientes de despliegue
- Cuentas: Cloudinary, Resend (dominio verificado; `RESEND_FROM_EMAIL` de ese dominio) y bot de Telegram. Poner `REVALIDATE_SECRET` igual en api y web, y `WEB_REVALIDATE_URL`.
- Después de `sync-indexes`, correr `node dist/scripts/seed-services.js` una vez (ya está en el runbook del README).
- Siguen los pendientes de M2: `TRUST_PROXY_HOPS`, el limiter en memoria (pasar a Redis antes de escalar) y `COOKIE_DOMAIN` con web y API en subdominios.
