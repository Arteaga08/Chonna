# M4 — Panel admin: traspaso a M5 (Sitio público)

Ramas: `feat/m4-admin-panel` (mergeada) y `feat/m4-closure` (cierre: alt opcional y hallazgos de la revisión). Plan: `docs/superpowers/plans/2026-12-23-m4-admin-panel.md`.

## Qué quedó hecho
- **Integración web ↔ API**: proxy catch-all `app/api/v1/[...path]` (token interno + IP real por `x-client-ip`), clientes de servidor (`lib/server/api.ts`) y de navegador (`lib/client/api.ts`, refresh single-flight), `form-errors` con mensajes humanos, `src/proxy.ts` (guard de `/admin`), noindex y `X-Frame-Options: DENY` en `/admin`. `INTERNAL_API_TOKEN` es requerida en producción (API). Variables nuevas del web en la tabla del README: `API_INTERNAL_URL`, `INTERNAL_API_TOKEN`, `TRUST_PROXY_HOPS`.
- **Panel** (`app/admin`): login con 2FA y enrolamiento, reanudar sesión, shell, Ajustes (contacto), Prospectos (bandeja, detalle, transiciones), Actividad, Servicios (orden, activar, borrar, portada) y Proyectos (lista, editor, publicar/archivar/eliminar, galería con imagen, video y enlaces).
- **Kit UI** propio (`components/ui`): Combobox, DateField, Toggle, Tabs, ConfirmDialog, SortableList (dnd-kit + ↑/↓), Toast, etc. Sin `<select>`, `type="date"` ni `<details>` en todo `src`.
- **Tests web**: Vitest + Testing Library (`pnpm --filter @chonna/web test`), dentro de `pnpm verify`.

## Cosas que M5 debe saber
- **Tipografía**: Yanone Kaffeesatz (UI) y Lemon (títulos), con `next/font`. Es condensada y de x-height baja: el panel usa `html { font-size: 112.5% }`. El sitio público decide su propia escala.
- **Datos del panel**: las páginas (RSC) leen con `apiServer`; los islotes cliente mutan por el proxy. En la pantalla de edición de proyecto el cliente **guarda el proyecto tal como lo devolvió la API** (no depende de `router.refresh()`), para no perder lo tecleado.
- **Doble escape**: la API guarda texto con `xss` (`<`/`>` como `&lt;`/`&gt;`). El panel decodifica solo eso (`decodeXssEntities`) y lo pinta como texto. **El sitio público debe hacer lo mismo** y nunca usar `dangerouslySetInnerHTML` con esos campos. Telegram y el correo siguen mostrando la entidad.
- **Imágenes**: `images.remotePatterns` ya permite `res.cloudinary.com`.
- **Revalidación**: el panel no la llama; la dispara la API en cada escritura de servicios, proyectos, galería y ajustes.

## Pendientes y decisiones
- **Texto alternativo OPCIONAL (decisión tomada).** La API acepta imágenes sin `alt` y lo guarda como `""` (máx. 200). Cambiar solo el alt de una imagen ya guardada exige reemplazar el archivo (PATCH `{ alt }` solo: decidido que **no**). **M5 debe derivar el respaldo cuando `alt` viene vacío** (misma lógica que `apps/web/src/lib/media-alt.ts`, que ya decodifica `&lt;`/`&gt;`):
  - portada de proyecto → «Portada de {título}»
  - logo del cliente → «Logo de {cliente}»
  - imagen de galería → «{título}, imagen N» (N = posición en la galería, desde 1)
  - portada de servicio → «{nombre}»
- **Cloudinary en vivo: NO verificado (2.º intento).** Sigue sin haber credenciales `CLOUDINARY_*`.
- **Huérfanos**: un video subido que se abandona a media pestaña queda en Cloudinary sin job de limpieza. Las imágenes descartadas antes de guardar se borran best-effort.
- **Fuera de alcance (no pedido)**: paleta de comandos, campana/polling de la TopBar, filtro de Actividad por usuario, home con estadísticas (`/admin` redirige a `/admin/leads`). El logo SVG de marca aún no está en `apps/web/public/brand/`; `<Logo>` usa un wordmark textual si falta.
- **Limitaciones conocidas**:
  - **Doble escape no idempotente**: si alguien escribe literalmente `&lt;` en un texto, el panel lo mostrará como `<`. No se arregla.
  - **Guard de navegación** («¿Salir sin guardar?») cubre sidebar, breadcrumbs y «Cancelar» del editor de proyectos. No cubre el menú de usuario, el botón «atrás» del navegador ni `service-form` (que no lleva control de cambios).
  - Un archivo subido en la galería cuyo registro falla justo cuando la pantalla se desmonta puede quedar huérfano (caso raro).
  - `next dev` no arranca en el sandbox de Claude (FSEvents/EMFILE): las capturas de revisión se hicieron con `next build` + `next start --port 3100` (con `NODE_ENV` sin definir al compilar).
- **`apps/web/AGENTS.md`** lo autogenera `next dev`: no se sigue ni se commitea (se puede desactivar con `agentRules: false` en `next.config.ts`).
- TDD: los tests del proxy/env/client-ip y de los módulos de proyectos/galería se escribieron junto con la implementación en el mismo paso, no rojo-primero estricto.

## Hecho: prueba en vivo con Cloudinary (2026-12-24)
Harness: mongod efímero (27555), API en 4000 y web con `next build` + `next start --port 3100`, con credenciales reales en `apps/api/.env.development.local`.
- [x] Imagen: multer → sharp → Cloudinary → registro (201, WebP 800×600, se sirve desde `res.cloudinary.com`).
- [x] Firma de video: host `api.cloudinary.com`, `publicId` bajo `chonna/development/projects/videos/`, `overwrite: false`, formatos `mp4,mov,webm`.
- [x] Subida directa con exactamente los campos firmados: Cloudinary acepta (200) desde el navegador; con un campo extra sin firmar responde 401 «Invalid Signature».
- [x] Registro del video y `duration`: **falló la primera vez**. La Admin API (`api.resource`) no devuelve `duration` si no se pide `media_metadata: true`, así que `getVideoResource` rechazaba todo video real. Corregido en `cloudinary-provider.ts` con test primero (`tests/services/cloudinary-provider.test.ts`). Con el fix: 201 con `duration: 3`; re-registro → 409.
- [x] Portada y galería sin alt: la portada muestra «ninguno (usamos el título)» y el `alt` del `<img>` cae a «Portada de <título>»; la galería lista «Imagen 1» / «Video 2».
- Limpieza: los activos de prueba se borraron; Cloudinary quedó sin recursos bajo `chonna/development/` (imagen y video). Todo lo levantado se apagó por puerto.

## Verificación al cierre
Ver el mensaje de entrega: `pnpm verify`, `format:check` y `audit --prod` con resultados reales.
