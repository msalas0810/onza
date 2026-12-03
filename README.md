# Onza

Web móvil para pedir en la barra y retirar con QR. Cliente, barra y administración del local sobre Next.js 16, React 19, TypeScript y Supabase. **Todo el dinero es simulado** (pagos mock); no hay cobros reales.

`main` es la única fuente de trabajo. El estado vigente y las decisiones están en [`DIARIO.md`](DIARIO.md); la guía técnica extensa, en [`docs/Onza-Guia-tecnica.md`](docs/Onza-Guia-tecnica.md).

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

**Simular una noche cargada** (dos locales, seis clientes a la vez, dos personas de barra en la misma cola, fallos de red y de cobro simulado, y conciliación contra el resumen, el cierre y el CSV): en una terminal `npm run demo:local -- --scenarios`, en otra `npm run test:shift:local`. El resultado queda en `test-results/evidence/busy-shift.json`. CI corre la misma prueba contra un Supabase local real.

Si el comando dice que un puerto está en uso o que ya hay un `next dev` abierto, cerralo (Next permite uno por carpeta) o usá `PORT=3200 SHIM_PORT=54322 npm run demo:local`. El servidor de verificación **no es Supabase**: el canal en vivo solo avisa que hubo cambios (sin RLS), el Storage es mínimo y no hay correo.

## Otros entornos

Sin Supabase podés revisar `/design-system` y los temas (con `ENABLE_DESIGN_SYSTEM=true` en `.env.local`). Para el flujo completo contra una base real hay tres caminos:

- **Supabase local (recomendado):** con Docker abierto, `npm run db:start && npm run demo:configure && npm run demo:seed-users`. `demo:configure` crea `.env.local` con las claves de esa instancia local; nunca sobrescribe uno existente.
- **Servidor de verificación sin Docker:** el de `npm run demo:local` (`scripts/local-shim`, migraciones reales sobre PGlite). Recorridos automáticos con Playwright: [`docs/Onza-Guia-tecnica.md`](docs/Onza-Guia-tecnica.md#verificación-local-del-flujo-completo-sin-supabase-remoto).
- **Un proyecto Supabase propio y aislado:** copiá `.env.example`, completá URL y clave publicable, y aplicá las migraciones de `supabase/migrations` con `npx supabase db push --dry-run` primero. No apuntes pruebas ni resets a una base compartida sin acordarlo con el equipo.

Qué variable va en qué entorno y si es de navegador o de servidor: comentarios de [`.env.example`](.env.example). `.env.local` contiene secretos de servidor (`SUPABASE_SERVICE_ROLE_KEY`, `PICKUP_TOKEN_ENCRYPTION_KEY`, contraseñas demo): está en `.gitignore`, no lo compartas ni lo pegues en issues o chats. `service_role` nunca va como `NEXT_PUBLIC_*`.

## Verificar antes de un PR

```sh
npm run check                         # tipos, lint, pruebas y build
node scripts/audit/scan-secrets.mjs   # que no se cuelen secretos ni NEXT_PUBLIC_* peligrosos
```

`npm test` corre PostgreSQL real en WASM (PGlite) con roles y RLS. No prueba Auth, Realtime ni Storage reales; para eso hace falta Supabase local o un proyecto aislado. Las pruebas de concurrencia, migraciones y carga están en [`docs/Onza-Auditoria-seguridad-y-escala.md`](docs/Onza-Auditoria-seguridad-y-escala.md).

## Abrir un PR

1. Partí de `main` actualizado: `git switch main && git pull`.
2. Creá una rama `feat/<tarea>` o `fix/<problema>`. No se trabaja directo en `main`.
3. Commits pequeños y coherentes. Cambios de datos o RLS = **migración nueva** (no se editan las ya aplicadas) y tipos regenerados con `npm run db:types:offline`.
4. `npm run check` en verde, y una entrada en `DIARIO.md` (ver la plantilla del PR).
5. `git push -u origin <rama> && gh pr create` y pedí revisión a la otra persona del equipo. Más detalle en [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Despliegue

Hay dos destinos mientras dura la mudanza. Los dos usan el proyecto Supabase `onza-dev`, con datos de demo y pagos `mock`. **Qué falta para publicar `main`:** [`docs/operacion/publicar-main.md`](docs/operacion/publicar-main.md).

- **Vercel:** https://onza-demo.vercel.app. `vercel.json` desactiva el despliegue por Git (`git.deploymentEnabled=false`): un push a `main` ya **no** publica y la URL sirve código anterior.
- **Cloudflare Workers (nuevo):** Next 16 con [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare). Dos entornos en `wrangler.jsonc`: `preview` (worker `onza-preview`) y `production` (worker `onza`).

**Antes de integrar a `main` un cambio con migración:** probala en un entorno aislado (la CI levanta un Supabase completo en cada push a `feat/**`), hacé un respaldo, revisá `npx supabase db push --linked --dry-run` y recién ahí aplicala. `main` no debe adelantarse a la base. Aplicar migraciones remotas y cambiar variables lo decide una persona autorizada.

Existe además un Worker `onza-demo` (`onza-demo.onza.workers.dev`), publicado antes de unificar con una configuración que ya no está en el repo: estos comandos no lo actualizan (ver PEN-026 en `DIARIO.md`).

### Workers: comandos

```sh
npm run cf:build              # empaqueta, revisa secretos y mide el tamaño
npm run cf:preview            # lo anterior + el Worker en workerd local, en http://127.0.0.1:3000
npm run cf:deploy:preview     # lo anterior + despliegue a onza-preview (requiere sesión de Cloudflare)
npm run cf:deploy:production  # idem, worker onza
```

- **Usá siempre `npm run cf:*`.** `opennextjs-cloudflare build` copia **todos** los valores de `.env*` dentro del Worker, incluida la `service_role`. `scripts/cf-build.mjs` deja solo las `NEXT_PUBLIC_*`, busca los secretos en todo el bundle y, si encuentra uno, borra `.open-next/` y falla.
- **Tamaño:** el build falla si el Worker comprimido pasa de 3072 KiB, el tope del plan Free. El otro tope de Free (10 ms de CPU por petición) no se puede medir en local: mirá `npx wrangler tail --env preview` en el Worker desplegado. Pasar a un plan pago lo decide el dueño.
- **Variables:** las `NEXT_PUBLIC_*` se fijan al compilar (salen de `.env.local` o del entorno). Las de servidor no secretas están en `vars` de `wrangler.jsonc`. `APP_ORIGIN` y los secretos se cargan una vez por entorno (abajo).
- **Vista local:** `cf:preview` **no** lee `.env.local` en el Worker. Creá `.dev.vars.preview` (ignorado por git) con `APP_ORIGIN=http://127.0.0.1:3000`, `PICKUP_TOKEN_ENCRYPTION_KEY`, `PICKUP_TOKEN_KEY_VERSION` y, si usás `/api/team`, `SUPABASE_SERVICE_ROLE_KEY`. Sin `APP_ORIGIN` todos los POST responden 403. Para correr los recorridos sin Supabase real, ver [`docs/Onza-Guia-tecnica.md`](docs/Onza-Guia-tecnica.md#el-mismo-recorrido-sobre-workers).
- **Proxy:** `src/proxy.ts` corre como middleware de Node, que el adaptador marca como **experimental**. Si una versión lo rompe, la alternativa es renombrarlo a `src/middleware.ts` (runtime edge, en desuso pero soportado en Next 16).
- **Estáticos:** Cloudflare los sirve sin pasar por Next; sus headers están en `public/_headers`.

### Workers: pasos manuales del dueño

En este orden, una sola vez.

1. **Cuenta de Cloudflare (plan Free)** y `npx wrangler login`.
2. **Primer despliegue del preview:** `npm run cf:deploy:preview`, con `.env.local` apuntando a `onza-dev`. Anotá la URL `https://onza-preview.<cuenta>.workers.dev`. Hasta el paso 3, entrar funciona pero todos los POST se rechazan (falta `APP_ORIGIN`).
3. **Secretos del preview:** `node scripts/configure-workers-secrets.mjs --env preview --origin https://onza-preview.<cuenta>.workers.dev`.
   - `PICKUP_TOKEN_ENCRYPTION_KEY` tiene que ser **la misma que usa Vercel**. Con otra, los tickets abiertos no se pueden leer. Comparala antes de cargarla.
   - `--service-role` carga además `SUPABASE_SERVICE_ROLE_KEY`. Sin ella no funciona el alta del equipo (`/api/team`). Es la decisión pendiente PEN-014.
4. **Supabase → Authentication → URL Configuration:** sumá `https://onza-preview.<cuenta>.workers.dev/**` a *Redirect URLs*. No quites las de Vercel. *Site URL* cambia recién con el dominio definitivo.
5. **PEN-015:** el registro de cuentas nuevas falla hasta apagar «Confirm email» o configurar un SMTP propio.
6. **Verificar el preview:** `ONZA_APP=https://onza-preview.<cuenta>.workers.dev node scripts/verify-dominio-picnic.mjs` (usa las cuentas demo y deja un pedido entregado en Picnic), `npm run verify:hosted:security` y `node --env-file=.env.local scripts/verify-hosted-realtime.mjs`. Los dos últimos prueban Supabase directamente y escriben datos de prueba en `onza-dev`.
7. **GitHub (opcional, para desplegar desde Actions):** secrets `CLOUDFLARE_API_TOKEN` (permiso *Workers Scripts: Edit*) y `CLOUDFLARE_ACCOUNT_ID`; variables de repositorio `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `CLOUDFLARE_DEPLOY_ENABLED=true`. Con eso, cada push a `main` despliega el preview, y production se lanza a mano desde `main` (*Deploy Workers → Run workflow*).
8. **Production y dominio (más adelante):** repetí 2 a 4 con `production`; sumá el dominio propio al Worker y el DNS; en Supabase cambiá *Site URL* y *Redirect URLs*; cargá de nuevo `APP_ORIGIN` con el dominio; recién ahí desconectá la integración de Git de Vercel.

- **Probar el demo de Vercel:** `node scripts/verify-dominio-picnic.mjs` (sin `ONZA_APP`). Pasos a mano en `DIARIO.md`, D-2026-11-27-05.
- **Picnic:** es el bloque «Picnic (demo ficticio)» de `supabase/seed.sql`, con su plano ilustrativo. No son datos reales del local.

### Vista previa de la rama de desarrollo

Para ver los cambios de la rama de desarrollo en el navegador sin tocar `main` ni production: `.github/workflows/deploy-dev-preview.yml`.

- **Qué hace:** cada push a la rama `claude/serene-bohr-guegup` (la única autorizada) corre `npm run check` (typecheck, lint, pruebas, build) y los E2E de navegador (`design-system` y `local-ui`). Solo si pasan, y solo con la variable `DEV_PREVIEW_DEPLOY_ENABLED=true` y desde esa única rama (nunca `main` ni otra rama `claude/*`), construye **sin** el token (`npm run cf:build`) y publica `--env branch-preview` en un paso aparte, el único que recibe el token.
- **Dónde:** Worker propio `onza-branch-preview` (entorno `branch-preview` de `wrangler.jsonc`), en `https://onza-branch-preview.<subdominio>.workers.dev`. No toca `onza` (production), `onza-preview` (el que despliega `main`) ni los portales `onza-*-dev`.
- **Con qué base:** siempre `onza-dev`. `scripts/deploy/assert-dev-preview.mjs` frena el despliegue si `NEXT_PUBLIC_SUPABASE_URL` no es la de `onza-dev` o si la rama no es la de desarrollo. Pagos `mock`, `REAL_PAYMENTS_ENABLED=false`.
- **Activarlo (una vez):**
  1. GitHub → Settings → Environments → `branch-preview` (se crea solo al primer uso, o a mano): regla *Deployment branches* = solo `claude/serene-bohr-guegup` (nombre exacto, sin comodines) y, si se quiere, un revisor obligatorio. `main` y los patrones como `claude/**` no deben estar en esa lista. **En ese environment** (no a nivel de repositorio) los secrets `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`. El token, de la cuenta de los Workers y con solo *Account → Workers Scripts: Edit* (más *Account Settings: Read* si wrangler lo pide). Variable de repositorio `DEV_PREVIEW_DEPLOY_ENABLED=true`. **Ya no se usan** `NEXT_PUBLIC_SUPABASE_URL` ni `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de GitHub: GitHub imprime el valor de las variables en el registro de cada paso (público en este repo) y una vez se cargó ahí un token personal. La URL de `onza-dev` y su clave *publicable* salen de `config/dev-preview.public.json` (`scripts/deploy/load-public-env.mjs` valida la forma, rechaza `sbp_…`, `sb_secret_…` y `service_role`, y no imprime la clave). Si se borra la variable vieja de GitHub, nada cambia.
  2. Tras el primer despliegue, cargar los secretos del Worker: `node scripts/deploy/configure-workers-secrets.mjs --env branch-preview --origin https://onza-branch-preview.<subdominio>.workers.dev`. Sin `APP_ORIGIN` los POST responden 403.
  3. Supabase → Authentication → URL Configuration: sumar el origen del Worker a *Redirect URLs*.
- **Desde una sesión de Claude Code:** `npm run cf:deploy:branch-preview:session` (con `CLOUDFLARE_ACCOUNT_ID` y la credencial de la sesión). Sirve los estáticos desde el KV `onza-branch-preview-assets` y publica con `wrangler.portales.jsonc`, porque la subida nativa de assets falla detrás del proxy de la sesión (401, ver `docs/portales.md`). Es lo que publicó https://onza-branch-preview.onza.workers.dev la primera vez; el workflow de GitHub usa el camino normal.
- **Qué commit está publicado:** `GET /api/health` devuelve `commit` (el `GITHUB_SHA` con el que compiló el despliegue de Actions). `EXPECT_COMMIT=<sha> node scripts/verify/preview.mjs` lo compara y además recorre la Preview con un navegador real (puertas del Mega Admin, invitado, cliente con correo, barra, pago simulado y cancelación); las credenciales de prueba van por entorno (`QA_CUSTOMER_*`, `QA_STAFF_*`), nunca en el repo.
- **Ver en la vista previa el trabajo de otra rama (por ejemplo la de otra sesión de Claude Code):** se integra en `claude/serene-bohr-guegup` (`git merge`), no se autoriza otra rama. Cambiar la rama autorizada exige tocar a la vez el workflow (`on.push.branches` y el `if` del job `deploy`), `DEV_PREVIEW_BRANCH` de `scripts/lib/dev-preview.mjs` y la regla del environment; `tests/scripts/dev-preview.test.ts` falla si no coinciden. Solo se publica de una en una (`concurrency` sin cancelar), y siempre al Worker `onza-branch-preview`.
