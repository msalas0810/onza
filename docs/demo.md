# Entorno demo aislado (sandbox) · histórico

> **Histórico (2026-12-07).** El Worker `onza-sandbox` y su base `pedidos` siguen en la cuenta, pero el repo ya no tiene el entorno `sandbox` ni un camino para publicarlo: no recibe cambios. La demo que se mantiene es https://onza-branch-preview.onza.workers.dev, desde `main` ([`operacion/publicar-main.md`](operacion/publicar-main.md)), y la local es `npm run demo:local` ([`desarrollo-local.md`](desarrollo-local.md)). Retirar `onza-sandbox` lo decide el dueño de la cuenta.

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

## Quién puede entrar (código de tester)

Las cuentas con un clic dan administrador y Mega Admin de los datos ficticios, así que se abren **solo con el código de tester** (`SANDBOX_ACCESS_CODE`, secreto del Worker de 16 caracteres como mínimo). Sin código configurado no abre ningún rol. La primera vez la pantalla pide el código; después una cookie firmada de 12 horas permite cambiar de rol. Para rotarlo: `wrangler secret put SANDBOX_ACCESS_CODE --env sandbox` (las cookies anteriores dejan de valer).

## Los cuatro roles

| Botón | Cuenta ficticia | Entra a | Qué prueba |
| --- | --- | --- | --- |
| Cliente | `cliente@demo.onza.test` | `/` | Menú, carrito, pago simulado, QR de retiro, amigos y juego |
| Empleado | `empleado@demo.onza.test` | `/staff/<Sala Norte>` | Cola de la barra de un local |
| Administrador de negocio | `admin@demo.onza.test` | `/panel` | Panel de la empresa «Grupo Demo Onza» y sus cuatro locales |
| Mega Admin | `mega@demo.onza.test` | `/admin` | Plataforma: empresas, locales, usuarios, auditoría, finanzas |

Los botones están solo en la página interna **`/interno`** (`https://onza-sandbox.onza.workers.dev/interno`, no enlazada y 404 fuera del sandbox); las pantallas públicas de acceso no los muestran. Una vez dentro (y solo con la cookie de tester), el selector **Demo · <rol>** cambia de rol sin cerrar sesión a mano. Las contraseñas son aleatorias, solo las conoce el servidor del demo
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
`npx supabase db push --db-url "$SUPABASE_DB_URL"` (cadena de conexión de la base de `pedidos` con su contraseña, tomada de Supabase → Settings → Database y guardada solo en tu terminal) y después
`psql` con `supabase/seed.sql` y el `accounts.sql` ya sustituido.

## Estado (2026-11-29)

- **Operativo:** https://onza-sandbox.onza.workers.dev. Esquema 001–047 en `pedidos` (catálogo idéntico al de `onza-dev`), semilla y cuatro cuentas ficticias.
- Cambios de SQL frente a los archivos, solo en `pedidos` y con equivalencia comprobada: tres `drop trigger if exists` omitidos (base vacía) y `alter policy venues_read` en lugar de `drop policy` + `create policy`.
- Límite conocido: el plan Free de Cloudflare rechaza ≈0,5 % de las peticiones por límite de recursos; recargar lo resuelve.
- La ruta heredada `/admin/<local>` no admite a la cuenta Mega Admin (usa `/admin/establecimientos`).

## Google en los portales reales

El Client ID `567552018047-rcvtro67grppachvf0o87bfm9uiklk6v.apps.googleusercontent.com` está en los tres Workers y sus orígenes están bien registrados
(Google responde 302 a los tres y 403 a uno no registrado). El error «The given origin is not allowed for the given client ID» lo causaba la cabecera
`Referrer-Policy: no-referrer` de la app, no Google Cloud ni la propagación: el botón de Google deduce el origen del referer. Corregido a
`strict-origin-when-cross-origin`; el botón ya se dibuja en los tres portales. **Falta un inicio de sesión real con una cuenta de Google.** Cuando funcione:
apagar `staff_password_login` y `platform_mfa_optional` en `onza-dev` y retirar `CUSTOMER_EMAIL_LOGIN` de `onza-clientes-dev`.
