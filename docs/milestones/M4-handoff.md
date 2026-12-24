# M4 — Panel admin: traspaso a M5 (Sitio público)

Rama: `feat/m4-admin-panel`. Plan: `docs/superpowers/plans/2026-12-23-m4-admin-panel.md`.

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
- **Cloudinary en vivo: NO verificado.** No había credenciales en `apps/api/.env.development.local`. Sin probar con una cuenta real: subida de imagen, firma de video, subida directa con exactamente los campos firmados, registro y que llegue `duration` (si no llega, `cloudinary-provider.ts#getVideoResource` falla cerrado). Hacerlo antes de salir a producción.
- **Texto alternativo sin resubir**: `MediaAsset` no trae `mediaId` y la API pide `{ mediaId, alt }`, así que una imagen ya guardada (portada, logo, ítem de galería) solo se conserva, reemplaza o quita. Cambiar solo el alt exige reemplazar el archivo. Opciones (backend, no Cloudinary): que PATCH acepte `{ alt }` solo, o exponer `mediaId` en `MediaAsset`. Sin decidir.
- **Huérfanos**: un video subido que se abandona a media pestaña queda en Cloudinary sin job de limpieza. Las imágenes descartadas antes de guardar se borran best-effort.
- **Fuera de alcance (no pedido)**: paleta de comandos, campana/polling de la TopBar, filtro de Actividad por usuario, home con estadísticas (`/admin` redirige a `/admin/leads`). El logo SVG de marca aún no está en `apps/web/public/brand/`; `<Logo>` usa un wordmark textual si falta.
- **`apps/web/AGENTS.md`** lo autogenera `next dev`: no se sigue ni se commitea (se puede desactivar con `agentRules: false` en `next.config.ts`).
- TDD: los tests del proxy/env/client-ip y de los módulos de proyectos/galería se escribieron junto con la implementación en el mismo paso, no rojo-primero estricto.

## Verificación al cierre
Ver el mensaje de entrega: `pnpm verify`, `format:check` y `audit --prod` con resultados reales.
