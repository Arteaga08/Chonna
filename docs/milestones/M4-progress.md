# M4 — Panel admin: avance (pausa a mitad del milestone)

Rama: `feat/m4-admin-panel` (sin commitear). Plan aprobado: `docs/superpowers/plans/2026-12-23-m4-admin-panel.md` (decisiones, arquitectura y secciones). Este archivo solo dice **qué falta** y **qué hay que saber**; se borra al escribir `M4-handoff.md`.

## Hecho (secciones del plan)
0. Arranque: rama, deps (vitest, Testing Library, jsdom, @dnd-kit, server-only), `vitest.config.ts`.
1. Integración: `lib/server/{env,client-ip,proxy,api,session}.ts`, ruta `app/api/v1/[...path]/route.ts`, `src/proxy.ts` (guard + `x-admin-path`), headers noindex/X-Frame-Options en `next.config.ts`, `lib/client/{api,form-errors}.ts`, `safe-next`. API: `INTERNAL_API_TOKEN` requerida en prod (test). README con la tabla de variables nuevas.
2. Tokens + fuentes (Yanone + Lemon con `next/font`, `@theme inline`) y kit UI: Button, Field/TextInput/TextArea, Combobox, DateField, Toggle, Badge, Toast, ConfirmDialog, Tabs, Pagination, Skeleton, EmptyState, PageHeader, SortableList (dnd-kit + ↑/↓), `decodeXssEntities`.
3. Login + 2FA + enrolamiento + reanudar sesión silenciosa (probado en vivo con TOTP).
4. Shell: Sidebar/drawer, TopBar, UserMenu (logout / logout-all), Breadcrumbs, error/not-found/loading.
5. Ajustes (contacto). 6. Prospectos (bandeja, detalle `/admin/leads/:id`, transiciones). 7. Actividad (labels en español con test de completitud).
9. Servicios: lista con orden, activar/desactivar, borrar (409 `SERVICE_IN_USE` inline), formulario con portada.
Medios: `validate-file`, `upload-image`, `image-change`, `ImageField` (con `allowVideo`), `upload-video` (XHR, progreso, cancelar, host Cloudinary validado), `VideoPicker`.
10 (parcial). Proyectos: `filters`, `project-payload` (con `mapFieldToSection`), `projects-filters`, `projects-list`, `project-status-badge`, página `/admin/projects`.

Verificación al pausar: web **185 tests / 34 archivos** ✔, `tsc` ✔, lint 0 errores y 1 warning (`features/media/video-picker.test.tsx:11`, `import()` de tipo: cambiarlo por `import type`), API `env.test.ts` 22 ✔. Aún **no** se corrieron `build`, `format:check`, `audit` ni la suite completa de la API en esta rama.

## Falta
- **10 Proyectos**: `ProjectEditor` (secciones Datos / Caso / Métricas ≤ 6 / Imágenes con `ImageField allowVideo` para la portada y el logo del cliente), `metrics-editor`, `error-summary` (enlaces `#datos|#caso|#metricas|#imagenes` con `mapFieldToSection`), `ProjectStatusActions` (publicar / archivar / eliminar solo draft o archived; publicar deshabilitado si hay cambios sin guardar), páginas `projects/new` (al crear → `/admin/projects/:id`) y `projects/[id]` (`isObjectId` antes de cualquier await; opciones de servicios con los inactivos marcados). Errores: 422 `PROJECT_NOT_PUBLISHABLE` por campo (también al editar un publicado); 409 sin código = «cambió mientras editabas» → aviso con botón «Ver la versión actual» (no refrescar solo, para no perder lo escrito).
- **11 Galería** (`GalleryManager` bajo el editor): imagen por API, video con `VideoPicker`, links (`url` https + `label`), quitar, ordenar con `SortableList` + «Guardar orden» (`PATCH /admin/projects/:id/gallery/order {ids}`), tope 30 (`GALLERY_FULL`), `ORDER_MISMATCH` → aviso + refresh. Alta: `POST /admin/projects/:id/gallery` con `{type, mediaId, alt}` o `{type:"link", url, label}`; baja `DELETE .../gallery/:itemId`.
- **8 Gate Cloudinary en vivo**: no había credenciales. Pasos: poner `CLOUDINARY_*` en `apps/api/.env.development.local` (sin pegarlas en el chat), probar subida de imagen, firma de video, subida directa con exactamente los campos firmados, registro y que llegue `duration` (si no, `cloudinary-provider.ts#getVideoResource` falla cerrado). Mientras no se haga, es «no verificado en vivo».
- **12 Pulido** (impeccable + emil-design-eng): Yanone se ve chica (subir base a ~1.2rem y controles a `text-xl`), revisar contraste AA de cada par, teclado y foco; `grep -rn "<select\|type=\"date\"\|<details" apps/web/src` debe salir vacío (hoy lo está).
- **13** `requesting-code-review`. **14** `pnpm verify`, `format:check`, `audit --prod`, `docs/milestones/M4-handoff.md` (para M5), `git status/diff` y comandos de commit.

## Decisiones tomadas en el camino (anotar en el handoff)
- **No se pudo exponer `mediaId` al editar:** `MediaAsset` no lo trae, así que una imagen ya guardada solo se puede conservar, reemplazar o quitar; **cambiar solo el alt exige reemplazar el archivo**. Propuesta para M5/M3: devolver `mediaId` en `MediaAsset` o aceptar `{ alt }` solo. Pendiente de que lo decidas.
- Subida de video interrumpida a media pestaña deja un archivo huérfano en Cloudinary (sin job de limpieza). Imágenes descartadas antes de guardar se borran best-effort.
- Doble escape: la API no cambia; el panel decodifica solo `&lt;`/`&gt;` y renderiza como texto. Telegram y correo siguen mostrando la entidad.
- `next dev` generó `apps/web/AGENTS.md` (contenido autogenerado por una dependencia): **no se sigue ni se commitea**; puedes borrarlo (se regenera con `next dev`; se desactiva con `agentRules: false` en `next.config.ts` si decides hacerlo tú).
- La API ve la IP del visitante por `x-client-ip` (siempre enviado por el proxy, `unknown` si no hay IP válida) + `INTERNAL_API_TOKEN`; `TRUST_PROXY_HOPS` del web decide qué entrada de `x-forwarded-for` se usa.
- Estrictamente, los tests del proxy/env/client-ip se escribieron junto con la implementación en el mismo paso (no rojo-primero estricto).

## Entorno de revisión (scratchpad, fuera del repo; puede borrarse tras un reinicio)
`/private/tmp/claude-501/s/904585557167/scratchpad/harness/`: `mongo.mjs` (mongod efímero :27555), `env.sh` (secretos efímeros, `CLIENT_URL=http://localhost:3100`), `shoot.mjs` (capturas 390/1440 con sesión guardada), `login-shots.mjs`. El puerto 3000 lo ocupan procesos ajenos: el web de revisión va en **3100**. Apagar siempre por puerto, nunca `pkill`. Si el scratchpad ya no existe, recrearlo: mongod con `mongodb-memory-server` (de `apps/api`), `sync-indexes` + `seed-admin` + `seed-services` con tsx, API `tsx src/server.ts`, web `next dev --port 3100`, Playwright con el chromium en caché (`chromium_headless_shell-1255`) por `executablePath`.
