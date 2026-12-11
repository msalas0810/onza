# Onza

Web móvil para pedir en la barra y retirar con QR. Cliente, barra y administración del local sobre Next.js 16, React 19, TypeScript y Supabase. **Todo el dinero es simulado** (pagos mock); no hay cobros reales.

**Demo en vivo:** https://onza-branch-preview.onza.workers.dev (rama `main`, pagos de demostración).

Dos ramas permanentes: **`main`** es la demo estable y la única que se publica; **`dev`** es para desarrollo local y experimentos (lo social). El estado vigente y las decisiones están en [`DIARIO.md`](DIARIO.md). Correrlo en tu máquina: [`docs/desarrollo-local.md`](docs/desarrollo-local.md). Arquitectura: [`docs/arquitectura.md`](docs/arquitectura.md).

## Clonar y correr

Requisitos: Node 24 (`.nvmrc`) y Git. Docker solo si querés Supabase local completo.

```sh
git clone https://github.com/msalas0810/onza.git
cd onza
nvm use
npm ci
cp .env.example .env.local   # nunca se versiona; ver abajo
npm run dev                  # http://127.0.0.1:3000
```

## Probar en cinco minutos (sin Docker ni cuentas)

```sh
npm ci
npm run demo:local          # servidor de verificación + app en http://127.0.0.1:3100, datos limpios en cada arranque
```

Cualquier contraseña entra. Todo es ficticio y los pagos son simulados.

**Para mostrársela a un dueño de bar** (computadora y teléfono, con guion): [`docs/demo-cinco-minutos.md`](docs/demo-cinco-minutos.md).

| Rol | Entrar en | Cuenta |
| --- | --- | --- |
| Cualquiera, con un clic | `/interno` (código `onza-demo-local-2026`) | cliente, empleado o administrador |
| Cliente con correo | `/acceso` | `maria@correo.demo` (también `sofia@`, `tomas@`, `valeria@`, `diego@correo.demo`) |
| Picnic por QR de mesa | `/v/picnic?spot=50000000-0000-4000-8000-000000000007` | cliente |

El empleado es `jorge@equipo.demo` y la administración `ana@equipo.demo` (Picnic y Mil948). Se entra por `/interno`: el acceso publicado del personal es con Google, que no existe en local. Usá un perfil o navegador distinto por rol; comparten cookies.

**Teléfono y computadora a la vez** (misma red Wi-Fi de confianza): `npm run demo:local -- --lan` compila y muestra las direcciones con la IP de esta máquina. Sin https no hay cámara: el retiro se valida escribiendo el código.

Recorrido principal: tocá dónde estás en el plano de Picnic, pedí, entrá como barra y vas a ver el mismo pin en la tarjeta; aceptá, marcá listo y entregá con el código privado del ticket. Después abrí la administración: la entrada es «Ahora». Lo social (`/amigos`, el mapa en `/actividad`) se desarrolla en la rama `dev` y se prueba con `npm run demo:local -- --social`.

**Caja (POS) y cocina:** entrá como administración (`ana@equipo.demo`) y abrí `/staff/20000000-0000-4000-8000-000000000004/caja`. Si no hay caja, la terminal ofrece crear «Caja 1»; abrí el turno con un fondo, agregá productos o abrí una mesa, enviá a cocina (`…/kds`) y cobrá en efectivo, SINPE (con referencia) o datáfono externo. Los cobros son registros: Onza no procesa tarjetas. Prueba automática con el simulador abierto: `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test pos --trace off`. API, roles y despliegue: [`ONZA_API_DOCUMENTATION.md`](ONZA_API_DOCUMENTATION.md), [`ONZA_USER_ROLES_MATRIX.md`](ONZA_USER_ROLES_MATRIX.md), [`ONZA_DEPLOYMENT_GUIDE.md`](ONZA_DEPLOYMENT_GUIDE.md).

**Simular una noche cargada** (dos locales, seis clientes a la vez, dos personas de barra en la misma cola, fallos de red y de cobro simulado, y conciliación contra el resumen, el cierre y el CSV): en una terminal `npm run demo:local -- --scenarios`, en otra `npm run test:shift:local`. El resultado queda en `test-results/evidence/busy-shift.json`. CI corre la misma prueba contra un Supabase local real.

Si el comando dice que un puerto está en uso o que ya hay un `next dev` abierto, cerralo (Next permite uno por carpeta) o usá `PORT=3200 SHIM_PORT=54322 npm run demo:local`. El servidor de verificación **no es Supabase**: el canal en vivo solo avisa que hubo cambios (sin RLS), el Storage es mínimo y no hay correo.

## Otros entornos

Sin Supabase podés revisar `/design-system` y los temas (con `ENABLE_DESIGN_SYSTEM=true` en `.env.local`). Para el flujo completo contra una base real hay tres caminos:

- **Supabase local (recomendado):** con Docker abierto, `npm run db:start && npm run demo:configure && npm run demo:seed-users`. `demo:configure` crea `.env.local` con las claves de esa instancia local; nunca sobrescribe uno existente.
- **Servidor de verificación sin Docker:** el de `npm run demo:local` (`scripts/local-shim`, migraciones reales sobre PGlite). Límites y recorridos automáticos: [`docs/desarrollo-local.md`](docs/desarrollo-local.md).
- **Un proyecto Supabase propio y aislado:** copiá `.env.example`, completá URL y clave publicable, y aplicá las migraciones de `supabase/migrations` con `npx supabase db push --dry-run` primero. No apuntes pruebas ni resets a una base compartida sin acordarlo con el equipo.

Qué variable va en qué entorno y si es de navegador o de servidor: comentarios de [`.env.example`](.env.example). `.env.local` contiene secretos de servidor (`SUPABASE_SERVICE_ROLE_KEY`, `PICKUP_TOKEN_ENCRYPTION_KEY`, contraseñas demo): está en `.gitignore`, no lo compartas ni lo pegues en issues o chats. `service_role` nunca va como `NEXT_PUBLIC_*`.

## Verificar antes de un PR

```sh
npm run check                         # tipos, lint, pruebas y build
node scripts/audit/scan-secrets.mjs   # que no se cuelen secretos ni NEXT_PUBLIC_* peligrosos
```

`npm test` corre PostgreSQL real en WASM (PGlite) con roles y RLS. No prueba Auth, Realtime ni Storage reales; para eso hace falta Supabase local o un proyecto aislado. Las pruebas de concurrencia, migraciones y carga están en [`docs/seguridad/auditoria.md`](docs/seguridad/auditoria.md).

## Abrir un PR

1. Partí de `main` actualizado si el cambio va a la demo (`git switch main && git pull`), o de `dev` si es experimental.
2. Creá una rama `feat/<tarea>` o `fix/<problema>`. No se trabaja directo en `main` ni en `dev`.
3. Commits pequeños y coherentes. Cambios de datos o RLS = **migración nueva** (no se editan las ya aplicadas) y tipos regenerados con `npm run db:types:offline`.
4. `npm run check` en verde, y una entrada en `DIARIO.md` (ver la plantilla del PR).
5. `git push -u origin <rama> && gh pr create` y pedí revisión a la otra persona del equipo. Después de cada merge a `main`, PR `main → dev`. Más detalle en [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Despliegue

Un solo camino: **merge a `main` → Worker `onza-branch-preview` → https://onza-branch-preview.onza.workers.dev**, contra el proyecto Supabase `onza-dev` con pagos simulados. Pasos, verificación del commit publicado (`/api/health`) y vuelta atrás: [`docs/operacion/publicar-main.md`](docs/operacion/publicar-main.md).

```sh
npm run cf:build                # empaqueta, revisa secretos y mide el tamaño
npm run cf:preview              # lo anterior + el Worker en workerd local, en http://127.0.0.1:3000
npm run cf:deploy:demo          # publica main en la demo (wrangler con sesión de Cloudflare)
npm run cf:deploy:demo:session  # lo mismo desde una sesión de Claude Code (estáticos por KV, ver docs/portales.md)
```

- **Usá siempre `npm run cf:*`.** `opennextjs-cloudflare build` copia **todos** los valores de `.env*` dentro del Worker, incluida la `service_role`. `scripts/deploy/cf-build.mjs` deja solo las `NEXT_PUBLIC_*`, busca los secretos en todo el bundle y, si encuentra uno, borra `.open-next/` y falla.
- **Tamaño:** el build falla si el Worker comprimido pasa de 3072 KiB (plan Free). El tope de 10 ms de CPU por petición se mira en el Worker desplegado con `npx wrangler tail --env demo`.
- **Variables:** las `NEXT_PUBLIC_*` de la demo salen de `config/demo.public.json`; las de servidor no secretas, de `vars` en `wrangler.jsonc`; los secretos se cargan una vez por Worker (`scripts/deploy/configure-workers-secrets.mjs`).
- **Vista local de Workers:** `cf:preview` no lee `.env.local`. Creá `.dev.vars.demo` (ignorado) con `APP_ORIGIN=http://127.0.0.1:3000` y las claves de retiro; sin `APP_ORIGIN` los POST responden 403.
- **Proxy:** `src/proxy.ts` corre como middleware de Node (marcado experimental por el adaptador).
- **Production** (`deploy-workers.yml`, solo a mano) sigue bloqueado: necesita base propia, dominio y pagos acordados. Ver «Qué falta» en la guía de publicación.
- Workers viejos que este repo ya no actualiza (`onza-demo`, `onza-sandbox`, `onza-clientes-dev`, `onza-negocios-dev`, `onza-admin-dev`) y Vercel (`onza-demo.vercel.app`, sin despliegue por Git): retirarlos lo decide el dueño de la cuenta.
