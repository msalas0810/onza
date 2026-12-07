# Onza: tres portales sobre una sola base

Estado: **desarrollo (`onza-dev`)**, 2026-11-28. Producción (`onza`, `onza-preview`, `main`) no se tocó.

| Portal | Para quién | URL de desarrollo | Worker |
| --- | --- | --- | --- |
| **Clientes** | Consumidores: explorar locales, pedir, pagar (simulado) y recompensas (monedas, XP, tienda de avatares, juego) | https://onza-clientes-dev.onza.workers.dev | `onza-clientes-dev` |
| **Negocios** | Empresas y locales: panel de empresa (`/panel`), barra y administración del local (`/staff/<local>`, `/admin/<local>`), personal, menú, horarios, puntos (`/api/loyalty`) | https://onza-negocios-dev.onza.workers.dev | `onza-negocios-dev` |
| **Mega Admin** | Un solo operador (`admin.choliempresas@gmail.com`): empresas, establecimientos, usuarios, auditoría, seguridad. Incluye el acceso heredado `/onza` | https://onza-admin-dev.onza.workers.dev | `onza-admin-dev` |

## Cómo está armado (se reutiliza todo lo existente)

- **Un solo código y una sola base de Supabase.** Cada Worker es el mismo build; la variable `ONZA_PORTAL` (`clientes|negocios|admin`) decide qué rutas sirve. Lo que no es de ese portal responde **404** (`src/lib/portal.ts`, aplicado en `src/proxy.ts` justo después del inventario de rutas). La raíz de negocios lleva a `/panel` y la de admin a `/admin`. Sin `ONZA_PORTAL` (local, despliegues anteriores) se sirve todo.
- **Compartidos por los tres:** estáticos, `/api/health`, `/auth/callback`, `/sesion-activa` y las llamadas que usan cliente y personal (`/api/commands`, `/api/orders`, `/api/catalog`, `/api/delivery`).
- **Sesiones independientes:** cada portal vive en su propio host (`*.workers.dev` está en la lista de sufijos públicos: las cookies de sesión son por host), así que iniciar sesión en uno no abre los otros.
- **Permisos independientes, en la base (no en la capa de portal):** operador único con correo verificado y segundo factor para acciones sensibles (033); membresías de empresa con 8 roles (034); membresías de local heredadas para el personal; y sesión de Google obligatoria para todo lo anterior (036–038). Un cliente o una cuenta de empresa recibe 404 en todo `/admin`.
- **Enlaces entre portales:** `portalHref()` (`src/lib/portal-links.ts`) usa `NEXT_PUBLIC_URL_CLIENTES|NEGOCIOS|ADMIN` fijadas al compilar; sin ellas los enlaces quedan relativos.
- **Aislamiento comprobado:** el panel de plataforma y el de empresa no existen en el portal de clientes (404 comprobado en vivo).

## Acceso: solo con Google

Mega Admin y Negocios no tienen contraseñas de Onza ni correos de recuperación; Clientes entra con Google (el formulario de correo de clientes sigue existiendo para cuentas anteriores).

**Cómo funciona** (`src/lib/auth/google-*.ts`, `src/app/api/auth/google`):

1. El navegador obtiene un ID token firmado por Google (Google Identity Services, botón «Continuar con Google») con un *nonce* de un solo uso que emitió el servidor (cookie `httpOnly`).
2. `/api/auth/google` verifica en el servidor la firma contra las claves de Google, el emisor, la audiencia (nuestro client ID), la vigencia, el nonce y el correo verificado, y exige el origen del portal.
3. La política es la **del portal**, no la que pida el navegador: **admin** solo el correo del operador (`platform_is_operator_email`); **negocios** solo correos con membresía de empresa o de local, o con invitación pendiente (`business_login_allowed`), y no se crea cuenta para nadie más; **clientes** cualquier cuenta de Google verificada.
4. Se emite la sesión de Supabase con la clave de servicio (`generateLink` + `verifyOtp`) y se **registra** el `session_id` en `private.google_sessions`.

**La barrera real está en la base de datos** (migraciones 036–038): el operador, las membresías de empresa y el personal de local solo funcionan con una sesión *registrada*. Una sesión de contraseña, de enlace por correo o de cualquier otro método tiene otro `session_id` y se deniega aunque la cuenta, el correo verificado y el segundo factor sean correctos. (El claim `app_metadata.provider` no sirve: Supabase lo reescribe a `email` al emitir la sesión; se comprobó contra `onza-dev`.)

**Segundo factor:** el operador conserva TOTP de 15 minutos para acciones sensibles (`/admin/seguridad`).
**Empleados:** se dan de alta únicamente por invitación a su correo desde `/panel/personal`; el alta con contraseña temporal, el cambio de contraseña y `/api/team/password` se eliminaron.
**Por qué no Google nativo de Supabase:** exige activar el proveedor y fijar las redirecciones en la configuración de autenticación (permiso `project_admin_write`, que el token de este entorno no tiene). Verificar el ID token en el servidor evita ambos pasos y no necesita client secret ni redirecciones.

**Configuración necesaria (única):** un cliente OAuth «Aplicación web» en Google Cloud con estos orígenes JavaScript autorizados y sin URI de redirección: `https://onza-clientes-dev.onza.workers.dev`, `https://onza-negocios-dev.onza.workers.dev`, `https://onza-admin-dev.onza.workers.dev`. Hoy el origen que cuenta es el de la demo, `https://onza-branch-preview.onza.workers.dev`. Su Client ID (público) va en el secreto `GOOGLE_CLIENT_ID` del Worker (`wrangler secret put GOOGLE_CLIENT_ID --env <entorno>`); no hace falta recompilar. Mientras no exista, las pantallas muestran «Acceso con Google no disponible» y `/api/auth/google` responde 503.

## Despliegue

> Los Workers de portales separados (`onza-clientes-dev`, `onza-negocios-dev`, `onza-admin-dev`) quedaron **históricos**: el repo ya no tiene sus entornos ni su camino de publicación, y no se actualizan. La app se publica en un solo Worker, la demo `onza-branch-preview`, desde `main` ([`operacion/publicar-main.md`](operacion/publicar-main.md)). La separación por portal sigue en el código (`ONZA_PORTAL`) para cuando haya dominios propios.

**Desde una sesión de Claude Code** el proxy rompe la subida nativa de estáticos de wrangler (401). Para ese caso, `npm run cf:deploy:demo:session` usa:

- `wrangler.session.jsonc` y `cloudflare/session-worker.js`, que sirven `.open-next/assets` desde Workers KV (`scripts/deploy/upload-assets-kv.mjs`, namespace `onza-branch-preview-assets`);
- el mismo Worker, las mismas variables y la misma guarda previa (`scripts/deploy/assert-demo.mjs`).

Con credenciales normales alcanza con `npm run cf:deploy:demo`.

Variables públicas (en el repo): `ONZA_ENV`, `ACCOUNTS_REQUIRED=true`, `GUEST_ORDERS=true`, `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`, `DEMO_MODE=true`. Los secretos se cargan con `wrangler secret put` por stdin: `APP_ORIGIN`, `PICKUP_TOKEN_ENCRYPTION_KEY`, `PICKUP_TOKEN_KEY_VERSION`, `SUPABASE_SERVICE_ROLE_KEY` y `GOOGLE_CLIENT_ID`. `scripts/deploy/cf-guard.mjs` y `cf-build` impiden empaquetar secretos.

## Dominios propios

Pedido: subdominios en Vercel. **No es posible desde este entorno**: Vercel no es accesible (sin credencial ni ruta de red) y la cuenta de Cloudflare no tiene zonas. Cuando exista un dominio: en Cloudflare, rutas personalizadas por Worker (`clientes.`, `negocios.`, `admin.`) y actualizar `APP_ORIGIN` y `NEXT_PUBLIC_URL_*`. En Vercel la misma separación exigiría tres proyectos con `ONZA_PORTAL` distinto.

## Verificación

- `tests/platform/portal.test.ts`: reparto de rutas entre portales. `tests/auth/*`: verificación del ID token (firma, audiencia, emisor, vigencia, nonce, correo verificado, `alg=none`) y decisión por portal. `tests/db/google-only.test.ts`: la base de datos separa una sesión de Google de cualquier otra.
- `scripts/verify/google-gates-live.mjs`: contra `onza-dev` con sesiones REALES de Supabase; operador, aislamiento entre negocios y RPC de datos con sesión registrada y no registrada.
- `scripts/verify/preview.mjs`: sobre la URL de la demo, con un navegador real: commit publicado, puertas del panel de plataforma (404 para quien no es operador), invitado, cliente, barra y pago simulado.
- `scripts/verify/platform-local.mjs`: 33 comprobaciones del panel contra el simulador local.

## Límites reales

Ver PEN-031 a PEN-034 en `DIARIO.md`.
