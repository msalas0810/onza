# Entorno demo aislado (sandbox)

Un solo Worker, una base de Supabase propia y datos ficticios, para probar los cuatro roles con un clic. **Nada de esto toca los
portales reales ni producción.**

## Cómo está aislado

| | Portales reales (`*-dev`) | Demo (`sandbox`) |
| --- | --- | --- |
| Base de Supabase | `onza-dev` (`ukdjuubekpanizcmppod`) | `pedidos` (`rkovcljfefppaqfyfyux`), vacía y dedicada |
| Worker | `onza-clientes-dev`, `onza-negocios-dev`, `onza-admin-dev` (uno por portal, `ONZA_PORTAL`) | `onza-sandbox` (sirve los tres portales; sin `ONZA_PORTAL`) |
| `ONZA_ENV` | `dev` | `sandbox` |
| Acceso | Google (clientes libre; negocios autorizados; Mega Admin un solo correo con TOTP) | Un clic por rol, con cuentas ficticias |
| Datos | Los de las pruebas del equipo | `supabase/seed.sql` + `supabase/sandbox/accounts.sql` |

El acceso demo existe **solo si `ONZA_ENV` vale exactamente `sandbox`** (más `DEMO_MODE=true` y `DEMO_LOGIN_ENABLED=true`). Con la
variable vacía, ausente o con cualquier otro valor (`dev`, `preview`, `production`, `local`) `/api/demo-session` responde 404 y no se
dibujan ni los botones ni el selector. La regla vive en `src/features/demo/roles.ts` y la fijan las pruebas de
`tests/demo/`. Para probarlo en una máquina local hay que declarar `ONZA_ENV=sandbox` a propósito.

Las contraseñas y los flags que lo hacen posible (`staff_password_login`, `platform_mfa_optional`) viven en la base del sandbox, no en
la de los portales reales: son flags de **toda la base** (migración 045), por eso el demo no puede compartir base con ellos.

## Los cuatro roles

| Botón | Cuenta ficticia | Entra a | Qué prueba |
| --- | --- | --- | --- |
| Cliente | `cliente@demo.onza.test` | `/` | Menú, carrito, pago simulado, QR de retiro, amigos y juego |
| Empleado | `empleado@demo.onza.test` | `/staff/<Sala Norte>` | Cola de la barra de un local |
| Administrador de negocio | `admin@demo.onza.test` | `/panel` | Panel de la empresa «Grupo Demo Onza» y sus cuatro locales |
| Mega Admin | `mega@demo.onza.test` | `/admin` | Plataforma: empresas, locales, usuarios, auditoría, finanzas |

Los botones están en `/acceso`, `/panel/acceso` y `/admin/acceso`. Una vez dentro, el selector **Demo · <rol>** (arriba a la
derecha) cambia de rol sin cerrar sesión a mano. Las contraseñas son aleatorias, solo las conoce el servidor del demo
(`DEMO_*_EMAIL` y `DEMO_*_PASSWORD` como secretos del Worker) y nadie las teclea.

Límites del demo: sin `SUPABASE_SERVICE_ROLE_KEY` no funcionan suspender o borrar usuarios desde Mega Admin, las invitaciones por
enlace ni la compra simulada de monedas. Las demás pantallas no la necesitan.

## Cómo se arma

1. Esquema: migraciones `supabase/migrations/001…047`, en orden, sobre `pedidos`.
2. Datos ficticios: `supabase/seed.sql` (cuatro locales con menú y mesas).
3. Cuentas: `supabase/sandbox/accounts.sql` con los marcadores `__DEMO_*_PASSWORD__` sustituidos por contraseñas aleatorias. Enciende los
   flags, cambia al operador por una cuenta ficticia, crea las cuatro cuentas y la empresa de ejemplo. Es idempotente.
4. Worker: entorno `sandbox` de `wrangler.jsonc` (`npm run cf:build` y despliegue). Secretos: `APP_ORIGIN`, `PICKUP_TOKEN_ENCRYPTION_KEY`,
   `PICKUP_TOKEN_KEY_VERSION` y las ocho variables `DEMO_*`. Las `NEXT_PUBLIC_SUPABASE_*` son las de `pedidos`, fijadas al compilar.

Alternativa por consola, si se prefiere no aplicar el esquema por herramientas: con la contraseña de la base de `pedidos`,
`npx supabase db push --db-url "postgresql://postgres:<clave>@db.rkovcljfefppaqfyfyux.supabase.co:5432/postgres"` y después
`psql` con `supabase/seed.sql` y el `accounts.sql` ya sustituido.

## Estado (2026-11-29)

- Esquema en `pedidos`: aplicadas las migraciones **001–033 completas y la primera parte de la 034** (tablas, funciones y políticas de empresas).
  Verificado por hash: los bloques 1–7 coinciden byte a byte con los archivos locales (el bloque 4 sin tres `drop trigger if exists`
  que no hacen nada en una base vacía, y el 5 aplicado en tres partes con el mismo resultado exacto).
- **Detenido en `drop policy venues_read on public.venues`** (migración 034): Supabase pide confirmación para ciertas sentencias
  destructivas (`drop trigger`, `drop policy` sin `if exists`) y la confirmación no llega a quien puede responder. Faltan: el resto de la 034
  (la política nueva `venues_read` y el trigger de pedidos), 035–047, la semilla, las cuentas y el despliegue de `onza-sandbox`.
  Sentencias que seguirán pidiéndola: ese `drop policy`, un `drop index if exists` y un `alter function … rename` en la 042–043.
- **No hay URL del demo todavía.**

## Google en los portales reales

El Client ID `567552018047-rcvtro67grppachvf0o87bfm9uiklk6v.apps.googleusercontent.com` está cargado en los tres Workers y el servidor lo usa
(un token falso recibe `401 INVALID_TOKEN`). Pero **Google rechaza los orígenes**: en el navegador la consola dice «The given origin is
not allowed for the given client ID» en los tres portales, así que el inicio de sesión real no funciona todavía. Hay que añadir, en
Google Cloud → APIs y servicios → Credenciales → ese cliente → «Orígenes autorizados de JavaScript», exactamente:

- `https://onza-clientes-dev.onza.workers.dev`
- `https://onza-negocios-dev.onza.workers.dev`
- `https://onza-admin-dev.onza.workers.dev`

(sin barra final, sin URI de redirección y sin client secret). Hasta entonces los flags de contraseña de `onza-dev` **se mantienen**:
apagarlos sin Google funcionando dejaría a todos sin acceso a Negocios y a Mega Admin. Cuando el primer inicio de sesión real funcione:
apagar `staff_password_login` y `platform_mfa_optional` en `onza-dev` y retirar `CUSTOMER_EMAIL_LOGIN` de `onza-clientes-dev`.
