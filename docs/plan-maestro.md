# Onza — Plan maestro: una sola versión, código limpio, cuentas demo y UX lista para inversionistas

## Contexto

Manu pidió examinar Onza tal como está, dejar **un solo repo y una sola versión** (sin ramas ni código sin uso), cuentas de prueba con contraseñas fáciles (bares, admins, mega admin y varios clientes para probar Amigos y el mapa), revisar toda la UX (zona del pulgar, menos texto, íconos animados, pedir un trago más rápido), completar el flujo de **mega admin** (dar de alta bares y crear sus admins) y dejar la app lista para demo con inversionistas. Este plan lo ejecuta después **Claude Sonnet**, por etapas.

### Hallazgos clave del examen (2026-11-29)

1. **`main` no es la versión vigente.** `origin/feat/portales` contiene `main` completo (fast-forward, 0 commits atrás) más `feat/workers`, `feat/unificado`, `feat/mega-admin` y `claude/eloquent-hamilton-rw4w0y`: Cloudflare Workers, juego y avatares, mega admin, organizaciones, Google, inventario, facturación, finanzas, canje, referidos y preórdenes. Son 249 archivos y +27k líneas.
2. **La base `onza-dev` ya tiene 001–044 aplicadas.** `main` (Vercel, onza-demo.vercel.app) corre código viejo contra esa base. Desde la 037, `is_staff` exige una sesión de Google registrada, así que **en la práctica nadie del equipo puede entrar**: el cliente OAuth de Google nunca se creó (PEN-035).
3. **Ramas remotas:** hay 11. Las de invitado (`claude/cool-hawking-4i6xag`, `claude/affectionate-fermat-s2u74m`), `claude/kind-cannon-4gv720` y `feat/mapa-interactivo` no se integran: chocan con el blueprint §0 y con la numeración 025/026, y quedaron superadas.
4. **Datos sucios en `onza-dev`:**
   - Usuarios: 44, de los cuales 26 nunca se confirmaron, y solo 9 perfiles.
   - Pedidos de prueba: 63.
   - Empresas: 0, ningún local asignado a una organización.
   - Bares reales con menú inventado: 5 (Mil948, Wilk, Stiefel, Apotecario, Otro Bar).
   - Ningún local tiene coordenadas, así que el mapa de Actividad sale vacío.
5. **Deuda de código:**
   - Hay dos portales de negocio en paralelo: el viejo (`/admin/[venueId]`, `/staff`, `/equipo/locales`, `TeamPanel`, `StaffShell`) y el nuevo (`/panel/*`, `StaffPanel`, `PanelShell`), cosidos por `sync_legacy_membership`.
   - `/onza/*` queda como herencia (PEN-028).
   - Hay tres formularios de acceso laboral, todos solo con Google.
   - `/admin` y `/panel` no tienen botón para cerrar sesión.
   - Hay 2 editores de avatar y 3 sistemas de estilos.
   - Unos 20 scripts y unos 30 documentos son históricos, `docs/evidence` pesa 18 MB y `InterVariable.woff2` está repetida 3 veces.
   - El job de CI `supabase-integration` probablemente falla, porque `loginStaff` usa contraseña.
6. **UX del cliente:**
   - Pedir lleva 6 toques, con un carrito redundante.
   - La barra inferior tapa el CTA en carrito y checkout.
   - El estado activo de la navegación está roto (`.ico` nunca se aplica).
   - Amigos tiene unos 40 textos.
   - El juego agrega 6 pantallas y 4 «monedas».
   - Los íconos son estáticos y no hay un sistema de íconos animados.

### Decisiones de Manu (tomadas en esta sesión)

| Tema | Decisión |
| --- | --- |
| Base | `feat/portales` → `main`. Tag de respaldo por cada rama vieja; después se borran todas las demás |
| Despliegue | **Una sola URL en Cloudflare** (un Worker sin `ONZA_PORTAL` que sirve cliente, barra, negocio y mega admin). Los 3 portales quedan como opción de producción |
| Acceso | Migración **045** con flag: email + contraseña para todos en demo; Google queda listo para producción (flag apagado) |
| Contraseñas | **Manu pone el repo en privado**; las cuentas se documentan en `docs/demo.md` |
| Juego | Se simplifica en **Perfil**: navegación de 4 pestañas y una sola moneda, «Puntos». Tienda, historias y ranking quedan detrás de un feature flag |
| Datos | **Reset completo con respaldo** de `onza-dev` y semilla nueva |

> El «ponytail skill» mencionado no existe en esta sesión. Para la calidad se usan `/simplify`, `/code-review`, `design:accessibility-review`, `design:ux-copy` y `design:design-critique`.

---

## Reglas para quien ejecute (Sonnet)

- Leer `DIARIO.md` (de la rama `feat/portales`), `AGENTS.md` y **`node_modules/next/dist/docs/`** antes de tocar Next 16.
- Cada etapa termina con `npm run check` en verde, su propio commit (o commits), una entrada en `DIARIO.md` y su evidencia. Nada de «funciona» sin evidencia.
- **Seguridad y dinero se mantienen:**
  - `PAYMENT_PROVIDER=mock`, BAC falla explícitamente.
  - No hay `NEXT_PUBLIC_*` secretos.
  - Precio, rol y estado se validan en el servidor.
  - El flag de contraseña **nunca** se enciende en un proyecto de producción.
- Migraciones nuevas: aditivas (R4 expandir → desplegar → contraer), con reversión en `supabase/rollbacks/` y prueba en `tests/db/`. La próxima es la **045**.
- Sin dependencias nuevas salvo la que este plan justifica (MapLibre, etapa 5.7).
- Nunca escribir contraseñas en `DIARIO.md`. Solo en `docs/demo.md`, y únicamente después de confirmar que el repo es privado.

---

## Etapa 0 · Respaldo y preparación (antes de tocar nada)

1. Hacer `pg_dump` completo de `onza-dev` (incluye `auth`) y guardarlo fuera del repo, en el scratchpad. Anotar en el diario los conteos antes del cambio.
2. `git fetch` de todas las ramas. Crear tags `archive/<rama>` para cada una de las 10 ramas distintas de `main` y `archive/main-pre-unificacion` en `20c8cac`. Subir los tags con `git push origin --tags`.
3. Confirmar con Manu (bloqueante):
   - que el **repo ya es privado**;
   - que el proyecto de Vercel se desconectó o se borró. Si no se puede, dejar un `vercel.json` con `{"git":{"deploymentEnabled":false}}` para que el push a `main` no publique una build rota.

## Etapa 1 · Unificar: una sola rama `main`

1. Hacer `git checkout -B claude/keen-ptolemy-mvwr23 origin/feat/portales` (la rama de sesión arranca de la versión vigente).
2. Ajustar `DIARIO.md`:
   - «Estado actual»: `main` = única versión, Worker único, base en 044.
   - Pasar al archivo las entradas anteriores al 2026-11-27, sin borrarlas: moverlas a `docs/diario/2026-11-hasta-26.md` con un enlace.
   - Cerrar los PEN resueltos por este plan (013, 024, 028, 035 parcial, 037 y 038).
3. Fast-forward de `main` a la punta: `git push origin claude/keen-ptolemy-mvwr23:main`, sin force.
4. Borrar las ramas remotas `claude/affectionate-fermat-s2u74m`, `claude/cool-hawking-4i6xag`, `claude/eloquent-hamilton-rw4w0y`, `claude/kind-cannon-4gv720`, `feat/mapa-interactivo`, `feat/mega-admin`, `feat/portales`, `feat/unificado` y `feat/workers`. Siguen recuperables por su tag `archive/*`.
5. Al final de todo el plan, borrar también la rama de sesión: solo queda `main`.

## Etapa 2 · Limpieza del repo (estructura de startup profesional)

**Raíz final:** `README.md`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `DIARIO.md`, `THIRD_PARTY_NOTICES.md`, `.env.example`, la configuración (`package.json`, `tsconfig`, `eslint`, `next`, `open-next`, `wrangler.jsonc`, `vitest`, `playwright`) y `src/`, `supabase/`, `scripts/`, `tests/`, `public/`, `design/`, `brand/`, `docs/`.

1. **Borrar** (siguen en el historial y en el tag `archive/main-pre-unificacion`):
   - `PROMPT-CODEX*.md`, `VALIDACION.md`, `MANIFEST.sha256`, `Onza-documento-maestro.pdf`, `Onza-UX-v2.md`
   - `scripts/check-kit.py`
   - `design/maquetas-v1/`
   - `docs/evidence/` (18 MB)
   - `fixtures/demo-data.json`, si el shim deja de usarlo, y `fixtures/real-venues.json` junto con `scripts/demo/seed-real-venues.mjs`
   - `features/loyalty/components-loyalty-admin.placeholder`
2. **Mover:**
   - `Onza-Product-Blueprint-v3.md` → `docs/producto/blueprint.md`, actualizando las referencias en `AGENTS.md` y `src/lib/access-policy.ts`.
   - `contracts/` → `src/features/payments/contracts/`.
3. **Ordenar `docs/`** en `docs/README.md` (índice), `producto/`, `arquitectura.md` (portales, Workers, Supabase, módulos), `acceso-y-roles.md` (nuevo: tipos de cuenta, flag de contraseña y Google), `operacion/runbook.md`, `pagos-bac.md`, `seguridad/auditoria.md`, `negocio/{mega-admin,operacion-comercial,juego-y-economia,fidelizacion}.md` y `demo.md` (cuentas y guion).
   - Los documentos históricos se borran: `01`, `04`, `05`, `plan-*`, `hosted-*`, `implementation-status`, `review-notes`, `Onza-Plan-de-pulido`, `Especificacion-de-rescate`, `Matriz-de-entrega`, `Noche-decisiones`, `Entrega-en-el-lugar`, `github-vercel`, `vercel-demo` y `Guia-tecnica`.
   - Las decisiones que sigan vigentes pasan a `docs/decisiones/` como ADR cortos.
4. **Ordenar `scripts/`** en `scripts/{dev,db,deploy,demo,verify,audit,lib,local-shim}`.
   - Borrar los obsoletos (PEN-037): `verify-pulido-*`, `verify-entrega-*`, `verify-dominio-picnic`, `verify-hosted-*`, `inspect-hosted-ui`, `measure-*`, `shots-*`, `verify-maquetas`, `verify-audit-sesiones`, `verify-rescate-*`, `verify-tus-locales`, `verify-access-video`, `verify-admin-noche`, `verify-amigos-actividad`, `verify-local-flow` y `seed-users.mjs` (lo reemplaza la etapa 4).
   - Quitar `wrangler.portales.jsonc` y `cloudflare/portales-worker.js`, salvo que la etapa 10 demuestre que el despliegue desde la sesión todavía necesita assets en KV. En ese caso, una sola configuración `wrangler.jsonc` env `demo` más `scripts/deploy/upload-assets.mjs`, documentado.
   - Limpiar `package.json`: un solo `db:types`, sin scripts de Vercel ni `verify:hosted:*`, y agregar `demo:reset`, `demo:refresh` y `verify:demo`.
5. **Fuente:** dejar un solo `InterVariable.woff2` (en `public/fonts`) y que `brand/` apunte a esa copia.
6. **Código muerto en `src/`:**
   - Borrar `app/login`, `app/settings`, `app/equipo/clave` y la lógica `mustChangePassword` → `/equipo/clave` en `proxy.ts` y `access-policy.ts`.
   - Correr `npx knip` (sin instalarlo como dependencia) y borrar los exports sin uso.
7. Quitar las menciones a Vercel en código, scripts, `.gitignore`, el workflow y las pruebas (`tests/lib/request-origin.test.ts`).

## Etapa 3 · Acceso demo: contraseña con flag, un solo login y logout en todos lados

**Migración `202611300045_demo_password_login.sql`** (con reversión y pruebas):
- `private.configuration`: agregar `staff_password_login boolean not null default false` y `platform_mfa_optional boolean not null default false`.
- Redefinir `private.auth_is_google()` como `(select staff_password_login …) or exists(google_sessions …)`. Esto destraba `is_staff`, `is_onza`, `is_platform_operator`, `org_role`, `org_venue_access`, `org_my` y `org_scope` sin tocar cada función.
- Hacer que `private.platform_mfa_recent()` devuelva true si `platform_mfa_optional`. El TOTP no está activado en el proyecto (PEN-030) y sin esto bloquea el alta de bares.
- Agregar una guarda: un trigger que impida encender cualquiera de los dos flags si `demo_enabled=false`.
- Pruebas en `tests/db/google-only.test.ts`, con casos de flag apagado (todo igual que hoy) y flag encendido (contraseña entra; R1 sigue: una cuenta personal no entra como equipo).

**Un solo acceso** (`/acceso`):
- Formulario visible de correo y contraseña (no dentro de un `<details>`), botón de Google y nada de «Apple · Próximamente».
- Al entrar, un enrutador de servidor `/inicio` decide el destino según `current_account()`, la membresía de empresa y el operador: cliente → `/`, barra → `/equipo`, empresa → `/panel` y operador → `/admin`.
- `/equipo/acceso`, `/panel/acceso` y `/admin/acceso` pasan a ser alias que muestran el mismo componente con su rótulo. En modo 3 portales, cada uno conserva su política por portal.
- R1 y R2 se mantienen: personal y laboral siguen siendo cuentas distintas, y `/sesion-activa` sigue igual.
- El formulario de contraseña para equipo se muestra solo si `STAFF_PASSWORD_LOGIN=true` (variable de servidor que refleja el flag de la base). Reutilizar `AuthForm` (`src/features/account/components/auth-form.tsx`); `PortalLogin` y `StaffLogin` se fusionan en él.

**«Probar como»** (solo con `DEMO_LOGIN_ENABLED=true`):
- Una fila de 4 chips en `/acceso`: Cliente, Barra, Dueño de bar y Mega admin.
- Usa `POST /api/demo-session` (ya existe en `src/features/demo/server/demo-accounts.ts` e inicia sesión en el servidor, sin credenciales en el navegador). Hay que ampliarlo de 3 a 4 roles.

**Logout:**
- Agregar `LogoutButton` (de `src/features/account/components/account-actions.tsx`) a `platform-shell.tsx` y `panel-shell.tsx`, además del menú de cuenta en cada shell.
- Usar `signOutDevice` (`src/lib/supabase/sign-out.ts`) y limpiar según R6.
- Un logout siempre vuelve a `/acceso`.

**Invitaciones con contraseña (solo con el flag):**
- `/panel/invitacion/[token]` ofrece «Crear contraseña» además de Google.
- Restaurar una ruta de aceptación con contraseña, protegida por el flag y con límite de intentos, que llama a `invitation_accept` (la RPC del service role ya existe).

**Límite de intentos** en `/api/auth/google`, `/nonce`, `/api/demo-session` y la aceptación de invitaciones (PEN-039): ventana por IP en memoria del Worker como mínimo, documentada.

## Etapa 4 · Datos y cuentas de demo (reset de `onza-dev`)

**Script `scripts/demo/reset.mjs`** (`npm run demo:reset`):
- Exige `DEMO_MODE=true`, rechaza cualquier proyecto que no sea `onza-dev` y pide confirmar escribiendo el ref.
- Usa la Admin API con `service_role`. La clave se lee de la Management API con el proxy y se carga en `.env.local`, nunca en git.

**Pasos del reset:**
1. Borrar los pedidos, sus eventos y tickets, los check-ins, las amistades, las historias y los movimientos de puntos y monedas.
2. Borrar los locales `mil948`, `stiefel-pub`, `wilk`, `apotecario`, `otro-bar` y `patio-central` si no se reutiliza, junto con sus productos (revisar las claves foráneas y el orden).
3. Borrar todos los usuarios de Auth **excepto** la cuenta del operador real (Google).
4. Crear la semilla de abajo, idempotente (`upsert` por slug o correo).
5. Encender `staff_password_login`, `platform_mfa_optional` y `demo_enabled`.
6. Imprimir el resumen con conteos.

**Semilla** (todo ficticio, «Onza Demo»). La contraseña de todas las cuentas es la misma, fácil y documentada en `docs/demo.md`: se define en `docs/demo.md` cuando el repo sea privado (6 caracteres o más, lo que acepta Supabase). El dominio es `@onza.test` (reservado para pruebas).

| Rol | Cuenta | Qué demuestra |
| --- | --- | --- |
| Mega admin | `mega@onza.test` (operador demo agregado con `scripts/db/add-operator.mjs`) y la cuenta real del operador con Google | Alta de empresa, local e invitaciones; finanzas; refrescar demo |
| Dueño, «Grupo Picnic» | `dueno.picnic@onza.test` | Panel de empresa con 1 local |
| Barra Picnic | `barra.picnic@onza.test` | Cola en tiempo real, mapa con pin, entrega con QR |
| Dueño, «Norte Hospitality» | `dueno.norte@onza.test` | Empresa con 2 locales (Sala Norte y Patio Central) |
| Barra Sala Norte | `barra.norte@onza.test` | Segunda barra para mostrar el aislamiento |
| Clientes | `ana`, `beto`, `caro`, `dani`, `eli`, `fer`, `gabi`, `hugo` @onza.test (con perfil completo y avatar) | Amigos y mapa |
| Multitud (sin login) | `multitud01…30@onza.test` con contraseña aleatoria | Llenar el mapa de calor (mínimo 5 personas) |

- **Amistades:** ana↔beto, ana↔caro, ana↔dani, beto↔eli, caro↔fer. Solicitud pendiente de gabi → ana. Hugo sin amigos, para mostrar «agregar por @».
- **Locales:** 4 ficticios con coordenadas ficticias en San José:
  - Picnic, en Barrio Escalante: entrega a la mesa y plano.
  - Sala Norte, en Barrio Amón.
  - Patio Central, en San Pedro.
  - Club Cero, en Los Yoses, cerrado.

  Cada uno tiene un menú de 8–12 productos con ilustración y precio. Reusar los bloques de `supabase/seed.sql` y `scripts/demo/generate-product-illustrations.mjs`.
- **Empresas:** 2 organizaciones con `is_demo=true` y los locales asignados. Cierra PEN-029 para los datos demo.
- **Historial:** pedidos entregados de los últimos 14 días, unos 150 por local con horas pico realistas. Así «Resumen», «Ventas» y «Finanzas» muestran curvas reales. Insertar por las RPC o con SQL directo marcado como demo, nunca saltando los triggers de montos.
- **Actividad (`npm run demo:refresh`, `scripts/demo/refresh.mjs`):** check-ins de la multitud y los amigos (por 3 h, con compartir encendido para amigos):
  - Picnic: 25 o más (nivel alto).
  - Sala Norte: 10–24.
  - Patio Central: 5–9.

  Además: RPC `public.demo_refresh_activity()` en la **migración 046**, `security definer`, solo para el operador y solo con `demo_enabled`. Mega admin la usa con un botón «Refrescar demo» para no depender de una terminal antes de la reunión.

## Etapa 5 · UX del cliente (pulgar primero, menos texto, íconos animados)

**Principios** (agregar a `AGENTS.md`):
- Una acción primaria por pantalla, en el tercio inferior.
- En los flujos (pedir, pagar, seguimiento) el CTA reemplaza a la barra inferior.
- Como máximo 1 línea de ayuda por pantalla. Los textos legales viven solo en `/acceso` y `/policies`.
- Toda acción con su ícono animado y respeto de reduced motion.

1. **Navegación** (`src/components/ui/navigation.tsx`, `globals.css:364`):
   - 4 pestañas: **Explorar · Pedidos · Social · Perfil**.
   - Arreglar el estado activo: aplicar `.ico` y agregar un indicador «pill».
   - Badge en Pedidos con el pedido activo.
   - Ocultar la barra en `/checkout` y `/orders/[id]` cuando hay un CTA fijo.
2. **Sistema de íconos animados**, sin dependencias:
   - Un componente `src/components/ui/animated-icon.tsx` envuelve los SVG de lucide, con `pathLength=1` y variantes CSS `draw | pop | wiggle | bounce | spin-once | pulse` disparadas por prop o estado.
   - Tokens de movimiento existentes (`design/tokens.css:91-96`); con reduced motion queda estático.
   - Usos: pestaña activa (pop), agregar (la bolsa cae y el contador hace pop), estados del pedido (reloj → coctelera → check dibujado), solicitud de amistad (wave), «Estoy acá» (pin con pulse), refrescar (spin-once).
   - Documentarlo en `/design-system`.
3. **Pedir en 4 toques:** local → «+» → «Pedir ₡X» en el dock → «Confirmar».
   - Fusionar `/cart` con `/checkout`: el dock lleva directo al checkout, con los ítems editables arriba. `/cart` redirige.
   - Botón «+» circular de 44 px a la derecha de cada fila, más tocar la foto para agregar con haptic visual (fly-to-dock con CSS).
   - El paso de cantidad aparece al primer toque.
   - Lo de siempre: chip «Tu favorito» arriba del menú, a partir de `favorite_drink` y el último pedido.
4. **Página del local** (`src/app/v/[slug]/page.tsx`):
   - Cabecera compacta (foto, nombre, estado y ETA como chips con ícono), luego las categorías en chips fijos y el menú. «Estoy acá» pasa a ser un toggle en la cabecera con una hoja inferior (1 h / 2 h / 3 h y compartir), sin salir del menú.
   - `PresenceStrip`: caras de amigos, sin texto.
5. **Checkout** (`checkout.tsx`, 787 líneas: partir en subcomponentes):
   - Segmented con íconos (barra / mi mesa) y el plano solo si se elige mesa.
   - Puntos como un toggle «Usar ₡X en puntos» en lugar del slider con frase.
   - Una sola línea «Pagás en el local».
6. **Seguimiento:**
   - Al pedir, ir solo a `/orders/[id]`.
   - Hero con un ícono animado de estado y una palabra (Enviado, Preparando, Listo, Entregado).
   - QR grande y brillo máximo cuando está listo, con el código agrupado debajo.
   - La explicación larga se resume en un ícono de info que abre una hoja.
7. **Social** (`/social`, que reemplaza `/amigos` y `/actividad`; ambos redirigen):
   - Arriba, el mapa: **MapLibre GL + teselas OpenFreeMap** (sin clave) como isla `use client`, con CSP actualizada y fallback al esquema actual si falla la carga. Muestra el calor por nivel (nunca el conteo) y los avatares de amigos que comparten.
   - Abajo, la lista de amigos «en X hasta las HH» y la búsqueda por @ con resultado inline.
   - Solicitudes como chips para aceptar o rechazar.
   - El texto baja de unos 40 a menos de 10 cadenas.
   - Referidos: una sola tarjeta compacta «Invitá» con un botón de compartir (Web Share API).
8. **Perfil** (reemplaza Juego y Cuenta; `/juego` y `/cuenta` redirigen):
   - Un solo avatar: se elige el dibujado (juego) y la foto queda como opción dentro del editor. Fusionar `features/account/components/avatar-editor.tsx` y `features/game/components/avatar-editor.tsx`.
   - Nivel y XP en una barra, **Puntos** como única moneda visible (XP es progreso, no moneda; las Avatar Coins pasan a la sección Tienda detrás del flag), logros en grilla de íconos.
   - Ajustes en una lista (tema, notificaciones, privacidad, cerrar sesión).
   - Feature flags en `src/lib/features.ts`: `ONZA_FEATURES=store,stories,ranking,bars-map`, apagados por defecto en la demo. El código queda; se ocultan las rutas y los enlaces.
9. **Onboarding** (blueprint §0 exige nombre, @usuario, teléfono y fecha de nacimiento):
   - Mantener los campos, pero en 3 pasos de una pantalla cada uno, con CTA fijo abajo y la fecha en un solo input nativo.
   - Las cuentas de la semilla llegan ya completas.
10. **Acceso:** video, logo SVG, «Pedí tu ronda», formulario, Google y los chips de demo. Sin Apple deshabilitado. «¿Sos del equipo?» como enlace discreto.
11. **Texto:** pasar `design:ux-copy` por cada pantalla. Quitar las duplicaciones («Podés cancelar…» en dos lugares, «(borrador)» en Cuenta, disclaimers en ranking e historias). Corregir la contradicción del cashback en Juego.

## Etapa 6 · Equipo: barra y negocio en un solo portal

- **Un portal de negocio `/panel`** con selector de local y secciones por momento: **Ahora · Barra · Menú · Inventario · Entrega y QR · Equipo · Ventas · Ajustes**.
- Mover las pestañas de `/admin/[venueId]` (`AdminPanel`, `now-panel.tsx` y `admin-tabs.ts` en `src/features/admin`) a `/panel/[venueId]/[seccion]`, reutilizando los componentes. `/admin/[venueId]` redirige.
- La barra (`/staff/[venueId]`, `src/features/staff/components/queue.tsx`) pasa a ser el modo **Barra** a pantalla completa, con botones de 56 px (`--onza-size-staff-control`), aceptar o listo con un toque y el ícono animado al llegar un pedido.
- `/equipo` lleva directo a la barra de su local, o al selector si tiene varios.
- Un solo equipo: borrar `features/team/components/team-panel.tsx` y `/api/team`, y quedarse con `StaffPanel` (`/api/panel/*`) con invitaciones (Google o contraseña según el flag).
- Una sola shell: fusionar `StaffShell`, `PanelShell` y `PlatformShell` en `src/components/ui/app-shell.tsx`, con variantes tipadas (`customer | staff | business | platform`), menú de cuenta y logout.
- Evaluar en una migración posterior (fuera de la demo) retirar `memberships` y `sync_legacy_membership` en favor de `org_memberships`. Por ahora se mantiene el puente (R4).

## Etapa 7 · Mega admin: cómo metemos bares y creamos sus admins

**Flujo objetivo**, todo en `/admin`:
1. **Resumen:** empresas, locales activos, pedidos y GMV simulados de hoy, más el botón «Refrescar demo» (solo en demo).
2. **Nueva empresa:** asistente de 4 pasos que ya existe (`/admin/nueva-empresa`, RPC `platform_onboard`): datos de la empresa → primer local (nombre, slug, zona, coordenadas con un pin en el mapa, modo de entrega) → dueño (correo) → listo.
   - El resultado muestra el **enlace de invitación** con copiar y compartir, más un QR.
   - En demo, además, «Crear cuenta con contraseña ahora»: una ruta de servidor con el service role crea el usuario, acepta la invitación y muestra la contraseña una sola vez. Solo con el flag.
3. **Locales:**
   - Lista con estado (borrador, publicado, suspendido); publicar, suspender o reanudar.
   - **Asignar un local existente a una empresa**: nueva RPC `platform_venue_assign_org` en la **migración 046**, que cierra PEN-029.
   - Editar el menú y el plano desde la plataforma: queda en solo lectura con un enlace «Abrir como dueño (lectura)». No se extiende `is_staff`.
4. **Usuarios:** buscar, suspender y reenviar la invitación.
5. Mover `/onza/{economia,moderacion,catalogo}` a `/admin/{economia,moderacion,catalogo}` y retirar `/api/onza`, `/api/platform`, el rol `onza` y `features/admin/components/platform-panel.tsx` (PEN-028), con redirecciones.
6. **Seguridad:** TOTP sigue disponible. En demo, `platform_mfa_optional` evita bloquear; mostrar un aviso fijo en la pantalla (no un toast) de «Modo demo: segundo factor opcional».

## Etapa 8 · Estética y sistema de diseño

- **Un solo sistema de estilos:** migrar `game.module.css` y `platform.module.css` a clases del sistema más tokens. Quitar los estilos inline (juego, `referral-card`, `cart-page`, la página de producto y `presence-strip`), los hex sueltos (`avatar-view.tsx` pasa a usar tokens de avatar en `tokens.json`) y el ₡ hecho a mano (`store-panel.tsx:154` pasa a usar `<Price>`).
- **Primitivas nuevas en `primitives.tsx`:** `Card`, `Chip`/`Tabs` (un solo patrón que reemplaza los tres), `ListRow`, `BackLink` (un solo ícono) y `PageHeader`. Reemplazar los `className="btn …"` crudos por `buttonClass`.
- **Pasada visual** con `design:design-critique` y `design:accessibility-review`: contraste en claro y oscuro, foco visible, objetivos de 44 px o más, safe areas de iPhone.
- **Fotografía:** sin fotos con derechos (PEN-003), se usan las ilustraciones generadas, consistentes. Nada de métricas ficticias en pantallas de marketing.
- `/design-system` actualizado con todas las primitivas, los íconos animados y los temas.

## Etapa 9 · Backend, pruebas y CI

- **CI:** que `scripts/dev/configure-local.mjs` encienda `staff_password_login` en la base efímera. Así `tests/e2e/helpers/auth.ts` (`loginStaff`) vuelve a pasar. Borrar `tests/e2e/hosted-ux.spec.ts`, que apunta al preview viejo.
- **Pruebas nuevas:**
  - Migraciones 045 y 046 (flag, guarda de `demo_enabled`, `demo_refresh_activity` solo para el operador, `platform_venue_assign_org`).
  - Enrutador `/inicio`.
  - Límites de intentos.
  - Feature flags (las rutas ocultas dan 404).
  - Checkout sin `/cart`.
- **E2E de la demo,** `tests/e2e/demo-tour.spec.ts`:
  1. Cliente y barra en dos contextos de navegador: pedido → la barra lo ve por Realtime → listo → entrega con código.
  2. Social con calor visible y amigos.
  3. Mega admin: crea una empresa, un local y un dueño con contraseña, y ese dueño entra.
  4. Logout desde cada shell.
- **Revisión:** `/code-review` y `/simplify` sobre el diff de cada etapa, y `npm run audit:secrets` (`scripts/audit/scan-secrets.mjs`).
- **Advisors de Supabase** (security y performance) después de 045 y 046: documentar lo aceptado.

## Etapa 10 · Despliegue: una URL en Cloudflare

1. En `wrangler.jsonc`, env `demo` → Worker `onza-demo` (sin `ONZA_PORTAL`, sin `NEXT_PUBLIC_URL_*`).
   - Variables: `DEMO_MODE=true`, `DEMO_LOGIN_ENABLED=true`, `STAFF_PASSWORD_LOGIN=true`, `ACCOUNTS_REQUIRED=true`, `PAYMENT_PROVIDER=mock`, `ONZA_FEATURES=`.
   - Secretos por `wrangler secret put`: `SUPABASE_SERVICE_ROLE_KEY`, `PICKUP_TOKEN_ENCRYPTION_KEY` y `DEMO_*` de los 4 chips.
   - Build con `npm run cf:build` (que **filtra los `.env*`**; ver PEN-026).
2. Redesplegar `onza-demo` limpio, reemplazando el que tenía `.env` empaquetado. Después **borrar** los Workers `onza-clientes-dev`, `onza-negocios-dev`, `onza-admin-dev` y el KV `onza-dev-portales-assets` si ya no se usan, con la lista exacta en el diario.
3. Actualizar `site_url` y la lista de redirecciones de Auth de `onza-dev` a la URL nueva. Si el token no puede escribir, es una acción de Manu.
4. Medir el CPU por petición con `wrangler tail` (tope Free: 10 ms, PEN-017). Si no alcanza, informar a Manu: plan Paid de 5 USD/mes.
5. Correr `npm run verify:demo` (Playwright contra la URL pública) y sacar capturas a 390 px y 1280 px, en claro y oscuro, de: acceso, explorar, local, checkout, seguimiento, social, perfil, barra, panel y mega admin.
6. Escribir `docs/demo.md` con la URL, la tabla de cuentas, el guion de demo de 5 minutos (cliente pide → barra entrega → social → dueño ve ventas → mega admin da de alta un bar en vivo) y «Antes de la reunión: Refrescar demo».

## Etapa 11 · Cierre

- `README.md` nuevo y corto: qué es Onza, stack, correr local (`npm run demo:local` con el shim), probar la demo, estructura y despliegue.
- Entrada final en `DIARIO.md` con hashes, verificaciones y lo no verificado (iPhone físico, Google real).
- Fast-forward de `main` y borrado de la rama de sesión: queda **una sola rama**.

---

## Acciones que necesitan a Manu (no las puede hacer la IA)

1. **Poner el repo `msalas0810/onza` en privado** (GitHub → Settings). Bloquea escribir las contraseñas en `docs/demo.md`.
2. **Desconectar o borrar el proyecto de Vercel** `onza-demo`, o aceptar el `vercel.json` que lo apaga.
3. **Rotar la `service_role`** de `onza-dev` (PEN-025) en el Dashboard, y después dejarla disponible para la sesión.
4. **Apagar «Confirm email»** en Supabase Auth (PEN-015), para que un inversionista pueda crear una cuenta nueva en vivo. Las cuentas demo no lo necesitan.
5. Opcional: crear el cliente OAuth de Google (PEN-035) para que el botón de Google funcione.

## Verificación de punta a punta

- `npm run check` (tipos, lint, unos 510 tests y build) más `vitest run tests/db` con 045 y 046.
- CI en verde en `main`: checks, security y `supabase-integration` con e2e.
- `npm run demo:reset && npm run demo:refresh` contra `onza-dev`, con conteos esperados: 4 locales, 2 empresas, 8 clientes, 30 de multitud, 5 de equipo, 1 operador demo más la cuenta real del operador.
- `npm run verify:demo` contra la URL de Cloudflare, más las capturas revisadas a mano.
- Login y logout con cada cuenta de la tabla, también por los chips «Probar como».
- `git branch -r` muestra solo `origin/main` y los tags `archive/*`.
- No verificado (declararlo): iPhone y Android físicos, Google OAuth real, cobros reales (siguen en mock).

## Orden sugerido de ejecución con Sonnet (una sesión por bloque)

1. Etapas 0–2: unificar y limpiar.
2. Etapas 3–4: acceso y datos demo. Desde acá ya se puede entrar con contraseña.
3. Etapa 5: UX del cliente.
4. Etapas 6–7: negocio y mega admin.
5. Etapas 8–9: estética y pruebas.
6. Etapas 10–11: despliegue, guion y cierre.
