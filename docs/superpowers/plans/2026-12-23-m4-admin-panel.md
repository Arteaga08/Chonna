# M4 — Panel admin de Chonna (plan)

## Contexto
M1 (cimientos), M2 (auth + 2FA) y M3 (dominio) ya están en `main` (`e6899d2`, verificado). La API ya expone todo lo necesario (`/auth/*`, `/admin/*`), pero `apps/web` solo tiene `/api/health` y `/api/revalidate`. M4 construye el panel en `apps/web/src/app/admin`: login con 2FA, shell, Servicios, Proyectos (con galería), Leads, Ajustes y Actividad, más la integración web ↔ API. Al terminar, el equipo administra todo desde el panel y los avisos de leads (`/admin/leads/:id`) llevan a una ruta real. Tamaño **grande**: flujo completo (writing-plans → senior-architect → senior-frontend + impeccable/emil-design-eng → TDD en lógica crítica → requesting-code-review → verification-before-completion).

## Decisiones tomadas (contigo)
| Tema | Decisión |
|---|---|
| Web ↔ API | **Route handler catch-all** `app/api/v1/[...path]/route.ts` reenvía servidor a servidor a `API_INTERNAL_URL` con `x-internal-token` + `x-client-ip`, el `Origin` del navegador y los `Set-Cookie` sin cambios. Las cookies quedan de primera parte en el origen del web con sus mismas rutas (`/` y `/api/v1/auth`). **`COOKIE_DOMAIN` queda sin fijar en dev y en prod** |
| Datos | **RSC lee** (cliente de servidor con cookies + token, `no-store`) y pasa `initialData`. **El cliente muta** desde islas por el proxy y luego llama a `router.refresh()`. Ante `ORDER_MISMATCH` o el 409 de «cambió mientras editabas»: aviso inline + refresh. Un 401 intenta un refresh de sesión (una vez) y, si falla, manda al login con `?next=` |
| Ordenar | **@dnd-kit** (`core` + `sortable` + `utilities`, con `KeyboardSensor` y anuncios ARIA en español) **más botones ↑/↓** por fila. Guardado explícito «Guardar orden» que manda la permutación completa |
| Tests web | **Vitest + Testing Library + user-event + jsdom**; script `test` en `apps/web` (entra en `pnpm verify`). Sin e2e versionado: capturas con Playwright desde el scratchpad |
| Subida | Validación previa con `MEDIA_LIMITS` (tipo, peso y duración del video leyendo los metadatos). Video por **XHR con barra de progreso, Cancelar y `beforeunload`**, y registro automático al terminar. Si se cierra a medias, queda un huérfano en Cloudinary (anotado en el traspaso). Imagen por el proxy con spinner |
| Fuentes / logo | **Yanone Kaffeesatz** (UI) y **Lemon** (wordmark y títulos de página) con `next/font/google`. Sailors y StoryBook Rough fuera (licencia de pago). **Logo SVG: tú lo copias a `apps/web/public/brand/`**; mientras tanto, el componente `<Logo>` usa un wordmark textual |
| Doble escape | **La API no cambia** (BACKEND_SECURITY §5 exige `xss` en todo string). El panel usa `decodeXssEntities` (solo `&lt;`/`&gt;`) y pinta el resultado como texto en JSX, que React vuelve a escapar; nunca `dangerouslySetInnerHTML`. Telegram y el correo siguen mostrando la entidad (anotado) |
| Cloudinary en vivo | **Gate antes de la sección de medios** (Servicios): tú pones las credenciales en `apps/api/.env.development.local` (nunca por chat) y yo pruebo la subida de imagen, la firma, el video directo, el registro y el campo `duration`. Sin cuentas: dobles y «no verificado en vivo» |

Fuera de alcance (no pedido, no se construye): CommandPalette, campana/polling de la TopBar, filtro de Actividad por usuario (`actorId`, no hay endpoint de usuarios), home con stats (`/admin` redirige a `/admin/leads`).

## Arquitectura

### Variables nuevas (`apps/web`, solo del servidor)
- `API_INTERNAL_URL`: base de la API (`http://localhost:4000` en dev; la URL privada de Railway en prod). Requerida.
- `INTERNAL_API_TOKEN`: el mismo valor que en la API, ≥ 48. Requerida en prod; en dev es opcional, pero sin ella la API usa la IP del socket.
- `TRUST_PROXY_HOPS`: saltos de proxy delante del web, para leer la IP real de `x-forwarded-for`. Requerida en prod, igual que en la API.
- `NEXT_PUBLIC_API_URL` se queda (M5 decide); el panel no la usa.
- En la API, `INTERNAL_API_TOKEN` pasa a **requerida en producción** (`apps/api/src/config/env.ts`, test primero).
- Todo se documenta en la tabla del README.

`lib/server/env.ts` (`import "server-only"`) valida estas variables con fail-fast y las expone congeladas.

### Proxy `app/api/v1/[...path]/route.ts` (+ `lib/server/proxy.ts`, TDD)
- Exporta `GET/POST/PATCH/DELETE`. Cada segmento debe cumplir `^[A-Za-z0-9_-]+$` (sin `..` ni vacíos); si no, 404. Se conserva la query.
- **Headers hacia la API** (lista blanca): `cookie`, `content-type`, `content-length`, `origin`, `referer`, `user-agent` y `accept`, más `x-internal-token` y `x-client-ip`. El `Origin` original lo valida `verifyOrigin` de la API (CSRF §6).
- **`x-client-ip` se manda siempre.** Si no hay una IP válida va `unknown`, y la API cae a la IP del socket. Si se omitiera, con el token válido la API lo leería como «request de servidor» y lo eximiría del rate limit (`isTrustedServerRequest`). Este caso lleva su propio test.
- El cuerpo va por streaming (`duplex: "half"`), sin límite de buffer, para las imágenes de 10 MB. Timeout con `AbortSignal.timeout` (30 s; 90 s para `/admin/media/images`).
- **Respuesta**: status, cuerpo, `content-type`, cada `Set-Cookie` (`headers.getSetCookie()`) y `Cache-Control: no-store`; los headers hop-by-hop se descartan. Si la API no responde: 502 con `{ status:"error", message:"No pudimos conectar con el servidor, intenta de nuevo" }`.
- `lib/server/client-ip.ts`: IP del visitante desde `x-forwarded-for` según `TRUST_PROXY_HOPS`, validada con `isIP` (TDD).

### Clientes de la API
- **`lib/server/api.ts`** (`server-only`): `apiServer<T>(path, init?)`. Reenvía el header `cookie` de `cookies()`, más el token y la IP; `cache:"no-store"`. Devuelve `ApiResult<T>` (unión `ok`). Las páginas llaman `requireOk(result)`: un 401 → `redirect('/admin/login?next=…')`, un 404 → `notFound()`, lo demás → `error.tsx`.
- **`lib/client/api.ts`**: `apiRequest<T>(path, { method, json | formData })` contra `/api/v1/...` en el mismo origen. Ante un 401 con `SESSION_EXPIRED` o `UNAUTHENTICATED` fuera de `/auth/*`: un solo `POST /auth/refresh` compartido entre llamadas simultáneas (single-flight) y un reintento. Si el refresh falla → `location.assign('/admin/login?next=…')`. Devuelve `{ ok:true, data, meta } | { ok:false, status, code, errors, message }`. TDD.
- **`lib/client/form-errors.ts`** (TDD): `toFormErrors(result)` devuelve `{ fieldErrors, formError }`.
  - Los `errors` por campo se respetan tal cual, también las claves anidadas `cover.alt` y `client.name`.
  - Cada `code` conocido tiene un mensaje humano en `ERROR_MESSAGES` (`ErrorCode` → español).
  - Un 4xx sin código usa el `message` de la API, que ya viene en español.
  - Un **5xx o un error de red nunca muestra el mensaje crudo** (genérico «No pudimos guardar los cambios, intenta de nuevo»). Un 429 dice «Demasiados intentos, espera unos minutos».

### Guard, `proxy.ts` y headers
- **`src/proxy.ts`** (Next 16), `matcher: /admin/:path*`:
  - Agrega el request header `x-admin-path`, para armar `?next=` en el guard.
  - Si falta la cookie `access_token` y la ruta no es `/admin/login`, redirige directo al login.
- **`app/admin/(panel)/layout.tsx`**: `GET /auth/me` con `no-store`. Si falla → `redirect('/admin/login?next=<x-admin-path>')`. Pasa el `PublicUser` a la TopBar. TDD de la función `resolveSession`.
- **Reanudar sesión**: el refresh vive en `/api/v1/auth`, así que el servidor no puede renovar al pintar `/admin`.
  1. La página de login, con `?next=`, intenta una sola vez un `POST /auth/refresh` silencioso (una marca en `sessionStorage` evita el ciclo).
  2. Si responde 200 → `router.replace(next)`. Si no, muestra el formulario.
  3. `safeNextPath` solo acepta rutas que empiecen con `/admin` (nunca `//` ni absolutas). TDD.
- **noindex en todo `/admin`**:
  - `metadata.robots` en `app/admin/layout.tsx`.
  - `X-Robots-Tag: noindex, nofollow` y `X-Frame-Options: DENY` en `next.config.ts` → `headers()` para `/admin/:path*`.
  - `X-Frame-Options` evita el clickjacking del panel; es endurecimiento por defecto, sin funcionalidad nueva.
- `images.remotePatterns` para `res.cloudinary.com` (las previsualizaciones con `next/image`).

### Rutas (`apps/web/src/app/admin`)
```
layout.tsx                    fuentes, noindex, ToastProvider
(auth)/login/page.tsx         LoginFlow (isla cliente)
(panel)/layout.tsx            guard + shell (Sidebar, TopBar, Breadcrumbs, MobileNav)
(panel)/page.tsx              redirect → /admin/leads
(panel)/{error,not-found,loading}.tsx
(panel)/services/{page,new/page,[id]/page}.tsx
(panel)/projects/{page,new/page,[id]/page}.tsx
(panel)/leads/{page,[id]/page}.tsx
(panel)/settings/page.tsx
(panel)/activity/page.tsx
```
- Cada `[id]` se valida con una regex de ObjectId **antes de cualquier `await`** (`notFound()` temprano).
- Los filtros y la paginación viven en `searchParams`, así que se pueden enlazar y el RSC los lee.

### Módulos del web (lógica en inglés, exports al final)
- `components/ui/`:
  - Button (primary/secondary/ghost/danger/link, `loading`), IconButton, Field (label + error + helper con `aria-describedby`/`aria-invalid`), Input, Textarea.
  - **Combobox** (ARIA, portal que se reposiciona, flechas/Enter/Escape, selección simple y múltiple) y **DateField** (calendario propio, `es-MX`, teclado, valor `YYYY-MM-DD`).
  - Toggle (`role="switch"`), Badge, Toast (`aria-live`), ConfirmDialog (`useFocusTrap`), Pagination, EmptyState, Skeleton, PageHeader, Tabs (roving tabindex) e icons (SVG inline, sin dependencia nueva).
- `components/shell/`: Sidebar, TopBar (menú de usuario propio: cerrar sesión y cerrar todas las sesiones, esta con confirmación), Breadcrumbs (mapa slug → etiqueta), MobileNavProvider, Logo.
- `hooks/`: `useFocusTrap`, `useToast`, `useBeforeUnload`, `useSortableList`.
- `features/auth/`: `login-machine.ts` (reducer puro: credentials → twoFactor | enroll → done; maneja `INVALID_CREDENTIALS`, `RATE_LIMITED`, `TWO_FACTOR_INVALID_CODE`, `TWO_FACTOR_CODE_REUSED`, `TWO_FACTOR_LOCKED` y `PENDING_LOGIN_MISSING`, que regresa al paso 1 con un aviso), `LoginFlow`, `CredentialsStep`, `TwoFactorStep`, `EnrollStep` (QR de `qrCodeDataUrl` + `manualEntryKey`).
- `features/media/`:
  - `validate-file.ts` (TDD): imagen por mime y peso; video por extensión, peso y duración con `readVideoDuration`.
  - `upload-image.ts`.
  - `upload-video.ts` (TDD, XHR inyectable): firma → POST multipart a `uploadUrl` con exactamente `file, api_key, timestamp, signature, public_id, allowed_formats, overwrite=false` → `onProgress`/`abort` → `POST /admin/media/videos { publicId }`. Un error de Cloudinary se traduce a un mensaje humano.
  - `ImageField` y `CoverField` (imagen o video): previsualización, subir/reemplazar/quitar y `alt` obligatorio en imágenes. Un medio subido que se descarta antes de guardar (cancelar o reemplazar) se borra best-effort con `DELETE /admin/media/:id`, para no dejar huérfanos en el registro.
- `features/services/`: ServicesTable (dnd + ↑/↓, Toggle de `isActive`, borrar con confirmación; un 409 `SERVICE_IN_USE` se muestra inline en la fila con el botón «Desactivar»), ServiceForm.
- `features/projects/`:
  - ProjectsFilters (tabs de estado, Combobox de servicio, destacado, búsqueda con debounce) y ProjectsTable/cards.
  - ProjectEditor (secciones Datos, Caso, Métricas ≤ 6, Portada y Logo del cliente) y ProjectStatusActions (publicar/archivar/borrar). Un 422 `PROJECT_NOT_PUBLISHABLE` pinta cada error en su campo, más un resumen con enlaces ancla.
  - GalleryManager: imagen, video y link; quitar; dnd + ↑/↓; deshabilitado al llegar a 30 con `GALLERY_FULL`.
- `features/leads/`: `transitions.ts` (TDD: new→contacted «Marcar como contactado», contacted→archived «Archivar», archived→new «Reabrir»), LeadsFilters (estado, servicio, DateField desde/hasta, búsqueda, orden), LeadsTable (escritorio) + LeadCards (móvil), LeadDetail (datos, mensaje con `decodeXssEntities`, historial con actor y fecha, botón de la transición válida; un 409 → aviso + refresh).
- `features/settings/ContactForm`: a todo lo ancho (descripción a la izquierda, campo a la derecha); manda solo lo que cambió, y vaciar un campo lo limpia.
- `features/activity/`: `labels.ts` (acción y módulo en español), filtros (módulo, acción, desde/hasta) y tabla/cards con los metadatos.
- `lib/format.ts`: fechas en `America/Mexico_City` con `Intl` y bytes y duración legibles. `lib/decode-xss-entities.ts` (TDD).

### Diseño (re-skin de DASHBOARD_GUIDELINES §7 con los tokens de Chonna)
- **Tokens** en `globals.css`, en una capa del panel:
  - brand = azul `#0B369A`, accent = naranja `#FF9417` (solo fondo o acento, con texto negro; nunca texto naranja sobre crema), magenta para foco y destellos.
  - paper = crema `#F7E9D7`, surface clara derivada; texto `#010000`; estados en oklch.
  - Se mantiene la escala de 4 px, los radios y el motion de Emil con `prefers-reduced-motion`.
  - El contraste AA se verifica en cada par.
- La marca aparece en los tokens, no en la decoración (PRODUCT.md, principio 5).

## Secciones (cada una: TDD donde aplica → implementación → capturas 390/1440 + URL local → tu revisión)
0. **Arranque**: rama `feat/m4-admin-panel` desde `main`; copiar este plan a `docs/superpowers/plans/2026-12-23-m4-admin-panel.md`; senior-architect valida el diseño; instalar Vitest, Testing Library, jsdom y @dnd-kit (versiones actuales, `pnpm audit` al instalar); `vitest.config.ts` con alias `@/` y `server-only` simulado.
1. **Integración**: env del web, `client-ip`, proxy (TDD), clientes de servidor y navegador con refresh (TDD), `form-errors` (TDD), `proxy.ts`, headers en `next.config`, `INTERNAL_API_TOKEN` requerida en prod en la API (TDD) y README.
2. **Tokens + fuentes + kit UI** (con pruebas de teclado de Combobox, DateField, Toggle y ConfirmDialog) y `decodeXssEntities`.
3. **Login + 2FA + enrolamiento + logout/logout-all** (TDD de `login-machine`, `safeNextPath` y reanudar sesión) → capturas.
4. **Shell + guard** (TDD de `resolveSession`), error/not-found/loading, `<Logo>` (SVG si ya está en `public/brand/`) → capturas.
5. **Ajustes** → capturas.
6. **Leads**: bandeja + detalle + estado (TDD de transiciones) → capturas.
7. **Actividad** → capturas.
8. **Gate de Cloudinary en vivo**: te pido las credenciales en `.env.development.local`; con la API local y un mongod efímero pruebo imagen → firma → video directo → registro → `duration`. Si `duration` falta, se corrige `cloudinary-provider.ts#getVideoResource` con test primero.
9. **Servicios**: lista, reordenar, activar/desactivar, borrar, formulario con portada (TDD de `validate-file` y `upload-image`) → capturas.
10. **Proyectos**: lista + editor + publicar/archivar/borrar (TDD del mapeo del 422) → capturas.
11. **Galería + video** (TDD de `upload-video` y `useSortableList`) → capturas.
12. **Pulido**: impeccable (audit/polish) + emil-design-eng (motion); revisión de teclado y foco; `grep -rn "<select\|type=\"date\"\|<details" apps/web/src` vacío.
13. **requesting-code-review** (revisor independiente). Cada hallazgo se corrige con test primero.
14. **Cierre**: verificación, `docs/milestones/M4-handoff.md` (para M5), memoria del proyecto, `git status`/`git diff` y te doy los comandos de `add`/`commit`/merge (sin `Co-Authored-By`). Yo no ejecuto git.

## Archivos clave
- Nuevos:
  - `apps/web/src/app/api/v1/[...path]/route.ts`, `apps/web/src/lib/server/{env,proxy,client-ip,api}.ts`, `apps/web/src/lib/client/{api,form-errors}.ts`, `apps/web/src/proxy.ts`.
  - `apps/web/src/app/admin/**`, `apps/web/src/{components,features,hooks}/**`.
  - `apps/web/vitest.config.ts`, `docs/milestones/M4-handoff.md`.
- Modificados: `apps/web/{package.json,next.config.ts,src/app/globals.css}`, `apps/api/src/config/env.ts` (+ test), `README.md` (tabla de variables).
- Se reusa:
  - De `@chonna/shared`: `ErrorCode`, `Admin*`, `MEDIA_LIMITS`, `*_STATUS_LABELS`, `AuditModule`/`AdminAction`/`AuthAction`, `ApiResponse`/`PaginationMeta`.
  - La cookie `access_token` (`apps/api/src/utils/cookies.ts`).
  - El contrato de `isTrustedServerRequest`/`resolveClientIp` (`apps/api/src/utils/client-ip.ts`).

## Verificación
- `pnpm verify` (typecheck, lint, build y test de api + web) · `pnpm format:check` · `pnpm audit --prod` sin high/critical. Se reportan los resultados reales.
- **Prueba manual de punta a punta**: API compilada + mongod efímero + `seed:services` + `seed-admin`, web con `next start`, código TOTP generado con un script en el scratchpad.
  - Login → enrolar con QR → panel.
  - Expirar el access (borrar la cookie) → refresh silencioso.
  - Crear y editar un servicio con portada; reordenar; borrar uno en uso (409 inline).
  - Proyecto incompleto → publicar (422 por campo) → completar → publicar → archivar → borrar; galería con imagen, video, link y orden.
  - Lead desde `POST /leads` → `/admin/leads/:id` → transiciones válidas.
  - Ajustes y Actividad; `logout-all`.
  - Revisar en el log de la API que la IP del visitante llega por `x-client-ip` y que no aparece ningún secreto.
- Headers: `curl -I /admin/leads` muestra `X-Robots-Tag` y `X-Frame-Options`; `/api/v1/../x` responde 404.
- Capturas 390/1440 de cada pantalla con Playwright en el scratchpad.
- Todo servidor levantado se apaga por puerto (`lsof -ti :PUERTO | xargs kill`), nunca `pkill`.
