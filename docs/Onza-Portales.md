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
- **Permisos independientes, en la base (no en la capa de portal):** operador único con correo verificado y segundo factor para acciones sensibles (migración 033); membresías de empresa con 8 roles (034); membresías de local heredadas para el personal. Un cliente o una cuenta de empresa recibe 404 en todo `/admin`.
- **Enlaces entre portales:** `portalHref()` (`src/lib/portal-links.ts`) usa `NEXT_PUBLIC_URL_CLIENTES|NEGOCIOS|ADMIN` fijadas al compilar; sin ellas los enlaces quedan relativos.
- **Aislamiento comprobado:** el panel de plataforma y el de empresa no existen en el portal de clientes (404 comprobado en vivo).

## Despliegue

Dos caminos, el mismo código:

1. **Normal (cuenta con credenciales propias):** entornos `clientes-dev`, `negocios-dev` y `admin-dev` de `wrangler.jsonc`; `npm run cf:build` y `npm run cf:deploy:portales`. Los secretos con `scripts/configure-workers-secrets.mjs --env <entorno> --origin <url>`.
2. **Desde la sesión de Claude Code (proxy que rompe la subida nativa de assets):** `wrangler.portales.jsonc` + `cloudflare/portales-worker.js` sirven `.open-next/assets` desde Workers KV (`scripts/cloudflare-upload-assets.mjs`). Es lo que publicó las URL de arriba. No hace falta con credenciales normales.

Variables públicas por Worker (en el repo): `ONZA_ENV=dev`, `ONZA_PORTAL`, `ACCOUNTS_REQUIRED=true`, `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`, `DEMO_MODE` (apagado en admin). Secretos (por `wrangler secret put`, por stdin): `APP_ORIGIN`, `PICKUP_TOKEN_ENCRYPTION_KEY`, `PICKUP_TOKEN_KEY_VERSION`, y `SUPABASE_SERVICE_ROLE_KEY` solo en negocios y admin (la necesitan `/api/team`, la guarda del panel de plataforma y las invitaciones). `scripts/cf-guard.mjs` y `cf-build` impiden empaquetar secretos.

## Dominios propios

Pedido: subdominios en Vercel. **No es posible desde este entorno**: Vercel no es accesible (sin credencial ni ruta de red) y la cuenta de Cloudflare no tiene zonas. Cuando exista un dominio: en Cloudflare, rutas personalizadas por Worker (`clientes.`, `negocios.`, `admin.`) y actualizar `APP_ORIGIN` y `NEXT_PUBLIC_URL_*`. En Vercel la misma separación exigiría tres proyectos con `ONZA_PORTAL` distinto.

## Verificación

- `tests/platform/portal.test.ts`: reparto de rutas entre portales.
- `scripts/verify-portales.mjs`: 33 comprobaciones sobre las URL públicas (404 cruzados, accesos independientes, operador, cuenta de empresa, cuenta de cliente).
- `scripts/verify-portales-flujo.mjs`: un cliente pide con pago simulado en Clientes, el personal lo acepta y lo marca listo en Negocios, y el cliente lo ve en Clientes (misma base).

## Límites reales

Ver PEN-031 a PEN-034 en `DIARIO.md`.
