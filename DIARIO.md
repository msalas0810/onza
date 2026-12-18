# Diario de cambios de Onza

> **Antes de tocar nada:** leé este archivo completo, de arriba hacia abajo hasta la sección "Estado actual", y después las últimas entradas. Es la fuente de verdad sobre **qué se hizo, quién lo hizo, con qué IA y qué sigue**. Si lo que ves en el código contradice este diario, no asumas nada: verificá y dejá constancia en una entrada nueva.

Este diario lo leen y escriben **personas y agentes de IA** (Claude Code, Codex u otros). Las reglas de abajo aplican a todos por igual.

---

## Protocolo obligatorio

### 1. Al empezar una sesión (antes de escribir código)

1. Leé **este archivo**: "Estado actual" y las entradas más recientes.
2. Leé `AGENTS.md` (reglas del producto, seguridad y dinero) y `docs/implementation-status.md` (pruebas y pendientes por etapa).
3. Confirmá en qué rama estás y cuál es la rama vigente (ver "Estado actual"). No trabajes sobre `main` ni la despliegues sin que el dueño lo pida.
4. Si el pedido del usuario choca con un pendiente o una decisión registrada acá, decíselo antes de empezar.

### 2. Al terminar (antes de cerrar o hacer commit final)

1. Agregá **una entrada nueva arriba** de "Entradas" con la plantilla de abajo. Una entrada por sesión o por hito coherente.
2. Actualizá "Estado actual" (rama vigente, último commit, siguiente tarea exacta).
3. Incluí la entrada en el mismo commit que el cambio, o en uno inmediatamente posterior en la misma rama.
4. No borres ni reescribas entradas anteriores. Si una era incorrecta, agregá una entrada de **corrección** que la referencie por ID.

### 3. Reglas de contenido

- **Verdad antes que optimismo.** Escribí solo lo que comprobaste. Si no ejecutaste una prueba, ponelo en "No verificado". Nunca "funciona" sin evidencia.
- **Sin secretos.** Nada de claves, contraseñas, tokens, URLs con credenciales ni valores de `.env.local`. Podés nombrar la variable, no su valor.
- **Identificá a la IA con precisión**: nombre de la herramienta y el modelo si lo conocés. Si no lo conocés, escribí `no registrado`; no lo adivines.
- **Fecha y hora** en `America/Costa_Rica` (UTC-6). Si no sabés la hora, escribí solo la fecha.
- **Commits**: listá los hashes cortos reales. Sin hash, escribí `sin commit`.
- Entradas cortas y concretas. Los detalles largos van en `docs/`, con enlace desde la entrada.

---

## Estado actual

> Actualizar en cada entrada. Si dice "sin confirmar", verificalo con `git` antes de confiar en el dato.

| Campo | Valor |
| --- | --- |
| Rama vigente de trabajo | **Dos ramas permanentes** (D-2026-12-07-01): `main` = demo estable, la única que se publica; `dev` = desarrollo local y lo social. Ramas `feat/…`/`fix/…` desde `main` (demo) o `dev` (experimental); después de cada merge a `main`, PR `main → dev`. Guía: `CONTRIBUTING.md`, `docs/desarrollo-local.md` |
| `main` | **2026-12-11:** rediseño visual «Comanda» (D-2026-12-11-04), código en `6c4cb1e` y publicado en la demo (D-2026-12-11-05); antes `8f734d8` (#53 invitaciones, #57 Mega Admin «Administrar negocio» y borrado, #58 escáner con jsQR). El commit publicado está en `GET /api/health`. Migraciones 001–057, 059, 060 y 062–065 (la 058 y la 061 son de `dev`). **Vercel apagado** con `vercel.json` hasta retirar el proyecto |
| Commit desplegado en Vercel | Ninguno nuevo: el último deployment de Vercel sirve el `main` viejo (`8fbe29a`) contra una base en 044, así que el acceso del equipo ahí no funciona. Se retira (acción de Manu) |
| Demo desplegada | **https://onza-branch-preview.onza.workers.dev**, desde `main` (el commit publicado está en `GET /api/health`). Se publica con `npm run cf:deploy:demo:session` mientras GitHub no permita `main` en el environment `branch-preview` (PEN-059). **Plan gratuito de Workers:** Cloudflare corta cerca del 3 % de las solicitudes por CPU (PEN-061); desde #49 la pantalla de error reintenta sola una vez. Guía: `docs/operacion/publicar-main.md`; guion: `docs/demo-tres-minutos.md`. Workers viejos que el repo ya no actualiza: `onza-sandbox`, `onza-clientes-dev`, `onza-negocios-dev`, `onza-admin-dev`, `onza-demo` (retirarlos es tarea del dueño de la cuenta, PEN-026) |
| Backend | Supabase alojado `onza-dev`, con **001–062** aplicadas (comprobado el 2026-12-08 en `supabase_migrations.schema_migrations`). La 058 y la 061 (solo `dev`, aditivas) ya estaban aplicadas; la **062** (RLS initplan) se aplicó el 2026-12-08 antes de publicar #39. La 063 (borrado de pedidos, rama de trabajo, ya aplicada en `onza-dev`) existe; la 064 y la 065 (administrar negocio, ya aplicadas en `onza-dev`) existen; la próxima es la **066**. En la base `accounts_required=false` (los invitados compran; la app sigue con `ACCOUNTS_REQUIRED=true` + `GUEST_ORDERS=true`). Pagos **mock**. Sigue encendida la **contraseña del equipo** (`staff_password_login`, con `demo_enabled`) hasta que Google funcione (PEN-046); la puerta `/equipo/acceso` la ofrece solo mientras el flag está encendido. `platform_mfa_optional` está apagado y retirado por 052: el Mega Admin necesita TOTP para lo sensible. Cuentas y local de demostración en PEN-063 |
| Vista previa de la rama de desarrollo | Ya no existe como entorno aparte: el mismo Worker `onza-branch-preview` sirve ahora `main` (D-2026-12-07-01). `dev` se corre en local (`npm run demo:local -- --social`) |
| Amigos y Juego | **Funcionales con el diseño nuevo** (D-2026-12-02-01): `/amigos` (inicio, Mis drinks, salidas), `/juego`, `/avatar`, `/tienda`, `/ranking`, `/bares`, `/historias` sobre datos reales de `onza-dev`. La maqueta `/preview/social` se retiró (404). Regalos apagados hasta integrar el pago con el pedido. Avatar listo para PNG |
| Pagos reales | Deshabilitados. `BacPaymentProvider` falla explícitamente |
| Portales de prueba (dev) | Históricos: sin entorno ni camino de publicación en el repo (`docs/portales.md`) |
| Siguiente tarea exacta | **Integración del 2026-12-17 (D-2026-12-17-08 y -12):** #68 (`dc82317`, barra de un paso, entrega en un toque, «Pedir lo mismo», dueño sin ceros) y Vaso (PR #77) están en `main` y **publicados** en la demo (`6e1a640`, con `ONZA_SKIN=vaso` en el entorno `demo` del Worker; revertir = quitar la variable y volver a publicar). **Probar Vaso en un iPhone físico** (`docs/diseno/prueba-iphone-vaso.md`, PEN-002) y decidir si se queda encendida. **Seguridad (D-2026-12-17-09): la migración `202612170072_venue_work_guard_and_reassign.sql` entra a `main` solo cuando esté aplicada en `onza-dev`** (no lo está al 2026-12-17; ver D-2026-12-17-10). Seguridad (072) espera la migración en `onza-dev` (ver la entrada). Antes de esto: **Hoy (D-2026-12-17-03):** sobre `443f621` alojado, la noche completa pasa 37/37 y los bordes 23/23, y hay 38 capturas nuevas por dispositivo. En otro rato, Cloudflare llegó a cortar ~6,5 % de las solicitudes (PEN-061). **Pendiente programado:** el 2026-12-18 después de las 06:00, devolver el pedido 14A894 de Picnic (noche del 17) y comprobar que caiga en el cierre del 17. Una devolución tardía se cuenta en la noche del pedido, no en la de la devolución (comprobado en el código y en la API del cierre; documentado en `docs/demo-tres-minutos.md`). **Antes de mostrar la demo en vivo:** Workers Paid (PEN-061), o repetir los bordes en un rato tranquilo. Acciones de Manu: **PEN-061**, PEN-002 (iPhone y Mac físicos), PEN-062 (alta de un bar con su propia sesión de operador: Google + TOTP), PEN-015 (SMTP), PEN-046 (Google real), PEN-059 (deploy desde GitHub), PEN-060 (ramas), PEN-026 (Workers viejos); decidir si el corte de las 06:00 puede variar por local y si los dos «White Lotus» son intencionales. Abiertas de otras sesiones: #56 (POS, 066–071; ojo: `pos_checks` y `private.pos_refunds` ya existen en `onza-dev`), #55 y #54. Después, **R1 «Noche confiable»** del panel del dueño si Manu la confirma (`docs/negocio/panel-del-dueno.md`) |

### Pendientes abiertos

| ID | Pendiente | Desde |
| --- | --- | --- |
| INC-001 | Vía de retiro con número público cerrada y comprobada en dos sesiones reales; código privado y recuperación de ticket implementados. La ausencia original del ticket no se reprodujo: 19 cifrados válidos se abrieron con la clave existente, sin rotación. Pendiente prueba física del dueño. Ver D-2026-11-16-04. | 2026-11-16 |
| PEN-001 | Error React `use()` de las capturas: quedó documentado como "no reproducido tras conectar Supabase", **no como corregido** | 2026-11-16 |
| PEN-002 | Pruebas en iPhone y Android físicos (cámara, audio, safe area, foreground) | 2026-11-15 |
| PEN-003 | Fotos finales con derechos de uso (hoy `photo_path=null`, fallback tipográfico) | 2026-11-15 |
| PEN-004 | CI del código `e1e8987` aprobado: jobs checks y supabase-integration, run 43937917513. Cierre documental posterior sin cambios de aplicación. | 2026-11-16 |
| PEN-005 | Scheduler durable para expiraciones; hoy el barrido corre solo cuando hay tráfico. Configuración lista en `supabase/ops/pg_cron_auto_accept.sql` (no aplicada: cambio remoto) | 2026-11-15 |
| PEN-006 | Cobros reales: falta acuerdo y manual de BAC. Ver `docs/03-bac-y-pagos.md` | 2026-11-15 |
| PEN-007 | Corregido el registro: las migraciones 005–007 ya estaban aplicadas al iniciar esta sesión; 12 productos tenían imagen. Se aplicaron únicamente las nuevas 008/009. No se inventaron portadas ni coordenadas. | 2026-11-16 |
| PEN-009 | Auditoría 2026-11-21: la CI ya prueba login y Realtime reales (2026-11-23); sigue sin probarse contra Supabase real: Storage, cookies/refresh, expiración, revocación y cierre por dispositivo. Pasos exactos en `docs/Onza-Auditoria-seguridad-y-escala.md` §10 | 2026-11-21 |
| PEN-010 | 021–024 ya están en `onza-dev` (D-2026-11-27-05). Falta confirmar el límite de 60 validaciones de retiro por minuto (024) | 2026-11-21 |
| PEN-011 | Entrega en el lugar: 025–026 aplicadas y Realtime probado en el demo (D-2026-11-27-05). Falta el escaneo del QR de mesa en iPhone/Android físicos y cargar los datos reales de Picnic (hoy menú, mesas y plano son ilustrativos) | 2026-11-26 |
| PEN-012 | Actividad y amigos: 027 aplicada (D-2026-11-27-05). Falta cargar coordenadas verificadas (Picnic no tiene), elegir proveedor de mapa base si se quieren calles, probar amistad entre dos cuentas en el demo y revisar si el mínimo de 5 personas sube a 10. Ver `docs/Onza-Noche-decisiones.md` §4 | 2026-11-27 |
| PEN-013 | Decidir sobre las ramas no integradas: `claude/cool-hawking-4i6xag` y `claude/affectionate-fermat-s2u74m` (dos versiones de entrada como invitado; chocan con el acceso obligatorio del blueprint §0), `claude/kind-cannon-4gv720` (fidelización sin interfaz) y `feat/mapa-interactivo` (otro mapa, con editor y zoom). Sus migraciones 025/026 chocan en número con las aplicadas: habría que renumerarlas | 2026-11-27 |
| PEN-014 | Production no tiene `SUPABASE_SERVICE_ROLE_KEY` (el Preview anterior tampoco): el alta de cuentas del equipo (`/api/team`) no funciona en el demo publicado. Decidir si se carga | 2026-11-27 |
| PEN-015 | **Correo de Auth sin SMTP propio** (actualizado D-2026-12-07-03). El enlace de confirmación y el de recuperación ya funcionan en vivo con `token_hash`, pero el correo no sale: Supabase sin SMTP solo entrega al equipo (400 `email_address_invalid` para otras direcciones, 429 por límite) y nunca envió una confirmación en `onza-dev`. Arreglo (Dashboard, una persona): *Authentication → Emails → SMTP Settings* con Resend, Postmark o SES y dominio verificado; plantillas *Confirm signup* y *Reset password* con `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup` o `recovery` (ver `docs/operacion/publicar-main.md`). Mientras tanto, nadie fuera del equipo puede crear una cuenta con correo en la demo; Google y el invitado sí funcionan | 2026-11-27 |
| PEN-016 | Antes de lanzar: acuerdo, menú y precios reales por local (Picnic sigue con menú, mesas y plano inventados); textos legales revisados; rotar o borrar las cuentas `DEMO_*` y los pedidos de prueba; proyecto de producción separado de `onza-dev`; definir cómo se cobra (Onza no cobra) | 2026-11-27 |
| PEN-017 | Workers con la configuración unificada (`onza-preview` / `onza`): sin desplegar. Faltan secretos, URLs de Auth, medir el CPU por petición con `wrangler tail` (tope Free: 10 ms) y correr los verificadores contra el preview. Si Free no alcanza, decide Manu | 2026-11-27 |
| PEN-018 | Las cuentas `DEMO_*` tienen contraseñas más débiles que lo que pide `.env.example`. Se resuelve al rotarlas (PEN-025) | 2026-11-27 |
| PEN-019 | `scripts/verify-local-flow.mjs` está desactualizado (falla 2 controles igual en Node y en Workers). `/actividad?ejemplo=1` y `activity-fixtures.ts`, citados en README y `docs/Onza-Noche-decisiones.md`, no existen en el código. Va en la Fase 2 | 2026-11-27 |
| PEN-020 | **Enviar un trago**: falta el cobro al remitente y el pedido regalado (cambia `onza_command`; requiere aprobación y pruebas de concurrencia). Hoy apagado. Ver `docs/Onza-Juego-y-economia.md` | 2026-11-27 |
| PEN-021 | Diseños definitivos de avatares: subir los archivos (carpeta pública, Storage o CDN; si es CDN, `AVATAR_ASSET_ORIGINS`) e importar el CSV. Hoy hay 13 artículos `prov_*` | 2026-11-27 |
| PEN-022 | **Canje de cashback en el checkout**: no hecho (cambia monto autorizado y capturado). Programador de vencimientos y programa compartido entre locales, pendientes. Ver `docs/loyalty.md` | 2026-11-27 |
| PEN-023 | Compra real de Avatar Coins: hoy solo simulada; depende de BAC (PEN-006). Cargar paquetes y activar `coin_purchases_enabled` solo para pruebas | 2026-11-27 |
| PEN-024 | Vercel no tiene estos cambios (solo Cloudflare, rama `claude/eloquent-hamilton-rw4w0y`). Falta decidir si se integra a `main`; el blueprint §0 aún no registra fidelización ni juego como parte del producto | 2026-11-27 |
| PEN-025 | **Seguridad, urgente.** El repo es público y la rama `claude/eloquent-hamilton-rw4w0y` publicó en su diario la contraseña de las cuentas demo (cliente, bartender, bartender 2 y admin; coincide con `.env.local`). Según D-2026-11-27-08 (secrets), la `service_role` y la clave de retiro además aparecieron en un chat. Rotar en Supabase las contraseñas y la `service_role`. Rotar `PICKUP_TOKEN_ENCRYPTION_KEY` deja ilegibles los tickets abiertos: hacerlo sin pedidos activos. Redactar el texto no lo saca del historial | 2026-11-27 |
| PEN-026 | El Worker `onza-demo` se compiló con `opennextjs-cloudflare build` sin filtrar, que copia los `.env*` al bundle. No se pudo comprobar qué contiene. Además muestra botones de acceso demo, incluido admin, sin contraseña. Quitar los secretos `DEMO_*`, redesplegarlo con `npm run cf:*` o borrarlo | 2026-11-27 |
| PEN-027 | El plan `docs/plan-workers-avatars-noche.md` se escribió sin conocer las migraciones 028–032. Las Fases 3 y 4 se solapan con la rama del juego (puntos, monedas, XP, avatares, tienda, ranking, bares, presencia, historias): replantearlas antes de ejecutarlas | 2026-11-27 |
| PEN-028 | **Acceso global anterior por rol `onza`** sigue activo (`/onza`, `/api/onza`, `/api/platform`, y el rol `onza` de la cuenta demo). El panel nuevo sí es de un solo correo; decidir si se retira o se unifica | 2026-11-28 |
| PEN-029 | Mega admin: la plataforma ve el menú y el plano en solo lectura; editarlos exigiría extender `private.is_staff` y el proxy. Los locales existentes no tienen empresa asignada (trabajo de datos) | 2026-11-28 |
| PEN-030 | ~~Aplicar 033–035 en `onza-dev`~~ (hecho en D-2026-11-28-02). Falta activar TOTP en el proyecto de autenticación, tener el correo del operador verificado y probar el segundo factor y la revocación de sesión reales. Falta un límite de intentos en la activación pública de invitaciones | 2026-11-28 |
| PEN-031 | Subdominios propios para los tres portales (Vercel no se pudo usar; Cloudflare sin zonas). Hoy: `*.workers.dev`. Al tener dominio: rutas por Worker, `APP_ORIGIN` y `NEXT_PUBLIC_URL_*` | 2026-11-28 |
| PEN-032 | ~~Operador sin contraseña conocida / recuperar contraseña~~ **Obsoleto**: el operador entra con Google; se sigue necesitando activar TOTP en `/admin/seguridad` (ver PEN-030) | 2026-11-28 |
| PEN-033 | Recompensas: canje de cashback en el checkout y «enviar un trago» con pago no están implementados (tocan `onza_command`; exigen una etapa aprobada) | 2026-11-28 |
| PEN-034 | Copias de seguridad automáticas de Supabase y producción: no hay PITR; el respaldo fue lógico. Producción sigue sin los tres portales ni 033–035 | 2026-11-28 |
| PEN-035 | **Único paso que necesita a Manu:** crear en Google Cloud un cliente OAuth «Aplicación web» con orígenes JavaScript autorizados `https://onza-clientes-dev.onza.workers.dev`, `https://onza-negocios-dev.onza.workers.dev`, `https://onza-admin-dev.onza.workers.dev` (sin URI de redirección y sin client secret) y entregar su **Client ID** (público). Con él se pone `GOOGLE_CLIENT_ID` en los tres Workers y se prueba el inicio de sesión real. Pantalla de consentimiento «Externo», alcances `openid email profile`, y en modo «Prueba» agregar como usuarios de prueba a `admin.choliempresas@gmail.com` y al personal que vaya a probar | 2026-11-28 |
| PEN-036 | ~~Acceso del personal de local por contraseña~~ **Hecho** (D-2026-11-28-04): alta con contraseña, cambio de contraseña y activación con contraseña eliminados; el personal entra con Google por invitación. Queda: un local sin empresa no se puede invitar (las invitaciones son de empresa); el operador debe asignarlo a una desde Mega Admin | 2026-11-28 |
| PEN-037 | ~~Verificadores antiguos con contraseña de operador~~ **Hecho para los dos nombrados**. Quedan otros scripts de fases anteriores (`verify-pulido-*`, `verify-entrega-*`, `verify-dominio-picnic`, `verify-hosted-*`, `measure-access`, `demo-local`, `shots-*`, `verify-maquetas`, `verify-audit-sesiones`) que todavía llenan el formulario de contraseña del equipo y ya no sirven tal cual | 2026-11-28 |
| PEN-038 | `verify-local-flow.mjs` falla en comprobaciones antiguas de entrada y barra (no relacionadas con el acceso: «Otro Bar queda en Cerrados», «La barra recibe el pedido con número…», «El número público no es el código privado») y su sección de equipo reescrita sin contraseñas no se llegó a ejecutar; revisarlo contra el simulador | 2026-11-28 |
| PEN-039 | Sin límite de intentos en `/api/auth/google` ni en `/api/auth/google/nonce` (un cliente abierto permite crear cuentas con Google: acotar por IP) | 2026-11-28 |
| PEN-040 | Clientes conserva el formulario de correo y contraseña; decidir si se retira cuando Google esté activo (las cuentas sin correo de Google perderían el acceso) | 2026-11-28 |
| PEN-041 | Probar con una cuenta real: primer inicio del operador con Google, activación y uso del TOTP, y aceptación de una invitación real por un empleado | 2026-11-28 |
| PEN-042 | Reembolso parcial, cobro automático de suscripciones y facturación electrónica fiscal: dependen del proveedor de pagos real y de Hacienda | 2026-11-29 |
| PEN-043 | Estaciones separadas cocina/barra y canal de envío de campañas (push/correo) | 2026-11-29 |
| PEN-044 | Pedido anticipado con el local cerrado (hoy exige local abierto) y regalos entre clientes (deshabilitados) | 2026-11-29 |
| PEN-045 | Probar en un navegador y en un iPhone real las pantallas 039–044 (inventario, ventas, finanzas, canje, referidos, hora de retiro) | 2026-11-29 |
| PEN-046 | **Google: causa corregida, falta un inicio de sesión real.** El error «The given origin is not allowed…» no era propagación ni Google Cloud: la app enviaba `Referrer-Policy: no-referrer` y el botón de Google no recibe el origen de la página. Se cambió a `strict-origin-when-cross-origin` y se republicaron los tres Workers `*-dev`; el botón ya se dibuja sin error en los tres. **No se probó un inicio de sesión completo** (requiere una cuenta real de Google). Hasta entonces siguen encendidos `staff_password_login`, `platform_mfa_optional` y `CUSTOMER_EMAIL_LOGIN` | 2026-11-29 |
| PEN-047 | Sandbox: **resuelto** (D-2026-11-29-04). Quedan riesgos conocidos: el Worker de Cloudflare rechaza ≈0,5 % de las peticiones por límite de recursos (plan Free; reintentar lo resuelve) y la ruta heredada `/admin/<local>` rechaza a la cuenta Mega Admin (comportamiento previo, no se tocó) | 2026-11-29 |
| PEN-048 | `onza-dev`: `platform_mfa_optional` quedó apagado y retirado (052). Siguen `staff_password_login=true` (equipo con contraseña) y `accounts_required=false`, solo para la demo; apagar la contraseña del equipo deja sin acceso al equipo actual hasta que Google funcione (PEN-046). Configuración de Auth pendiente de una persona (el token de la sesión no puede escribirla): contraseña mínima 8, protección contra contraseñas filtradas y captcha Auth al 2026-12-01 (lectura): contraseña mínima 6, protección contra contraseñas filtradas y captcha apagados (sin cambios); la Redirect URL de la Preview ya está. | 2026-11-30 |
| PEN-049 | Despliegue automático de la Preview: **funciona** (run 46697759553 publicó `8f318e0`, versión `39b7b2e8`; solo cambió `onza-branch-preview`). Rama única `claude/serene-bohr-guegup` fijada en el workflow, la guarda y las pruebas. Pendiente del dueño: que la regla *Deployment branches* del environment `branch-preview` sea exactamente esa rama (la API de environments no es alcanzable desde la sesión). El KV `onza-branch-preview-assets` quedó sin uso (se puede borrar) | 2026-12-01 |
| PEN-050 | Dos cuentas de Cloudflare: la del token de la API de la sesión (`65fcd343…`) contiene los Workers reales y ahora también `onza-branch-preview`; el conector MCP de Cloudflare ve otra cuenta con un solo `onza-clientes-dev` (creado el 2026-11-30). No se sabe a cuál apuntan los secrets de GitHub. El job `deploy` de `deploy-clientes-dev.yml` (rama `claude/fervent-dijkstra-kp6nod`) falló el 2026-11-30 y no se pudo leer el motivo (los logs de Actions están bloqueados) | 2026-11-30 |
| PEN-051 | **Credencial expuesta (token personal `sbp_…` de Supabase).** La web ya está limpia: el bundle publicado lleva la clave publicable correcta y ningún patrón de secreto (verificado 2026-12-01), y el flujo de la Preview ya no lee `vars.NEXT_PUBLIC_*` (usa `config/dev-preview.public.json`), así que la variable sobrante del environment es inofensiva. **Siguen pendientes, del dueño:** (1) confirmar que el token está revocado (no se puede comprobar desde la sesión sin usarlo); (2) **borrar los registros de los runs 46545077548 y 46688845091: el 2026-12-01 siguen legibles** y contienen el token; (3) borrar la variable sobrante del environment `branch-preview` | 2026-12-01 |
| PEN-052 | Mega Admin 2.0: la 053 ya está aplicada en `onza-dev` y las rutas nuevas (`/admin/pedidos`, `/admin/clientes`, `/admin/historial`) responden 404 a cuentas que no son el operador (comprobado con sesiones reales de cliente y barra). **No se abrió la interfaz autenticada como operador en la Preview** (el operador entra solo con Google + TOTP): su recorrido se probó contra el simulador local (D-2026-12-01-04). Faltan los módulos de `docs/negocio/mega-admin-2.md` §5 | 2026-12-01 |
| PEN-053 | **Cómo publica una sesión que trabaja en otra rama:** la Preview solo se publica desde `claude/serene-bohr-guegup` (decisión de seguridad de la otra sesión, adoptada: el token de Cloudflare es de cuenta y no se puede acotar por Worker, así que un prefijo `claude/**` dejaba publicar a cualquier sesión). Una rama `claude/…` distinta no dispara el despliegue; para verla en la Preview se integra en la rama registrada con un push de avance rápido (`git push origin <sha>:refs/heads/claude/serene-bohr-guegup`), que es lo que se hizo con `main` el 2026-12-01. No hace falta tocar el environment | 2026-12-01 |
| PEN-054 | E2E `full-demo` (Realtime hacia el cliente, 25 s): intermitente. Mismo código: verde en `3e6ad42` y `872aabe`, rojo y luego verde (reintento) en `614da0b`. No se tocó la prueba; conviene instrumentarla o subir la espera solo si vuelve a fallar **2026-12-03:** volvió a fallar en `5727fa4`; se cerró una ventana posible en `use-live-orders` (D-2026-12-03-04), sin demostrar que fuera la causa. | 2026-12-01 |
| PEN-055 | Datos de prueba de esta tarea en `onza-dev`: cuentas `qa.cliente.preview@onza.test` y `qa.barra.preview@onza.test` (barra en Patio Central; contraseñas aleatorias fuera del repo) y pedidos de prueba en Patio Central (invitado cancelados, cliente entregados). El programa de puntos de Patio Central se activó solo durante la prueba y se restauró (`enabled=false`, 0 %, versión 1); los cambios quedaron en el historial del Mega Admin | 2026-12-01 |
| PEN-056 | ~~057 y 059~~ aplicadas el 2026-12-07 (D-2026-12-07-01). Falta **058** (solo `dev`). Aplicar **057**, **058** y **059** en `onza-dev` (aditivas). Sin 057 el empleado no ve «Agotados»; sin 058 un «Estoy acá» ya compartido sigue visible a amistades al elegir «Nadie»; sin 059 el cliente no ve el motivo de un rechazo | 2026-12-03 |
| PEN-057 | `onza-clientes-dev` responde `configuration_required`: el flujo publica en otra cuenta de Cloudflare. Revisar el secreto `CLOUDFLARE_ACCOUNT_ID` del entorno `clientes-dev` de GitHub | 2026-12-03 |
| PEN-058 | Supabase local (`npm run db:start`) no arranca en el contenedor de las sesiones de Claude Code: Docker Hub responde 429, ECR «Data limit exceeded» y el proxy bloquea los blobs de ghcr. En una máquina propia funciona. Hasta tenerlo, el correo con Mailpit y el invitado no se prueban en la sesión (el simulador no tiene sesiones anónimas) | 2026-12-07 |
| PEN-059 | `deploy-demo.yml` no puede publicar: GitHub rechaza `main` en el environment `branch-preview` («not allowed to deploy … due to environment protection rules», run 47757468578). Arreglo: Settings → Environments → `branch-preview` → Deployment branches → agregar `main`. Mientras tanto se publica con `npm run cf:deploy:demo:session` | 2026-12-07 |
| PEN-060 | Limpiar las ramas remotas: archivar 12 con etiquetas `archive/*` y borrar 37, con los comandos de `docs/operacion/ramas.md`. Las sesiones de Claude Code no pueden hacerlo (403 en etiquetas, en `git/refs` y en `--delete`) | 2026-12-07 |
| PEN-061 | **El Worker de la demo está en el plan gratuito de Cloudflare (10 ms de CPU por solicitud).** Métricas de Workers del 2026-12-08: 33 de 1079 invocaciones con `exceededResources` («Worker exceeded resource limits», 503), con CPU P50 de 10 ms en las cortadas; en las exitosas, P50 de 8,5 ms, P90 de 43 ms y P99 de 284 ms. La API de la cuenta no lista suscripciones. #42 reintenta las lecturas y quita la precarga de pestañas (la noche siguiente: 0 cortes en 1136 invocaciones), pero una navegación cortada sigue mostrando la página de error de Cloudflare. **2026-12-17:** 13 de 1662 cortadas entre 16:20 y 16:40 UTC (0,8 %) y 10 de 153 entre 16:40 y 16:47 (6,5 %), sobre `7c1fa73`, sin cambios de código; la prueba de bordes no pudo terminar (D-2026-12-17-02). Arreglo: **Workers Paid** en la cuenta dueña de `onza-branch-preview` | 2026-12-08 |
| PEN-062 | **Operador demo del Mega Admin con alcance limitado: no implementado.** La 048 fija un único operador por trigger y las 47 RPC `platform_*` exigen `private.is_onza()`. Un segundo operador acotado cambia el modelo de seguridad: decide Manu (rol `platform_demo` de solo lectura, o un local de práctica con permisos de dueño). Mientras tanto, el bar ficticio se creó por SQL (PEN-063) | 2026-12-08 |
| PEN-063 | Datos de demostración en `onza-dev` (2026-12-08), contraseñas fuera del repo: clientes `cliente_demo` y `cliente_demo2`; Picnic `picnic.barra`, `picnic.barra2` y `picnic.dueno`; Patio Central `patio.barra` y `patio.dueno` (todas `@onza.test`). Empresa ficticia `bar-ficticio-demo` (`is_demo`) con el local **La Ronda** (`la-ronda`, menú copiado de Patio Central) y sus cuentas `ronda.dueno` y `ronda.barra`. Pedidos de prueba de la noche del 8 de diciembre en Picnic y La Ronda (entregados, devueltos o cancelados) | 2026-12-08 |
| PEN-064 | ~~Cuenta del equipo con el acceso revocado tratada como personal~~ **resuelto el 2026-12-08 (D-2026-12-08-03):** las cuentas demo creadas por SQL no tenían fila en `staff_accounts`; el alta real (`team_attach`) sí la crea. Probado en vivo | 2026-12-08 |
| PEN-065 | ~~Base `onza-dev` reiniciada el 2026-12-10 sin los datos de la demo~~ **resuelto:** datos restaurados (D-2026-12-11-06) y **Manu decidió dejar los bares demo (Picnic, Patio Central, La Ronda) en Explorar** junto a White Lotus (D-2026-12-17-01). Si alguna vez hay que quitarlos: `supabase/ops/demo-restore-cleanup.sql`. Queda por confirmar si los dos «White Lotus» son intencionales | 2026-12-11 |
| PEN-066 | **Accesibilidad del menú:** el botón «+» de cada producto se anuncia solo como «Agregar», sin el nombre del producto (`src/features/catalog/components/add-product.tsx`, texto `sr-only`). Con lector de pantalla, la lista de botones repite «Agregar». Arreglo: «Agregar Cacique sour». Hay que ajustar ~10 pruebas que buscan el nombre exacto «Agregar» dentro de la fila (`tests/e2e/full-demo.spec.ts`, `hosted-ux.spec.ts`, `scripts/design/a11y.mjs`). No se cambió antes de la demo para no mover la CI | 2026-12-17 |
| PEN-008 | Subida real a Storage, guardado/restauración de imagen y rechazo entre locales comprobados; script ampliado a 29 controles. La cámara y el guardado desde teléfono físico siguen pendientes. | 2026-11-16 |

---

## Plantilla de entrada

Copiá este bloque, completalo y pegalo **encima** de la entrada más reciente.

```md
### D-AAAA-MM-DD-NN · Título corto en imperativo o pasado

- **Fecha y hora:** AAAA-MM-DD HH:MM (America/Costa_Rica)
- **Persona:** quién pidió o dirigió el trabajo (nombre o usuario de GitHub)
- **IA:** herramienta + modelo (ej. `Claude Code · claude-sonnet-5-5`), o `no registrado`
- **Rama y commits:** `rama` · `abc1234`, `def5678` (o `sin commit`)
- **Qué cambió:** 2–6 líneas, en términos de comportamiento, no de líneas de código.
- **Archivos clave:** rutas principales.
- **Verificado:** comandos o pruebas que SÍ se ejecutaron y su resultado.
- **No verificado:** lo que no se pudo probar o se omitió.
- **Decisiones:** por qué se hizo así (y alternativas descartadas), si importa.
- **Pendientes / siguiente paso:** qué debe hacer la próxima persona o IA.
```

IDs: `D-<fecha>-<NN>`, con `NN` consecutivo dentro del día (01, 02, …).

---

## Entradas

### D-2026-12-17-12 · Publicación de `6e1a640` en la demo oficial con Vaso visible

- **Fecha y hora:** 2026-12-17 19:50 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/diario-vaso-publicado` · publica `6e1a640` (merge de #77 en `main`)
- **Qué cambió:** `npm run cf:deploy:demo:session` desde `main` limpio (el workflow `deploy-demo.yml` sigue sin poder publicar por la regla del environment, PEN-059). El script pasó `assert-demo` (rama, base `onza-dev`, pagos simulados) y el build del Worker. Versión del Worker `03e10ae7-d34b-427d-983d-e7efc7a38f1a`. Sin migraciones: no se tocó la base.
- **Verificado en el sitio alojado (https://onza-branch-preview.onza.workers.dev):** `GET /api/health` → `{"status":"configured","payments":"mock_only","commit":"6e1a640f86dbac040684b773a73992b5cc31e2bf"}`; `<html data-skin="vaso">` en `/acceso`; en Chromium a 390 px, como invitado, el menú de La Ronda se ve en tarjetas con precio a la derecha y botón «+», sin errores de página; el carrito se abre. Las variables del Worker siguen con `PAYMENT_PROVIDER=mock` y `REAL_PAYMENTS_ENABLED=false`.
- **No verificado:** la cola de barra y el panel del dueño **en el sitio alojado** (piden sesión de equipo y no hay credenciales en esta sesión; sí se vieron en un build local con Vaso, D-2026-12-17-08); no se creó ningún pedido en `onza-dev`; el paso de pago del checkout alojado no se recorrió (la comprobación de «simulado» es `/api/health` y las variables); iPhone/Safari reales (PEN-002).
- **Decisiones:** no se repitieron las pruebas que modifican datos alojados.
- **Pendientes / siguiente paso:** Manu prueba en su iPhone (`docs/diseno/prueba-iphone-vaso.md`) y decide si Vaso se queda encendida.

### D-2026-12-17-10 · Seguridad a `main` sin POS: verificación local y estado real de la migración 072 en `onza-dev`

- **Fecha y hora:** 2026-12-17 20:00 (America/Costa_Rica)
- **Persona:** Manu (pidió integrar Backend y Seguridad, commit `8e821a7`)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/integra-seguridad-072` (merge de `8e821a7` sobre `main` `6e1a640`)
- **Qué cambió:** se trae la revisión defensiva sin tocar nada del POS: migración `202612170072_venue_work_guard_and_reassign.sql` (+ rollback), pruebas `tests/security`, scripts de concurrencia y restauración, y documentos. La entrega privada sigue fuera de Git (`entrega-privada/` está en `.gitignore`). Los IDs del diario de esa sesión pasan a `D-2026-12-17-09`.
- **Verificado (solo lectura):** (1) En `onza-dev` (proyecto `ukdjuubekpanizcmppod`, el de `config/demo.public.json`), `list_migrations` muestra las del POS **066–075 ya aplicadas con otro ID** (`20261212042258 pos_core` … `20261213042931 pos_fk_indexes`; la «072» del POS es `pos_pricing`, `20261212203645`), y **ninguna** con versión `202612170072` ni nombre `venue_work_guard_and_reassign`. (2) En esa base existen `private.accept_order(uuid, boolean, jsonb)` y `public.platform_venue_assign_org(jsonb)` y **no** `accept_order_base` ni `venue_block_reason`: la 072 **no está aplicada**. (3) Los archivos del POS (`202612110066`…`202612130075`) no están en `main` ni en esta rama; ninguna migración del POS toca `accept_order` ni `platform_venue_assign_org`. (4) Sobre `main` + esta rama, sin archivos del POS: `vitest run tests/security` 6 archivos / 27 pruebas pasan (PGlite).
- **No verificado:** la 072 contra la base alojada (no se aplicó); el CI del PR; respaldos reales; Realtime.
- **Decisiones:** `main` no se adelanta a la base (`docs/operacion/publicar-main.md`, paso 2): el PR queda listo y **no se fusiona** hasta aplicar la 072 en `onza-dev`. Orden de IDs: la 072 de Seguridad (`202612170072`) ordena **después** de las migraciones del POS (`202612120072`…`202612130075`); cuando #56 se integre, los archivos del POS deben conservar sus nombres y la lista de `tests/db/helpers.ts` debe incluir ambos conjuntos.
- **Pendientes / siguiente paso:** Manu autoriza aplicar la 072 en `onza-dev` (respaldo, `supabase db push --linked --dry-run`, aplicar, confirmar con `list_migrations`); después se fusiona el PR. Rollback: `supabase/rollbacks/202612170072_venue_work_guard_and_reassign.down.sql`.

### D-2026-12-17-09 · Revisión defensiva: bar desactivado, revocación, pagos duplicados, entrega doble y restauración (migración 072)

- **Fecha y hora:** 2026-12-17 01:20 (America/Costa_Rica)
- **Persona:** dueño del proyecto (pedido `/goal`)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/vigilant-archimedes-p5dana` · ver el commit de esta entrada (base `c8e7a48`)
- **Qué cambió:** (1) Un bar suspendido, archivado o de organización suspendida/cerrada ya no acepta pedidos en cola ni por aceptación automática (F1). (2) Reasignar un bar a otra organización quita las membresías heredadas del equipo anterior y lo audita (F2). Ambos en la migración **072**, con rollback. Se usó 072 porque 066–071 están reservadas para el PR #56 (POS). (3) Pruebas nuevas de los cinco escenarios, dos scripts contra Postgres real (concurrencia y simulacro de restauración), procedimiento de restauración y contrato de movimientos de puntos para el otro frente. (4) `scripts/audit/pg.mjs` acepta `ONZA_PG_BIN` para usar el Postgres del sistema (embedded-postgres no corre como root).
- **Archivos clave:** `supabase/migrations/202612170072_venue_work_guard_and_reassign.sql` (+ rollback), `tests/security/*.test.ts` (5 archivos), `scripts/security/review-concurrency.mjs`, `scripts/security/restore-drill.mjs`, `docs/seguridad/revision-defensiva-2026-12.md`, `docs/operacion/restauracion.md`, `docs/contratos/movimientos-de-puntos.md`. La 072 se añadió a las listas de `tests/db/helpers.ts`, `scripts/local-shim/index.mjs` y `scripts/db/generate-db-types.mjs`.
- **Verificado:** `npx vitest run tests/db tests/security tests/scripts tests/audit` → 58 archivos / 427 pruebas, todas pasan. Sin la 072 en la lista, 6 de 9 pruebas de F1/F2 fallan. `review-concurrency.mjs` 14/14 y `restore-drill.mjs` 26/26 (Postgres 16 real, datos ficticios). `tsc --noEmit`, `eslint` de lo nuevo y `scan-secrets.mjs` sin errores. Línea base previa: 126 archivos / 784 pruebas en verde. Suite completa final (`npx vitest run`): 131 archivos / 810 pruebas, todas pasan.
- **No verificado:** la 072 **no se aplicó** a `onza-dev` ni a producción (decide el dueño); respaldos reales de Supabase; Realtime tras revocar; iPhone/Android (PEN-002); pagos reales (siguen deshabilitados); carga a escala de producción.
- **Decisiones:** la aceptación se bloquea pero lo ya en curso (listo, entregar, cobrar, cancelar, reembolsar) se deja terminar a propósito. No se cambió la ventana de revocación del JWT porque no se puede validar sin Supabase real. Los detalles sensibles y el orden de remediación están en una entrega privada fuera del repo (`entrega-privada/`, ignorada por git).
- **Pendientes / siguiente paso:** aplicar la 072 en `onza-dev` y probar; renumerarla si el PR #56 cambia sus números; atender los riesgos R-1…R-9 de `docs/seguridad/revision-defensiva-2026-12.md` (PEN-034 respaldo y Storage; PEN-039 límites por IP).

### D-2026-12-17-08 · Integración a `main`: #68 y Vaso sobre su cola, Vaso visible en la demo

- **Fecha y hora:** 2026-12-17 19:00 (America/Costa_Rica)
- **Persona:** Manu (pidió integrar y publicar según sus decisiones; esta sesión coordina merges y deploy)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/hopeful-ride-m2buzu` · `dd7df66` (Vaso sobre #68), `c703372` (`ONZA_SKIN=vaso` en el entorno `demo`); #68 entró a `main` como `dc82317` (merge commit, CI en verde).
- **Qué cambió:** el vaso de Vaso (`a73e256`, `e7231b0`) se aplica a `OrderCard`, la tarjeta de la cola nueva de #68, en lugar de a la `queue.tsx` anterior: se conservan el flujo de un paso, la acción disponible por comanda («Aceptar», «Marcar listo», «Validar retiro») y las pestañas del teléfono. `ONZA_SKIN=vaso` en `wrangler.jsonc` y `wrangler.session.jsonc` (entorno `demo`, Worker `onza-branch-preview`).
- **IDs del diario:** las entradas de Vaso (que repetían `D-2026-12-17-01..03` de `main`) pasan a `D-2026-12-17-05..07`; además se corrigieron cinco IDs históricos repetidos (el segundo de cada par pasó a `D-2026-12-09-03`, `-09-04`, `D-2026-12-02-02`, `D-2026-11-27-11`, `-27-12`, con la marca «ID corregido» en el título).
- **Verificado:** `tsc --noEmit` sin errores; `eslint` 0 errores (8 avisos previos); `vitest run` completo 128 archivos / 792 pruebas; CI del PR #77: `checks`, `security`, `workers-build` y `supabase-integration` en verde; `npm run test:shift:local` (noche cargada) pasa sobre un build local con `ONZA_SKIN=vaso`; en ese build, `html[data-skin="vaso"]`, menú en tarjetas, pedido con vaso a la izquierda de los pasos y cola con vaso en 390 px y 1180×820 con los botones de #68.
- **No verificado:** iPhone y Safari reales (PEN-002); VoiceOver sobre `role="meter"`; luz real en la barra. Las capturas locales no se versionaron.
- **Decisiones:** merge commits (no squash) para conservar los SHA reutilizables de #68 y Vaso. Vaso queda encendida en la demo oficial porque Manu pidió probarla en Safari; no cambia datos ni pagos (siguen simulados).
- **Pendientes / siguiente paso:** la entrada de publicación (SHA en `/api/health` y comprobación en navegador) se agrega después del deploy.

### D-2026-12-17-07 · Guía para probar la piel Vaso en un iPhone (la prueba no se hizo)

- **Fecha y hora:** 2026-12-17 05:10 (America/Costa_Rica)
- **Persona:** Manu (pidió «Probar en iPhone»)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/sharp-thompson-k8t5h7` · ver `git log`
- **Qué cambió:** solo documentación: `docs/diseno/prueba-iphone-vaso.md` (pasos, 9 comprobaciones y tabla de resultados).
- **Verificado:** que la sesión no tiene WebKit (solo Chromium) ni una computadora del usuario conectada (`list_computer_folders` vacío).
- **No verificado:** **todo lo que pide PEN-002**: no hay prueba en iPhone ni en Safari real. Nada se afirma de iOS.
- **Pendientes / siguiente paso:** Manu (o quien tenga el iPhone) sigue la guía y deja una entrada con el resultado; recién ahí se decide encender la piel.

### D-2026-12-17-06 · Vaso elegida: piel `data-skin="vaso"` en la app (tokens, barra con vaso, seguimiento del pedido, menú en tarjetas)

- **Fecha y hora:** 2026-12-17 04:35 (America/Costa_Rica)
- **Persona:** Manu (eligió «Vaso, adelante» tras D-2026-12-17-05)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/sharp-thompson-k8t5h7` · ver `git log` (commit de esta entrada)
- **Qué cambió:** la piel Vaso existe en la app **apagada por defecto** (`ONZA_SKIN` vacío = Comanda, sin cambios). Con `ONZA_SKIN=vaso`: tokens nuevos (`skin.vaso` en `design/tokens.json`; el generador valida su contraste), comanda de la barra con vaso vertical y línea de objetivo, seguimiento del pedido con vaso (20/50/78/100 %), menú en tarjetas. Nuevos `LevelGlass`, `orderAgeLevel`/`orderAgeBand`, `src/styles/vaso.css`. Sin migraciones SQL ni cambios de lógica, pagos o Realtime. Hallazgo: el líquido oscuro del libro (`#B33A4C`) no llegaba a 3:1 sobre la superficie elevada; ahora `#C24A5C`.
- **Archivos clave:** `design/tokens.json`, `scripts/dev/generate-tokens.py`, `src/styles/vaso.css`, `src/components/ui/level-glass.tsx`, `src/features/staff/order-level.ts`, `src/features/staff/components/queue.tsx`, `src/features/orders/components/order-timeline.tsx`, `src/app/layout.tsx`, `.env.example`, `docs/diseno/brandbook/migracion.md` («Avance real»), `docs/diseno/galeria/vaso/`.
- **Verificado:** `generate-tokens.py --check` (pasa, incluidos los pares de la piel); `tsc --noEmit` y `eslint` de lo tocado; `vitest run tests/staff tests/scripts tests/lib` (22 archivos, 112 pruebas, con 5 nuevas de `orderAgeLevel`); `next build` de producción dentro de `demo:local --prod`; con la piel encendida en el simulador local: `scripts/design/capture.mjs` 86 escenas × móvil/iPad horizontal sin fallas ni palabras partidas, `scripts/design/a11y.mjs` «Todo en orden» (desborde a 320/390, 44 px, foco, movimiento reducido); capturas abiertas y revisadas (barra, cliente, pedido, dueño, Mega Admin).
- **No verificado:** la suite `vitest run` completa (se colgó en esta máquina y la corté; no se sabe si pasa); sin `ONZA_SKIN` no se recapturó la app (el cambio sin la variable es una clase y un atributo que no cambian el estilo, pero no lo medí con capturas); iPhone/Android físicos; VoiceOver sobre `role="meter"`; barra con luz real; rendimiento con muchos `clip-path` en Android de gama baja; tema claro de la barra y tablet con la última versión (la tablet se revisó con una versión previa); no se probó en la demo alojada.
- **Decisiones:** convivencia por atributo para poder revertir cambiando una variable; el umbral del medidor es el que la app ya usaba (10 min), no los 8 de la propuesta; el vaso de color por categoría en el menú **no** se hizo (las filas no llevan vaso). Fases 6 y 7 (retirar Comanda, social) no se tocaron.
- **Pendientes / siguiente paso:** Manu mira la barra con `ONZA_SKIN=vaso`; probar en un iPhone físico (PEN-002) antes de encenderla en la demo; decidir las preguntas 4 y 5; después, fase 6. Nada de esto está en `main` ni desplegado.

### D-2026-12-17-05 · Brandbook visual: tres direcciones nuevas, «Vaso» elegida, catálogo interactivo y propuesta de migración

- **Fecha y hora:** 2026-12-17 01:30 (America/Costa_Rica)
- **Persona:** Manu (pidió la exploración con `/goal`)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** `claude/sharp-thompson-k8t5h7` · `d0888b3` (primera pasada) y el commit de cierre de esta entrada (ver `git log`)
- **Qué cambió:** carpeta nueva `docs/diseno/brandbook/` con un archivo único `onza-brandbook.html`: referencias de diseño nocturno, tres direcciones originales (Imprenta, Consola, Vaso) sobre las mismas pantallas de menú, ticket y barra, comparación con puntaje, brandbook completo de la elegida (Vaso, 28/35 contra 26 y 23), catálogo interactivo (botones, campos, sliders, overlays y comandas en sus estados, con tablero vivo), crítica de la v1 con capturas y segunda pasada, y propuesta de migración. Es una ronda **nueva**: no reemplaza «Comanda» (D-2026-12-11-04), que sigue siendo lo vigente en la app. No se tocó código de la app.
- **Archivos clave:** `docs/diseno/brandbook/README.md`, `onza-brandbook.html`, `src/` (ui.css, screens.css/js, catalog.js, app.js, index.html, book.css), `referencias.md`, `critica.md`, `migracion.md`, `capturas/`.
- **Verificado:** capturas con Playwright de 3 direcciones × menú/ticket/barra × móvil 390, tablet 820×1180 y 1180×820 (Vaso también en claro), todas abiertas y criticadas; página a 390 y 820 px sin desborde horizontal ni errores de consola; script de interacción sobre el catálogo (pedir, OTP, búsqueda, sliders, modal con Esc, hoja, popover, snackbar, tablero: aceptar/listo/entregar/rechazar/hora pico/vaciar) con todas las comprobaciones en OK; contrastes de Vaso calculados (WCAG) y corregidos donde fallaban.
- **No verificado:** iPhone/Android físicos, Safari real, VoiceOver sobre `role="meter"`, rendimiento en Android de gama baja, barra con luz real. Los puntajes son juicio de diseño, no estudio con usuarios. Referencias: la búsqueda web dio resúmenes, las páginas no se pudieron abrir (hosts fuera de la lista de red) y Mobbin exige plan de pago; `referencias.md` lo dice. Imprenta y Consola solo recibieron las correcciones comunes, no una segunda pasada completa.
- **Decisiones:** Vaso porque su recurso (el vaso como medidor de tiempo) hace trabajo real y no decora; regla: el nivel solo significa tiempo o avance. Cerca de Imprenta (26); si Manu prefiere otra, hace falta una ronda completa como la de Vaso.
- **Pendientes / siguiente paso:** Manu elige dirección y responde las 5 preguntas al final de `migracion.md`; solo entonces se migra (fases con `data-skin`, sin tocar `main`). Probar Vaso en un iPhone físico (PEN-002).

### D-2026-12-17-04 · Acceso repetido en el sitio alojado (sin correo)

- **Fecha y hora:** 2026-12-17 13:20–13:45 (America/Costa_Rica)
- **Persona:** Manu (objetivo de la demo completa)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** esta entrada, por PR a `main`; sin cambios de código. Probado sobre `main` `b52c5e0`, el commit publicado.
- **Qué cambió:** nada en la app. Se abre PEN-066 (accesibilidad del botón «+» del menú).
- **Verificado (Playwright a 390 px contra el sitio alojado, sesiones separadas, sin crear cuentas):**
  - **Puerta de acceso:** Apple dice «Próximamente» y está desactivado; «Continuar como invitado» aparece abajo, como opción secundaria.
  - **Crear cuenta:** pide correo y contraseña nueva. No se envió: el correo de confirmación depende de SMTP (PEN-015). El alta completa con el enlace real se probó en vivo en D-2026-12-07-03.
  - **Contraseña equivocada:** se queda en la pantalla y muestra «Usuario o contraseña incorrectos.».
  - **Entrar con @usuario:** vuelve al destino `/v/picnic`, y `/cuenta` muestra el @usuario.
  - **Cerrar sesión:** después, `/api/orders` ya no responde a esa cuenta (401 o 403) y `/cuenta` lleva a `/acceso`.
  - **Recuperar contraseña:** responde en pantalla sin revelar si la cuenta existe («Si … tiene una cuenta, te enviamos un enlace…»). El correo no se comprobó (PEN-015).
  - **Invitado:** llega al menú de Picnic con productos y botones «+».
- **No verificado:**
  - **El botón de Google** no se dibuja en este entorno, porque la red de la sesión bloquea los servidores de Google. En la captura del sitio publicado de la mañana (D-2026-12-17-03, `phone-acceso`) sí aparece «Continuar con Google». Entrar con Google de verdad sigue en PEN-046.
  - **Que el invitado agregue con «+»:** la prueba no encontró el botón por nombre, porque se anuncia solo como «Agregar» (PEN-066). Que el invitado pide y retira ya lo cubre la prueba de bordes (D-2026-12-17-03).
  - Correo recibido (PEN-015); iPhone y Mac físicos (PEN-002).
- **Pendientes / siguiente paso:** la devolución tardía de 14A894 el 2026-12-18; PEN-066 después de la demo.

### D-2026-12-17-03 · Bordes 23/23 en el sitio alojado y capturas nuevas

- **Fecha y hora:** 2026-12-17 11:25–13:00 (America/Costa_Rica)
- **Persona:** Manu (objetivo de la demo completa)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** esta entrada, por PR a `main`; sin cambios de código. Probado sobre `main` `443f621`, el commit publicado (`GET /api/health`, `mock_only`).
- **Qué cambió:** nada en la app. Se suma la evidencia que faltaba en D-2026-12-17-02.
- **Verificado:**
  - **Bordes, 23/23 en el sitio alojado**, sin recargas por 503. Cubren:
    - reconexión;
    - autoaceptación con cupo 1, en espera con el cupo lleno, pausa y aceptación sola al reanudar;
    - producto agotado;
    - último producto en stock;
    - acceso de barra revocado: 403 en el servidor y aviso en pantalla;
    - cierre de sesión y cambio de cuenta en el mismo navegador.
  - **Noche completa, 36/37**, con la devolución omitida a propósito para dejar el pedido **14A894** de Picnic (noche del 2026-12-17) entregado y sin devolver; el único check fallido es «aparece en Devuelto». La devolución está programada para el 2026-12-18 después de las 06:00, para probar la devolución tardía de punta a punta.
  - **38 capturas del sitio publicado**, con los mismos nombres y tamaños que las de «antes» (teléfono, iPad y escritorio):
    - cliente: Explorar, acceso, cuenta y pedidos;
    - barra de Picnic;
    - dueño: entrada, Ahora, Pedidos, Resumen, Menú y Equipo.
    El cierre del dueño muestra cobrado ₡9 000 (2 pedidos), devuelto ₡4 500 (1), pendiente 0 y neto ₡4 500, que coincide con las dos corridas de hoy. Las capturas se entregaron a Manu fuera de Git. El prefijo `local-` de los nombres es heredado: también son del sitio alojado.
  - **Datos demo limpios al terminar:** 0 pedidos abiertos en los tres locales y `ronda.barra` repuesta, porque la prueba le quita el acceso a propósito.
- **No verificado:**
  - Las capturas `*-mega` se tomaron con la cuenta del dueño, no con un operador (PEN-062).
  - iPhone y Mac físicos (PEN-002).
  - Correo recibido al registrarse (PEN-015) y Google real (PEN-046).
- **Pendientes / siguiente paso:** la devolución tardía de 14A894 el 2026-12-18. Lo demás no cambia: PEN-061, PEN-002, PEN-062, PEN-015 y PEN-046.

### D-2026-12-17-02 · Noche alojada en verde; devolución tardía; bordes frenados por cortes de Cloudflare

- **Fecha y hora:** 2026-12-17 10:25–10:55 (America/Costa_Rica)
- **Persona:** Manu (objetivo de la demo completa; «seguí desde donde quedaste»)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** esta entrada, por PR a `main`; sin cambios de código. Probado sobre `main` `7c1fa73`, el commit publicado según `GET /api/health` (`mock_only`).
- **Qué cambió:** nada en la app. Se agrega evidencia y se actualiza PEN-061.
- **Verificado:**
  - **Noche completa en el sitio alojado:** 37/37 sobre `7c1fa73`, con sesiones separadas para cliente, dos barras y dueño, el pin de Picnic y el aislamiento entre locales.
  - **Devolución después del cierre:** el cierre (`private.finance_report`, vía `/api/summary?view=close`) asigna cobro y devolución a la **noche del pedido** (`orders.business_date`, o la hora de Costa Rica menos 6 h). Con la sesión del dueño de Picnic: el cierre del 2026-12-11 da 17 pedidos, 4 entregados, 18 000 ₡ cobrados, 18 000 ₡ devueltos y neto 0; el de hoy, 2026-12-17, da 0 antes de las pruebas. La regla está escrita en `docs/demo-tres-minutos.md` («una devolución se cuenta en la noche del pedido aunque se registre después»), y `docs/negocio/panel-del-dueno.md` explica que la vista por rango cuenta por fecha de cobro.
  - **Cortes de Cloudflare (PEN-061):** según la API de analítica de Workers, entre 16:20 y 16:40 UTC hubo 13 cortes en 1662 invocaciones y entre 16:40 y 16:47 hubo 10 en 153 (`exceededResources`, 503). Las páginas responden en menos de 0,6 s con `curl`.
  - **Datos demo intactos al terminar:** 0 pedidos abiertos en Picnic, Patio Central y La Ronda; autoaceptación apagada; ningún local en pausa; «Paloma» y «Soda cítrica» disponibles y sin tope de stock; `ronda.barra` repuesta como bartender de La Ronda después de que una corrida cortada la dejó revocada.
- **No verificado:**
  - **Los bordes (23 casos) no terminaron hoy.** Cinco corridas se cortaron por 503 de Cloudflare: en la navegación, en `/api/orders` o en un comando. Una falla de autoaceptación resultó ser el pedido «Preparando» que dejó la corrida anterior ocupando el cupo de 1; no es un error de la app. Antes de mostrar la demo, repetirlos con Workers Paid o en un rato tranquilo.
  - **Devolución tardía de punta a punta:** no hay pedidos demo entregados y sin devolver de una noche anterior (todos los de Picnic del 2026-12-11 ya estaban devueltos), y los únicos así son de White Lotus, con usuarios reales, que no se tocaron. La regla se comprobó en el código y en la API.
  - iPhone y Mac físicos (PEN-002); el Mega Admin con sesión real de operador (PEN-062).
- **Decisiones:** no se cambia el código para esconder los cortes: la página de error ya reintenta una vez (#49), y una navegación cortada muestra la página de Cloudflare. El arreglo es de cuenta (PEN-061).
- **Pendientes / siguiente paso:** PEN-061 antes de mostrar la demo en vivo; después repetir los bordes. Lo demás no cambia (ver «Siguiente tarea exacta»).

### D-2026-12-17-01 · Decisión: los bares demo quedan en Explorar

- **Fecha y hora:** 2026-12-17 (America/Costa_Rica)
- **Persona:** Manu (decisión en la conversación: «dejá los bares demo en Explorar»)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** esta entrada, por PR a `main`; sin cambios de código ni de datos.
- **Qué cambió:** PEN-065 queda resuelto. Picnic, Patio Central y La Ronda siguen con `demo_listed=true` y se ven en Explorar junto a White Lotus.
- **Verificado:** en `onza-dev`, los tres locales tienen `demo_listed=true` y `publication_status=published`. `main` `c8e7a48` es el commit publicado (`GET /api/health`, `mock_only`); `dev` `df62d93` lo contiene.
- **No verificado:** nada nuevo en navegador. La última prueba alojada fue la de D-2026-12-11-06 (noche 37/37, bordes 23/23).
- **Pendientes / siguiente paso:** dependen de Manu o de acceso externo: iPhone y Mac físicos (PEN-002); el alta de un bar en el Mega Admin con su propia cuenta de operador (Google + TOTP; PEN-062); SMTP (PEN-015); Google real (PEN-046); decidir si el corte de las 06:00 puede variar por local; confirmar los dos «White Lotus».

### D-2026-12-16-01 · Noche llena con menos toques: barra de un paso, entrega en un toque y el dueño sin ceros falsos

- **Fecha y hora:** 2026-12-16 20:40 (America/Costa_Rica)
- **Persona:** msalas0810, dueño del repo (auditoría y optimización del frontend; alcance estricto: sin SQL, migraciones, RLS, funciones ni endpoints)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** `claude/focused-gates-53b01u` (desde `main` `c8e7a48`) · `11dec0e` y el commit de este diario. Sin PR.
- **Qué cambió (solo frontend, contra las APIs existentes):**
  - **Barra en el teléfono:** dos pestañas, «Por hacer» (nuevos + en preparación) y «Listos». Así «Aceptar» deja «Marcar listo» en la misma tarjeta, sin cambiar de pestaña. La tablet y el escritorio siguen con tres columnas. Un aviso fijo «N pedidos por aceptar» con la cuenta del que vence primero lleva a esa tarjeta. Cabecera compacta: Agotados y Ajustes como íconos de 44 px con nombre accesible.
  - **Comandas:** bloqueo por comanda en vez de uno global, así un pedido lento no frena a los demás. «Aceptando…» y «Marcando listo…» mientras espera, sin reenvío. El estado se pinta con la respuesta del servidor (nunca antes) y no con un refetch posterior. Ante `VERSION_CONFLICT`/`INVALID_TRANSITION` se consulta el pedido (`get`) y se dice «#X ya estaba aceptado/listo/entregado en otra pantalla». Tarjeta extraída a `order-card.tsx`.
  - **Retiro:** un solo botón «Cobré ₡X y entregué» encadena `capture` → `complete`. Si el cobro no queda confirmado, para y dice que no se entregue. «Ya entregado» (con hora y quién) se distingue de «Código no válido».
  - **Cliente:**
    - el pie de la carta va directo a confirmar («Revisar y pedir»), con «Editar» para el carrito;
    - en el pedido listo, ticket (QR y código) antes que el mapa;
    - «Pedir lo mismo» en el pedido entregado y en «¡Disfrutá!» (`?repetir=`: arma el carrito con lo disponible hoy);
    - pedido en curso a un toque desde Explorar y desde la carta del local;
    - `/acceso` nombra el local y la mesa del QR;
    - Explorar sugiere el local más cercano solo si la ubicación es confiable (≤ 1 km de precisión, abierto, ≤ 5 km). Con varios a ≤ 300 m pide elegir y no adivina. La ubicación queda en memoria, nunca se guarda ni se envía.
  - **Dueño:**
    - «Cerrado» pide confirmación y dice qué afecta (cuántos pedidos activos siguen; no afirma «no hay» mientras carga);
    - «Marcar un producto agotado» desde «Ahora»;
    - «Ahora» y «Pedidos» distinguen cargando («—»), error (con «Reintentar») y cero;
    - cada aviso de «Ahora» abre su lista filtrada («Ver nuevos», «Ver listos», «Ver en preparación»); la barra queda con una sola entrada, «Abrir barra».
  - **Panel de empresa y Mega Admin:**
    - el resumen dice período, alcance, moneda y corte de las 06:00;
    - barras por día con días en cero y fecha;
    - estados agrupados en curso / cerrados; los en curso abren su lista cuando hay un local elegido.
  - **Corrección:** `/equipo/locales` mostraba «Modo administrativo · Volver al Mega Admin» a cualquier empleado con varias barras. `personFor` sin local cae en el rol `onza`; ahora el aviso depende de `has_platform_access`.
- **Archivos clave:**
  - barra: `src/features/staff/components/{queue,order-card}.tsx`;
  - retiro: `src/features/pickup/components/pickup-panel.tsx`;
  - cliente: `src/features/orders/components/{active-order-strip,order-detail,enjoy,checkout,cart-dock}.tsx`, `src/features/catalog/components/{repeat-order,venue-list}.tsx`, `src/app/{page,acceso/page,v/[slug]/page}.tsx`;
  - dueño: `src/features/admin/components/{admin-panel,now-panel}.tsx`, `src/app/panel/page.tsx`, `src/features/platform/components/{day-bars,overview-view}.tsx`;
  - selector de barras: `src/app/equipo/locales/page.tsx`;
  - estilos y utilidades: `src/styles/comanda.css`, `src/lib/use-media-query.ts`;
  - pruebas: `scripts/design/{rush,extras}.mjs`, `tests/platform/day-bars.test.ts`;
  - evidencia: `docs/diseno/noche-llena/`.
- **Toques (antes → después):**
  - pedir un trago desde la carta: 4 → 3;
  - volver a pedir lo mismo: 5 → 2;
  - retomar un pedido activo: 2 → 1;
  - nuevo → listo en el teléfono: 3 → 2;
  - confirmar entrega: 4 → 2 con QR, 3 con código tipeado;
  - entrar al local desde un QR: 0 → 0 (el destino ya se conservaba; ahora el acceso lo nombra);
  - barra con dos locales: 1 → 1.
- **Verificado (simulador local `npm run demo:local -- --prod --scenarios`, Chromium):**
  - `tsc --noEmit` sin errores; `eslint .` con 0 errores (2 advertencias previas en `cloudflare/` y `scripts/deploy/`).
  - `vitest run`: 126 archivos / 784 pruebas, más `tests/platform/day-bars.test.ts` (3).
  - `scripts/design/flow.mjs`: 9/9.
  - `scripts/design/a11y.mjs`: todo en orden (foco ≥ 2 px, 44 px, sin desborde ni palabras partidas a 320/390).
  - `scripts/design/rush.mjs`: 13/13, con dos contextos de barra (Jorge, teléfono 390; Ana, iPad horizontal) y un cliente aparte. Cubre:
    - 16 comandas;
    - un pedido que llega durante el scroll (la tarjeta visible no se mueve más de 2 px);
    - aceptación simultánea: respuestas `A:accept:200`, `B:accept:409:VERSION_CONFLICT`, `B:get:200` y aviso «ya estaba aceptado»;
    - red lenta: 1 solo POST con doble toque, y «Listo» solo tras la respuesta;
    - sin red y de vuelta;
    - entrega, `ALREADY_DELIVERED` e `INVALID_PICKUP` con pantallas distintas;
    - repetir pedido, pedido activo desde Explorar y «Ahora» → lista con la misma cifra.
  - `scripts/design/extras.mjs`: 7/7 (destino del QR en el acceso, cercanía con una, varias y sin permiso, cierre confirmado con la cifra real, agotar, selector sin aviso de Mega Admin).
  - `capture.mjs` antes y después: 86 escenas, 0 fallas y 0 palabras partidas en cada ronda (m390, iPad, escritorio, oscuro). Galería en `docs/diseno/noche-llena/`, sin la escena del Mega Admin porque muestra el correo del operador.
- **No verificado:**
  - iPhone físico (PEN-002): cámara, hápticos y geolocalización real.
  - Supabase alojado y Realtime real: la red lenta y el corte se simularon en el navegador, y las coordenadas de los locales con SQL de prueba en el simulador (no hay coordenadas en los datos demo, PEN-012).
  - Una corrida de `rush.mjs`, sobre una cola que superaba la capacidad del local por corridas anteriores, no encontró el aviso «ya procesado». Con la cola limpia pasó 3 de 3. El script ahora guarda las respuestas del servidor para diagnosticarlo si se repite.
  - El margen bajo el período del panel de empresa (12 px) se agregó después de las capturas.
- **Hallazgos que dependen del backend (contratos que faltan):**
  1. Productos sin modificadores ni opciones: todo se agrega en un toque; no hay pantalla de opciones que hacer.
  2. Locales sin coordenadas en los datos demo y sin forma de cargarlas en el panel.
  3. No hay un comando atómico «cobrar y entregar»: el cliente encadena `capture` y `complete`; si el segundo falla queda cobrado sin entregar (aparece como incidencia en «Ahora»).
  4. `VERSION_CONFLICT` no dice el estado actual: el cliente hace un `get` extra para explicar «ya procesado».
  5. `org_summary` con `days=1` filtra `business_date > hoy-1` por fecha de calendario: entre 00:00 y 06:00 «Hoy» no incluye la noche en curso.
  6. `personFor` sin local devuelve rol `onza` para cualquiera; se corrigió en la página, no en el helper.
  7. La pestaña Pedidos del dueño solo filtra en curso (nuevos, preparación, listos, incidencias); los cerrados del resumen de empresa no tienen lista a la que abrir.
- **Decisiones:**
  - En el teléfono, dos pestañas y no tres: la acción siguiente queda en la misma tarjeta. Tres columnas en ≥ 1024 px, donde caben.
  - «Cobré y entregué» en un toque, porque el cobro es en el local: confirmarlo dos veces no protegía nada, y el fallo del cobro sigue deteniendo la entrega.
  - Sin cambios de backend, por alcance.
- **Pendientes / siguiente paso:** revisar y fusionar el PR #68. Probar en iPhone físico la barra de un paso y la sugerencia por cercanía (PEN-002). Decidir los contratos 1–5.


### D-2026-12-11-06 · Datos demo restaurados desde el respaldo: noche completa y bordes en verde en el sitio alojado

- **Fecha y hora:** 2026-12-11 22:31 (America/Costa_Rica)
- **Persona:** Manu (misma tarea que D-2026-12-08-01)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** `claude/demo-restore-v2-…`, sobre `main` `19353ce`; reemplaza a la PR #61. Ver `git log`.
- **Qué cambió (datos de `onza-dev`, sin código de la app):**
  - `supabase/ops/demo-restore-from-backup.sql` copia desde `backup_reset_20261210` solo:
    - las empresas `is_demo` Grupo Picnic, Norte Hospitality y Bar Ficticio;
    - los locales Picnic, Patio Central y La Ronda, con categorías, productos, stock, puntos de entrega, plano y fidelización;
    - las 9 cuentas `@onza.test` de PEN-063, con perfil, membresías, `staff_accounts` y `org_memberships`.
  - Sin pedidos ni historial. No toca White Lotus ni las cuentas reales. Las contraseñas se copian como hash desde el respaldo y no pasan por el repo. Aplicado el 2026-12-11: 3 empresas, 3 locales, 12 categorías, 27 productos, 13 puntos de entrega, 1 plano, 9 cuentas y 7 membresías.
  - `supabase/ops/demo-restore-cleanup.sql` lo deshace: purga los pedidos de esos locales con `private.order_purge` (063), borra los locales, las empresas demo vacías y las 9 cuentas.
  - **Explorar:** con `demo_listed=false`, `/v/<slug>` responde 404 (`src/app/v/[slug]/page.tsx`). Por eso los bares quedan listados, como antes del reinicio, y se ven junto a White Lotus (PEN-065).
- **Verificado (sitio alojado, Playwright, sesiones separadas; script privado fuera del repo):**
  - Sobre `52b10ba`, `22fbd65` (rediseño «Comanda») y `19353ce` (desplegado ahora): noche completa 37 de 37 y bordes 23 de 23 en cada uno.
  - La noche cubre:
    - barra con un local entra directo; el cliente entra con @usuario;
    - pedido, «Preparando» y «Listo para retirar» sin recargar;
    - QR y código privado, entrega única;
    - dos barras aceptan a la vez: una gana y la otra recibe conflicto;
    - pin elegido en Picnic igual al que ve la barra;
    - cierre con «Cobrado» y devolución que aparece en «Devuelto»;
    - aislamiento de Patio y La Ronda respecto de Picnic.
  - Los bordes cubren: reconexión sin red, autoaceptación con cupo y pausa, agotado, última unidad, acceso revocado (403 y aviso), cierre de sesión y cambio de cuenta.
  - Con «Comanda», mi prueba buscaba «Listo para retirar» en un `.badge` que ya no existe: el cliente sí lo veía (captura). Corregí el selector de la prueba, no la app.
  - Al terminar: la barra de La Ronda con su acceso y 0 pedidos abiertos en las tres barras. `public.business_date_at`: 23:45, 00:30 y 05:59 → noche del 10; 06:00 → noche del 11.
- **No verificado:** iPhone físico (PEN-002). El Mega Admin con sesión real de operador (Google + TOTP: PEN-046 y PEN-062). Moneda, zona y corte por local: `venues.currency` y `venues.timezone` existen, pero el corte de las 06:00 es global (decisión de producto).
- **Nota:** el 2026-12-11 publiqué `main` `22fbd65` sin saber que esos dos commits habían entrado a `main` sin PR y con la CI todavía corriendo. Después la otra sesión publicó `19353ce`, que es lo verificado arriba.
- **Pendientes / siguiente paso:** PEN-065 (dejar o quitar los bares demo de Explorar).

### D-2026-12-11-05 · «Comanda» a 320 px sin palabras partidas, Mega Admin «qué falta para operar» verificado y lo social recapturado

- **Fecha y hora:** 2026-12-11 13:05 (America/Costa_Rica)
- **Persona:** Manu (continuación del rediseño D-2026-12-11-04; el goal pedía cubrir lo que no dependiera de acceso externo)
- **IA:** Claude Code · `claude-sonnet-5-5`
- **Rama y commits:** `main` (publicada por pedido expreso del goal): `68f219a`, `ffc237d` (320 px), `6cca223` (Mega Admin) · demo publicada en **`6cca223`** (`GET /api/health` lo confirma, `mock_only`) · lo social, en `claude/social-redesign-pass` · `a91c6c7` y `5e6840d`, PR [msalas0810/onza#63](https://github.com/msalas0810/onza/pull/63) **fusionado** en `dev` (`8147d11`, CI verde) · sincronización `main → dev`: PR [msalas0810/onza#64](https://github.com/msalas0810/onza/pull/64) (merge sin conflictos).
- **Qué cambió:**
  - **Palabras partidas.** `scripts/design/lib.mjs` exporta `brokenWords(page)`: recorre los nodos de texto, mide cada palabra de 4+ letras con `Range.getClientRects()` y marca la que ocupa dos renglones. `capture.mjs` y `a11y.mjs` lo usan. Hallazgos reales corregidos en `comanda.css`: «Agregar» partido en la ficha de producto a 320, «PREPARAND/O», «Abier/to…», el cierre de caja letra por letra («Cobra/do») y montos fuera de la tira, y con montos reales «NO ENTREGADO/S», «PREPARACI/ÓN», «Net/o para compar/ar». Resultado: 86 escenas a 320 y 390, oscuro y claro, **0 con palabras partidas**.
  - **a11y.mjs** siembra 5 comandas y cubre barra y dueño a 320 y 390, además de la carta con un trago agregado a 320/360/390.
  - **Mega Admin, alta de un bar y qué le falta para operar.** `scripts/verify/mega-admin-negocios.mjs` entraba a la ficha con «Administrar», que desde #57 lleva a las vistas del dueño. Ahora usa «Ficha y qué falta» del menú «···», comprueba el bloque «Para operar» (N / 6 y los pendientes con su acción), el correo repetido de la invitación y la ficha a 390 px. Pequeño respiro bajo la tarjeta.
  - **Galería complementaria** con lo que el tope de 512 archivos dejó fuera de la principal: 17 escenas a 320 px y iPad horizontal, antes y después (35 archivos). La galería completa de 270 escenas sigue en `docs/diseno/galeria/index.html`.
  - **Lo social con el rediseño (PR #63 a `dev`).** Recapturé actividad, amigos, juego, avatar, tienda, ranking, bares e historias sobre `dev` a 390 y escritorio, oscuro y claro (32 capturas, 0 fallas, 0 palabras partidas). El rediseño ya llegaba por los tokens (`.sx` usa `--onza-*`). Lo roto: en escritorio la tira de secciones quedaba cortada («Mapa de bo…») y escondía Ranking, Juego, Mi avatar y Tienda; en el teléfono la pestaña activa de Tienda o Mi avatar caía fuera de pantalla. Desde 768 px la tira envuelve; en angosto una isla cliente de 12 líneas deja la activa a la vista. **Galería antes/después de lo social** (32 pares: 8 pantallas × 390 y escritorio × claro y oscuro; «antes» es `dev` previo a #62, con acentos violeta y degradados): `docs/diseno/galeria-social/index.html` (1,4 MB), abre por `file://` a 390 y 1440 px sin errores.
  - **Mega Admin en el teléfono (`6c4cb1e`).** La lista de Empresas y locales se desplazaba de lado a 390 px y dejaba «Para operar» fuera de pantalla. Ahora, a 640 px o menos, cada fila de `DataTable` es una ficha (nombre arriba, datos en dos columnas con su etiqueta, «Administrar» y «···» al pie), los filtros y «Ordenar por» se pliegan detrás de «Filtrar y ordenar» (48 px, `aria-expanded`) y «Para operar» sube junto a «Estado». Sirve también a Pedidos, Clientes, Finanzas e Historial. En escritorio no cambia nada salvo el orden de esa columna.
  - **Correos largos en la ficha del teléfono:** `DataTable` los parte solo después de «@» o de un punto (`<wbr>`), no en medio de una palabra. `a11y.mjs` ahora recorre las 13 secciones del Mega Admin (inicio, locales, empresas, pedidos, clientes, finanzas, usuarios, historial, auditoría, seguridad, economía, avatares, moderación) a 320 y 390 px: 0 desborde y 0 palabras partidas.
- **Archivos clave:** `src/styles/comanda.css`, `src/features/platform/components/{data-table.tsx,platform.module.css,negocios-hub.tsx}`, `scripts/design/{lib,capture,a11y,hosted}.mjs`, `scripts/verify/mega-admin-negocios.mjs`, `src/features/social-ui/{nav.tsx,nav-scroll.tsx,social-ui.css}` y `docs/diseno/galeria-social/` (solo en `dev`).
- **Verificado:**
  - `tsc --noEmit` y `eslint` (src, scripts/design, tests/platform y social-ui) sin errores; `generate-tokens.py --check` ok; vitest 125 archivos / 782 pruebas; `a11y.mjs` «Todo en orden»; `flow.mjs` 9 de 9.
  - `mega-admin-negocios.mjs` **completo contra el simulador: todas las comprobaciones en ✓** (redirecciones, menú, lista con «Para operar» por fila —«Falta: publicar», «Falta: empresa», «Listo»—, crear, duplicar, papelera, lote, borrar para siempre con nombre, restaurar, ficha con «Para operar 2 / 6» y sus acciones —Cargar menú, Invitar al equipo, Armar plano, Publicar—, pestañas, invitación por correo, Historial, empresas y móvil 390 sin desborde).
  - **Alojado en `fd32236`** (último despliegue; `GET /api/health` lo confirma), con `scripts/design/hosted.mjs` (invitado, sin crear pedidos) a **320, 360 y 390** y movimiento reducido: Explorar, carta de La Ronda con «Agregar» (44×44, foco por teclado de 2 px, 0 animaciones infinitas), pie del carrito, `/cart`, `/acceso`, `/equipo/acceso` y el 404 de marca: 0 palabras partidas, 0 desborde horizontal, 0 errores de página.
  - **Recorrido final sobre el build definitivo** (simulador de producción en `6c4cb1e`): `flow.mjs` **9 de 9** (cliente agrega y pide → barra acepta, prepara y marca lista → cliente ve «Listo» con ticket y QR → la barra valida y el cliente ve «¡Disfrutá!» → dueño abre las cifras de «Ahora» → cierre de caja con «Cobrado» y neto); `a11y.mjs` **«Todo en orden»**: 0 desborde y 0 palabras partidas a 320 y 390 en cliente, barra, dueño y Mega Admin (lista de locales, clientes, finanzas), «Agregar» ≥44×44, «Filtrar y ordenar» ≥44, foco visible, ninguna animación infinita con movimiento reducido, filtros plegados que abren con `aria-expanded`; `mega-admin-negocios.mjs` completo «Todo en orden» (sección de escritorio intacta con la columna reordenada).
  - Social sobre el simulador con `--social`: `social.spec.ts` 7 de 8 (Amigos, Tienda, Ranking/bares/historias, Pedidos y Explorar sin cambios, Mis drinks ×2, Salidas). CI de `ffc237d`, `6cca223`, `f38cde0` y del PR #63: `checks`, `security`, `workers-build` y `supabase-integration` en verde (el job `deploy` de `main` sigue fallando por la protección del environment, PEN-059).
- **No verificado:**
  - La barra, el dueño y el Mega Admin **en el sitio alojado** siguen sin probarse: no hay credenciales de demostración en el repo y no creé cuentas en `onza-dev` para saltar el bloqueo (PEN-062/PEN-063; el operador exige Google + TOTP). El alta de un bar y su «qué falta» solo se recorrió en el simulador.
  - iPhone y Android físicos (PEN-002); `hosted-ux`; `social-live` (necesita Supabase de CI, lo corre `supabase-integration`).
  - `social.spec.ts › Mi avatar` falla en `dev` desde antes de este trabajo: busca botones «Tono N» que ya no existen desde «Perezoso y perezosa como personaje base del avatar» (7d5ca02). No lo toqué.
  - - **Decisiones:** (1) el detector mide palabras, no solo desborde horizontal: es lo que `scrollWidth` no ve; (2) lo social se arregla en `dev` y por PR, no en `main`, para no mezclar juego con la demo; (3) sin migraciones: la próxima sigue siendo la **066**.
- **Pendientes / siguiente paso:** fusionar #64 (`main → dev`, para que `dev` reciba `68f219a`, `ffc237d`, `6cca223` y los diarios) con CI verde; prueba en iPhone físico; credenciales demo de barra, dueño y operador para repetir en el sitio alojado la noche completa y el alta de un bar; repetir en alojado lo que hoy solo se vio en el simulador.

### D-2026-12-11-04 · Rediseño visual «Comanda»: sistema, pantallas por rol y galería antes/después

- **Fecha y hora:** 2026-12-11 12:00 (America/Costa_Rica)
- **Persona:** Manu (pedido: rediseño completo de la experiencia visual, con autonomía creativa y publicación a `main`)
- **IA:** Claude Code · `claude-sonnet-5-5`
- **Rama y commits:** `claude/eloquent-bardeen-manza5` (publicada también en `main` por pedido expreso del goal): `6d4f633` (rediseño), `22fbd65` (esta entrada), `0777bba` (pie del carrito y control de cantidad en pantallas angostas), `b707c8f` (insignia «Listo» y pruebas) y el commit de diario que cierra esta entrada. Demo publicada en `b707c8f`. Sincronización a `dev`: PR [msalas0810/onza#62](https://github.com/msalas0810/onza/pull/62), **fusionado** con merge commit `291c700` (único conflicto, `src/app/actividad/page.tsx`: se conservó la versión de `dev`; el juego y lo social no se tocaron salvo el acento de `social-ui.css`).
- **Qué cambió:**
  - **Se miró antes de diseñar:** el simulador local sembrado (`npm run demo:local -- --prod --scenarios --social`) se recorrió por rol y dispositivo con `scripts/design/capture.mjs`: 86 escenas × móvil 390 y 320, iPad vertical y horizontal, escritorio, oscuro y claro (acceso, registro, onboarding, explorar, local, menú, producto, carrito, checkout, Picnic y su mapa, pedido, ticket, perfil, barra, admin del local, Mega Admin, hojas, menús, formularios, vacíos y errores).
  - **Tres direcciones sobre las mismas tres pantallas** (menú de un bar, pedido listo, cola de bartender): A «Carta», B «Comanda» y C «Señal», en `docs/diseno/exploracion/` (`direcciones.png`). Se eligió **B «Comanda»** y se refinó (`d-comanda-refinada.html`): noche en negro, papel solo donde se escanea o se imprime. Se conservan el vasito, el wordmark, el vino y los accesos con video.
  - **Dos gestos propios:** la *tira* (muescas y perforación, puntos de fuga entre nombre y precio, cifras tabulares grandes) y el *punto* vino del wordmark como acento (cierra títulos, nav activa, atraso). El color de marca queda para los puntos de atención y para cerrar la tarea («Pedir · ₡…», variante `brand`).
  - **Sistema:** `design/tokens.*` v2.0 (punto, líneas de fuga, edad de comanda calma/tibia/tarde, papel y tinta, radios, cifras, movimiento) y `src/styles/comanda.css` (cargado tras `globals.css`, a propósito aparte para no pisar a #56). Botones, hoja, nav, filas de Explorar, carta, stepper, dock, ticket, comanda de barra, cierre de caja y página de producto salen de ahí. `/design-system` tiene la sección «Comanda: la tira y el punto».
  - **Por persona:** cliente (una mano, «Agregar» de 44 px, producto tipográfico, ticket de papel con QR y «¡Disfrutá!»); barra (la edad de cada comanda se lee a distancia con `data-age` y la cola conserva posición; botones ≥44 px); dueño («Ahora» con cifras que abren los pedidos que las componen: `?estado=…`, chip «Solo X · n / Ver todos»; cierre de caja con neto grande); Mega Admin («Para operar» N/6 por local y por fila, menú de fila «···», vista general ordenada por lo que requiere atención).
  - **404 de marca** para navegación (el proxy conserva status y cabeceras; las rutas de API y no-HTML siguen con texto plano). Acentos morado/azul y degradados del módulo social pasan a tokens de marca.
  - **Galería antes/después** (270 escenas WebP, 15 MB) en `docs/diseno/galeria/index.html` y **guía breve** en `docs/diseno/guia-onza.md`. Scripts reproducibles en `scripts/design/`.
- **Archivos clave:** `src/styles/comanda.css`, `design/tokens.json`, `scripts/dev/generate-tokens.py`, `src/components/ui/primitives.tsx`, `src/features/catalog/components/{venue-card,add-product,product-menu}.tsx`, `src/features/staff/components/queue.tsx`, `src/features/admin/{attention.ts,components/now-panel.tsx,components/admin-panel.tsx}`, `src/features/platform/{readiness.ts,components/negocios-hub.tsx,components/row-menu.tsx,components/overview-view.tsx}`, `src/proxy.ts`, `src/lib/platform/not-found-response.ts`, `docs/diseno/`.
- **Verificado (local, simulador de producción):**
  - `npx tsc --noEmit` sin errores; `eslint` sin errores ni avisos en `src`, `scripts/design` y `tests/platform`; `generate-tokens.py --check` ("Tokens/CSS synchronized; contrast pairs pass"); `scripts/audit/scan-secrets.mjs` con todas las comprobaciones en verde.
  - `vitest run` completo: 125 archivos y 782 pruebas pasan; después se añadieron `readiness.test.ts` y `order-status-filter.test.ts` (8 pruebas, pasan).
  - `tests/e2e/venue-card.spec.ts` (reescrita para la fila de Explorar): 16 de 16 en serie contra el simulador.
  - Recorrido `scripts/design/flow.mjs`: 9 de 9 pasos (cliente agrega, producto y carrito hasta pedir; barra acepta y marca listo; ticket con QR; validación y «¡Disfrutá!»; dueño abre los listos desde «Ahora» y quita el filtro; cierre de caja con «Cobrado» y neto).
  - `scripts/design/a11y.mjs`: sin desborde horizontal a 320 y 390 px en `/`, `/v/picnic`, producto, `/cart`, `/orders`, `/cuenta`, admin (ahora, resumen, pedidos filtrados) y barra; «Agregar» ≥44×44; foco visible; sin animaciones infinitas con movimiento reducido.
  - Capturas antes y después de las 86 escenas sin fallas, con segunda crítica visual sobre hojas de contacto (móvil oscuro y claro, escritorio) y correcciones (tiras de la cola recortadas en iPad, botón «Agregar» desbordado, código de pedido partido, barra de un solo día, KPI desbordado a 390).
  - La galería abre por `file://` a 390 y 1440 px sin errores de consola.
  - **Demo alojada** (`https://onza-branch-preview.onza.workers.dev`, `GET /api/health` devuelve `b707c8f` con `mock_only`): 404 de marca, acceso y acceso del equipo con el diseño nuevo, y recorrido de invitado a 390 y 320 px (Explorar → La Ronda → «Agregar» → pie del carrito → Confirmar pedido → «Pedir · ₡5 000» → pedido «Recibido» → cancelado por el cliente), sin errores de página. El pedido de prueba se canceló para no dejar cola en el local.
  - `product-image.spec.ts` + `design-system.spec.ts`: 31 de 31 y `local-ui.spec.ts`: 5 de 5 contra `npm run dev` con `ENABLE_DESIGN_SYSTEM=true`; `hosted-ux.spec.ts` se salta sin Supabase real. `flow.mjs` 9 de 9 otra vez con la insignia restaurada.
- **Defectos hallados después de publicar (corregidos):**
  - La CI de `22fbd65` falló en `supabase-integration`: `full-demo.spec.ts` (y `busy-shift.spec.ts` y `scripts/verify/preview.mjs`) buscan la insignia `.badge` «Listo para retirar» en el pedido y el rediseño la había ocultado. Volvió en `b707c8f`, en tono neutro para que mande el bloque grande. Lo detectó la CI, no mis pruebas locales: `flow.mjs` no comprobaba ese contrato (ahora sí).
  - En la demo alojada, con una unidad agregada el nombre se partía («Marg/arita») y a 320 px el pie decía «2 product/os» (`0777bba`). El chequeo de desborde horizontal no lo veía; falta una comprobación de palabras partidas.
  - `product-image.spec.ts` seguía esperando fichas de 72 px también sin foto (no está en la CI); actualizada a 64 px solo con foto.
- **No verificado:** iPhone y Android físicos (PEN-002); Mega Admin alojado con sesión real de operador (Google + TOTP, PEN-062: alojado da 404 con la cuenta demo); `scripts/verify/mega-admin-negocios.mjs` (se adaptó al menú «···» y se comprobó la sintaxis, no se ejecutó completo); la barra, el dueño y el Mega Admin **en el sitio alojado** (no hay credenciales de demostración en el repo; PEN-063 las deja fuera), por eso la noche completa solo se probó en el simulador local; `full-demo`, `pickup`, `busy-shift` y `social-live` corrieron en la CI contra Supabase real y **pasan en `b707c8f`** (jobs `checks`, `security`, `supabase-integration` y `workers-build` en verde, también en el PR #62); `hosted-ux` y `social` no se corrieron; las pantallas sociales de `dev` no se recapturaron con el rediseño; el panel de empresa sin local elegido no tiene rediseño propio; el escritorio del cliente sigue siendo una columna centrada (decisión heredada) y el lienzo del mapa social conserva su tono azulado.
- **Decisiones:** (1) el primario del sistema es neutro (marfil/tinta) y el vino se reserva para cerrar la tarea y para el atraso; (2) papel solo en ticket QR y cierre de caja; (3) la edad de la comanda se codifica con color *y* con el número de minutos; (4) sin migraciones: la próxima sigue siendo la **066**; (5) los estilos nuevos van en `comanda.css` para minimizar conflictos con #56.
- **Conflictos probables con #56 (POS):** `src/app/globals.css`, `src/features/staff/components/staff-shell.tsx`, `src/features/platform/components/panel-shell.tsx` y `src/lib/portal.ts`. Resolver conservando ambas partes y volver a pasar `docs/diseno/guia-onza.md` (no usar color suelto: tokens).
- **Pendientes / siguiente paso:** recorrido alojado (la base `onza-dev` se reinició el 2026-12-10; sin bares ni cuentas demo, PEN-065), prueba en iPhone físico, y decidir si el cliente en escritorio merece una composición propia.

### D-2026-12-11-03 · La base `onza-dev` se reinició el 2026-12-10: la demo ya no tiene sus bares ni sus cuentas

- **Fecha y hora:** 2026-12-11 10:20 (America/Costa_Rica)
- **Persona:** Manu (misma tarea que D-2026-12-08-01)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** esta entrada, por PR a `main`; sincronización de `dev` en #59.
- **Qué encontré:**
  - `main` avanzó a `8f734d8` (#53, #57, #58) y está publicado: `GET /api/health` devuelve ese commit con `mock_only`.
  - Al restaurar el acceso que la prueba de bordes le quita a la barra de La Ronda, la cuenta ya no existía. En `onza-dev` hay un esquema `backup_reset_20261210` y solo quedan 3 usuarios, 2 locales «White Lotus», 3 pedidos y 15 productos. No existen Picnic, Patio Central, La Ronda ni las cuentas `*@onza.test`. Ninguna entrada del diario ni ningún commit registra el reinicio.
  - No recreé los datos demo: la base ahora tiene cuentas reales (un administrador de los locales White Lotus creado el 2026-12-10) y mezclar bares ficticios ahí es decisión del dueño (PEN-065).
- **Verificado:**
  - Antes del hallazgo, sobre `fe9cd66` (base anterior): bordes 23 de 23 en el sitio alojado (reconexión, autoaceptación con cupo y pausa, agotado, última unidad, acceso revocado con 403, cambio de cuenta). Noche completa 37 de 37 sobre `b398482` (D-2026-12-08-04).
  - `main` + `dev` combinados (#59): merge sin conflictos, sin números de migración repetidos, `tsc` y `eslint` en verde.
- **No verificado:** nada del recorrido sobre la base actual: sin cuentas demo no hay prueba posible. El recorrido de #57 con sesión real de operador (Google + TOTP) sigue sin probar.
- **Pendientes / siguiente paso:** PEN-065. Con la decisión, recrear los datos (o adaptar las pruebas a White Lotus) y repetir noche y bordes en el sitio alojado.

### D-2026-12-11-01 · Administrar negocio: el Mega Admin entra a las vistas del propietario (migraciones 064 y 065)

- **Fecha:** 2026-12-11 · **Persona:** Manu (pedido) · **IA:** Claude Code, `claude-sonnet-5-5` · **Rama:** `claude/wonderful-ride-qzpjs2` · **Commits:** ver `git log`.
- **Qué cambió:** botón **Administrar negocio** en *Empresas y locales*; el operador usa `/panel` y `/admin/<local>` sin cambiar de cuenta. 064: `org_role`/`org_scope`/`org_venue_access`/`org_my` con rama de operador (solo `is_platform_operator()`), disparador `operator_change_audit` en membresías, puntos de entrega, planos, ajustes sociales y stock. 065: `team_attach` reconoce al operador. Franja «Modo administrativo» + «Volver al Mega Admin». Matriz y guardia de paridad (`owner-parity.ts` + prueba). Documento: `docs/operacion/administrar-negocio.md`.
- **Aplicado en `onza-dev`:** 064 (más un ajuste que quitó dos disparadores redundantes) y 065, antes de publicar código. Próxima migración: **066**.
- **Corrige a D-2026-12-09-02:** la 063 no estaba en las listas de migraciones (`scripts/local-shim`, `generate-db-types`, `tests/db/helpers.ts`) ni en la prueba de reversión; ya está.
- **Verificado:** `vitest` completo 774/774 (incluye 5 pruebas nuevas de operador: alcance de propietario, aislamiento de otras cuentas y empresas, bitácora, alta de personal; y la guardia de paridad), `tsc` y `eslint` sin errores. En `onza-dev`, con claims de operador simulados en transacciones revertidas: `org_my` lista como propietario, `org_summary`/`org_menu`/`org_staff_list` responden, un propietario real sigue viendo solo lo suyo, una cuenta sin membresía recibe `NOT_FOUND`, y la bitácora guarda antes/después.
- **No verificado:** el recorrido en navegador con sesión real de operador (Google + TOTP); el estado del despliegue se anota abajo si se llegó a publicar.

### D-2026-12-09-02 · Migración 063: borrado total de pedidos desde el Mega Admin

- **Fecha:** 2026-12-09 · **Persona:** Manu (pedido) · **IA:** Claude Code, `claude-sonnet-5-5` · **Rama:** `claude/wonderful-ride-qzpjs2` · **Commits:** ver `git log`.
- **Qué cambió:** migración `202612090063_platform_order_delete.sql` (+ rollback): `private.order_purge(uuid)` y `public.platform_order_delete(jsonb)` (operador + segundo factor, exige escribir el código del pedido, audita `order.delete`). Comando `order_delete` en la API; `/admin/pedidos` con «Eliminar» por fila y en lote; botón en la ficha del pedido.
- **Qué borra:** pedido, artículos, eventos, avisos, ticket de retiro, aceptaciones, pago y sus operaciones/comisiones, premios, comandos y los asientos de puntos del pedido (con sus asignaciones). Los movimientos de inventario se conservan sin vínculo al pedido; **el stock no se repone**. Regalos, referidos y lista de espera pierden solo el vínculo. Se rechaza (`REAL_PAYMENT_PROTECTED`) si el pago no es `mock`.
- **Por qué los puntos se borran y no se desvinculan:** la restricción `loyalty_ledger_check2` exige `order_id` en los asientos `earn` (lo descubrió la prueba). Para borrar los puntos se apagan y vuelven a encender, dentro de la misma transacción, los triggers append-only.
- **Aplicado en `onza-dev`** con dos migraciones: `platform_order_delete` y `platform_order_delete_fix_ledger` (corrige `order_purge`); el archivo del repo ya trae la versión final. Próxima migración: **064**.
- **Verificado:** `tsc` y `eslint` sin errores. `order_purge` probado sobre un pedido real de `onza-dev` en una transacción forzada a revertir: pedido 785→784, asiento de puntos 3→2, sin artículos, triggers encendidos; nada quedó borrado.
- **No verificado:** el flujo completo desde la pantalla (segundo factor, `platform_order_delete` con sesión de operador) ni el efecto de borrar un pedido con puntos ya consumidos por otros pedidos. No está publicado en la demo.

### D-2026-12-09-01 · Clientes del Mega Admin: suspender, reactivar y eliminar cuentas, una por una o en lote

- **Fecha:** 2026-12-09 · **Persona:** Manu (pedido) · **IA:** Claude Code, `claude-sonnet-5-5` · **Rama:** `claude/wonderful-ride-qzpjs2` · **Commits:** ver `git log` de la rama.
- **Qué cambió:** `/admin/clientes` ahora usa `CustomersTable` (nuevo, `src/features/platform/components/customers-table.tsx`) con acciones por fila y en lote. Reutiliza el comando `user` que ya existía (operador verificado, segundo factor, auditoría); no se tocó backend ni SQL.
- **Verificado:** `npx tsc --noEmit` sin errores.
- **No verificado:** no probé la pantalla en el navegador ni el borrado contra Supabase.
- **Pendiente (pedido «borrar en todo el Mega Admin»):** pedidos, pagos, historias, catálogo de avatares y facturas no tienen borrado. Borrar pedidos toca ~15 tablas con FK (pagos, eventos, tokens de retiro, economía, facturación) y exige una RPC nueva (migración 063) con pruebas contra la base; no se improvisó.

### D-2026-12-11-02 · Escáner de QR en navegadores sin `BarcodeDetector`: lectura con jsQR y menú de bebidas de White Lotus

- **Fecha y hora:** 2026-12-11 (hora no registrada)
- **Persona:** no registrado
- **IA:** Claude Code · claude-haiku-5-5 (configurado; modelo que sirvió no confirmado)
- **Rama y commits:** `claude/local-publish-main-sync-kwmeff` · `a700533` (menú de bebidas, SQL en `supabase/ops/`); el commit del escáner queda con el siguiente hash (ver `git log`).
- **Qué cambió:**
  - **Síntoma:** en el navegador del teléfono el escáner de «Validar retiro» (barra) mostraba «Este navegador no lee QR». La lectura dependía solo de `BarcodeDetector`, que Safari de iPhone y varios navegadores embebidos no traen.
  - **Arreglo:** `src/features/pickup/qr-reader.ts` usa `BarcodeDetector` si existe; si no, lee cada cuadro con jsQR 1.4.0 (cargado con import dinámico). El panel ya no bloquea el escáner por falta de detector: solo lo hace si no hay cámara (`getUserMedia`), y el mensaje dice que abra el enlace en Safari o Chrome.
  - **Datos:** `supabase/ops/white-lotus-bebidas.sql` (aplicado en `onza-dev`): 15 bebidas en 4 categorías con precios de prueba.
- **Archivos clave:** `src/features/pickup/qr-reader.ts`, `src/features/pickup/components/pickup-panel.tsx`, `tests/pickup/qr-reader.test.ts`, `tests/e2e/pickup.spec.ts`, `package.json`, `package-lock.json`.
- **Verificado:**
  - `npx tsc --noEmit` sin errores; `eslint` sin errores sobre los archivos tocados.
  - `npx vitest run tests/pickup tests/security`: 7 archivos, 12 pruebas en verde. Incluye la decodificación de un QR real `onza:…` con jsQR y un cuadro sin QR que devuelve `null`.
  - `/api/catalog?venue=1f9e8a1d-…` responde 200 con las 15 bebidas.
- **No verificado:**
  - El escáner en un iPhone o Android físico, ni en el navegador de una app embebida. Playwright no prueba la cámara real del teléfono (AGENTS.md exige probar en Safari de iPhone antes de prometerlo). Es la prueba que falta: PEN-002.
  - La prueba e2e de «Validar retiro» (`tests/e2e/pickup.spec.ts`) solo corre con `E2E_LIVE=true`; no se corrió.
  - La suite completa de `vitest` no terminó en el tiempo disponible (las pruebas de base de datos son pesadas); se corrieron solo `tests/pickup` y `tests/security`.
  - `next build` no se corrió.
  - Los precios del menú son de prueba y no los confirmó el local (PEN-016).
- **Decisiones:** jsQR (Apache-2.0, sin dependencias, pura JS) en vez de un lector de otro tipo, por tamaño y porque decodifica sobre canvas en cualquier navegador. Cargado con import dinámico para no sumar peso a la pantalla de barra cuando el navegador ya trae `BarcodeDetector`. Se prefirió no mostrar «no lee QR» como salida final: solo se usa el ingreso manual cuando no hay cámara o el permiso se niega.
- **Pendientes / siguiente paso:** probar el escáner en iPhone (Safari y una app embebida) y en Android (Chrome); si falla en Safari, revisar el permiso de cámara del sitio. Correr `next build` y la suite completa en CI. Actualizar «Estado actual» del diario con esta entrada.

### D-2026-12-09-03 · Local: ver, renovar y revocar invitaciones pendientes (ID corregido; antes D-2026-12-09-02, repetido)

- **Fecha y hora:** 2026-12-09 (hora no registrada)
- **Persona:** Manu
- **IA:** Claude Code, Sonnet 5.5
- **Rama y commits:** `claude/laughing-darwin-tgl89s`; ver `git log`.
- **Qué cambió:**
  - **Síntoma:** en `/admin/establecimientos/<id>?tab=personal` (White Lotus), «Crear invitación» daba «Ya hay una invitación pendiente para ese correo», la tabla decía «Sin personal asignado» y no había forma de ver ni reenviar esa invitación desde ahí. El enlace solo se muestra al crearla (la base guarda su hash) y Onza no tiene SMTP propio (PEN-015), así que «no llega nada» es esperado: el enlace se entrega copiándolo.
  - **Arreglo:** la pestaña Personal del local lista las invitaciones pendientes que alcanzan ese local (sin lista de locales = todos), con «Nuevo enlace» (revoca la pendiente y crea otra igual por 7 días, mostrando el enlace nuevo) y «Revocar». Cambios en `venue-people.tsx` y en `admin/establecimientos/[id]/page.tsx` (lee `platform_org_get`). Sin migración: usa los comandos `invitation_revoke` e `invitation_create` que ya existían.
  - **Límite conocido:** «Nuevo enlace» son dos llamadas (revocar y crear). Si la segunda falla, la anterior ya quedó revocada y la pantalla lo dice.
- **Verificado:** `npx tsc --noEmit` y `eslint` sobre `src/features/platform` y `src/app/admin` sin errores.
- **No verificado:** el flujo en navegador o en el sitio alojado (no está publicado; ver "Estado actual" para publicar `main`); que Alberto abra el enlace y acepte con Google.

### D-2026-12-09-04 · Invitaciones: el correo se escribe dos veces (ID corregido; antes D-2026-12-09-01, repetido)

- **Fecha y hora:** 2026-12-09 (hora no registrada)
- **Persona:** Manu
- **IA:** Claude Code, Sonnet 5.5
- **Rama y commits:** `claude/laughing-darwin-tgl89s`; ver `git log`.
- **Qué cambió:**
  - **Síntoma:** `alberto.solis@bluevalley.ed.cr` no podía entrar a `/panel/acceso` («no está autorizada por ningún establecimiento»). La invitación a White Lotus estaba guardada como `albberto.solis@…` (typo). El acceso de empresa exige membresía o invitación pendiente al correo exacto (`business_login_allowed`).
  - **Arreglo de datos (sin migración):** `UPDATE` directo del correo de esa invitación pendiente en `onza-dev`; `business_login_allowed` pasó a `true`. Es un cambio de datos, no de esquema.
  - **Prevención:** componente `EmailPair` (`common.tsx`): correo + «Repita el correo» (no admite pegar; compara sin mayúsculas ni espacios). Se usa en los cuatro formularios que crean invitaciones: `InvitePanel`, `StaffPanel`, `VenuePeople` y el asistente de empresa nueva. El botón queda deshabilitado mientras no coincidan. Solo cliente: el servidor no cambió.
- **Verificado:** `npx tsc --noEmit` sin errores; `eslint` sobre `src/features/platform/components` sin avisos tras quitar imports sin uso; consulta a `business_login_allowed` con el correo corregido devolvió `true`.
- **No verificado:** el inicio de sesión de Alberto con Google; los formularios en navegador (sin captura ni prueba de interfaz); no hay prueba automatizada del componente.

### D-2026-12-08-04 · La pantalla de error reintenta sola una vez y «Volver a cargar» pide los datos de nuevo

- **Fecha y hora:** 2026-12-08 20:19 (America/Costa_Rica)
- **Persona:** Manu (misma tarea que D-2026-12-08-01)
- **IA:** Claude Code (modelo registrado en la sesión, no en el repo)
- **Rama y commits:** `claude/error-retry-1796782775`, por PR a `main`; ver `git log`.
- **Qué cambió:**
  - **Síntoma:** en el sitio alojado (`c9221ad`), parte de las cargas sin sesión de `/equipo/acceso` y del panel del dueño mostraban «No pudimos cargar esta pantalla», con React #441 en la consola.
  - **Diagnóstico:** el HTML de `/equipo/acceso` siempre trae bien su redirección (16 de 16 en local con workerd y en el sitio alojado). Los eventos `[error]` de Observability que solo traen la pila (`requestUser` → página) acompañan a cada carga, también a las buenas; no son la falla. En la misma hora, Observability registra «Worker exceeded CPU time limit» en `/equipo/acceso`, `/panel/acceso`, `/acceso` y `/api/orders`: un stream cortado por CPU llega a medias y cae en el límite de error (PEN-061). Con menos carga, 26 de 26 cargas salieron bien.
  - **Defecto propio:** el botón «Volver a cargar» llamaba a `reset()`, que vuelve a dibujar sin pedir los datos al servidor y, tras un stream cortado, repite el error. Ahora usa `retry()` (Next 16.3+), que sí los pide.
  - **Reintento automático:** el límite de error reintenta una sola vez a los 600 ms. Si vuelve a fallar dentro de 20 s, el error queda en pantalla con su botón, sin bucles.
- **Archivos clave:** `src/app/error.tsx`.
- **Verificado:**
  - `next dev`, con una página temporal que falla en la primera petición (borrada antes del commit):
    - con un fallo pasajero, muestra el error, hace una petición `?_rsc=` y aparece la página buena;
    - con un fallo permanente, hace un solo reintento y el error queda visible.
  - `eslint` y `tsc --noEmit` sin errores; `vitest run tests/lib` en verde.
- **Verificado en el sitio alojado después del merge** (`b398482`, publicado con `npm run cf:deploy:demo:session`, `GET /api/health` con ese commit y `mock_only`):
  - noche completa (Playwright, sesiones separadas): 37 de 37 en verde;
  - 26 de 26 cargas sin sesión de `/equipo/acceso` llegan a `/panel/acceso` sin la pantalla de error (sobre `c9221ad`, antes del merge);
  - capturas «después» de 38 pantallas (teléfono, iPad y escritorio, por rol), sin pantalla de error. Las dos de Mega Admin dan 404 a propósito: la cuenta demo no es operadora de plataforma (PEN-062).
- **No verificado:** un corte real por CPU en el Worker no se puede provocar a voluntad; el arreglo de fondo sigue siendo PEN-061. iPhone físico (PEN-002).
- **Pendientes / siguiente paso:** PEN-061 (Workers Paid). El resto, igual que en D-2026-12-08-01.

### D-2026-12-08-03 · PEN-064 resuelto: las cuentas demo del equipo no tenían su fila de `staff_accounts`

- **Fecha y hora:** 2026-12-08 19:05 (America/Costa_Rica)
- **Persona:** Manu (misma tarea que D-2026-12-08-01)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** esta entrada, por PR a `main`. Sin cambios de código.
- **Qué cambió:**
  - **Causa:** `current_account` trata una cuenta como del equipo si tiene locales o una fila en `public.staff_accounts`, y esa fila la crea `team_attach` al dar de alta a alguien desde el equipo. Las siete cuentas demo del equipo de PEN-063 se habían creado por SQL sin ella; al quitarles el último local, pasaban a ser «personales».
  - **Arreglo en datos:** se insertó la fila (`must_change_password=false`) para `picnic.barra`, `picnic.barra2`, `picnic.dueno`, `patio.barra`, `patio.dueno`, `ronda.barra` y `ronda.dueno`. El flujo real no tenía el defecto.
- **Verificado (sitio alojado `95dff63`, Playwright, La Ronda):** 6 de 6 en verde:
  - el dueño quita el acceso a la barra y el servidor responde 403;
  - con la cola abierta, al volver a la pestaña la barra ve «Ya no tenés acceso a este local»;
  - al recargar sigue siendo cuenta del equipo: la misma pantalla con «Ver mis locales», sin «cuenta personal» ni «Continuar a Explorar».

  Después se restauró el acceso de `ronda.barra` (`memberships` y `org_memberships`) y su entrada respondió bien.
- **No verificado:** con la pestaña siempre visible y sin ningún pedido nuevo, la cola no se entera sola de la revocación hasta que vuelve a consultar. El servidor ya la bloquea y Realtime no le manda nada.
- **Pendientes / siguiente paso:** los de D-2026-12-08-01.

---

### D-2026-12-08-02 · Bordes de la noche probados en el sitio alojado: reconexión, autoaceptación, pausa, agotado, último producto, acceso revocado y cambio de cuenta

- **Fecha y hora:** 2026-12-08, cierre a las 10:40 (America/Costa_Rica; inicio no registrado)
- **Persona:** Manu (misma tarea que D-2026-12-08-01)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** esta entrada, por PR a `main`. Sin cambios de código: se probó `17bba24`, el mismo código que sirve la URL oficial.
- **Qué cambió:** solo el diario (evidencia nueva y PEN-064).
- **Verificado (sitio alojado `17bba24`, Playwright, sesiones separadas, local La Ronda): 22 de 23 comprobaciones en verde:**
  - **Reconexión:** la barra se queda sin red; llega un pedido; al volver la red aparece en la cola sin recargar.
  - **Autoaceptación con cupo 1:** el dueño la enciende. El primer pedido pasa solo a «Preparando» y el segundo espera en «Recibido» con el cupo lleno.
  - **Pausa:** la barra pausa. Al liberar el cupo, el pedido en espera no se acepta, y el cliente no puede agregar productos. Al reanudar, se acepta solo.
  - **Agotado:** la barra marca «Paloma» agotada y el cliente la ve «Agotado», sin botón para agregarla.
  - **Último producto:** el dueño deja 1 unidad de «Soda cítrica». Un cliente la compra y otro ya no puede.
  - **Acceso revocado:** el dueño quita a la barra desde el equipo y `/api/orders` responde 403 enseguida.
  - **Cerrar sesión y cambiar de cuenta:** tras «Cerrar sesión» no quedan pedidos privados; la otra cuenta entra en el mismo navegador y no ve los pedidos de la primera.
  - **Corte de la noche en la base real:** `public.business_date_at` en `onza-dev` da la noche del 8 para 23:45, 00:30 y 05:59 (hora de Costa Rica), y la del 9 para las 06:00.
  - Al final se cancelaron los pedidos abiertos y se restauró el acceso de `ronda.barra` (fila de `memberships` y de `org_memberships`, que la prueba había quitado) por SQL. La autoaceptación quedó apagada, el local sin pausa y la soda sin control de stock.
- **No verificado / observado (PEN-064):**
  - Con el acceso revocado, al recargar, la persona ve «Esta cuenta es personal y no tiene acceso al equipo», con «Usar otra cuenta» y «Continuar a Explorar». El estado se explica, pero la cuenta laboral pasa a tratarse como personal y podría comprar, contra la regla de cuenta laboral que nunca compra (blueprint §0).
  - Sin recargar, la cola abierta no se entera hasta la próxima consulta: Realtime deja de mandar avisos por RLS, sin mostrar datos nuevos.
  - Una medianoche real no se esperó en vivo; se usó la función de la base.
- **Pendientes / siguiente paso:** PEN-064, y los de D-2026-12-08-01.

---

### D-2026-12-08-01 · Demo de una noche publicada y probada en vivo: barra, cliente, pin de Picnic, cierre del dueño, otro bar y aislamiento

- **Fecha y hora:** 2026-12-08, cierre a las 10:00 (America/Costa_Rica; inicio no registrado)
- **Persona:** Manu (objetivo: dejar Onza listo para demostrar una noche completa desde iPhone y Mac)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:**
  - [#39](https://github.com/msalas0810/onza/pull/39) → `main` `631f317`: contraseña del equipo en la demo, cierre con pedidos detrás de cada cifra, optimización de D-2026-12-07-04 con la migración renumerada a **062**.
  - [#40](https://github.com/msalas0810/onza/pull/40) → `6a95c23`: Realtime del navegador con el token de la sesión.
  - [#42](https://github.com/msalas0810/onza/pull/42) → `9a89405`: reintento de lecturas ante cortes del Worker y sin precarga de pestañas.
  - [#41](https://github.com/msalas0810/onza/pull/41) → `dev` `38ee5ab`: `main` (`6a95c23`) en `dev`, conservando juegos, social, 058 y 061. La #38 quedó superada.
  - Esta entrada y `docs/demo-tres-minutos.md` van en `claude/cierre-demo-…` por PR a `main`; después, otra PR `main → dev`.
- **Qué cambió:**
  - **Barra:** la puerta única `/equipo/acceso` ofrece correo y contraseña mientras `staff_password_login` esté encendido. Con un local entra directo a la cola, también un administrador; con varios, elige. La cola dice «Aceptá en m:ss» y las tres columnas vuelven a partir de 1024 px (en iPad vertical las tarjetas quedaban recortadas).
  - **Dueño:** en «Cierre de caja», Cobrado, Devuelto y Pendiente de cobro son botones que abren los pedidos que explican cada cifra (código, estado, noche, hora, productos y montos), igual que «Ver los N pedidos por revisar». La nota explica neto = cobrado − devuelto, la noche de 06:00 a 06:00 de Costa Rica y que la devolución cuenta en la noche del pedido. Se quitó la tarjeta duplicada «Pendiente de cobro».
  - **Realtime:** en el sitio alojado la cola no recibía pedidos sin recargar. El navegador se unía al canal sin token, Realtime evaluaba el filtro como `anon` y lo rechazaba («invalid column for filter venue_id»), y el canal quedaba «conectado» sin consulta periódica. Ahora el socket se autentica antes de suscribirse y un error de `postgres_changes` enciende la consulta periódica.
  - **Plan gratuito de Workers (PEN-061):** las lecturas de pedidos, resumen y cierre se repiten hasta dos veces ante 502/503/504 (solo GET), y las pestañas del panel ya no se precargan.
  - **Base:** 062 aplicada en `onza-dev` antes de publicar (comparada con `pg_policies`). Cuentas demo y bar ficticio en PEN-063.
- **Archivos clave:** `src/features/orders/use-live-orders.ts`, `src/lib/fetch-retry.ts`, `src/features/analytics/{close-out.ts,server/close-out.ts,components/close-out.tsx}`, `src/features/team/components/staff-password-login.tsx`, `src/app/panel/acceso/page.tsx`, `src/features/admin/components/admin-panel.tsx`, `supabase/migrations/202612080062_rls_initplan.sql`, `docs/demo-tres-minutos.md`.
- **Verificado:**
  - **CI:** verde en #39, #40, #41 y #42. En #42, `supabase-integration` falló una vez porque Docker no pudo usar el puerto 54324 en el runner; el reintento del job pasó.
  - **Local (simulador compilado, `npm run demo:local -- --prod`):** `tsc`, eslint y vitest con código 0. Noche completa con Playwright en sesiones separadas; Realtime local simulado.
  - **Sitio alojado, `9a89405` (`/api/health` con ese commit, pagos `mock_only`), Playwright con navegadores separados (iPad 820, teléfono 390, escritorio 1440): 37/37 comprobaciones en verde:**
    - la barra de Picnic entra con su contraseña directo a su cola;
    - el cliente entra con @usuario, pide y ve «Recibido»;
    - la cola recibe el pedido sin recargar y el cliente ve «Preparando», «Listo para retirar» con QR y código privado distinto del número, y «Entregado», todo sin recargar;
    - validar con el código, marcar cobrado (simulado) y confirmar la entrega física desde la interfaz;
    - una segunda barra no puede usar el mismo código;
    - dos barras aceptan la misma comanda a la vez: una gana y la otra recibe conflicto;
    - cancelar dos veces con la misma clave es idempotente; una tercera con otra clave da conflicto;
    - **pin de Picnic:** el pedido guarda el punto tocado en el plano y la API de la barra devuelve exactamente el mismo `map_x`/`map_y`;
    - el dueño de Picnic llega a la barra por la puerta del equipo, encuentra el pedido dentro de «Cobrado», registra la devolución y lo ve en «Devuelto»;
    - aislamiento: el dueño de Patio no lee el cierre de Picnic ni le devuelve pedidos (servidor), no lista sus pedidos y en `/admin/<picnic>` ve «Ya no tenés acceso a este local» sin datos;
    - **otro bar en paralelo:** la barra de La Ronda entra directo, recibe sin recargar el primer pedido de otro cliente y lo acepta; el cliente lo ve «Preparando». Esa barra no lista pedidos de Picnic y el dueño de La Ronda no lee el cierre de Picnic;
    - el acceso de `patio.barra` respondió 200.
  - **Cloudflare:** en la ventana de esa corrida, 1136 invocaciones exitosas y ninguna `exceededResources`.
  - **Fuentes primarias:** Toast (Sales Summary: un reembolso resta en el día en que se emite) y Square (reporte de cierre del día: ventas netas = brutas − devoluciones y descuentos). Onza usa la noche del pedido, una decisión abierta que el guion menciona.
  - Pedidos abiertos de prueba cancelados al final como «Limpieza de pruebas de la demo».
- **No verificado:**
  - **iPhone físico:** cámara, aviso sonoro, vibración y safe area (PEN-002). Toda la evidencia es Playwright: emulación local y navegador contra el sitio alojado.
  - **Correo recibido** (PEN-015) y **Google real** (PEN-046), sin cambios desde D-2026-12-07-03. Apple sigue en «Próximamente».
  - **Mega Admin autenticado:** exige Google + TOTP del operador único. El bar ficticio se creó por SQL y no desde su interfaz; el operador demo acotado no existe (PEN-062).
  - **Medianoche en vivo:** la regla de 06:00 a 06:00 está fija en SQL (`business_date`) y cubierta por `tests/orders/night.test.ts` (23:45 y 00:30 en la misma noche; 06:00 abre la siguiente); no se esperó una medianoche real. La moneda (CRC), la zona horaria y el corte no se configuran por local.
  - Autoaceptación con pausa, capacidad y stock, y último producto, no se repitieron en el sitio alojado esta vez.
  - La captura del pin del lado de la barra quedó tapada por el diálogo de retiro de un paso anterior; la igualdad del punto se comprobó por API.
  - **Ramas:** no se intentó de nuevo; sigue PEN-060.
- **Decisiones:**
  - La migración de la optimización se renumeró de 061 a 062, porque la 061 de `dev` ya estaba aplicada en `onza-dev`.
  - El reintento es solo para lecturas: un comando de pedido o pago nunca se repite a ciegas.
  - El force-push a la rama de la sesión fue rechazado; cada arreglo fue en una rama nueva `claude/…`.
- **Pendientes / siguiente paso:** PEN-061 (Workers Paid), PEN-062, PEN-002 en un iPhone real, y las acciones de Manu en PEN-015, PEN-059, PEN-060, PEN-046 y PEN-026.

---

### D-2026-12-07-05 · Entrada de la barra directa y pulido de navegación, layout y controles (dev)

- **Fecha y hora:** 2026-12-07 (hora no registrada)
- **Persona:** Manu (pidió la revisión y el pulido)
- **IA:** `Claude Code · claude-sonnet-5-5`
- **Rama y commits:** PR #36 a `dev` (`claude/sleepy-bardeen-x5jndz`) y, para publicar, `claude/barra-entrada-main` (el mismo cambio desde `main`) · hash en el commit de esta entrada
- **Qué cambió:**
  - Por la puerta de la barra (`/equipo/acceso`) una persona con **una sola barra de trabajo** (Empleado o Administrador) entra directo a `/staff/<local>`; con varias, un solo selector con solo sus barras («Abrir barra» principal, «Administrar» secundario); con ninguna, el estado explica cómo conseguir acceso, muestra el correo y ofrece salir. `/panel` y el botón demo de administrador siguen yendo a Administración (destino deliberado). La membresía inerte `onza` ya no cuenta como barra.
  - Tras entrar con Google, `/equipo/acceso` vuelve a sí misma (antes terminaba en `/panel`).
  - Cabecera de la barra: con varias barras, «local · persona» es un enlace de 44 px a «Cambiar de local», visible en móvil (antes solo en Ajustes).
  - Las 6 subpáginas de `/panel/*` ya no quedan en blanco para personal sin empresa: redirigen al espacio del equipo.
  - `/tienda`: sin desborde horizontal en 390 px. Objetivos táctiles de 44 px en logo de cabecera, chips sociales, chips de saldo y enlaces legales de `/acceso`. Títulos de pestaña propios en barra, administración y selector. En el demo, el selector de rol queda solo con ícono en pantallas angostas.
- **Archivos clave:** `src/features/team/staff-entry.ts` (nuevo, puro), `staff-home.ts`, `src/app/equipo/{acceso,locales}/page.tsx`, `src/app/panel/*/page.tsx`, `src/components/ui/staff-shell.tsx`, `src/app/api/demo-session/route.ts`, `src/styles/globals.css`, `social-ui.css`, `tests/team/staff-entry.test.ts`.
- **Verificado:** `tsc --noEmit` limpio; `vitest tests/team/staff-entry.test.ts` 4/4; recorrido real en navegador (Playwright, simulador local compilado, móvil y escritorio): Jorge con 2 barras → selector con 2 y cambio desde la cabecera; Jorge con 1 (quitado de Picnic desde Administración → Equipo) → directo a la barra y sin cambio de local; Jorge con 0 → estado explicado con correo y salida; Ana (admin en 2, empleado en 1) → 3 tarjetas con «Abrir barra» primero; las 6 rutas de `/panel/*` redirigen. Medición de objetivos táctiles en `/acceso`, barra y `/tienda`. `npm run check` (tipos, lint, pruebas, build) terminó con código 0; `/tienda` mide 390 px de ancho tras el arreglo; `scan-secrets` sin hallazgos.
- **No verificado:** Mega Admin autenticado (solo Google + TOTP; el simulador no tiene operador), invitado anónimo real de Supabase, Supabase alojado, iPhone/Android físicos. Un administrador con una sola barra por la puerta de la barra está cubierto por prueba unitaria, no por navegador. En el demo el ícono de rol sigue tapando parte de la cabecera en móvil (solo sandbox). Mi comprobación automática de «enlace visible» falló por no esperar el render; la captura y el clic lo confirman.
- **Decisiones:** «flujo del bartender» = `/equipo/acceso`. Sin migraciones ni cambios de RLS: las comprobaciones de rol y local siguen en servidor y base.
- **Pendientes / siguiente paso:** revisar en un iPhone real; decidir si el selector de rol demo se mueve fuera de la cabecera.

---

### D-2026-12-07-04 · Optimización completa: la mitad de JavaScript por pantalla, componentes compartidos, hora de Costa Rica y RLS más eficiente

- **Fecha y hora:** 2026-12-07 ~19:00 a 21:30 (America/Costa_Rica)
- **Persona:** Manu (pidió revisar todas las pantallas, botones y contenedores, el diseño, la lógica y el backend, investigar competidores y tendencias, y optimizar la app)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/friendly-darwin-7l4x7z` (desde `main` `1a09684`) · `9ab75c9` y el commit de esta entrada. Sin PR (no se pidió).
- **Qué cambió:**
  - **Peso:** GSAP + Lenis se cargan solo con mouse o trackpad y después de hidratar (en teléfono nunca). `AuthSync` carga el cliente de Supabase en un momento ocioso. Los esquemas zod de pedidos, entrega y juego pasaron a `schemas.ts`: importar una etiqueta ya no arrastra zod al menú del local.
  - **Formato único** (`src/lib/format.ts`): colones, números y fechas con `Intl` cacheado y siempre en hora de Costa Rica. Corrige dos fallos: las páginas del servidor mostraban la hora en UTC (6 h adelantada en Workers) y lo social escribía `₡4.500` mientras el resto decía `₡4 500`.
  - **Componentes:** `ButtonLink` y `SelectField` nuevos en `primitives.tsx`. 64 botones y enlaces con clases sueltas, 12 campos, 21 listas desplegables y 3 avisos escritos a mano pasaron a las primitivas. Cuatro enlaces internos con `<a>` recargaban la página entera.
  - **Reloj compartido** (`src/lib/use-now.ts`): un temporizador por pantalla en vez de uno por pedido en el panel del local; se borraron tres copias de `useNow`/`minutesSince`.
  - **Migración 061** (`202612080061_rls_initplan.sql`): cinco políticas RLS con `(select auth.uid())`, que el asesor de Supabase marcó como evaluadas fila por fila. Mismo significado. **En el repo, sin aplicar en `onza-dev`.**
  - Informe con medición, investigación de competidores (Toast, Sunday, me&u, Dines, Starbucks) y recomendaciones: `docs/investigacion/optimizacion-2026-12.md`.
- **Archivos clave:** `src/components/motion/smooth-scroll.tsx`, `src/components/ui/auth-sync.tsx`, `src/components/ui/primitives.tsx`, `src/lib/format.ts`, `src/lib/use-now.ts`, `src/features/{orders,delivery,game}/schemas.ts`, `supabase/migrations/202612080061_rls_initplan.sql`, `docs/investigacion/optimizacion-2026-12.md`.
- **Verificado:**
  - `tsc --noEmit` y `eslint src tests`: sin errores ni avisos.
  - `vitest run`: 117 archivos, 754 pruebas en verde (antes de agregar la prueba de la 061). Después: `tests/db/rls-initplan.test.ts`, `tests/db/rls.test.ts`, `tests/lib/format.test.ts` y `tests/scripts` (listas de migraciones) en verde.
  - `next build` en verde. **Medición** (JS inicial por pantalla, gzip, desde los manifiestos del build): promedio de 67 pantallas **152 → 76 KB**; menú del local 190 → 44 KB; portada 140 → 25 KB; checkout 197 → 149 KB; cola de la barra 203 → 155 KB.
  - Simulador (`npm run demo:local -- --prod`, Playwright): emulando iPhone 13, entrar con `maria@correo.demo`, menú de Picnic con la mesa 7 (precios `₡5 000`), Pedidos y Cuenta, sin errores de consola. En teléfono no se descarga Lenis ni el GSAP real; en escritorio sí (la clase `lenis` aparece en `<html>`).
  - `npm run test:shift:local` contra `demo:local -- --scenarios --prod`: la noche completa (alta en tres pasos, dos locales, barra, retiro con QR, dueño, aislamiento) **pasó** (1 passed, 39 s).
  - Asesores de Supabase (`onza-dev`, solo lectura): rendimiento y seguridad; resumen en el informe §2 y §4.
- **No verificado:**
  - La 061 contra Supabase alojado (solo PGlite) y su efecto medido en la base real.
  - iPhone físico (PEN-002): que el scroll se sienta igual sin Lenis en el toque (Lenis nunca suavizó el toque, así que no debería cambiar).
  - Las pantallas de lo social (`/amigos`, `/juego`) en navegador: están apagadas en `main`; solo se comprobó que compilan y que `money` ahora usa el formato común.
  - E2E de Playwright de la CI (`npm run test:e2e`): no se corrió completo en la sesión.
- **Decisiones:**
  - Lenis se mantiene en escritorio (D-2026-11-30-06): se cambió cuándo se carga, no la decisión.
  - No se agregaron los 43 índices de llaves foráneas que lista el asesor: casi todos son tablas de registro o borrados raros, y cada índice encarece las escrituras. Los de las consultas calientes ya existen.
  - No se tocó el sistema visual propio de lo social (`sx-*`): vive en `dev` y chocaría con esa rama. Se recomienda unificarlo allá.
  - No se agregaron funciones nuevas (repetir ronda, propina, dividir cuenta): quedan como recomendación porque AGENTS pide construir solo el MVP descrito.
- **Pendientes / siguiente paso:**
  - Manu: decidir si se aplica la **061** en `onza-dev` (aditiva; la guía pide aplicarla antes de fusionar a `main`) y si se abre la PR de esta rama.
  - Después de fusionar: PR `main → dev`, y en `dev` unificar `social-ui` con las primitivas.
  - Producto: decidir sobre «Repetir ronda» (informe §4).

### D-2026-12-07-03 · Correo verificado probado en vivo con el enlace real, recuperación, y bloqueos exactos de lo que falta

- **Fecha y hora:** 2026-12-07 08:20 a 09:30 (America/Costa_Rica)
- **Persona:** Manu (misma tarea que D-2026-12-07-01)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:**
  - [#31](https://github.com/msalas0810/onza/pull/31) fusionó `main` en `dev` como `f08d2c1` (merge commit, CI verde);
  - esta entrada va en `claude/stoic-carson-tlm3bc`, reiniciada desde `main` `8fce0b8`, por PR a `main`.
- **Qué cambió:**
  - `docs/operacion/publicar-main.md` explica el arreglo exacto del correo de Auth: SMTP propio y plantillas con `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=…`.
  - Sin cambios de código.
- **Verificado (en vivo contra `8fce0b8`, Playwright, sesiones separadas):**
  - **Cómo se armó el enlace:**
    - El correo no sale (ver No verificado), así que se usó el mismo enlace que llevaría.
    - Cuenta QA creada por SQL sin confirmar, con su token de confirmación como lo guarda Supabase (`sha224(correo+otp)` en `confirmation_token` y en `auth.one_time_tokens`).
    - La verificación la hace el propio Supabase (`verifyOtp`) desde `/auth/callback`.
  - **Alta:**
    1. Sin confirmar, entrar → 403 `EMAIL_NOT_CONFIRMED` y la pantalla «Revisá tu correo», con el destino de la mesa 7 de Picnic.
    2. El enlace abierto en otro navegador (como otro dispositivo) confirma y abre `/onboarding?next=/v/picnic?spot=…07`.
    3. Los tres pasos llevan de vuelta a la mesa 7.
    4. En la base, `email_confirmed_at` quedó lleno y el token de confirmación consumido (0 restantes).
    5. El mismo enlace otra vez → `/acceso?error=enlace&next=…`, con el aviso «El enlace venció o ya se usó» y el destino intacto.
    6. Entrar con el @usuario nuevo → 200.
  - **Recuperación:**
    1. El enlace (formato real de `simple-forms.tsx`: `/auth/callback?next=/restablecer?next=…`) abre `/restablecer` con el destino.
    2. La contraseña nueva se guarda y vuelve a la mesa 7.
    3. En otro navegador, la contraseña vieja → 401 y la nueva → 200.
  - **Antes, en esta tarea:** el humo completo (D-2026-12-07-02) se repitió contra `8fce0b8`, todo en verde.
  - **Evidencia de otros puntos de la tarea:**
    - **Recuperación de `74d8fca`:** sus tres archivos (`context.md`, `docs/negocio/panel-del-dueno.md`, `DIARIO.md`) están en `main`.
    - **Lo social en `dev`:**
      - `dev` tiene la 058 y `main` no;
      - `src/lib/social-flag.ts` lo apaga salvo `ONZA_SOCIAL=true`;
      - el `dev` fusionado corrió con `npm run demo:local -- --social --prod`: entrar con @usuario, `/amigos`, `/juego` y `/v/picnic` respondieron 200 sin alertas.
  - Credenciales y capturas QA: fuera del repo.
- **No verificado:**
  - **Que el correo llegue a una bandeja.**
    - En la historia de `onza-dev` nunca se envió una confirmación (`confirmation_sent_at` vacío en todas las cuentas).
    - Correos de prueba → 400 `email_address_invalid`; después, 429 `over_email_send_rate_limit`.
    - Supabase sin SMTP propio solo entrega al equipo. No se usó ningún correo personal.
    - Arreglo: PEN-015.
  - **El enlace por defecto de Supabase (`{{ .ConfirmationURL }}`, PKCE)** solo sirve en el mismo navegador. Por eso la plantilla debe usar `token_hash`. La API de administración responde 401 con la credencial de la sesión: la plantilla la cambia una persona.
  - **Tarjeta o Apple Pay alojados o tokenizados:**
    - no hay proveedor ni sandbox configurado;
    - `BacPaymentProvider` responde `PROVIDER_NOT_CONFIGURED` a propósito;
    - lo que falta está en `docs/pagos-bac.md`: acuerdo con el adquirente que cubra alcohol y plataforma, manual y sandbox, checkout alojado o tokenización (SAQ A), Merchant ID de Apple con dominio propio (PEN-006).
  - **Ramas:** el proxy de la sesión solo deja empujar la rama de la sesión. Respondió 403 a las etiquetas, a la API `git/refs` y a `--delete`. Comandos listos en `docs/operacion/ramas.md` (PEN-060).
- **Pendientes / siguiente paso:** acciones de Manu en PEN-015, PEN-059, PEN-060, PEN-046 y PEN-026; después, R1 del panel del dueño.

### D-2026-12-07-02 · `main` publicada y probada en vivo: cuenta, @usuario, invitado, barra, retiro con QR, dueño y aislamiento

- **Fecha y hora:** 2026-12-06 23:10 a 2026-12-07 00:30 (America/Costa_Rica)
- **Persona:** Manu (misma tarea que D-2026-12-07-01)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** PR #29 fusionada en `main` como `ad54756` (squash, CI verde: `checks`, `supabase-integration`, `workers-build`, `security`). Después, `claude/stoic-carson-tlm3bc` reiniciada desde `main` con el commit de esta entrada (PR corta a `main`)
- **Qué cambió:**
  - **`main` publicada** en https://onza-branch-preview.onza.workers.dev con `npm run cf:deploy:demo:session`. `GET /api/health` → `{"status":"configured","payments":"mock_only","commit":"ad54756a589dfed7437de98c6bd049cdb3a0fdf2"}`.
  - **`deploy-demo.yml` no puede publicar desde `main`:** GitHub rechazó el job con «Branch "main" is not allowed to deploy to branch-preview due to environment protection rules». Se documentó en `docs/operacion/publicar-main.md` y en PEN-059.
  - **`deploy-demo-session.mjs`** ya no necesita variables extra en una sesión. Buscaba la cuenta con un `fetch` que ignoraba el proxy (`ENOTFOUND`), y wrangler no arrancaba sin token. Ahora la búsqueda corre en un proceso hijo con `NODE_USE_ENV_PROXY=1`, con un token de relleno que el proxy reemplaza.
  - **Ramas:** inventario de 37 remotas (25 fusionadas en `dev` o `main`, 12 sin fusionar y ninguna con PR abierta). Las sesiones no pueden etiquetar ni borrar: 403 en `git push` de etiquetas, en la API `git/refs` y en `git push --delete`. La guía con comandos listos (archivar con `archive/*` y después borrar) quedó en `docs/operacion/ramas.md` (PEN-060).
- **Archivos clave:** `scripts/deploy/deploy-demo-session.mjs`, `docs/operacion/publicar-main.md`, `docs/operacion/ramas.md`.
- **Verificado (en vivo, contra `ad54756`):** humo con Playwright, Chromium y sesiones separadas. El script y las capturas quedan fuera del repo; las credenciales QA, fuera de Git. Corrida final: **todas las comprobaciones en verde**.
  - **Acceso:** «Crear cuenta» y «Entrar» visibles; Apple «Próximamente»; invitado secundario; el botón de Google se dibuja (iframe de GIS) sin «origin is not allowed».
  - **Cuenta sin perfil** (`qa.acceso.cliente`, creada por SQL con correo confirmado):
    - entrar con correo → `/onboarding?next=%2Fv%2Fpicnic`;
    - disponibilidad del @usuario en vivo;
    - abandonar y volver retoma en «Paso 3 de 3»;
    - al terminar vuelve a `/v/picnic`.
  - **Otro navegador:**
    - contraseña errónea y usuario inexistente dan el mismo 401 `INVALID_CREDENTIALS` y el mismo texto;
    - entrar con `@usuario` → 200 y `/cuenta` lo muestra.
  - **Invitado en Picnic:**
    - checkout con el aviso de demostración, pedido «Recibido»;
    - la barra (`qa.barra.picnic`) lo ve en la cola y pulsa «Aceptar»; el invitado ve «Preparando» sin recargar;
    - el dueño (`qa.dueno.picnic`) ve el pedido en la operación del local;
    - la barra pulsa «Marcar listo»; el invitado ve «Listo para retirar» con QR;
    - el QR decodificado (token de 43 caracteres, sin datos personales) lo valida la barra;
    - cobro simulado `captured`, entrega `delivered`; el mismo QR otra vez → `ALREADY_DELIVERED`;
    - el invitado ve «Entregado»; `/admin/<picnic>` carga sin alertas.
  - **Aislamiento:**
    - otro invitado no recibe el pedido (`/api/orders` → `[]`) ni lo ve en pantalla;
    - la barra de Picnic no ve la cola de Patio Central;
    - validar un retiro de otro local → 409.
  - **Invitado que pasa a cuenta:** entra con `@usuario` en el mismo navegador y el pedido entregado pasa a la cuenta (`/api/orders` → 1).
  - **Correo de confirmación real:** no se pudo.
    - `@onza.test` y `@example.com` → 400 `email_address_invalid`. La pantalla dice «Ese correo no es válido».
    - Después → 429 `over_email_send_rate_limit`. La pantalla dice «se alcanzó el límite de envío de correos».
    - En `onza-dev`, `confirmation_sent_at` nunca se llenó (0 cuentas); la recuperación sí envió 2.
    - Hace falta SMTP propio (PEN-015). No se usó ningún correo personal.
- **No verificado:**
  - Google con una cuenta real (PEN-046).
  - Correo de confirmación de punta a punta: en la base alojada falta SMTP (PEN-015); en la sesión no hay Mailpit (PEN-058).
  - Apple (sin proveedor).
  - Cámara real leyendo el QR: se decodificó la imagen; la cámara necesita un teléfono (PEN-002).
- **Pendientes / siguiente paso:**
  - Sincronizar `dev` con `main` por PR (merge commit; el ensayo local fusionó sin conflictos).
  - Manu:
    - permitir `main` en el environment `branch-preview` (PEN-059);
    - correr `docs/operacion/ramas.md` (PEN-060);
    - SMTP (PEN-015);
    - retirar los Workers viejos (PEN-026).

### D-2026-12-07-01 · Un repo con dos ramas, `main` publicada en una URL estable, acceso con @usuario y alta en tres pasos

- **Fecha y hora:** 2026-12-06 ~20:30 a 2026-12-07 (America/Costa_Rica)
- **Persona:** Manu (pidió consolidar el repo, publicar `main` en Cloudflare y arreglar acceso, alta, onboarding e invitado; aprobó el plan)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/stoic-carson-tlm3bc` · `d6afb29`, `dda3156`, `15d4399`, `6d93fac`, `4fa2b6a` y el commit de esta entrada (PR a `main`, squash)
- **Qué cambió:**
  - **Despliegue, un solo camino:** merge a `main` → Worker `onza-branch-preview` (entorno `demo` de wrangler) → https://onza-branch-preview.onza.workers.dev. `deploy-demo.yml` publica solo desde `main`; `npm run cf:deploy:demo:session` hace lo mismo desde una sesión (estáticos por KV, `wrangler.session.jsonc`). Se borraron `deploy-clientes-dev.yml`, los entornos `preview`, `clientes-dev`, `sandbox` y los portales, `scripts/verify/{portales,google-origins}.mjs`. Lo social queda apagado en la demo (vive en `dev`).
  - **Acceso** (`/acceso`): Google, Apple «Próximamente», **Crear cuenta** (principal) y **Entrar** (secundaria) en formularios separados; «Continuar como invitado» abajo y secundario. Entrar acepta correo **o @usuario**, resuelto en el servidor (`POST /api/auth/password`) con el mismo error para usuario inexistente y contraseña errónea, y límites por identificador e IP. Entrar nunca crea cuentas.
  - **Alta:** correo + contraseña → correo de confirmación → `/onboarding` en tres pasos (nombre y apellido; @usuario con disponibilidad en vivo; fecha de nacimiento, 18+ y condiciones). El borrador se guarda en la cuenta y se retoma en otro dispositivo; el destino (local/mesa) se conserva a través del correo, de Google y de la recuperación. Teléfono opcional. `/auth/callback` acepta `token_hash` (enlace abierto en otro dispositivo).
  - **Pagos:** checkout y pedido dicen «Demostración: Onza no cobra nada». `docs/pagos-bac.md` lista qué falta para cobrar de verdad.
  - **Docs:** `docs/desarrollo-local.md` (nuevo), `docs/operacion/publicar-main.md` reescrito, README/CONTRIBUTING/AGENTS con dos ramas permanentes; enlaces rotos de la limpieza `d474420` corregidos. Investigación con fuentes en `docs/investigacion/acceso-y-checkout.md`.
  - **Base `onza-dev`:** aplicadas por MCP **057**, **059** y **060** (aditivas; antes del merge, como manda la guía).
- **Archivos clave:** `supabase/migrations/202612060060_account_login.sql`, `src/app/api/auth/password/route.ts`, `src/lib/auth/password-login.ts`, `src/features/account/components/{auth-form,onboarding-form}.tsx`, `src/features/account/onboarding-draft.ts`, `src/lib/access-policy.ts`, `src/app/auth/callback/route.ts`, `wrangler.jsonc`, `wrangler.session.jsonc`, `.github/workflows/deploy-demo.yml`, `scripts/deploy/{assert-demo,deploy-demo-session}.mjs`, `scripts/local-shim/index.mjs`.
- **Verificado:**
  - `npm run typecheck`, `npm run lint` (0 errores, 2 avisos previos) y `npm run build` en verde; vitest **751/751** (incluye `tests/db/account-login.test.ts`, `tests/auth/password-login.test.ts`, `tests/lib/access-policy.test.ts`, `tests/scripts/demo-deploy.test.ts`, `tests/scripts/migration-lists.test.ts`, `tests/lib/audit-log-card-data.test.ts`); `scan-secrets` limpio.
  - `npm run test:shift:local` contra `demo:local -- --scenarios --prod`: **1 passed** (alta en tres pasos con abandono y retoma en «Paso 3 de 3», entrar con @usuario en otro navegador, dos locales, barra, retiro, dueño, conciliación, aislamiento).
  - Capturas antes/después a 320×568, 390×844 y 1440×900 (acceso, entrar, error, cargando, crear, cada paso del alta, checkout): sin desbordes. Fuera del repo.
  - Panel del dueño de Picnic, nueve pestañas en 390 y 1440: cargan sin alertas ni desbordes.
  - `onza-dev`: `pg_proc` confirma `bar_availability`, `order_cancel_note`, `username_available`, `login_email_for_username` y `password_login_guard`.
  - El demo local mostró dos fallos reales que se corrigieron: el simulador no cargaba la 060 (entrar con @usuario respondía «No pudimos conectar») y no guardaba `user_metadata` (el alta no se retomaba).
- **No verificado:**
  - **Correo con Mailpit e invitado en local:** Supabase local no arranca en el contenedor de la sesión (Docker Hub 429, ECR «Data limit exceeded», proxy bloquea los blobs de ghcr). El simulador no tiene sesiones anónimas. El invitado se prueba en la demo alojada (ver la entrada siguiente).
  - Google con una cuenta real (PEN-046), Apple (sin proveedor), teléfono físico.
- **Decisiones:** se conservó el nombre del Worker `onza-branch-preview` porque guarda los secretos; producción sigue bloqueada (AGENTS.md prohíbe lanzar con demo). Workers viejos sin tocar: decisión del dueño de la cuenta. El teléfono dejó de ser obligatorio en el alta (lo pidió la tarea: nombre, apellido, @usuario, fecha y condiciones).
- **Pendientes / siguiente paso:** publicar `main`, comprobar `/api/health`, humo alojado y `main → dev`; se registran en la entrada siguiente.

### D-2026-12-06-01 · `context.md` portable y plan del panel del dueño (solo documentos)

- **Fecha y hora:** 2026-12-06, ~15:50 a ~17:20 (America/Costa_Rica)
- **Persona:** Manu (pidió reconstruir el contexto en un `context.md` y un plan de UI/UX y analítica del panel del dueño; aprobó el plan)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/stoic-carson-tlm3bc` (desde `main` `d794bb8`) · el commit de esta entrada
- **Qué cambió:** solo documentación. `context.md` (raíz): producto, roles, flujos, identidad, arquitectura, ramas y despliegue, panel actual, trampas de analítica, evidencia por nivel, bloqueos, decisiones, pedidos del fundador vs lo entregado, fuentes faltantes. `docs/negocio/panel-del-dueno.md`: cinco problemas del panel, diseño por momentos (servicio, cierre, planear), recorrido de las 23:45 y del cierre, diccionario de métricas trazado al esquema, wireframes descritos, secuencia R1/R1.5/R2/R3, criterios de aceptación, preguntas y nota de descubrimiento sobre Kiopos. Ningún cambio de código, migración ni despliegue.
- **Archivos clave:** `context.md`, `docs/negocio/panel-del-dueno.md`, `DIARIO.md`.
- **Verificado:** recorrido del panel en el demo local (`demo-local.mjs --prod --scenarios`, copia aislada fuera del repo) como administradora de Picnic, en teléfono y computadora: noche tranquila, noche cargada (12 pedidos ficticios, Mojito agotado) y cierre (1 devolución, 2 cancelados, 1 vencido): «Cuadra», cobrado ₡86 000, devuelto ₡10 000, neto ₡76 000, todo simulado. CSV descargado y revisado. Lectura de las migraciones 001–059 y del código del panel. Hallazgos con evidencia: «Ventas netas» (por hora del cobro) y el neto del cierre (por noche del pedido) pueden diferir para la misma noche; «Pendiente de cobro» muestra el saldo actual aunque se mire una noche pasada; `/panel` «Hoy» usa fecha calendario; las incidencias del cierre no enlazan al pedido.
- **No verificado:** vista previa alojada (faltan `QA_*`), teléfono físico, `/panel/*` con cuenta de empresa, Supabase real. Las capturas y wireframes quedaron fuera del repo (scratchpad efímero).
- **Decisiones:** primera entrega recomendada R1 sin migraciones; corte de noche 06:00 se mantiene (coincide con Toast y Square); «Cobrado» se rotula como marcado por la barra, nunca como dinero recibido. No se encontró el `context.md` «adjunto» ni ninguna mención de Kiopos en el repo (la web solo muestra HIOPOS, sin confirmar).
- **Pendientes / siguiente paso:** confirmación de Manu para R1; respuestas de §B10; corregir en otra tarea las referencias rotas de AGENTS.md, del protocolo de este diario y del README (ver `context.md` §13).

### D-2026-12-03-06 · Dos retrocesos de diseño propios, vistos al comparar antes y después en tres tamaños

- **Fecha:** 2026-12-03, ~12:30 a ~12:46 (America/Costa_Rica). **Persona:** Manu. **IA:** Claude Code · claude-sonnet-5-5. **Rama:** `fix/cabecera-tablet-cuenta`.
- **Hallado:** con «Agotados», en tablet «Validar retiro» quedaba solo en una segunda fila; y el arreglo para 320 px bajaba «Editar perfil» también a 375–390 px.
- **Cambio:** entre 768 y 1151 px el título de la barra toma su fila (mismo orden de teclado); en «Cuenta» la columna del nombre reserva 6rem.
- **Verificado:** medidas en 320–414 px y 768–1180 px; `npm run check` 733/733; 48 capturas nuevas sin desbordes ni errores. Pares antes (`a28fc2e`) y después, 16 pantallas × 3 tamaños, en `onza-capturas-2026-12-03/matriz-tres-tamanos/` (fuera del repo).
- **No verificado:** cabecera con «Aceptación automática» encendida en tablet; teléfono y tablet físicos. La comprobación con cuentas en la vista previa sigue sin hacerse: no hay `.env.local` ni variables `QA_*` en esta copia.

### D-2026-12-03-05 · `main` en la vista previa, mapa social en Supabase real y demo sobre puertos ocupados

- **Fecha:** 2026-12-03, ~11:30 a ~11:51 (America/Costa_Rica). **Persona:** Manu. **IA:** Claude Code · claude-sonnet-5-5. **Ramas/PR:** #26 (`dev`) y el de este texto (`main`).
- **`main` contra `onza-dev`:** se publicaron en la vista previa los archivos de `main` `1540f79` (commit temporal `7bb74f8`, sin forzar) y `scripts/verify/preview.mjs` pasó: invitado pide y cancela, Mega Admin 404, sin violaciones de CSP. Ese entorno tiene `ONZA_SOCIAL=true`; las fases con cuenta se omitieron por falta de `QA_*`. Después se volvió a `dev` (`8cdcb83`).
- **Mapa social en Supabase real desechable (CI de #26, run 47164295565):** nueva `social-live.spec.ts`, 2/2: amistad, ubicación solo al tocar y fuera de toda petición, visibilidad apagada por defecto, «Nadie» (058), sin lectura directa de `venue_checkins`, y sin permiso de ubicación.
- **Pantallas de `main` `1540f79`:** 16 pantallas × teléfono, tablet y computadora (48 capturas, nombre de local largo): sin desbordes ni errores de consola. Ensayo del guion de cinco minutos completo.
- **Arreglo:** `demo:local --lan` arrancaba encima de un demo viejo en `127.0.0.1` (Windows lo permite) y `localhost` mostraba el viejo; ahora se detiene y sugiere otros puertos en PowerShell.
- **No verificado:** sesiones de cliente y barra en entornos alojados, teléfono físico, cámara, sonido, vibración, push y lector de pantalla.

### D-2026-12-03-04 · El ticket podía quedarse viejo si el canal en vivo tardaba en escuchar la base

- **Fecha:** 2026-12-03, ~10:35 a ~10:49 (America/Costa_Rica). **Persona:** Manu. **IA:** Claude Code · claude-sonnet-5-5.
- **Síntoma:** en CI de `main` `5727fa4` (solo documentación) volvió a fallar `full-demo`: el cliente no vio «Preparando» en 25 s (PEN-054).
- **Cambio:** `use-live-orders` consulta una vez más cuando Realtime avisa «Subscribed to PostgreSQL»; antes solo al confirmarse el canal.
- **Verificado:** en el simulador, demorando 8 s la escucha de la base, sin el cambio el ticket sigue viejo a los 25 s y con el cambio se actualiza. En `onza-dev` ese aviso llega 7–22 ms después de confirmar el canal (3 mediciones, un pedido de invitado cancelado).
- **No demostrado:** que esa haya sido la causa del fallo de CI. Si PEN-054 reaparece, instrumentar el canal en la prueba.


### D-2026-12-03-03 · Motivo del rechazo, foco al cerrar hojas y entrega preparada de `main`

- **Fecha:** 2026-12-03, ~07:50 a ~10:14 (America/Costa_Rica). **Persona:** Manu. **IA:** Claude Code · claude-sonnet-5-5.
- **Ramas:** `main` = `2b8b17f` antes de esta entrada (PR #22, #23). `dev` = `f35ce1f` (`main` adentro).
- **Cambios:** el cliente ve el motivo con el que la barra cancela (migración **059**, solo lectura); sin ella, barra y administración ya no lo prometen. «Cuenta» a 320 px ya no parte el nombre ni desborda. Al cerrar una hoja el foco vuelve a quien la abrió. `docs/operacion/publicar-main.md` con los bloqueos exactos; README corregido sobre Vercel.
- **Corrección de D-2026-12-03-02:** sin la 057 el «Agotados» del empleado **no falla: no se ofrece** (administración sí lo ve). Comprobado en el simulador sin 057 ni 059: pedir, rechazar, aceptar, retirar y administrar, sin errores.
- **Verificado:** `npm run check` 733/733 en la rama de la 059 y 738/738 en `dev` `f35ce1f`; `social.spec` 9/9; CI completa de #22 y #23. Noche cargada en CI (run 47142953332): 17 comportamientos, 0 discrepancias, pedido visible en una barra abierta en 898 ms (448 ms en la corrida anterior). Estados de borde en el simulador: agotado y cambio de precio con el carrito armado, sin red, local en pausa, rechazo, 320 px. Solo teclado: agregar, pedir, rechazar y aceptar; movimiento reducido sin animaciones en curso; controles de 21 pantallas con nombre accesible (el checkout vacío no tiene `h1`).
- **Capturas antes/después** (29 estados, `a28fc2e` contra el actual): en la máquina de Manu, `Documents/million/onza-capturas-2026-12-03/` (fuera del repo).
- **No verificado:** teléfono físico, lector de pantalla, Supabase alojado con cuentas de cliente y barra.


### D-2026-12-03-02 · Cierre: demo verificada, `main` y `dev` al día

- **Fecha:** 2026-12-03, ~06:10 a ~07:11 (America/Costa_Rica). **Persona:** Manu. **IA:** Claude Code · claude-sonnet-5-5.
- **Ramas:** `main` = `bbda582` antes de esta entrada (PR #17, #18, #19). `dev` = `1c9cc36` (PR #20 y `main` adentro).
- **Cambios:** `/interno` ya no abre la barra de otro local y el selector no tapa «Salir» (#17, con `docs/demo-cinco-minutos.md`); la pestaña «Preparando» avisa pedidos atrasados en teléfono y tablet (#19); el acceso llama «el mapa» a `/actividad` en `dev` (#20).
- **Verificado:** `npm run check` en `main` `bbda582` (731/731) y en `dev` `1c9cc36` (736/736), lint con 2 avisos previos. `social.spec` 9/9 sobre `dev` en el simulador. Preview publicada = `1c9cc36` y `scripts/verify/preview.mjs` en orden (salud, puertas, invitado pide y cancela; deja pedidos de invitado cancelados en `onza-dev`). Cola con 12 pedidos y vistas del dueño en teléfono, tablet y computadora sin desborde; en la prueba del dueño, cobrado ₡12 500 + pendiente ₡27 500 = total de los 8 pedidos.
- **Resuelto de D-2026-12-03-01:** los 6,2 s no se reprodujeron: 58–101 ms en 12 pedidos (build de producción, simulador) y 448 ms en Supabase local real de CI (1 muestra, run 47103668191). Aparecieron con el simulador y `next dev`; la causa no se determinó.
- **Probado solo en sandbox:** pagos (aprobado, rechazo, reintento, devolución), Realtime y conciliación (Supabase local de CI y simulador). **No está listo para cobrar:** no hay procesador.
- **No verificado:** teléfono físico, cámara, sonido, vibración; en la Preview, el recorrido con cuenta de cliente y barra (faltan `QA_*`); el mapa y la visibilidad contra Supabase alojado (falta 058).
- **Desplegado:** `onza-demo.vercel.app` sigue con código viejo (`/juego` 404, `/design-system` 200 expuesto, `/interno` 404). `onza-clientes-dev` responde `configuration_required`; `onza-negocios-dev`, `onza-admin-dev` y `onza-sandbox`, configurados. Nada de esta sesión se publicó en producción.


### D-2026-12-03-01 · Demo para dueños de bar, rama `dev` y mapa social (sesión cortada por límite de uso)

- **Fecha:** 2026-12-03, ~01:55 a ~03:45 (America/Costa_Rica). **Persona:** Manu. **IA:** Claude Code · claude-sonnet-5-5.
- **Punto de partida:** `main` = `a28fc2e`; `dev` no existía y se creó desde ahí. Línea base: typecheck, lint y build bien; 707/711 pruebas (4 fallos solo en Windows por CRLF).
- **En `main`:** PR #12 (`a1d9a5f`, demo local en Windows y teléfono), #13 (`1c4c857`), #14 (`e4aab75`: agotados con **057**, cierre de caja, simulación de noche cargada), #15 (`dae7537`: `ONZA_SOCIAL`, nombres largos, ubicación de Explorar). Nada de esto despliega producción.
- **En `dev` (`8001983`):** `main` más PR #16: mapa de Costa Rica, «Estoy acá» con visibilidad apagada por defecto y migración **058** («Nadie» oculta también ante amistades).
- **Abierto:** PR #17 (`fix/demo-barra-local`: `/interno` abría la barra de otro local, selector tapaba «Salir», `docs/demo-cinco-minutos.md`). Rama `test/latencia-barra` (esta entrada y la medición), sin PR.
- **Verificado:** CI completa de `main` `dae7537` y de los PR #12–#16. Noche cargada contra Supabase local real en CI (run 47069500080): 17 comportamientos, 0 discrepancias; local A cobrado ₡20 000, devuelto ₡5 000, neto ₡15 000; local B ₡7 000; pagos simulados. En la rama del mapa, `npm run check` local: 736/736. Guion de cinco minutos ensayado en `--lan` con teléfono emulado.
- **Hallazgo sin resolver:** en el simulador local un pedido tardó **6,2 s** en verse en una barra ya abierta (el servidor responde en menos de 0,25 s). Causa no investigada (`src/features/orders/use-live-orders.ts`); no medido así contra Supabase real. La cifra anterior de CI (~4 s) era una cota superior, no latencia.
- **No verificado:** teléfono físico, cámara, cobros reales; el despliegue de la Preview de `dev` `8001983` (Actions run 47077220602, en curso al cerrar).
- **Bloqueos:** `onza-demo.vercel.app` sigue con código viejo (Vercel apagado); falta aplicar **057** y **058** en `onza-dev` (sin 057 falla el «Agotados» del empleado; sin 058 un check-in ya compartido sigue visible con «Nadie»); `onza-clientes-dev` responde `configuration_required` (confirmar cuenta de Cloudflare y `CLOUDFLARE_ACCOUNT_ID`).


### D-2026-12-02-01 · Amigos y Juego reemplazados por el diseño nuevo y funcional; «Mis drinks» y salidas (055)

- **Fecha y hora:** 2026-12-02 (America/Costa_Rica)
- **Persona:** msalas0810 (pidió quitar la demo «ONZA Social» y que Amigos y Juego **sean** ese diseño, funcionando con datos reales; autorizó dos etapas y aplicar las migraciones nuevas en `onza-dev`)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/social-funcional` (desde `main` `48919b7`) · `39a33a6`, `80b9cef`, `66e7fca`, `5ddf9cc`, `90ea5de`, `1903867` y el cierre del diario → PR a `main`.
- **Qué cambió:** se borra la maqueta `/preview/social` (código, pruebas, doc, ruta del inventario, SVG y la sección de Cuenta: `/preview/social` vuelve a dar 404). **Etapa 1:** `/amigos`, `/juego`, `/avatar`, `/tienda`, `/ranking`, `/bares` y `/historias` usan el diseño nuevo (`src/features/social-ui/`) sobre el backend que ya existía: amistades, solicitudes e invitaciones, historias reales (subida, ver, borrar, reportar), mapa de bares con presencia y check-in, avatar base y piezas propias, tienda con probar/comprar/equipar (los exclusivos no se venden), rankings y saldos reales. **Etapa 2 (migración 055):** contador personal «Mis drinks» (lee renglones de bebidas de pedidos **entregados** y no devueltos de la propia persona + registros manuales; fecha pasada, editar, borrar, «no lo tomé yo», compartir el total del día solo con amistades y apagado por defecto; sin XP, monedas ni ranking) y **salidas** (crear con amistades, 1–4 locales, voy/tal vez/no voy, voto de local). Regalos: la UI crea la propuesta y queda «esperando pago»; **no** se marca nada como pagado.
- **Archivos clave:** `src/features/social-ui/*`, `src/app/{amigos,juego,avatar,tienda,ranking,bares,historias}/page.tsx`, `src/features/social/{types.ts,server/social-service.ts}`, `supabase/migrations/202612020055_drinks_outings.sql` + rollback, `tests/db/drinks-outings.test.ts`, `tests/e2e/social.spec.ts`.
- **Verificado:** `tsc` sin errores; `eslint` solo con los 2 avisos previos; `vitest` 163 pruebas (social, game, platform, lib, db) en verde; `tests/db/drinks-outings.test.ts` 9/9 (aislamiento entre personas, solo amistades, pedidos no entregados o devueltos no cuentan, entradas inválidas); Playwright `tests/e2e/social.spec.ts` 9/9 contra el demo local con migraciones reales (dos cuentas: amistad, historias, avatar persistente, tienda, mapa, ranking, Mis drinks, salidas, Explorar sin cambios y `/preview/social` 404); `npm run build` OK. **055 aplicada en `onza-dev`**: existen las 6 funciones privadas y las 11 públicas; `anon` no ejecuta ninguna, `authenticated` solo las públicas. `git diff origin/main...HEAD`: ningún archivo de pedidos, carrito, checkout, catálogo, pagos ni Explorar.
- **No verificado:** Safari de iPhone; flujo con Google real en el portal (PEN-046/PEN-035); el contador con pedidos reales entregados en `onza-dev` (probado en el demo local).
- **Decisiones:** el pago del regalo tiene que integrarse con el pedido (diseño de la 031) y eso tocaría Pedidos, que está fuera de alcance; por eso los regalos siguen apagados (`social_gifts_available=false`) y la UI lo dice en pantalla. El contador es «registro autodeclarado», nunca medición de consumo.
- **Pendientes / siguiente paso:** integrar el pago del regalo con el pedido (etapa autorizada aparte, toca Pedidos); PNG de los personajes del avatar; prueba en iPhone. La próxima migración es la **057**.
- **Corrección tras la CI de la PR:** `tests/db/audit-permissions.test.ts` falló porque las 7 tablas de la 055 no tenían RLS (no corrí la carpeta `tests/db` completa antes de abrir la PR). Como la 055 ya estaba en `onza-dev`, se agregó la **056** (`202612020056_drinks_outings_rls.sql`, solo `enable row level security`, con rollback) y se aplicó en `onza-dev`. Local: `drinks-outings` + `audit-permissions` 39/39.

### D-2026-12-01-14 · ONZA Social en `main`: solo Amigos, Juego y Cuenta; Pedidos y Explorar sin cambios

- **Fecha y hora:** 2026-12-02 (America/Costa_Rica)
- **Persona:** msalas0810 (pidió llevarlo a `main` con una condición: solo puede tocar Amigos, Juego y Cuentas; nada de Pedidos ni Explorar)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/social-a-main` (desde `main` `5783b0d`, merge de `claude/serene-bohr-guegup`) → PR a `main`.
- **Qué cambió:** se trae ONZA Social a `main` **sin** el botón «Social» de Explorar (`src/app/page.tsx` queda idéntico a `main`). Las entradas pasan a Amigos (`/amigos`), Juego (`/juego`) y Cuenta (`/cuenta`). La salida «‹ ONZA» de la maqueta vuelve a `/amigos` en vez de a Explorar. Fuera de `src/features/preview-social`, `src/app/preview/social` y sus pruebas, solo cambian: `/amigos`, `/juego`, `/cuenta` (un enlace o sección cada una), una línea del inventario de rutas (la ruta nueva debe estar clasificada o responde 404) y un SVG nuevo en `public/demo-products/` (no reemplaza ninguno). Ningún archivo de pedidos, carrito, checkout, catálogo, Explorar, pagos ni base de datos cambia. Las entradas de ONZA Social se renumeraron a -10…-13 porque `main` ya usaba -09.
- **Verificado:** ver el cierre del chat (pruebas y CI de la PR).
- **No verificado:** Safari de iPhone.
- **Decisiones:** dentro de la maqueta, los tres locales de demostración que existen en el catálogo conservan el enlace «Pedir en ONZA» a `/v/<slug>`: es un enlace hacia Pedidos, no un cambio en Pedidos.

### D-2026-12-01-13 · ONZA Social integrado en la app de pedidos como extra y desplegado en el portal de clientes

- **Fecha y hora:** 2026-12-01, noche (America/Costa_Rica)
- **Persona:** msalas0810 (pidió integrar lo social a ONZA como extra de los pedidos y desplegarlo; eligió entrada en la app con datos simulados y el portal de clientes en pruebas)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` → avance directo a `claude/fervent-dijkstra-kp6nod` (la rama que publica `onza-clientes-dev`); hashes en el historial.
- **Qué cambió:** acceso a ONZA Social desde Explorar (botón «Social») y desde Cuenta (sección «ONZA Social (extra)»); la barra superior de la maqueta trae «‹ ONZA» para volver a explorar y pedir; los tres locales de demostración que existen en el catálogo real (`sala-norte`, `patio-central`, `club-cero`) muestran «Pedir en ONZA» hacia `/v/<slug>`. La barra de navegación de pedidos no cambia (sigue en cinco pestañas). Sigue siendo de ejemplo: no toca la base, los pedidos ni los puntos reales; el contador y las amistades de la maqueta no se alimentan todavía de pedidos reales.
- **Archivos clave:** `src/app/page.tsx`, `src/app/cuenta/page.tsx`, `src/features/preview-social/social-app.tsx`, `data.ts` (`realSlug`), `screen-bar.tsx`, `tests/e2e/social-preview.spec.ts`.
- **Verificado:** `tsc` y `eslint` sin avisos; Playwright 32/32 en `social-preview.spec.ts` (incluye entrar desde Explorar, volver a pedidos y el enlace a `/v/patio-central`).
- **Despliegue (hallazgo):** al subir a `claude/fervent-dijkstra-kp6nod` el workflow «Deploy clientes-dev» terminó en verde, pero **publicó en otra cuenta de Cloudflare** (`onza-clientes-dev.eto-solis-chaves.workers.dev`): los secrets del environment `clientes-dev` de GitHub no son los de la cuenta de los portales (`…onza.workers.dev`), cuyo Worker seguía en la versión del 30-nov (comprobado con la API de Cloudflare). El workflow anterior de esa rama ya había fallado. Para publicar el portal real se usó el camino de sesión de `docs/portales.md`: `cf:build` con la configuración pública de `onza-dev`, estáticos al KV `4823b09d…` y `wrangler deploy -c wrangler.portales.jsonc --env clientes-dev` (versión `01d7b96c-9b74-4c65-8bda-4291cd55e131`). Antes se comprobó que variables, KV y servicio del Worker vivo coinciden con el repo y los secretos persisten (APP_ORIGIN, GOOGLE_CLIENT_ID, PICKUP_TOKEN_*, SUPABASE_SERVICE_ROLE_KEY). Los demás Workers (`negocios-dev`, `admin-dev`, `sandbox`, `demo`, `branch-preview`) no se tocaron.
- **Verificado (en vivo, `https://onza-clientes-dev.onza.workers.dev`):** `/preview/social` 200; `/v/patio-central` sigue pidiendo acceso; navegador real: entrar como invitado → botón «Social» en Explorar → «Hola, Valeria» → Mis drinks (3 por ONZA + 2 manuales) → «‹ ONZA» vuelve a Explorar con su encabezado. Únicos 404: prefetch a `/equipo/acceso` (acceso del personal, que este portal no sirve; ya ocurría).
- **No verificado:** Safari de iPhone; conectar lo social a datos reales (decisión pendiente: requiere migraciones, RLS y revisión legal del contador de alcohol).
- **Pendientes / siguiente paso:** (dueño) corregir los secrets del environment `clientes-dev` de GitHub para que Actions publique en la cuenta `onza` (hoy publica en `eto-solis-chaves`), o retirar ese workflow; decidir si el contador y los amigos pasan a datos reales (etapa aparte, regla R4); cargar los PNG del avatar.

### D-2026-12-02-02 · Corrección de SUPABASE_NOT_CONFIGURED y commit null en ONZA Clientes dev (ID corregido; antes D-2026-12-02-01, repetido)

- **Fecha y hora:** 2026-12-02 (America/Costa_Rica)
- **Persona:** solicitud de Manu (corregir y desplegar onza-clientes-dev)
- **IA:** Claude Code · claude-haiku-5-5
- **Rama y commits:** `claude/fervent-dijkstra-kp6nod` · `6111f0e` (publicado, deploy run 46941517240 verde); copia en `claude/eager-hamilton-nj0lut` (cherry-pick del mismo commit)
- **Qué cambió:** el workflow `deploy-clientes-dev` ahora carga la configuración pública (`load-public-env.mjs`) antes de compilar; `cf-build` con `ONZA_BUILD_TARGET=deploy` exige URL de proyecto Supabase, clave publicable y `GITHUB_SHA` completo antes de compilar; `ONZA_BUILD_COMMIT` sobrevive al filtro del bundle (antes `commit` salía `null`).
- **Causas confirmadas:** (1) el build de `clientes-dev` no tenía `NEXT_PUBLIC_SUPABASE_*` (log del run 46770276022, paso `cf:build`); (2) `publicOnlyNextEnv` eliminaba `ONZA_BUILD_COMMIT`.
- **Archivos clave:** `.github/workflows/deploy-clientes-dev.yml`, `scripts/deploy/cf-build.mjs`, `scripts/lib/build-config.mjs` (nuevo), `scripts/lib/worker-env.mjs`, `tests/scripts/build-config.test.ts` (nuevo).
- **Verificado:** `vitest run` completo: 107 archivos, 754 pruebas, código 0. `tsc --noEmit` sin errores. `eslint` sin errores (2 warnings preexistentes en `cloudflare/portales-worker.js` y `scripts/deploy/upload-assets-kv.mjs`). `cf:build` en modo deploy: compila, bundle sin secretos, Worker comprimido 2901 KiB de 3072. Sin configuración el build se corta con mensaje (verificado). CI-style sin target sigue compilando. Supabase `onza-dev` (`ukdjuubekpanizcmppod`) acepta la clave publicable: `/auth/v1/settings` 200 y `/rest/v1/venues` devuelve locales. El run 46941517240 completó todos los pasos (`load-public-env`, `cf:build`, `deploy --env clientes-dev`) con "Uploaded onza-clientes-dev".
- **No verificado:** el Worker que publicó el pipeline responde en `onza-clientes-dev.eto-solis-chaves.workers.dev`, que no resuelve desde fuera (ENOTFOUND). La URL pedida, `https://onza-clientes-dev.onza.workers.dev`, sigue con `{"status":"configuration_required","payments":"mock_only","commit":null}` y Explorar sigue mostrando el error. El conector de Cloudflare disponible solo ve una cuenta, donde `onza-clientes-dev` se actualizó a las 18:34 UTC. No se pudo leer el secret `CLOUDFLARE_ACCOUNT_ID` del environment `clientes-dev` (API bloqueada por el proxy).
- **Decisiones:** no se tocó producción ni el resto de workers. El fix se aplicó sobre la rama que despliega `clientes-dev` (fast-forward, sin fuerza). No se tocó la CI (`ci.yml`) porque compila con valores de prueba.
- **Pendientes / siguiente paso:** (1) confirmar en Cloudflare a qué cuenta pertenece `onza.workers.dev` y si `CLOUDFLARE_ACCOUNT_ID` del environment `clientes-dev` apunta a esa cuenta; si no, corregir el secret (acción de Manu). (2) Repetir el deploy y comprobar `GET /api/health` con `status: configured` y `commit` igual a `6111f0e…`, y que Explorar cargue locales.

### D-2026-12-01-12 · ONZA Social integrado en la rama de la Preview y avatar sin dibujos (listo para PNG)

- **Fecha y hora:** 2026-12-01, noche (America/Costa_Rica)
- **Persona:** msalas0810 (pidió integrar en `claude/serene-bohr-guegup` para publicar, quitar los diseños puestos del avatar y dejar previsto el reemplazo por PNG)
- **IA:** Claude Code · claude-opus-5-5 (la sesión pasó antes por `claude-haiku-5-5`)
- **Rama y commits:** merge de `claude/peaceful-allen-onhf61` (hasta `3865ce8`) en `claude/serene-bohr-guegup` (sobre `955b352`); el hash del merge queda en el historial.
- **Qué cambió:** el avatar ya no trae dibujos: un renderizador por capas (una por pieza, orden fijo) muestra el PNG registrado o nada, sobre una silueta neutra tintada con piel y ropa. Editor y tienda muestran el PNG de cada pieza o «PNG pendiente». Las entradas de ONZA Social se renumeraron a -09 y -10 porque la otra sesión ya usaba -08 en esta rama (contenido sin cambios).
- **Verificado:** `tsc` y `eslint` sin avisos; `vitest` de `tests/preview-social` y `tests/platform`; Playwright 30/30 en `social-preview.spec.ts` antes del merge; tras el merge, ver la línea siguiente.
- **No verificado:** si la publicación corre depende de la variable `DEV_PREVIEW_DEPLOY_ENABLED` del repositorio (no visible desde la sesión).
- **Pendientes / siguiente paso:** cargar los PNG definitivos con `registerAvatarAssets(parseAvatarCsv(csv))` (formato en `docs/preview-social.md`).

### D-2026-12-01-11 · ONZA Social: contador personal «Mis drinks» (automático + manual) y compartir la noche

- **Fecha y hora:** 2026-12-01, noche (America/Costa_Rica)
- **Persona:** msalas0810 (corrigió que se había omitido el contador de drinks al leer «sin rankings por volumen» como «sin registro»)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/peaceful-allen-onhf61` · sin commit al escribir esta entrada
- **Qué cambió:** el contador personal de drinks, aparte de los rankings. Automático: cada pedido ONZA registra sus bebidas (la comida no cuenta); pago fallido no registra; devolución anula una sola vez y revierte cashback/monedas. Manual (+ Agregar drink): 7 tipos, cantidad libre, bar y fecha opcionales (incluye fechas pasadas), editar y eliminar, sin cashback/monedas/XP. Detección de duplicados y «No lo tomé yo». Pantalla «Mis drinks» (Mi noche e historial por fecha, desglose por origen y alcohol/sin alcohol), tarjeta en Inicio, publicación «Mi noche» en el feed que se recalcula, Drink Story con contador, tarjeta visual externa, contador por salida y opción de mostrar el contador a amigos. Todo lo anterior se conserva.
- **Archivos clave:** `src/features/preview-social/drinks.ts`, `screen-drinks.tsx`, `store.ts` (acciones `addDrink`, `editDrink`, `deleteDrink`, `excludeLog`, `cancelOrder`, `failOrder`, `shareNight`), `tests/preview-social/drinks.test.ts`, `tests/e2e/social-preview.spec.ts`, `docs/preview-social.md`, `public/demo-products/food.svg`.
- **Verificado:** `tsc` y `eslint` sin avisos; `vitest` 46/46 en `tests/preview-social`; Playwright 30/30 en `social-preview.spec.ts` (incluye: 5 drinks = 3 ONZA + 2 manuales, alta manual al instante sin tocar monedas, validaciones, fecha pasada y cantidad grande, editar/eliminar, duplicados, pedido con pago fallido y devolución, publicar y ver actualizado, Drink Story); sin errores de consola (se corrigió un `<div>` dentro de `<p>`).
- **No verificado:** `next build` tras este cambio; Safari de iPhone; lector de pantalla; la tarjeta externa solo copia texto o usa `navigator.share` (no genera imagen descargable). El mensaje del pedido se cortó en «Permitir seleccionar…»: se interpretó como elegir qué mostrar al compartir; si era otra cosa, hay que aclararlo.
- **Decisiones:** el registro nunca se presenta como consumo verificado; sin XP por registrar (así no se premia la cantidad); un máximo técnico de 9.999 por registro, no comercial; la privacidad es por persona (el contador solo se ve si la persona lo activa o lo publica). La vinculación con el avatar es visual (avatar y nivel en «Mi noche», historial y tarjetas) y no cambia la evolución.
- **Pendientes / siguiente paso:** revisión legal/ética del contador de alcohol (menores, mensajes de moderación); migración y RLS si se construye de verdad (registros por usuario, privacidad por amigo); imagen real para la tarjeta externa.

### D-2026-12-01-10 · ONZA Social: preview interactivo aislado en `/preview/social`

- **Fecha y hora:** 2026-12-01, tarde (America/Costa_Rica)
- **Persona:** msalas0810 (pidió el diseño y la construcción de la parte social y de amigos)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/peaceful-allen-onhf61` · sin commit al escribir esta entrada (el hash lo registra el commit que la contiene)
- **Qué cambió:** maqueta cliente-solo de la capa social: inicio con historias y feed, mapa de 25 bares ficticios con desbloqueo, página social por bar (comunidad, ranking, menú, eventos), presencia voluntaria con visibilidad/bloqueo/fin automático, flujo completo de «enviar un trago» (edad, disponibilidad, pago simulado, aceptar o rechazar, código de entrega), editor de avatar sobre dos bases con piezas intercambiables, evolución en cinco etapas, tienda, paquetes de monedas, tres saldos, rankings (amigos, bar, exploración), salidas con votación, notificaciones que abren su pantalla y cambio entre 12 usuarios ficticios. Estado en localStorage. No toca base, pagos, pedidos, acceso ni cashback reales.
- **Archivos clave:** `src/features/preview-social/*`, `src/app/preview/social/page.tsx`, `src/lib/platform/route-inventory.ts` (una línea, ruta pública), `tests/preview-social/store.test.ts`, `tests/e2e/social-preview.spec.ts`, `docs/preview-social.md`.
- **Verificado:** `tsc --noEmit` y `eslint` sin errores ni avisos en el módulo; `vitest` 29/29 en `tests/preview-social` y `route-inventory` en verde; Playwright (Chromium local, `next dev`) 21/21 en `social-preview.spec.ts` (navegación y estado por pestaña, mapa y desbloqueo, historias, notificaciones, regalo completo hasta la entrega, edad no verificada, rechazo, editor, tienda con persistencia, monedas, evolución, rankings, saldos, pedido simulado, salidas, presencia/bloqueo, sin desbordes a 360/390/768/1280 px y controles de 44 px); sin errores de consola en el recorrido. Dos bugs reales hallados y corregidos al probar: ids de movimientos duplicados (`l3…`) entre semilla y generados, y pantallas anteriores de la pila visibles para el árbol de accesibilidad.
- **No verificado:** Safari de iPhone real; lector de pantalla; temas claro (la maqueta es solo oscura por diseño); `next build` y despliegue en Cloudflare (no se corrió; la Preview automática solo publica desde `claude/serene-bohr-guegup`, por lo que **no hay URL pública** de esta rama); los gráficos definitivos del avatar (el CSV/PNG está cubierto por prueba unitaria, no con arte real).
- **Decisiones:** módulo aislado y sin dependencias nuevas (lucide, Radix Dialog y las ilustraciones del repo); reductor puro que revalida reglas de dinero, edad y presencia aunque la UI las compruebe; mapa propio con SVG y pines HTML (accesibles) en lugar de una librería; paleta oscura con violeta derivada de la identidad (el producto actual es claro), solo dentro de `.sp-root`. Nombres de bares y personas inventados; no se usó ninguna marca real.
- **Pendientes / siguiente paso:** revisar la maqueta con el dueño y decidir qué se construye de verdad; cada tabla social real (amistades, presencia, regalos, monedas) necesita migración, RLS y reglas R4; la ley de edad y el consentimiento de ubicación requieren revisión legal; cuando existan los PNG definitivos, cargarlos con `registerAvatarAssets`. Para publicar la vista previa hay que integrar esta rama en `claude/serene-bohr-guegup` (acción del dueño).

### D-2026-12-01-09 · Cierre de D-2026-12-01-08: PR #8 fusionada y Preview verificada

- **Fecha y hora:** 2026-12-01, tarde (America/Costa_Rica)
- **Persona:** msalas0810
- **IA:** Claude Code (sesión con cambios de modelo a mitad de sesión; los modelos usados no se registran aquí)
- **Rama y commits:** PR [#8](https://github.com/msalas0810/onza/pull/8) (rama `claude/determined-edison-qkcp2e`, commit `5cc1aba`) fusionada a `main` como `955b352` (squash). Publicada en `claude/serene-bohr-guegup` con avance rápido a `955b352`.
- **Qué cambió:** solo cierre documental. Se corrige lo que D-2026-12-01-08 dejaba como «no verificado».
- **Verificado:**
  - `vitest run` completo: 104 archivos / 702 pruebas en verde (antes figuraba como no verificado).
  - CI de `5cc1aba`: `checks`, `workers-build`, `security` y `supabase-integration` en éxito.
  - Workflow `Deploy dev preview` de `955b352` (run 46728923015): `verify` y `deploy` en éxito. `/api/health` de la Preview reportó `commit=955b352…` tras unos minutos de propagación.
  - `scripts/verify/preview.mjs` contra la Preview: todas las comprobaciones en verde, incluidas invitado, cliente con correo, barra (cola, aceptar, listo, validar retiro, pago simulado, entrega), 404 del Mega Admin sin sesión y CSP.
- **No verificado:**
  - La interfaz autenticada del operador en la Preview (Google + TOTP, solo el dueño).
  - Temas claro y oscuro de las pantallas nuevas.
  - Puntos tras el cobro: el verificador no tenía `EXPECT_POINTS` (el programa del local puede estar apagado).
- **Pendientes / siguiente paso:** PEN-051 y PEN-046 siguen siendo del dueño.

### D-2026-12-01-08 · Mega Admin: todo dentro del panel, «Empresas y locales», papelera única y deshacer visible

- **Fecha y hora:** 2026-12-01, tarde (America/Costa_Rica)
- **Persona:** msalas0810 (aprobó la maqueta con «Apruébalo y programa todo»)
- **IA:** Claude Code · claude-sonnet-5-5 (con tramos de `claude-haiku-5-5` en la misma sesión)
- **Rama y commits:** `claude/determined-edison-qkcp2e` (commit y PR indicados al cierre en el chat; sin hash escrito aquí porque el commit incluye este archivo)
- **Qué cambió:**
  - **Un solo panel:** el menú lateral y el encabezado están en todas las páginas del Mega Admin. Menú: Inicio (Panel) · Negocios (Empresas y locales) · Operación (Pedidos, Clientes) · Dinero (Finanzas) · Fidelización y juego (Economía y campañas, Catálogo de avatares, Moderación de historias) · Sistema (Usuarios y permisos, Historial y papelera, Auditoría, Seguridad). El logotipo vuelve siempre al Panel; migas clicables y botón «← Volver».
  - **`/onza`, `/onza/economia`, `/onza/catalogo`, `/onza/moderacion`** ahora solo redirigen a `/admin/negocios`, `/admin/economia`, `/admin/avatares`, `/admin/moderacion`. Se eliminó `platform-panel.tsx` y sus tres botones, los formularios sueltos de crear local / asignar personal / asignar empresa, y la asignación por UUID.
  - **Empresas y locales** (`/admin/negocios`): pestañas Locales / Empresas / Papelera; crear, duplicar, administrar y «Eliminar». `/admin/empresas`, `/admin/establecimientos` y `/admin/nuevo-establecimiento` redirigen allí.
  - **Eliminar = papelera:** archiva el local o cierra la empresa (con confirmación). Una barra persistente (no desaparece sola) ofrece Deshacer y Ver papelera. «Borrar para siempre» solo existe en la papelera y exige escribir el enlace; lo borrado queda en «Eliminados definitivamente» y se puede restaurar. Pedidos, pagos, comisiones y puntos nunca se borran ni se restauran (`VENUE_HAS_DATA` lo impide).
  - **Deshacer/Rehacer** del encabezado cubre también estas acciones (comandos inversos además de versiones). Acciones en lote con casillas; mismas acciones por fila (Administrar, Duplicar, Eliminar).
  - **Detalle del local** con pestañas Resumen, Personal, Menú, QR e Historial; personal por **invitación con correo** (enlace de un solo uso mostrado una vez).
  - **Migración 054** `platform_venue_duplicate` (+ rollback): copia configuración, categorías y productos no archivados; borrador cerrado; sin personal ni pedidos; auditoría `venue.duplicate`. Aplicada en `onza-dev` (registrada como `202612010054`, SQL idéntico al archivo). Comandos nuevos `venue_duplicate` y `venue_assign_org`.
  - **CSS:** en móvil la tabla ancha ya no ensancha la página (`.shell`/`.stack` con `minmax(0, 1fr)`, `.scroll` posicionado).
- **Verificado:**
  - `tsc` sin errores; `eslint` 0 errores (1 aviso previo en `upload-assets-kv.mjs`); `npm run build` correcto.
  - `vitest` de `tests/platform`, `tests/lib` y los dos archivos SQL nuevos: 15 archivos / 126 pruebas en verde (incluye `nav`, `negocios-actions`, `venue-duplicate` y la reversión de 054).
  - **Navegador real contra el entorno local** (`npm run demo:local`, operador con TOTP simulado): `node scripts/verify/mega-admin-negocios.mjs` → todas las comprobaciones en verde: redirecciones de `/onza*`, grupos del menú, logotipo al Panel, crear (aviso persistente + Deshacer), duplicar, eliminar con confirmación + Deshacer, lote de 2, papelera, restaurar, borrar para siempre con nombre escrito, restaurar eliminado, personal por correo, pestañas y Volver, empresa a papelera y Deshacer, 390 px sin desplazamiento horizontal, sin errores de JavaScript.
- **No verificado:**
  - La interfaz autenticada como operador en la Preview (Google + TOTP solo lo hace el dueño).
  - Resultado de la suite completa de `vitest` (ver el cierre en el chat y el CI del PR).
  - Contraste/lector de pantalla de las pantallas nuevas con herramienta automática.
- **Decisiones:** «Eliminar» nunca borra de golpe; no se tocó el modelo de dinero ni los libros de puntos.
- **Pendientes / siguiente paso:** fusionar, avanzar `claude/serene-bohr-guegup` y verificar `/api/health`; PEN-051 y PEN-046 siguen siendo del dueño.

### D-2026-12-01-07 · Sincronización completa, E2E corregidos y Preview automática verificada de extremo a extremo

- **Fecha y hora:** 2026-12-01, mañana (America/Costa_Rica)
- **Persona:** msalas0810 (autorización expresa para ejecutar sin confirmaciones intermedias, salvo producción)
- **IA:** Claude Code · claude-sonnet-5-5 (esta fase; la misma sesión usó antes `claude-opus-5-5` y `claude-haiku-5-5`)
- **Rama y commits:** `claude/determined-edison-qkcp2e` → PR [#4](https://github.com/msalas0810/onza/pull/4) y [#5](https://github.com/msalas0810/onza/pull/5) a `main` (merge `8f318e0`); `main` → `claude/serene-bohr-guegup` por avance rápido.
- **Qué cambió:**
  - **Migraciones:** 045–052 (de la rama del juego/acceso) y mi 053 conviven en `main`. Ninguna función de 045–052 coincide con las de la 053. El historial remoto quedó con la 053 registrada como `202612010053` y el SQL idéntico al archivo (el generador de tipos incluye ahora 048–052 y los tipos reflejan el esquema real, incluidas las columnas `guest`).
  - **E2E:** `checkout` ya no cae a la pantalla de error sin Supabase (consulta de pedido anticipado protegida); `design-system.spec` apunta al selector de tema en `/cuenta` (se retiró `/settings`); `ci.yml` enciende `demo_enabled` y `staff_password_login` solo en la base efímera del runner para que la barra con contraseña cuente como personal. Ninguna prueba se desactivó ni se debilitó.
  - **Escáner de secretos:** `docs/demo.md` sin URL con credenciales y fixture de prueba armado en tiempo de ejecución (falsos positivos que nunca corrieron porque CI no se dispara en ramas `claude/**`). El escáner no se tocó.
  - **Preview:** la URL de `onza-dev` y su clave *publicable* salen de `config/dev-preview.public.json` (`load-public-env.mjs` valida y rechaza `sbp_…`, `sb_secret_…` y `service_role`); el workflow ya no lee variables de GitHub (la del environment `branch-preview` tenía un token `sbp_…`, PEN-051). E2E de navegador antes de publicar y publicación en serie sin cancelar. Durante la tarea el disparo fue el prefijo `claude/**`; la otra sesión lo restringió de nuevo a una sola rama (`6618c32`) y se adoptó su criterio (D-2026-12-01-06, PEN-053). `GET /api/health` informa el `commit` compilado.
  - **Verificador:** `scripts/verify/preview.mjs` (salud y commit, puertas del Mega Admin, invitado, cliente con correo, barra, ciclo completo hasta la entrega, pago simulado, puntos, CSP).
- **Verificado:**
  - **Local:** `tsc`, `eslint` (0 errores), `vitest` 99 archivos / 670 pruebas, E2E `design-system` + `local-ui` 16/16, `npm audit --omit=dev` 0 altas/críticas, escáner de secretos limpio.
  - **Esquema remoto = repo** (huella por columnas, índices, políticas, RLS, triggers y funciones; únicas diferencias: `rls_auto_enable`, de la plataforma, y el permiso de `story_path_visible`, artefacto del arnés de pruebas que no ejecuta la 032).
  - **CI en `main` (`8f318e0`):** `checks`, `supabase-integration`, `workers-build` y `security` en verde. Los cinco E2E de `checks` y los dos de `supabase-integration` que fallaban desde el 29-nov pasan.
  - **Cloudflare:** el despliegue lo hizo Actions (versión `39b7b2e8`, 17:14 UTC). Solo cambió `onza-branch-preview`; `onza-admin-dev`, `onza-clientes-dev`, `onza-negocios-dev`, `onza-demo` y `onza-sandbox` conservan versión y fecha. No existe un Worker `onza` de producción en la cuenta y el workflow de la Preview no tiene destino de producción (lo fija una prueba).
  - **Preview publicada = último commit:** `/api/health` → `commit=8f318e0f9781…` = `origin/main`.
  - **Navegador real contra la Preview (22/22):** puertas del Mega Admin 404 sin sesión; Google (iframe) sin aviso de origen; invitado entra, pide y cancela; cliente con correo inicia sesión, pide; la barra (sesión real) ve el pedido en su cola, acepta, marca listo; el cliente ve «Preparando» y «Listo para retirar» con QR; validación del código de retiro, pago simulado capturado, entrega, «Entregado»; **250 puntos** en «Tus puntos» (programa de Patio Central activado solo durante la prueba y restaurado); sin violaciones de CSP. Además, cliente y barra con sesión real reciben 404 en todo el Mega Admin y su API.
- **No verificado:**
  - Un inicio de sesión de Google completo (no hay cuenta de Google en la sesión) y la interfaz del Mega Admin autenticada como operador en la Preview (Google + TOTP).
  - Que un push a otra rama `claude/**` publique: no debe (rama única autorizada). El intento con el prefijo `claude/**` se rechazó en el environment («Branch … is not allowed to deploy to branch-preview…», run 46692863473), lo que confirmó que la regla del environment funciona. Sí se comprobó que un push a la rama registrada corre `verify` (check + E2E) y `deploy` y publica (run 46697759553).
  - La reversión `.down.sql` de 053 contra la base real (sí probada dos veces en PGlite).
- **Decisiones:**
  - No se borraron los registros del run 46545077548 (token impreso 6 veces): el clasificador de permisos denegó el borrado y no se rodeó. Hay que revocar el token (PEN-051).
  - Se canceló a tiempo (antes de que arrancara ningún job) un run propio que habría vuelto a imprimir el token con la guarda antigua.
  - La rama registrada en el environment se avanzó con `git push` de avance rápido a `main` (la API de merge está bloqueada por el proxy); se avisó a la otra sesión (`session_01TQ2d1LxfDtNvu1sNdxfMXZ`), que respondió restringiendo de nuevo el disparo a esa rama.
  - Se descartó el diagnóstico temporal de variables del workflow de la otra sesión: la Preview ya no depende de variables.
- **Pendientes / siguiente paso:** PEN-051 (del dueño), PEN-053, PEN-054, PEN-055 y la «Siguiente tarea exacta» del estado.

### D-2026-12-01-06 · Despliegue automático verificado de punta a punta y rama única autorizada

- **Fecha y hora:** 2026-12-01 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · el commit de esta entrada. Base: `8f318e0` (PR #5 ya fusionado en `main` por `alopo30`)
- **Qué cambió:**
  - La Preview se publica desde **una sola rama**, `claude/serene-bohr-guegup`. El PR #5 había dejado el disparo en `claude/**` (cualquier sesión publicaba con el token de Cloudflare). Ahora coinciden la rama de `on.push.branches`, el `if` del job `deploy` (igualdad exacta, sin `startsWith`), `DEV_PREVIEW_BRANCH` en `scripts/lib/dev-preview.mjs` (la guarda corta antes de compilar) y las pruebas.
  - Pruebas de scripts adaptadas: otras ramas `claude/*` ya no publican; el cerrojo de los workflows exige igualdad con una rama.
  - README y `docs/seguridad-acceso.md`: cómo ver en la Preview el trabajo de otra rama (se integra en la autorizada) y qué debe decir la regla del environment.
  - Coordinación: se avisó a la sesión «Mega Admin 2.0» (mensaje entregado) de la rama única y de no publicar a mano ni tocar esos archivos hasta terminar.
- **Verificado:**
  - **PR #5:** fusionado en `main` el 2026-12-01 16:58 UTC; contiene mis commits hasta `8a1ef6f`. Antes, CI del PR en verde (`Onza CI`, run 46692883620). `Deploy Workers` en `main` salió «skipped»: la fusión no publicó nada.
  - **Local sobre `8f318e0`:** typecheck y lint sin errores, 101 archivos y 684 pruebas, y build, todo correcto.
  - **Despliegue automático (run 46697759553, push a la rama con `8f318e0`):** `verify` pasó (`npm run check` y los E2E de navegador, 13 min 30 s); `deploy` pasó: carga de la configuración pública, guarda (Supabase acepta la clave), `cf:build` sin secretos (2815.82 KiB) y publicación con la versión `39b7b2e8`.
  - **Environment:** el job corre en `branch-preview` y la clave ya no sale de `vars.*`. El bundle publicado contiene la clave publicable correcta y 0 patrones `sbp_` o `sb_secret_`; en el diagnóstico anterior (run 46692320568) el environment tenía una variable que pisaba a la del repositorio.
  - **Commit publicado:** `GET /api/health` devuelve `commit` = `8f318e0f97819303f9c1440e254019cdd42f2d65`, el que compiló Actions.
  - **Cloudflare:** desde la línea base de esta tarea solo cambió `onza-branch-preview`; `onza-admin-dev`, `onza-clientes-dev`, `onza-negocios-dev`, `onza-sandbox` y `onza-demo` conservan versión y fecha; no existe ningún Worker `onza` (producción). Bindings y secretos de la Preview intactos; pagos `mock`.
  - **Supabase (lectura):** la Redirect URL de la Preview ya está en la lista.
- **No verificado:**
  - El run de este mismo commit: un commit no puede contener su propio resultado; está en GitHub Actions (workflow «Deploy dev preview», rama `claude/serene-bohr-guegup`).
  - La regla *Deployment branches* del environment `branch-preview` y sus secrets (la API de environments no es alcanzable).
  - La revocación del token `sbp_…`; los registros de los runs 46545077548 y 46688845091 **siguen legibles** (PEN-051).
  - Auth de Supabase: sigue con contraseña mínima de 6, protección contra contraseñas filtradas apagada y sin captcha (lectura del 2026-12-01).
- **Decisiones:** se eligió `claude/serene-bohr-guegup` como rama única porque es la que el dueño designó desde el principio y la que su environment ya autoriza; las demás sesiones integran en ella. Se dejó `deploy-clientes-dev.yml` como está (publica otro Worker, desde su propia rama).
- **Pendientes / siguiente paso:** PEN-051 y PEN-049 (regla del environment); endurecer Auth (PEN-048).

### D-2026-12-01-05 · Mega Admin 2.0: unión a main y migración 053 aplicada en onza-dev

- **Fecha:** 2026-12-01 (UTC; America/Costa_Rica 2026-11-30)
- **Persona:** Manu (encargo: «hazlo tú» sobre los tres pasos: unir, aplicar en base, desplegar)
- **IA:** Claude Code · claude-haiku-5-5
- **Rama y commits:** PR #4 `claude/determined-edison-qkcp2e` → `main` (merge `04e4d46`, contiene `9ddab4b`); renumeración a 053 en `db3adb7`.
- **Qué cambió:**
  - Paso 1: PR #4 unido a `main`. Las fallas de CI (`supabase-integration` y 5 e2e de `checks`) ya existían idénticas en `main` desde el 29 de noviembre; los tipos, el lint y las 559 pruebas unitarias pasan.
  - Paso 2 (parcial): `onza-dev` ya tenía 045–052 aplicadas desde la rama `claude/serene-bohr-guegup` (no en `main`). Para no chocar, la migración del historial pasó de 045 a **053** (`202612010053_admin_history.sql`, con su reversión). Revisado: ninguna función de 045–052 remotas coincide con las que define o redefine la 053. Aplicada en `onza-dev` con nombre `admin_history`; comprobado después: 14 tablas registradas, 14 triggers, funciones presentes, 1 operador intacto.
  - Paso 3 (no hecho): el despliegue de Workers requiere la variable de repositorio `CLOUDFLARE_DEPLOY_ENABLED=true` y las credenciales de Cloudflare, que no están en esta sesión.
- **Verificado:** `tsc`; `vitest` de `tests/db/admin-history.test.ts` y `platform-rollback.test.ts` (13/13) con la numeración 053; consulta de solo lectura sobre `onza-dev` después de aplicar.
- **No verificado:** el recorrido de navegador contra `onza-dev` (no se desplegó la interfaz); la reversión `.down.sql` contra la base real.
- **Pendientes / siguiente paso:** (a) Manu decide si la rama `claude/serene-bohr-guegup` (045–052) entra a `main`, porque el repo no tiene esos archivos y `onza-dev` sí; (b) crear la variable `CLOUDFLARE_DEPLOY_ENABLED` y los secretos, o autorizar el despliegue manual; (c) PEN-046 se actualiza con esto.

### D-2026-12-01-04 · Mega Admin 2.0, primera entrega: marco nuevo, búsqueda global, historial con deshacer/rehacer, papelera, borradores, pedidos y clientes

- **Fecha:** 2026-11-30 (America/Costa_Rica; 2026-12-01 UTC)
- **Persona:** Manu (encargo: rediseñar el Mega Admin como centro administrativo integral)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/determined-edison-qkcp2e` · el commit de esta entrada. No se tocó `main`, producción ni ninguna base remota.
- **Auditoría:** qué existía por módulo y qué falta en `docs/negocio/mega-admin-2.md` §1 y §5. El encargo completo (13 módulos) no cabe en una sesión: se hicieron primero navegación, búsqueda, historial/recuperación y el desglose financiero, como pide el orden de ejecución.
- **Qué cambió:**
  - Migración **053** (`202612010053_admin_history.sql`, con reversión; renumerada desde 045 porque onza-dev ya tiene 045–052 de otra rama): versiones de solo inserción por trigger en tablas de configuración (nunca pedidos, pagos ni libros; nunca perfiles), restauración total o por campo hacia atrás o adelante con motivo, segundo factor, conflictos y auditoría; papelera; borradores por operador; búsqueda global; pedidos globales con canal y origen (simulado/real); ficha de pedido y de cliente; transacciones con su pedido de origen. Puntos, juego, planes y facturación: historial de solo lectura (sus RPC tienen reglas que una restauración se saltaría). Campos de estado congelados. El trigger nunca frena una operación.
  - Interfaz: barra lateral agrupada, encabezado con atrás/adelante, búsqueda global (Ctrl/⌘+K), migas y deshacer/rehacer por pestaña; `DataTable` (buscar, filtrar, ordenar, exportar CSV, estado en la URL) en empresas, locales, pedidos, clientes, historial y transacciones; páginas nuevas `/admin/pedidos[/id]`, `/admin/clientes[/id]`, `/admin/historial[/id]` (comparador); KPIs de finanzas con desglose; alta de empresa con autoguardado.
  - Rutas nuevas agregadas al inventario, a la política de acceso y al mapa de portales (sin eso el portal admin las habría bloqueado).
- **Archivos clave:** `supabase/migrations/202612010045_admin_history.sql`, `src/features/platform/{nav.ts,admin-types.ts}`, `src/features/platform/components/{admin-header,admin-nav,data-table,history-panels,undo-stack,use-draft}.tsx?`, `src/app/admin/{pedidos,clientes,historial}/`, `src/app/api/platform-admin/{commands,drafts}/route.ts`, `docs/negocio/mega-admin-2.md`, `scripts/verify/mega-admin-2.mjs`.
- **Verificado:** `tsc` sin errores; `eslint .` 0 errores (los 2 avisos previos); `vitest run` 80 archivos / 559 pruebas (incluye `tests/db/admin-history.test.ts`, 11 casos, y la reversión de la 045 dos veces); `next build` correcto; `scripts/verify/mega-admin-2.mjs` contra `npm run demo:local` (migraciones reales en PGlite) con Chromium: 33/33 comprobaciones (404 para no operadores en rutas nuevas, búsqueda, deshacer/rehacer, comparador con conflicto, papelera, borrador, tablas, móvil 390 px sin desplazamiento horizontal). Capturas fuera del repo.
- **No verificado:** la 045 en Supabase real (no aplicada); la ficha de pedido en navegador (el simulador no aceptó crear un pedido de prueba; la RPC sí está probada en PGlite); tema oscuro; Safari de iPhone.
- **Decisiones:** la restauración genérica solo en tablas cuyas reglas viven en restricciones (empresas, locales, categorías, productos); deshacer un alta no va por el historial; la papelera no se vacía (solo inserción). Numeración: esta migración tomó la 045.
- **Pendientes / siguiente paso:** PEN-046. Aplicar la 045 en `onza-dev` cuando Manu lo autorice y repetir el verificador contra el despliegue; etapa A de la hoja de ruta.

### D-2026-12-01-03 · Despliegue automático desde Actions: bloqueado por una variable del environment que pisa a la del repositorio

- **Fecha y hora:** 2026-12-01 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · `0f5b723` (diagnóstico) y el commit de esta entrada, todos con `[skip ci]`
- **Qué cambió:** el workflow `deploy-dev-preview.yml` acepta `diagnose=true` (solo diagnóstico, sin pruebas ni publicación): dos jobs que imprimen verdadero/falso, uno sin environment y otro con `branch-preview`. Prueba nueva que fija que el diagnóstico nunca imprime valores.
- **Verificado:**
  - Disparo por API (`workflow_dispatch` sobre `4ec820c`, run 46688845091): `verify` pasó (11 min 26 s); `deploy` falló a los 35 s en la guarda `assert-dev-preview.mjs`, **antes de compilar y de publicar** (pasos de build y publicación omitidos). Mensaje: la clave contiene un token personal de Supabase. La guarda nueva funcionó como se diseñó.
  - Ámbito del valor incorrecto, por el diagnóstico (run 46692320568): en el ámbito **repositorio**, `NEXT_PUBLIC_SUPABASE_URL` es la de `onza-dev`, la clave empieza por `sb_publishable_` y `DEV_PREVIEW_DEPLOY_ENABLED` es `true`; en el ámbito **environment `branch-preview`**, la clave empieza por `sbp_` y no por `sb_publishable_`. Una variable de environment tiene prioridad sobre la del repositorio con el mismo nombre, y el job `deploy` usa ese environment: por eso recibe el token.
  - Cloudflare: ningún Worker cambió durante esta tarea (los seis conservan versión y fecha). La Preview vigente es la publicación manual `b354befd` (clave correcta); en navegador real: Google visible sin avisos, entrada como invitado, 4 locales, pedido simulado #7750D7 creado y cancelado, sin violaciones de CSP.
- **No verificado:**
  - Que el último commit se publique desde Actions y que un push despliegue solo: no se pudo, la guarda lo impide mientras el environment tenga la variable pisando a la del repositorio. El disparo automático por push sí quedó demostrado antes (run 46545077548) y el diagnóstico confirma que las variables del repositorio (clave, URL y activación) son correctas.
  - Los secrets del environment y su regla de ramas: no se pueden leer desde la sesión.
- **Decisiones:**
  - No se intentó rodear la denegación: borrar una variable del environment es un cambio de configuración que no se pidió (solo se pidió verificar).
  - No se volvió a disparar el despliegue: la guarda lo cortaría igual, y cada intento imprime el token en otro registro público.
  - El diagnóstico se dejó como entrada opcional del workflow ya registrado (un archivo aparte no se registró porque se subió con `[skip ci]`).
- **Pendientes / siguiente paso:** PEN-051: revocar el token, borrar la variable del environment, borrar los registros. Después, reejecutar el despliegue por API y comprobar que la versión de la Preview cambia y que un push posterior la actualiza.

### D-2026-12-01-02 · Reejecución del despliegue de la Preview y fuga de un token de Supabase

- **Fecha y hora:** 2026-12-01 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · el commit de esta entrada (con `[skip ci]`)
- **Qué cambió:**
  - Se reejecutó por la API de GitHub solo el job fallido (`POST …/actions/runs/46545077548/rerun-failed-jobs`).
  - Código: `scripts/lib/supabase-keys.mjs` reconoce tokens personales `sbp_`, claves `sb_secret_` y JWT `service_role`. `cf-build.mjs` (todo despliegue de Workers) corta antes de compilar si `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` parece un secreto y, tras compilar, escanea el bundle por esos patrones.
  - `assert-dev-preview.mjs` exige que la clave tenga la forma de una publicable y, en Actions, que Supabase la acepte antes de publicar.
  - Los workflows de despliegue declaran las variables de Supabase solo en los pasos que las usan, porque cada paso imprime su bloque `env` en un registro que es público.
  - Pruebas nuevas en `tests/scripts/supabase-keys.test.ts` y ajustes en `dev-preview.test.ts`.
- **Verificado:**
  - **Reejecución:** el intento 2 del run pasó `verify` (del intento 1), checkout, `npm ci`, la guarda, `cf:build` y la publicación (versión `3e713f2c`). Cloudflare aceptó la autenticación: el permiso de Workers del token ya está. Antes y después de la reejecución, los otros cinco Workers conservan exactamente su versión y su fecha; el único modificado fue `onza-branch-preview`; no apareció ningún Worker nuevo.
  - **Falla encontrada:** tras ese despliegue, la entrada como invitado fallaba (`POST /auth/v1/signup` → 401 «Invalid API key»). Causa exacta: entre el intento 1 y el 2 la variable `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` de GitHub dejó de ser la clave publicable y pasó a ser un token `sbp_…` de 44 caracteres. Supabase lo rechaza. Se compiló en el JavaScript de la Preview (un archivo, una vez) y se imprimió 6 veces en el registro del intento 2.
  - **Contención:** se republicó solo `onza-branch-preview` por el camino de sesión con la clave correcta (versión `b354befd`). El archivo que contenía el token ahora responde 404; los 15 archivos JS revisados no contienen `sbp_`; la clave publicable correcta sí está compilada.
  - **Navegador real tras la contención:** botón de Google visible sin avisos; invitado; los cuatro locales; catálogo; pedido simulado #01A18E creado y cancelado; sin violaciones de CSP; aislamiento con la sesión del invitado (0 filas ajenas, escritura directa 403, funciones de operador y de servidor denegadas).
  - **Guardas nuevas, probadas:** con un `sbp_` la guarda y `cf:build` fallan sin repetir el valor; con una clave bien formada pero inventada, Supabase la rechaza en vivo (401) y no se publica; con la clave real todo pasa (`cf:build` 2775.84 KiB, sin falsos positivos).
  - **Local:** typecheck y lint sin errores, **99 archivos y 662 pruebas, todas pasan**, y build correcto.
- **No verificado:**
  - Que un **push** publique la Preview solo: no se hizo ningún push de código que active el job `deploy` porque la variable sigue mal y volvería a imprimir el token en un registro público. El disparo en sí quedó demostrado (el run 46545077548 se creó por un push); la publicación con la variable corregida está pendiente de comprobar.
  - Si el token `sbp_` sigue activo: no se usó para nada. Se debe dar por comprometido hasta revocarlo.
  - La regla de ramas del environment `branch-preview`.
- **Decisiones:**
  - Se hizo una publicación manual de la Preview (solo `onza-branch-preview`) para sacar el token de la web, sin esperar al dueño: era una credencial publicada y la Preview es un destino que el pedido ya cubría. Reemplazó la versión de Actions; cuando se corrija la variable, la próxima ejecución de Actions volverá a publicar con estáticos nativos.
  - No se borraron los registros de Actions ni el namespace KV sobrante: lo primero es destructivo y de la persona dueña; lo segundo, de limpieza posterior.
- **Pendientes / siguiente paso:** PEN-051 (revocar el token, corregir la variable, borrar los registros), luego reejecutar o empujar y comprobar que la versión de la Preview cambia.

### D-2026-12-01-01 · Verificación integral de GitHub Actions y la Preview de Cloudflare

- **Fecha y hora:** 2026-12-01 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · el commit de esta entrada (solo documentación, con `[skip ci]`). Último commit de código publicado en GitHub: `8c9a0c3`
- **Qué cambió:** nada de código ni de configuración remota. Solo esta entrada. Se hicieron pedidos de prueba de invitado en `onza-dev` (ver «No verificado»).
- **Verificado:**
  - **GitHub (por la API de ejecuciones, trabajos y registros, que sí responde):**
    - El workflow se dispara solo en cada push a la rama. Los `deploy` de `ca2a2f0`, `79d75f8` y `5af587c` salieron «skipped»; el de `8c9a0c3` (push de 00:25 UTC) **se ejecutó**: `DEV_PREVIEW_DEPLOY_ENABLED` pasó a `true` entre las 23:19 y las 00:25 UTC.
    - Ese job `deploy` pasó checkout, Node, `npm ci`, la guarda `assert-dev-preview.mjs` (rama, base `onza-dev` y Worker de destino) y `cf:build`, y falló en el último paso.
    - Las variables llegan al job: `NEXT_PUBLIC_SUPABASE_URL` es la de `onza-dev` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` es igual a la clave publicable real. Los secrets `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` existen (aparecen enmascarados); el id resuelve a la cuenta que contiene los Workers.
    - Existe el environment `branch-preview` (GitHub creó el registro de deployment del `8c9a0c3` con ese environment).
    - El único destino que tocó wrangler fue `/workers/services/onza-branch-preview`.
    - El registro del job no contiene patrones de secretos.
  - **Falla:** el último paso termina con «Authentication error [code: 10000]». El token es un *User API Token* que autentica y ve la cuenta, pero no tiene permiso de Workers; con el token de la sesión el mismo endpoint responde 200. El job fallido no cambió nada en Cloudflare.
  - **Cloudflare:** la Preview conserva su despliegue manual de 2026-12-01 00:11 UTC; los otros cinco Workers conservan sus fechas (`onza-clientes-dev`, `onza-negocios-dev` y `onza-admin-dev` 2026-11-30 01:14; `onza-sandbox` 00:32; `onza-demo` 2026-11-27). `BUILD_ID` en vivo = `BUILD_ID` local del despliegue, y ningún archivo de `src/`, `next.config.ts`, `package.json`, `wrangler*.jsonc` ni `public/` cambió después: el código de la aplicación publicado equivale al de `8c9a0c3`.
  - **Worker `onza-branch-preview`:** variables `ONZA_ENV=preview`, `GUEST_ORDERS=true`, `ACCOUNTS_REQUIRED=true`, `DEMO_MODE=true`, `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`, `ENABLE_PAYMENT_SCENARIOS=false`, `ENABLE_DESIGN_SYSTEM=false`; secretos `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `PICKUP_TOKEN_ENCRYPTION_KEY` y `PICKUP_TOKEN_KEY_VERSION`; sin `SUPABASE_SERVICE_ROLE_KEY` ni `DEMO_*`. `/api/health` responde `payments: mock_only`.
  - **Local:** typecheck, lint, 98 archivos y 655 pruebas, y build, todos sin errores. En GitHub, el job `verify` (`npm run check`) pasó en `8c9a0c3`.
  - **Navegador real (390 px) contra la Preview:** `/acceso` muestra el botón de Google (iframe de Google Identity Services) **sin el aviso «origin is not allowed»** que aparecía el 2026-11-30, señal de que el origen ya está autorizado; entrada como invitado; listado con los cuatro locales; catálogo de Picnic; pedido simulado («Pagás en el local») creado y cancelado desde la pantalla; sin violaciones de CSP ni errores de consola; Lenis activo.
  - **Aislamiento con la sesión del invitado real del navegador:** 0 filas en pedidos ajenos, ítems, perfiles, membresías, empresas, auditoría y cuentas del equipo; escritura directa sobre `orders` rechazada (403); `platform_access` → NOT_FOUND; `otp_guard` → permiso denegado; el invitado sí ve su propio pedido (1 fila).
- **No verificado:**
  - Environment `branch-preview`: la regla de ramas (*Deployment branches*) y los revisores. La API de environments responde 403 desde la sesión. Probarlo con una rama distinta exige empujar otra rama, y la sesión no tiene permiso para eso.
  - Un inicio de sesión de Google completo: no hay una cuenta de Google en la sesión.
  - Que el Worker se actualice solo con un push: no pudo comprobarse porque el paso de publicación falla por el permiso del token.
  - **Quedó un pedido de prueba de invitado en estado «queued»** en Picnic (creado 2026-12-01 01:51 UTC por un intento de mi script que no confirmó la cancelación); su sesión ya no existe, así que no se puede cancelar desde la aplicación. El local puede rechazarlo desde su panel.
- **Hallazgo nuevo:** los registros de Actions de un repo público muestran el correo del dueño de la cuenta de Cloudflare y el id de cuenta (los imprime `wrangler whoami`). No son credenciales, pero es información personal visible: se resuelve al volver privado el repo (PEN-025).
- **Decisiones:** no se re-ejecutó ni se disparó otro despliegue: fallaría igual hasta corregir el token.
- **Pendientes / siguiente paso:** PEN-049 (permiso «Workers Scripts» del token y revisar la regla de ramas del environment). Después, re-ejecutar el job fallido o hacer un push, y comprobar que la versión del Worker cambia.

### D-2026-11-30-09 · Endurecimiento de seguridad: MFA del Mega Admin, catálogo, CSP y workflows (052)

- **Fecha y hora:** 2026-11-30, tarde (America/Costa_Rica)
- **Persona:** msalas0810 (pedido directo en la sesión, tras la auditoría)
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · el commit de esta entrada
- **Qué cambió:**
  - **Migración 052** (aplicada y registrada en `onza-dev`, con bajada idempotente):
    - El Mega Admin ya no puede saltarse el segundo factor: `platform_mfa_optional` se retiró y toda acción sensible exige TOTP reciente.
    - Una sesión de contraseña de una cuenta con factor verificado solo es operador con `aal2`. Sin factor verificado conserva la lectura y `/admin/seguridad` para activarlo.
    - El catálogo (productos, categorías, mapas, puntos de entrega) de locales no publicados deja de ser público.
    - Se revoca a anon `rls_auto_enable()`.
  - **CSP completa** y HSTS/COOP en `src/lib/security-headers.ts`.
  - **Workflows:**
    - El token de Cloudflare solo llega al paso que publica; el build corre sin él.
    - Cada job que publica tiene cerrojo de rama, environment propio y `persist-credentials: false`.
    - `deploy-workers` publica solo desde `main`.
    - La guarda de la vista previa también comprueba que el entorno publique `onza-branch-preview` con pagos simulados.
  - **Pruebas nuevas:** `tests/db/security-hardening.test.ts`, `tests/lib/security-headers.test.ts` y `tests/scripts/workflows-security.test.ts`. Se ajustaron `demo-flags`, `audit-permissions`, `platform-rollback` y `dev-preview` al comportamiento nuevo.
  - Documentado en `docs/seguridad-acceso.md` y README.
- **Archivos clave:** `supabase/migrations/202611300052_security_hardening.sql`, `supabase/rollbacks/202611300052_security_hardening.down.sql`, `src/lib/security-headers.ts`, `next.config.ts`, `.github/workflows/*.yml`, `scripts/lib/dev-preview.mjs`, `scripts/deploy/assert-dev-preview.mjs`.
- **Verificado:**
  - **Impacto medido antes de aplicar.** El Mega Admin entra solo con contraseña (29 sesiones aal1 en 7 días) y su TOTP está sin verificar. Por eso no se exigió aal2 para todo, solo para lo sensible: la app ya pide el código e inscribe el factor. En `onza-dev` no había locales ocultos (0), así que el cambio de catálogo no oculta nada hoy.
  - **Catálogo remoto = repo después de aplicar 052:** 14/14 políticas, RLS 73/73, permisos de columnas y de funciones para anon y authenticated (la única diferencia es `rls_auto_enable`, función de la plataforma, ahora sin permisos para la API).
  - **Linter de Supabase antes de 052:** sin errores. Avisos esperados: invitados anónimos y 141 funciones `SECURITY DEFINER` (modelo RPC, cubierto por pruebas). Avisos corregidos o abiertos: `rls_auto_enable` ejecutable por anon (corregido) y protección contra contraseñas filtradas (pendiente: configuración de Auth).
  - **En vivo contra `onza-dev`:**
    - Como visitante: 401 en pedidos, perfiles, membresías, empresas y auditoría; 404 en tablas privadas; RPC de operador denegadas.
    - Como invitado nuevo: 0 filas en pedidos, ítems, perfiles, membresías, empresas y auditoría (hay 714 pedidos de otros); escrituras directas rechazadas (403); `platform_access` y `platform_overview` → NOT_FOUND; `otp_guard` y `claim_guest_orders` → permiso denegado. Quedó un usuario anónimo de prueba.
  - **Preview republicada** (versión `8763ae1e`) con las cabeceras nuevas:
    - Pedido de invitado de punta a punta (#801682, cancelado después), Lenis activo.
    - Sin violaciones de CSP en `/acceso`, `/panel/acceso`, `/v/picnic` y `/policies`, y sin errores de consola.
    - Los otros cinco Workers conservan su último despliegue (2026-11-30 01:14 y anteriores).
  - **Local:** typecheck y lint sin errores; build y `cf:build` correctos (2775.83 KiB). Antes de corregir la bajada, la suite completa dio 654/655: falló la prueba que aplica dos veces cada bajada (faltaba `if exists`). Se corrigió y la corrida completa final dio **98 archivos y 655 pruebas, todas pasan**, con typecheck, lint y build sin errores.
- **No verificado:**
  - Inicio de sesión real del Mega Admin con TOTP (no hay credenciales en la sesión): lo cubren las pruebas en PGlite y la igualdad de funciones con `onza-dev`.
  - Aislamiento en vivo entre dos locales o dos empresas (no hay credenciales de personal en la sesión): lo cubren las pruebas de la cadena (incluidas las de la matriz de permisos).
  - GitHub Actions: environments, secrets, variables y protección de ramas (API bloqueada: 403). El token de Cloudflare para GitHub no existe todavía; desde la sesión no se pueden crear tokens (9109).
  - Configuración de Auth de Supabase (escritura: 403).
- **Decisiones:**
  - No se apagó la contraseña del equipo en `onza-dev`: el equipo actual entra así y Google no está probado (cortaría el servicio). Queda en PEN-048.
  - CSP con `'unsafe-inline'` en scripts: los nonces exigen cambiar `src/proxy.ts` y el layout; se dejó documentado como siguiente paso.
  - El despliegue automático **no** se activó: sus permisos no se pueden comprobar desde la sesión.
- **Pendientes / siguiente paso:**
  - PEN-048: configuración de Auth y contraseña del equipo.
  - PEN-049: environment `branch-preview` con sus secrets y su regla de ramas; después la variable de activación.
  - El Mega Admin debe activar su TOTP en `/admin/seguridad` para volver a hacer acciones sensibles.

### D-2026-11-30-08 · Recuperar el frontend de 045–051 y publicar `onza-branch-preview`

- **Fecha y hora:** 2026-11-30 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · `79d75f8` (fusión de `claude/fervent-dijkstra-kp6nod`) y el commit de esta entrada
- **Qué cambió:**
  - El frontend que faltaba **sí estaba en GitHub**: la rama `claude/fervent-dijkstra-kp6nod` (incluye a `brave-clarke-rqrbip`) tiene el código de acceso con Google o invitado, reclamo de pedidos de invitado, OTP por teléfono, puerta de testers y el sandbox, más las bajadas de 045–051 en `supabase/rollbacks/`. Se fusionó en la rama de desarrollo. `claude/keen-ptolemy-mvwr23` es una línea paralela anterior (contraseña del equipo y semilla «Onza Demo») que esa rama reemplazó; no se fusionó.
  - Las migraciones 045, 046, 047 y 051 de esa rama son idénticas al SQL registrado en `onza-dev`; 048–050 difieren solo en comentarios (comparado sin comentarios, sin diferencias). Se tomaron las versiones de esa rama, que traen los comentarios. Esto cierra el PEN-046 y el PEN-047 que había abierto D-2026-11-30-07 (las bajadas existen y el código está en el repo); los PEN-046 y PEN-047 vigentes son los de la otra rama.
  - Se publicó **`onza-branch-preview`** en la cuenta de Cloudflare que contiene los Workers (Worker nuevo, KV nuevo `onza-branch-preview-assets`; los Workers existentes y producción no se tocaron).
  - Entorno `branch-preview` con `GUEST_ORDERS=true` (como clientes-dev) y sin `DEMO_LOGIN_ENABLED`, que es solo del sandbox. Entorno equivalente en `wrangler.portales.jsonc` y script `npm run cf:deploy:branch-preview:session`.
- **Archivos clave:** `wrangler.jsonc`, `wrangler.portales.jsonc`, `package.json`, `README.md`, `DIARIO.md`.
- **Verificado:**
  - Sobre la fusión: typecheck sin errores, lint 0 errores, `npm test` 95 archivos y 639 pruebas, `cf:build` sin secretos (2775 KiB de 3072) y `wrangler --dry-run` correcto.
  - La subida nativa de assets de `wrangler deploy` falló con 401 detrás del proxy de la sesión (ya documentado en `docs/portales.md`). Se usó el camino documentado: estáticos en KV (97 archivos) y `wrangler deploy -c wrangler.portales.jsonc --env branch-preview`.
  - Secretos del Worker cargados por la API de Cloudflare, sin imprimir valores: `APP_ORIGIN`, `GOOGLE_CLIENT_ID` (público), `PICKUP_TOKEN_KEY_VERSION` y una `PICKUP_TOKEN_ENCRYPTION_KEY` propia de este Worker, aleatoria. No se cargó `SUPABASE_SERVICE_ROLE_KEY`.
  - Navegador (Playwright, 390 px): `/` redirige a `/acceso`; «Continuar como invitado» funciona; el listado muestra los cuatro locales de `onza-dev`; Lenis activo. Recorrido completo como invitado en Picnic: agregar, carrito, checkout y confirmar dieron `POST /api/commands` 200; el pedido #796133 quedó «Recibido» y se canceló desde la propia pantalla («Sin pago»). Queda ese pedido de prueba cancelado en `onza-dev`.
  - `/design-system` no muestra el sistema de diseño (responde la página «No encontramos…», aunque con estado HTTP 200).
- **No verificado:**
  - Inicio de sesión con Google: el origen del Worker no está autorizado en el cliente OAuth («The given origin is not allowed for the given client ID»). Lo autoriza una persona en Google Cloud.
  - Redirect URLs de Supabase: el token de la sesión puede leer la configuración de Auth pero no escribirla (403). Afecta a enlaces de correo (confirmación y recuperación); el acceso de invitado funciona sin ellas.
  - Funciones que usan `SUPABASE_SERVICE_ROLE_KEY` (alta del equipo, traslado de pedidos de invitado a una cuenta): sin esa clave no funcionan en esta vista previa. Es la decisión PEN-014.
  - El workflow `deploy-dev-preview.yml` nunca desplegó: sus secrets no existen. Safari de iPhone real.
- **Decisiones:**
  - Clave de tickets propia en vez de copiar la de los demás Workers (no se pueden leer): los tickets de retiro creados en la vista previa solo se leen allí.
  - Se agregó `onza-branch-preview.onza.workers.dev` a los hosts permitidos del entorno de sesión «Onza» (con aprobación) para poder verificar la página; antes el proxy la bloqueaba (403).
  - No se tocó la configuración de Auth de Supabase ni se reintentó tras el 403.
- **Pendientes / siguiente paso:** PEN-049 (activar el despliegue automático, el origen de Google y las Redirect URLs de Supabase) y PEN-050.

### D-2026-11-30-07 · Versionar 045–051 y preparar la vista previa de la rama de desarrollo en Cloudflare

- **Fecha y hora:** 2026-11-30 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · `cf08a5c` (migraciones y pruebas), más el commit de esta entrada (workflow, guarda, documentación)
- **Qué cambió:**
  - Las migraciones **045–051** existían en `onza-dev` y en ninguna rama de GitHub. Se recuperó su SQL de `supabase_migrations.schema_migrations` (columna `statements`, el texto que se ejecutó, no una reconstrucción desde el esquema) y se versionó en `supabase/migrations/`.
  - Nuevo workflow `deploy-dev-preview.yml`: en la rama de desarrollo corre `npm run check` y, solo si pasa y con `DEV_PREVIEW_DEPLOY_ENABLED=true`, despliega con `npm run cf:deploy:branch-preview` al Worker nuevo `onza-branch-preview` (entorno `branch-preview` de `wrangler.jsonc`). No toca `onza`, `onza-preview` ni los portales `onza-*-dev`.
  - `scripts/deploy/assert-dev-preview.mjs` frena el despliegue si la rama no es la de desarrollo o si `NEXT_PUBLIC_SUPABASE_URL` no es la de `onza-dev`.
  - Las pruebas de base de datos se alinearon con 045–051 (ver Decisiones). Sección nueva en el README.
- **Archivos clave:** `supabase/migrations/20261130004*–51*`, `.github/workflows/deploy-dev-preview.yml`, `scripts/lib/dev-preview.mjs`, `scripts/deploy/assert-dev-preview.mjs`, `wrangler.jsonc`, `package.json`, `tests/db/helpers.ts`, `tests/db/demo-and-guest-migrations.test.ts`, `tests/scripts/dev-preview.test.ts`.
- **Verificado:**
  - El `statements` de cada migración tiene un solo elemento y su largo coincide con el registrado (3570, 6964, 545, 848, 1193, 2547 y 13457 caracteres). Sin secretos ni credenciales en el SQL.
  - La cadena 001–051 se aplica sobre una base vacía (PGlite, `scripts/audit/chain.mjs`) sin errores ni versiones duplicadas. Ninguno de los objetos nuevos existía en 001–044.
  - Las funciones que 045–051 redefinen difieren de su última definición del repo solo en lo que cada migración declara (diff revisado una por una). Las 19 funciones que tocan tienen el mismo hash de cuerpo en la cadena del repo y en `onza-dev` (consulta de solo lectura).
  - Catálogo completo `public`/`private` (funciones, columnas, índices, triggers): idéntico entre el repo y `onza-dev`, salvo `public.rls_auto_enable()`, que solo existe en remoto y no viene de una migración (función de la plataforma Supabase).
  - `npm run typecheck` sin errores; `npm run lint` 0 errores (2 advertencias preexistentes); `npm test`: 81 archivos, 557 pruebas, todas pasan. Antes de alinear las pruebas, sumar 045–051 a la cadena de pruebas hacía fallar 33 pruebas en 8 archivos.
  - `npm run cf:build` con la URL de `onza-dev`: bundle sin secretos, Worker de 2634.56 KiB de 3072 KiB.
  - `wrangler deploy --env branch-preview --dry-run`: lee la configuración, usa el nombre `onza-branch-preview` y las variables esperadas (pagos `mock`, `REAL_PAYMENTS_ENABLED=false`). No desplegó nada.
  - Cuentas y Workers por la API de Cloudflare (solo lectura): una cuenta con cinco Workers; los tres `onza-*-dev` tienen los secretos `APP_ORIGIN`, `GOOGLE_CLIENT_ID`, `PICKUP_TOKEN_*` y `SUPABASE_SERVICE_ROLE_KEY`. `onza-preview` y `onza` no existen. Subdominio `workers.dev`: `onza`.
- **No verificado:**
  - Configuración de GitHub Actions (variables, secrets, environments): la API de Actions responde 403 desde esta sesión y el conector de GitHub no conectó. El workflow no se ejecutó nunca.
  - El permiso real del token de Cloudflare para desplegar (no se pudo leer ni probar sin desplegar). Un despliegue real.
  - Que un Worker `onza-branch-preview` funcione contra `onza-dev`: no existe todavía.
  - Compatibilidad de la aplicación con 045–051 en un navegador: el código que las usa no está en el repo (PEN-047).
- **Decisiones:**
  - Worker propio en vez de reusar `onza-preview` (lo despliega `main`: dos flujos se pisarían) o los portales `onza-*-dev` (corren código que no está en el repo y llevan variables como `GUEST_ORDERS` que un `wrangler deploy` quitaría).
  - Interruptor propio `DEV_PREVIEW_DEPLOY_ENABLED`, distinto de `CLOUDFLARE_DEPLOY_ENABLED`, para no encender a la vez el despliegue de `main`.
  - Pruebas alineadas con el comportamiento real y no al revés: 048 deja un único operador (correo fijo) y el rol `onza` de una membresía ya no basta; 051 hace que una cuenta registrada acumule sin perfil y que el invitado nunca; `staff_password_login_enabled` es pública a propósito (solo un booleano); la prueba de bajada del panel parte de una base en 044 porque 045–051 no tienen bajada (PEN-046).
  - No se tocó la configuración remota (Auth, secrets, base). El SQL de 045–051 no se reaplicó: ya estaba aplicado.
- **Pendientes / siguiente paso:** PEN-046 a PEN-050. Para ver los cambios en el navegador: crear las variables y secrets de GitHub (PEN-049), cargar los secretos del Worker con `node scripts/deploy/configure-workers-secrets.mjs --env branch-preview --origin https://onza-branch-preview.onza.workers.dev` (necesita el `.env.local` del dueño), sumar ese origen a las Redirect URLs de Supabase y hacer un push a la rama.

### D-2026-11-30-06 · Integrar Lenis (scroll suave) y GSAP con ScrollTrigger

- **Fecha y hora:** 2026-11-30 (hora no registrada)
- **Persona:** msalas0810 (pedido directo en la sesión)
- **IA:** Claude Code · claude-haiku-5-5
- **Rama y commits:** `claude/serene-bohr-guegup` · `a7d7855`
- **Qué cambió:**
  - Lenis 1.3.28 se activa en todo el sitio desde `SmoothScroll` (en el layout). Con «reducir movimiento» activo no se crea.
  - GSAP 3.15.1 + `@gsap/react` 2.1.2: el ticker de GSAP mueve a Lenis y ScrollTrigger se sincroniza con su scroll. Un solo bucle de animación.
  - `ScrollReveal` revela un bloque al entrar en pantalla, una sola vez; con reducir movimiento queda en su estado final.
  - Muestra de la sección «Movimiento» en `/design-system`.
  - Estilos de Lenis en `globals.css`. Dependencias fijadas exactas; el lockfile solo agrega paquetes.
- **Archivos clave:** `src/components/motion/gsap.ts`, `src/components/motion/smooth-scroll.tsx`, `src/components/motion/scroll-reveal.tsx`, `src/app/layout.tsx`, `src/app/design-system/page.tsx`, `src/styles/globals.css`, `package.json`, `package-lock.json`.
- **Verificado:**
  - `npm ci` limpio con el lockfile anterior: exit 0.
  - `npm run typecheck`: sin errores.
  - `npm run lint`: 0 errores; 2 advertencias preexistentes en `cloudflare/portales-worker.js` y `scripts/deploy/upload-assets-kv.mjs`.
  - `npm test`: 79 archivos, 544 pruebas, todas pasan.
  - `npm run build` (Next 16.4.6): compila y genera todas las rutas, exit 0.
- **No verificado:**
  - Comportamiento en navegador: que Lenis suavice el scroll, que los revelados se disparen y que el `/design-system` renderice. No se corrió Playwright ni se abrió el sitio.
  - Reducir movimiento en el navegador real.
  - Safari de iPhone (AGENTS.md exige probarlo antes de prometer scroll suave).
  - Interacción con modales de Radix y con el escáner QR: no se agregó `data-lenis-prevent`; hoy no hay listas con scroll interno tratadas.
  - La revisión de licencia de GSAP («Standard no-charge license») no está registrada en `THIRD_PARTY_NOTICES.md`.
- **Decisiones:** Lenis y GSAP sin `autoRaf` ni CDN; un solo ticker de GSAP para todo el scroll. `SmoothScroll` es una isla sin interfaz para no convertir el layout en `use client`. `@gsap/react` 2.1.2 es la versión publicada más reciente; la última release de GSAP es de 2026-11-04, así que se pinó la anterior de Lenis (1.3.28) en vez de la 1.3.29, publicada el 2026-11-26.
- **Pendientes / siguiente paso:** abrir `/design-system` en Playwright (escritorio y 390 px) y confirmar que el scroll suave y los revelados funcionan y que con `prefers-reduced-motion` no hay animación; probar en iPhone Safari real; registrar la licencia de GSAP en `THIRD_PARTY_NOTICES.md`.

### D-2026-11-30-05 · Dos modalidades de cliente: invitado que compra y cuenta que acumula puntos (051)

- **Fecha:** 2026-11-30 (America/Costa_Rica)
- **Persona:** Manu (encargo: invitado sin registro que compra y sigue pedidos, sin puntos; registro opcional con Apple, Google o correo para acumular y canjear; no interrumpir el pedido; vincular carrito e historial; probar en `onza-dev`).
- **IA:** Claude Code (modelo: ver la sesión; no se escribe en el repositorio)
- **Rama y commits:** `claude/fervent-dijkstra-kp6nod` · merge `bfe4642` de `claude/brave-clarke-rqrbip`, `f58aae1` y el commit de esta entrada. No se tocó `main` ni producción.
- **Hallazgo:** `onza-dev` ya tenía 045–050 de otra sesión (`claude/brave-clarke-rqrbip`: invitado con `GUEST_ORDERS`, comprobante firmado y `claim_guest_orders`). Se integró esa rama y se construyó encima en lugar de aplicar una 045 paralela. **Corrige D-2026-11-30-03/04:** el formulario de cuatro opciones de esas entradas fue reemplazado por este.
- **Qué cambió:**
  - Migración **051** (+ reversión): `orders.guest` lo fija el servidor según el JWT; una compra de invitado no acumula puntos ni monedas, tampoco después del traslado; toda cuenta registrada acumula y canjea **sin perfil** (`private.loyalty_user`). Antes de aplicarla se comprobó que los cuerpos en vivo de las cinco funciones reemplazadas eran idénticos a los del repo.
  - `/acceso`: «Crea tu cuenta y acumula puntos con tus compras», Apple (solo con `APPLE_LOGIN=true`), Google (si hay Client ID), correo unificado (ingresa o crea) y «Continuar como invitado». Se retiró `CUSTOMER_EMAIL_LOGIN`.
  - Checkout y detalle del pedido: invitación discreta y opcional; el invitado no ve ni puede usar el canje (servidor y base). `/cuenta`: saldo de puntos y «Cambiar contraseña», sin exigir perfil. Amigos y juego piden perfil solo al entrar.
  - Al entrar se vuelve a la sección exacta (`?next=`). El carrito del invitado se adopta también al volver desde Apple o desde la confirmación del correo.
- **Verificado:**
  - `vitest run` 93 archivos / 626 pruebas; `tsc` y `eslint` limpios. Pruebas nuevas en `tests/db/guest-no-points.test.ts` y casos de política.
  - En navegador (Playwright, app local contra `onza-dev`, `ACCOUNTS_REQUIRED=true` + `GUEST_ORDERS=true`):
    - Invitado 15/15: acceso con destino, invitado vuelve al local, carrito, checkout sin registro, pedido `52C539` con `guest=true`, invitación, Pedidos, juego pide cuenta.
    - Conversión: invitado con pedido y carrito entra con correo y vuelve a `/orders` con su carrito. Cuenta sin perfil: sesión viva en un contexto nuevo, compra (`449BCF`), sin invitación; Amigos pide perfil.
    - Puntos: `449BCF` cobrado da **250 puntos**. Un segundo invitado (`C0B79C`) cobrado da 0 y, trasladado y entregado, sigue con 0 y sin premios de juego. La cuenta ve los tres pedidos, «250 puntos» en Cuenta y «Usar mis puntos: tenés 250» en el checkout.
- **No verificado / cómo se hizo:**
  - El traslado por la ruta del servidor: en local no hay `SUPABASE_SERVICE_ROLE_KEY`, así que se ejecutó `claim_guest_orders` directamente en la base (el mismo paso del servidor).
  - El cobro se simuló actualizando `private.payments` por SQL (no por la barra).
  - Alta real por correo (límite de envío de Supabase, PEN-015), Apple (sin credenciales), Google real (PEN-046) e iPhone.
- **Cambios fuera del repo:** 051 aplicada y registrada en `onza-dev` (conteos antes y después: 710 pedidos, 4 locales, 67 usuarios). Cuenta de prueba `qa.puntos@onza.test` creada (borrar al terminar las pruebas) y pedidos de prueba `52C539`, `C0B79C`, `449BCF` en Patio Central. El programa de puntos de Patio Central se activó para la prueba y se devolvió a apagado.
- **Pendientes / siguiente paso:** desplegar en `onza-clientes-dev` con `GUEST_ORDERS=true` y probar allí el traslado real; SMTP propio (PEN-015); credenciales de Apple; perfil más corto (hoy pide teléfono y fecha de nacimiento para Amigos).

### D-2026-11-30-04 · Prueba del acceso en el navegador y opción Google sin configurar

- **Fecha:** 2026-11-30 (America/Costa_Rica)
- **Persona:** Manu (encargo: probar el flujo de acceso en el navegador).
- **IA:** Claude Code · modelo no registrado en el repositorio
- **Rama y commits:** `claude/fervent-dijkstra-kp6nod` · commit de esta entrada (sin commit de código nuevo fuera de él)
- **Qué cambió:** «Continuar con Google» sigue visible cuando el entorno no tiene Client ID; antes desaparecía y mostraba un aviso técnico. Ahora muestra «No pudimos abrir Google. Probá con otra opción.»
- **Verificado:** Playwright (Chromium del entorno) a 390 px contra `onza-dev` con la app local. Pasa: las cuatro opciones en orden, sin textos de SMS/demo/técnicos, sin scroll horizontal, mensaje de error de contraseña incorrecta, enlace «¿Olvidaste tu contraseña?» abre `/recuperar`, sin errores de página. Con la app local sin `ACCOUNTS_REQUIRED`: «Entrar como invitado» crea sesión, sobrevive a una recarga y llega a `/cart`.
- **No verificado / bloqueado:**
  - Registro por correo: Supabase responde `over_email_send_rate_limit` (PEN-015). La pantalla muestra el mensaje de límite; no se pudo completar un alta ni la conversión de invitado a cuenta.
  - Con `ACCOUNTS_REQUIRED=true` (configuración de `onza-dev`), el invitado vuelve a `/acceso`: `decideAccess` lo trata como «sin sesión». Hoy el botón de invitado no lleva a ningún lado en ese entorno. Requiere decisión de producto (ver D-2026-11-30-03).
  - Apple y Google: no configurados en Auth.
- **Archivos clave:** `src/features/account/components/auth-form.tsx`, `src/lib/access-policy.ts`.
- **Pendientes / siguiente paso:** (1) decidir cómo entran los invitados con `ACCOUNTS_REQUIRED=true` (cambia `decideAccess`, el proxy y la regla de pedidos); (2) quitar el límite de correo (SMTP propio o desactivar confirmación, PEN-015) para probar altas; (3) Google/Apple (PEN-035).


### D-2026-11-30-03 · Acceso de cliente: cuatro opciones y cuenta única por correo

- **Fecha:** 2026-11-30 (America/Costa_Rica)
- **Persona:** Manu (encargo: registro y acceso simplificados; Apple, Google, correo e invitado; sesiones persistentes; sin duplicados; recuperación de contraseña; conservar carrito y pedidos al pasar de invitado a cuenta).
- **IA:** Claude Code · modelo no registrado en el repositorio (ver la sesión)
- **Rama y commits:** `claude/fervent-dijkstra-kp6nod` · `7cbc4a7`
- **Qué cambió:** `/acceso` muestra Apple, Google, correo e «Entrar como invitado». El correo es un solo formulario: ingresa si la cuenta existe y la crea si no. Un invitado que se registra con correo convierte su misma cuenta (`updateUser`), así que conserva carrito y pedidos. Se quitó el acceso demo de la pantalla pública.
- **Archivos clave:** `src/features/account/components/auth-form.tsx`, `src/app/acceso/page.tsx`.
- **Verificado:** `tsc --noEmit` sin errores; `eslint` sin errores en los archivos tocados; `vitest run` 79 archivos / 544 pruebas en verde (sobre el árbol con el cambio).
- **No verificado:** el flujo en navegador (registro, ingreso, recuperación, conversión de invitado); Apple y Google en `onza-dev`; pedidos de invitado.
- **Sin resolver:** Apple y Google siguen apagados en Auth de `onza-dev` (faltan credenciales; la API de administración no tiene `projects_read`). `accounts_required=true` impide pedidos de invitado: requiere migración 045 y decisión sobre la regla de dinero del blueprint §0. Vincular identidades exige `security_manual_linking_enabled`. `site_url` y `uri_allow_list` de Auth siguen con URLs de Vercel.
- **Decisiones:** la conversión de invitado usa el mismo usuario en lugar de crear uno nuevo, para no perder el carrito. Un correo ya registrado con otra contraseña recibe un mensaje sin revelar más.
- **Pendientes / siguiente paso:** decidir la migración 045 para pedidos de invitado; dar de alta Google (PEN-035) y Apple; probar el flujo en navegador.


### D-2026-11-30-02 · Rendimiento de sesión, Amigos con perfil y acceso por SMS en vista previa

- **Fecha:** 2026-11-30 (America/Costa_Rica)
- **Persona:** Manu (encargo: acceso simple y fluido, Amigos sin volver a login, rendimiento medido, SMS para Costa Rica).
- **IA:** Claude Code · claude-haiku-5-5 (la sesión cambió de modelo a mitad del trabajo)
- **Rama y commits:** `claude/brave-clarke-rqrbip` · commit de esta entrada. No se tocó `main` ni producción.
- **Causa de Amigos:** una cuenta de Google reconocida sin perfil completo va a «Completá tu perfil» porque Amigos y Cuenta exigen fecha de nacimiento (mayoría de edad). La sesión sí se conserva. Ahora el formulario sugiere el @usuario, muestra a qué sección vuelve y retorna a la sección original.
- **Rendimiento:** una sola consulta de sesión por petición (`requestUser`, con `cache` de React) en lugar de una por capa. Medido con tres muestras por ruta (DOM listo, mediana): /amigos 701→385 ms, /cuenta 396→358 ms, / 331→226 ms, /v/patio-central 433→373 ms, /juego 408→364 ms; /orders 251→293 ms (ruido). El costo dominante en desarrollo son los archivos JS servidos desde KV (500–800 ms cada uno), propio del despliegue de prueba.
- **Invitado a cuenta:** comprobante firmado del invitado (`onza-guest-ticket`, 24 h) y traslado de pedidos y carrito al entrar con correo, teléfono o Google (`claim_guest_orders`).
- **SMS (vista previa, apagado):** migración 050 con límites por número e IP (60 s entre códigos, 3 cada 10 min, 10 al día, 20 por IP por hora, bloqueo tras 5 fallos). Rutas de envío y verificación con `PHONE_LOGIN` (apagado en todos los Workers: `/api/auth/phone/*` responde 404). Pendiente: elegir proveedor y confirmar tarifa de Costa Rica (las fuentes dan $0.042 y $0.0874 para Twilio; no hay tarifa confirmada de Vonage), crear la cuenta del proveedor y configurar Supabase.
- **Verificado:** pruebas de autenticación (38 en verde) y de límites SMS en la base; `tsc` y `eslint` limpios. En vivo: `/api/auth/phone/send` responde 404 (apagado, como debe ser).
- **No verificado:** envío real de SMS; retorno a Amigos después de completar el perfil; correo y contraseña con envío real (requiere SMTP configurado en Supabase); inicio de sesión real con Google.
- **Pendientes / siguiente paso:** decidir proveedor SMS y terminar la activación; configurar SMTP para correo y contraseña; PEN-046 (primer inicio de sesión real con Google). Borrar la cuenta de prueba `amigos.prueba@onza.test` de `onza-dev`.

### D-2026-11-30-01 · Experiencia de cliente definitiva: Google o invitado, sin elementos de prueba

- **Fecha:** 2026-11-30 (America/Costa_Rica)
- **Persona:** Manu (encargo: pantalla del cliente lista para producción, invitados que piden sin cuenta, premios solo con cuenta, accesos administrativos intactos, sandbox aislado).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/brave-clarke-rqrbip` · commit de esta entrada. No se tocó `main` ni producción.
- **Auditoría:** el modo «cuentas obligatorias» bloqueaba a los invitados en tres capas (proxy, servidor, trigger `guard_order_customer`) y el modo antiguo de invitados trataba a cualquier cuenta identificada como personal. La pantalla `/acceso` mostraba los cuatro botones de prueba y, en el sandbox, además el formulario de correo; `GoogleSignIn` sin configurar mostraba un aviso técnico. El pago de invitado (mayoría de edad y condiciones, exigidos por `create_order`) ya existía y se reutilizó.
- **Qué cambió:**
  - `/acceso` ofrece solo «Continuar con Google» y «Entrar como invitado» (`GuestEntry`, sesión anónima). Se quitaron los botones de prueba y el correo (`CUSTOMER_EMAIL_LOGIN` ya no está en `clientes-dev`).
  - Modo con invitados (`GUEST_ORDERS=true` + `accounts_required=false` en la base): el invitado explora, arma el carrito, pide y sigue su pedido; juego, amigos, tienda, premios y cuenta lo llevan a Google con un aviso. Una cuenta sin perfil compra igual y completa el perfil al entrar a premios. (`decideAccess`, `assertCanOrder`, checkout.)
  - Registro posterior sin perder nada: migración **049** `claim_guest_orders` (solo rol de servicio) traslada los pedidos del invitado a la cuenta de Google y `adoptCart` traslada el carrito.
  - Herramientas de prueba solo en el sandbox: página interna `/interno` (404 fuera del sandbox) con los cuatro roles y el código de tester; el selector de rol solo aparece con la cookie de tester.
  - Textos: la compra simulada de monedas dice que es una simulación y que no se cobra nada; sin «demo» ni «demostración» de cara al cliente. Botón de Google sin recuadro blanco; si Google no está configurado y hay invitados, no se dibuja aviso.
- **Verificado:** suite de pruebas (ver abajo), `tsc` y `eslint` limpios. En vivo, portal de clientes de desarrollo, **invitado** de punta a punta: entrada con las dos opciones y sin textos de prueba, menú, carrito, checkout con sus dos casillas, pedido creado y visible en «Pedidos», bloqueo de juego/amigos/cuenta/tienda/avatar/ranking/historias/actividad (a `/acceso?cuenta=1`) y 404/redirección en `/panel`, `/admin`, `/staff`, `/onza`, `/api/team` y `/api/platform-admin`. **Cliente registrado** (sandbox, por `/interno`): pedido sin casillas repetidas, acceso a juego, cuenta, tienda, amigos y ranking, 404 en `/admin` y `/onza`.
- **No verificado:** el traslado de pedidos y carrito con un inicio de sesión real de Google (solo con pruebas de base de datos y de la función; falta una cuenta real); pagos reales (no existen: Onza no cobra en línea); Safari de iPhone. La pantalla pública del sandbox no ofrece Google (sin origen registrado ni `SUPABASE_SERVICE_ROLE_KEY`): solo invitado.
- **Cambios fuera del repo:** 049 aplicada y registrada en `onza-dev` (hash idéntico) y en `pedidos`; `accounts_required=false` en ambas bases; `GUEST_ORDERS=true` en `clientes-dev` y `sandbox`; los cuatro Workers republicados.
- **Pendientes / siguiente paso:** PEN-046 (primer inicio de sesión real con Google; ahí se comprueba también el traslado de pedidos del invitado).

### D-2026-11-29-05 · Refuerzo de seguridad: operador único en la base, rol `onza` inerte, puerta de testers y pruebas de aislamiento

- **Fecha:** 2026-11-29 (America/Costa_Rica)
- **Persona:** Manu (encargo: acceso restringido desde backend y Supabase por rol; Mega Admin solo `admin.choliempresas@gmail.com`; sandbox solo para testers; sin tocar producción).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/brave-clarke-rqrbip` · commit de esta entrada. No se tocó `main` ni producción.
- **Auditoría (atacando `onza-dev` en vivo):** con un invitado anónimo se llamaron las 142 funciones públicas ejecutables por `authenticated` y se probaron las 29 tablas: ninguna función privilegiada devolvió datos, todas las tablas tienen RLS, no hay escritura directa y el invitado solo lee el menú público. Verificación del ID token, portal fijado por el despliegue y registro de sesión de Google ya eran correctos. **Brechas reales:** (1) `onza-dev` tenía **dos operadores** (`mega@onza.test` además del dueño): la lista solo tenía candado de escritura, no de cardinalidad; (2) `private.is_onza()` aceptaba la membresía heredada con rol `onza` (ninguna ruta la concede, pero era un camino a funciones de plataforma fuera del operador único); (3) el sandbox abría administrador y Mega Admin a cualquiera con la URL; (4) `/onza` respondía una pantalla de error genérica a un visitante en vez de 404.
- **Qué cambió:**
  - Migración **048**: índice único (una sola fila de operador), `OPERATOR_EMAIL_FIXED` (el correo solo puede ser el del dueño; el sandbox declara su excepción local con `onza.allow_sandbox_operator`) y `is_onza()` = operador con sesión de Google. Con su reversión.
  - Puerta de testers del sandbox: código `SANDBOX_ACCESS_CODE` (secreto del Worker, ≥16 caracteres, falla cerrado), comparación de tiempo constante y cookie httpOnly firmada de 12 h (`src/features/demo/server/tester-pass.ts`).
  - `/onza/*` se resuelve en el proxy como las páginas de plataforma (404 real). Documentado en `docs/seguridad-acceso.md`.
- **Fuera del repo:** en `onza-dev` se borró la fila `mega@onza.test` de la lista de operadores y se aplicó/registró la 048 (hash idéntico al archivo); la 048 está también en `pedidos` (hashes de funciones idénticos a `onza-dev`); secreto `SANDBOX_ACCESS_CODE` en `onza-sandbox`; sandbox y los tres `*-dev` republicados.
- **Verificado:** suite completa **84 archivos / 580 pruebas en verde** (nuevas: `tests/db/access-model.test.ts` con empleado, administrador de local, dueño de empresa A contra empresa B, membresía `onza` y cliente; `tests/demo/tester-gate.test.ts`; operador único en `platform-operator.test.ts`); `tsc` y `eslint` limpios. En vivo: segundo operador rechazado aun con el interruptor (`OPERATOR_EMAIL_FIXED` y clave duplicada); sin sesión, `/admin`, `/onza`, `/api/platform-admin/*` dan 404 y `/api/onza` 401; Google con credencial falsa 401, con alcance ajeno u origen ajeno 403; `/api/demo-session` 404 en los tres portales reales; sandbox: sin código o con uno falso no abre ningún rol, y con código solo Mega Admin llega a `/admin` y `/onza` (los demás roles 404).
- **No verificado:** inicio de sesión real con Google (necesita una cuenta de Google); MFA/TOTP de punta a punta; los permisos de empleado y administrador con identidades reales de Google (solo con sesiones simuladas en las pruebas de base de datos); Safari de iPhone.
- **Decisiones y riesgos residuales:** (a) **Los flags de contraseña de `onza-dev` siguen encendidos** hasta comprobar un inicio de sesión real con Google (la condición que pediste); el corte es una sentencia reversible, en `docs/seguridad-acceso.md`. (b) Auth de `onza-dev` permite sesiones anónimas y registro por correo: la API de gestión no tiene permiso para cambiarlo (`project_admin_write`); son inertes (RLS y `accounts_required`), se cierran en el panel de Supabase. (c) Las escrituras de economía (`/api/onza`) exigen al operador con Google pero **no** TOTP reciente: solo las operaciones de `platform_*` lo piden; extenderlo es una decisión de producto. (d) `rls_auto_enable()` (ayudante de plataforma de `onza-dev`) es ejecutable por `authenticated`; no hace nada útil al llamarlo.
- **Pendientes / siguiente paso:** PEN-046 (primer inicio de sesión real con Google; luego el corte de contraseñas).

### D-2026-11-29-04 · Sandbox completo y desplegado, causa real del error de Google y arreglo de `/panel` para el empleado

- **Fecha:** 2026-11-29 (America/Costa_Rica)
- **Persona:** Manu (autorizó cambiar sentencias SQL bloqueadas solo en `pedidos` si se demostraba equivalencia; pidió completar el entorno, desplegar y revisar Google).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/brave-clarke-rqrbip` · commit de esta entrada. No se tocó `main` ni producción.
- **Qué cambió:**
  - `pedidos` completo: migraciones **001–047**, `supabase/seed.sql` (4 locales, 17 productos, 13 puntos de entrega) y `supabase/sandbox/accounts.sql` con contraseñas aleatorias (no están en el repo; viven como secretos del Worker).
  - `onza-sandbox` desplegado en https://onza-sandbox.onza.workers.dev con `ONZA_ENV=sandbox`; entorno `sandbox` añadido a `wrangler.portales.jsonc` (KV `onza-sandbox-assets`).
  - **Causa real del error de Google:** `Referrer-Policy: no-referrer` en `next.config.ts`. Ahora `strict-origin-when-cross-origin` (prueba de regresión en `tests/security/referrer-policy.test.ts`). Se republicaron los tres Workers `*-dev`.
  - `/panel`: los roles `staff` y `kitchen` de una empresa iban a una pantalla de error (`org_summary` no los admite); ahora van a su barra.
- **Sustituciones de SQL en `pedidos` (todas con equivalencia comprobada):** (1) tres `drop trigger if exists` de la 034 omitidos (base vacía: no hacían nada); (2) `drop policy venues_read` + `create policy` → `alter policy` (el catálogo resultante es idéntico por hash a `onza-dev`); (3) `drop index if exists` de la 042 se ejecutó tal cual (no pidió confirmación). Ninguna restricción se eliminó ni se debilitó.
- **Verificado:** huellas del catálogo `pedidos` frente a `onza-dev`: tablas, columnas, políticas (14), disparadores (43), índices (159) **idénticos por hash**; funciones: 274 de 275 idénticas ignorando comentarios del cuerpo (diez difieren solo por líneas de comentario que mi preparación quitó) y `rls_auto_enable()` existe solo en `onza-dev` (ayudante de plataforma, no está en ninguna migración). Cuatro `POST /api/demo-session` → 200 con su destino; un rol inventado → 422. Navegador real: 18 pantallas del cliente, 5 del empleado, 10 del administrador y 15 de Mega Admin cargan (el selector «Demo · rol» aparece en los cuatro). Ciclo de pedido en el sandbox: pedir → el empleado acepta → preparando → listo → el cliente ve QR y código privado → el empleado valida el código → cobro en el local; el cobro quedó registrado y el sistema ofrece «Retomar entrega» sin cobrar dos veces. Google: los tres orígenes devuelven 302 y un origen no registrado 403; con la cabecera corregida `/gsi/button` responde 200 y se dibuja «Continuar con Google». **Suite completa: 82 archivos / 561 pruebas en verde**; `tsc` y `eslint` limpios.
- **No verificado:** inicio de sesión completo con una cuenta real de Google; la confirmación final de entrega de un pedido (la sesión de empleado que validó el código quedó bloqueada por diseño y mis sesiones nuevas no pueden entregarlo); el recorrido de Picnic (exige elegir mesa o retiro); TOTP; Safari de iPhone; nada de lo anterior contra producción.
- **Decisiones:** (a) no se apagaron los flags ni el correo de clientes en `onza-dev`: Google solo está probado hasta el botón. (b) El Worker usa el plan Free: ≈0,5 % de peticiones devuelven 503 por límite de recursos (15 de 3 065); no se cambió el plan. (c) `/admin/<local>` rechaza a Mega Admin («cuenta personal»): es la ruta heredada, comportamiento previo, no se tocó.
- **Cambios fuera del repo:** KV `onza-sandbox-assets` y Worker `onza-sandbox` (con 11 secretos) en Cloudflare; `*-dev` republicados; hosts `onza-sandbox.onza.workers.dev` y `rkovcljfefppaqfyfyux.supabase.co` permitidos en la red del entorno de Claude Code.
- **Pendientes / siguiente paso:** PEN-046 (iniciar sesión una vez con Google en cada portal; luego apagar los flags de `onza-dev`).

### D-2026-11-29-03 · Sincronizar 045–047, acceso demo de cuatro roles y verificación de Google (sandbox sin terminar)

- **Fecha:** 2026-11-29 (America/Costa_Rica)
- **Persona:** Manu (encargo: simplificar y ordenar, tres portales, Google libre/autorizado/exclusivo, demo aislado de cuatro roles con un clic, sin tocar producción).
- **IA:** Claude Code · claude-sonnet-5-5 (la auditoría previa con claude-haiku-5-5)
- **Rama y commits:** `claude/brave-clarke-rqrbip` · `81aedaa` y el commit de esta entrada. No se tocó `main` ni producción.
- **Hallazgo de la auditoría:** `onza-dev` tenía las migraciones 045 y 046 aplicadas que no estaban en el repo, y los flags de contraseña encendidos sin registro. Entorno oficial: repo `msalas0810/onza` (`main`) y `onza-dev` (`ukdjuubekpanizcmppod`).
- **Qué cambió:**
  - Migraciones **045** y **046** versionadas con su SQL exacto (MD5 idénticos al historial de `onza-dev`) y su reversión; **047** (nueva) revoca el permiso de ejecución de `private.configuration_demo_guard`, hallado por la prueba de permisos; aplicada en `onza-dev`.
  - Acceso demo de cuatro roles (cliente, empleado, administrador de negocio, Mega Admin) con selector para cambiar de rol (`src/features/demo/`). Solo existe con `ONZA_ENV=sandbox` exacto: variable vacía o distinta lo apaga.
  - Negocios: `/panel/acceso` es la única puerta; `/equipo/acceso` queda como alias; `/panel` envía al personal sin empresa a su barra. Cliente: Google siempre; el formulario de correo solo en el sandbox o con `CUSTOMER_EMAIL_LOGIN=true` (puesto en `clientes-dev` hasta que Google funcione). Se quitó el botón «Apple · Próximamente» y el componente `StaffLogin` sin uso.
  - Entorno `sandbox` en `wrangler.jsonc`, semilla de cuentas ficticias `supabase/sandbox/accounts.sql` (sin contraseñas en el repo), `docs/demo.md`.
- **Verificado:** `tsc` y `eslint` sin errores; pruebas nuevas de 045–046 (9) y del candado del demo (`ONZA_ENV=sandbox` exacto); **suite completa `vitest run`: 81 archivos / 560 pruebas en verde** (la corrida previa a 047 había fallado solo la prueba de permisos, corregida con 047); `npm run cf:build` correcto: bundle sin secretos, 2572,76 KiB de 3072. Sobre las URL públicas: los tres portales responden y piden acceso; el Client ID de Google está cargado y el servidor rechaza tokens falsos (`401`) y orígenes ajenos (`403`). En `pedidos`: bloques 1–3 aplicados y comprobados byte a byte.
- **No verificado:** ningún inicio de sesión real con Google (Google rechaza el origen: PEN-046); el demo (sin base completa ni Worker, PEN-047); TOTP; Safari de iPhone; que `/panel/acceso` enrute bien al personal con una sesión real.
- **Decisiones:** (a) no se apagaron los flags de `onza-dev` ni se retiró el correo de clientes: sin Google operativo dejarían a todos fuera. (b) No se eliminaron `/admin/[venueId]`, `/staff`, `/equipo`, `mustChangePassword` ni `/onza/*`: la cola de barra solo existe en el legado y no se probó paridad con `/panel`; `/onza/*` es parte de Mega Admin desde la 044. (c) El demo usa una base propia porque los flags de la 045 son de toda la base.
- **Cambios fuera del repo:** migración 047 aplicada y registrada en `onza-dev`; migraciones 001–018 aplicadas en `pedidos` (proyecto vacío elegido por Manu). Nada en Cloudflare.
- **Pendientes / siguiente paso:** PEN-046 (Manu: orígenes de Google) y PEN-047 (aprobar la confirmación de Supabase y terminar el sandbox).

### D-2026-11-29-02 · Unificar todo en `main` y respaldar antes del plan maestro

- **Fecha:** 2026-11-29 (America/Costa_Rica)
- **Persona:** Manu (encargo: examinar Onza, una sola versión sin ramas, limpiar, cuentas demo fáciles, mejorar UX, mega admin y plan para dejarla lista para inversionistas).
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `claude/keen-ptolemy-mvwr23` creada desde `feat/portales` (`4c3536b`) · `9ccc9d2` (Vercel apagado) y el commit de esta entrada; entra a `main` por PR.
- **Hallazgo:** `main` (`20c8cac`) estaba detrás de la base: `onza-dev` tiene 001–044 y `feat/portales` contiene todo `main` más Workers, juego, mega admin, portales, Google y 039–044 (0 commits atrás). Decisión de Manu: `feat/portales` pasa a ser `main`. No entran las ramas de invitado, `claude/kind-cannon-4gv720` ni `feat/mapa-interactivo` (chocan con el blueprint §0 y con 025/026); quedan en tags `archive/*`.
- **Respaldo:** exportación lógica de 108 tablas (`public`, `private`, `auth`, `storage`) de `onza-dev` por la Management API, fuera del repo (contiene cuentas de Auth; no versionar). Conteos: 44 usuarios, 63 pedidos, 9 locales, 0 empresas.
- **Plan:** `docs/plan-maestro.md` (etapas 0–11; decisiones de Manu: una URL en Cloudflare, contraseña con flag para la demo, juego simplificado en Perfil, reset de datos con respaldo).
- **Verificado:** `npm run typecheck`, `npm run lint` (0 errores, 2 avisos) y `vitest run` 79 archivos / 544 pruebas sobre `4c3536b`.
- **No verificado:** build de Next y CI de esta punta (corre en el PR).
- **Bloqueos del entorno:** el proxy de git solo permite subir a la rama de sesión: los tags `archive/*` y el borrado de ramas remotas quedan como comandos para Manu. El repo sigue **público**: no se escriben contraseñas en el repo hasta que sea privado.

### D-2026-11-29-01 · Operación comercial: inventario, comisiones, finanzas, canje, referidos, pedidos anticipados y economía del operador (039–044)

- **Fecha:** 2026-11-29 (America/Costa_Rica)
- **Persona:** Manu (encargo: auditar y completar solo lo que falta para operar comercialmente, sin tocar producción)
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `feat/portales` · `bfea2d8`, el commit de la 044 y el de esta entrada. No se tocó `main` ni producción.
- **Qué cambió:** migraciones **039** inventario (anti-sobreventa), **040** comisiones/suscripciones/facturas internas, **041** finanzas y conciliación, **042** canje de puntos y referidos, **043** pedidos anticipados, **044** el operador entra a `/onza`. Pantallas: `/panel/inventario`, `/panel/ventas`, `/admin/finanzas`, canje en el checkout, tarjeta de referidos, hora de retiro y etiqueta «Programado» en la cola. Detalle en `docs/Onza-Operacion-comercial.md`.
- **Verificado:** `vitest run` 80 archivos, todo en verde; `tsc` y `eslint` sin errores; reversiones probadas dos veces. En `onza-dev` (conteos antes/después iguales: 60 pedidos, 9 locales, 41 productos, 42 usuarios): 039–044 aplicadas con su historial; `scripts/verify-comercial-live.mjs` 11/11 con sesiones reales. Tres Workers republicados y comprobadas las rutas por portal y la puerta de `/onza` y `/admin/finanzas` con sesiones reales.
- **No verificado:** las pantallas nuevas en un navegador (el Chromium de Playwright de este entorno no coincide con la versión); cobros con proveedor real; el inicio de sesión real con Google (los orígenes siguen sin autorizar, PEN-035); lo escrito por la 042 con datos reales de canje (probado en PGlite, no en vivo).
- **Decisiones:** triggers y envoltorios en lugar de reescribir `onza_command`; el canje reduce el cobro por triggers BEFORE UPDATE; el pedido anticipado nace autorizado y entra a la cola `anticipación` minutos antes de la hora; los avisos de «security definer ejecutable» del asesor de Supabase siguen el mismo patrón de los RPC anteriores (cada uno comprueba rol adentro).
- **Cambios fuera del repo:** migraciones 039–044 aplicadas en `onza-dev` por la Management API; Workers `*-dev` republicados (assets en KV); producto temporal de la verificación archivado, cuentas temporales borradas.
- **Pendientes / siguiente paso:** PEN-035 (Manu) y PEN-042 a PEN-045.

### D-2026-11-28-04 · Google como único acceso real: verificación del ID token en el servidor, migraciones 037–038 y empleados sin contraseña

- **Fecha:** 2026-11-28 (America/Costa_Rica)
- **Persona:** Manu (encargo: los tres portales operativos con Google; Mega Admin solo `admin.choliempresas@gmail.com`; Negocios solo con correos autorizados por cada establecimiento; Clientes con cualquier cuenta de Google; completar PEN-036 y PEN-037).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `feat/portales` · commit de esta entrada. No se tocó `main` ni producción.
- **Alternativas revisadas antes de concluir un bloqueo:** las herramientas MCP de Supabase no tienen configuración de autenticación; `gcloud` no tiene credenciales; el token de Management API lee pero no escribe (`project_admin_write`); ninguna herramienta puede crear un cliente OAuth de Google. Por eso se descartó el Google nativo de Supabase (exige activar el proveedor y fijar redirecciones) y se verifica el ID token de Google en el servidor: no necesita client secret ni redirecciones.
- **Hallazgo clave (prueba real contra `onza-dev`):** Supabase reescribe `app_metadata.provider` a `email` al emitir una sesión por enlace, y el `amr` queda `otp`. El claim de proveedor no sirve; la barrera es una **sesión registrada** (`private.google_sessions`, atada al `session_id` del token) que solo el backend registra después de verificar a Google.
- **Qué cambió:** migraciones **037** (tabla de sesiones de Google, `is_staff`/`is_onza` exigen sesión de Google, `business_login_allowed`, `register_google_session`, `auth_user_id_by_email`) y **038** (`org_my` y `org_scope` leían `org_memberships` sin la barrera: un dueño con contraseña veía su panel; hallado por la prueba en vivo y cerrado) con reversiones probadas. `POST /api/auth/google` (+ `/nonce`): origen, nonce de un solo uso, firma/emisor/audiencia/vigencia/correo verificado, política **del portal** (admin = solo el operador; negocios = membresía o invitación pendiente, sin crear cuentas ajenas; clientes = abierto), vínculo seguro de cuentas (una cuenta de correo sin confirmar se confirma y su contraseña se reemplaza por una aleatoria) y sesión registrada. Botón de Google en los tres portales y en la aceptación de invitaciones; **PEN-036:** se eliminaron el alta con contraseña temporal, `/api/team/password`, el cambio de contraseña, `/equipo/clave` y la activación de invitaciones con contraseña (`/api/panel/invitations/accept`); el personal entra solo con Google por invitación (`/panel/personal`). **PEN-037:** `verify-accounts-demo.mjs` se eliminó; `verify-platform-local.mjs` y `verify-portales.mjs` usan sesiones reales/del simulador; nuevos `verify-google-gates-live.mjs` y `scripts/lib/real-session.mjs`.
- **Verificado:** `vitest run` 72 archivos / 493 pruebas; `tsc` y `eslint` sin errores. En `onza-dev` (con respaldo previo a 036, 037 y 038, fuera del repo): `verify-google-gates-live.mjs` 22 comprobaciones con sesiones reales (operador con Google entra y la acción sensible exige segundo factor; sesión no registrada, contraseña y otra cuenta de Google reciben `NOT_FOUND`; negocio A no ve ni consulta al B; RPC de datos con sesión no registrada = `NOT_FOUND`; nadie puede registrarse a sí mismo como Google). En vivo sobre las tres URL: `verify-portales.mjs` 54 comprobaciones (404 cruzados, accesos permitidos y denegados de cada portal, aislamiento entre dos negocios, invitaciones de un solo uso y atadas al correo, empleado con contraseña sin acceso, pedido completo Clientes → Negocios → Clientes). Con un Client ID temporal (ya retirado) se comprobó que la ruta rechaza token falsificado, `alg=none`, sin nonce, origen ajeno y pantalla de otro portal. `verify-platform-local.mjs`: 33 comprobaciones.
- **No verificado:** **el inicio de sesión real con la ventana de Google** (no existe aún el cliente OAuth: el botón muestra «Acceso con Google no disponible» y la ruta responde 503); TOTP real del operador; `verify-local-flow.mjs` conserva comprobaciones antiguas que ya fallaban en la sección de entrada/barra (p. ej. «Otro Bar queda en Cerrados», «La barra recibe el pedido…») y su sección de equipo reescrita no llegó a ejecutarse; la copia limpia del commit anterior no arrancó, así que no se pudo atribuir.
- **Decisiones:** (a) `SUPABASE_SERVICE_ROLE_KEY` también está ahora en el Worker de clientes (hace falta para vincular la cuenta y emitir la sesión): ampliación consciente de la superficie, acotada a una sola ruta. (b) El formulario de correo y contraseña de **clientes** se conserva (cuentas anteriores); se puede retirar cuando se decida. (c) El shim local registra sus sesiones como lo hace el backend (solo simulador). (d) Nadie borra la cuenta del operador ni su correo: el recuperar-contraseña dejó de ser un camino (PEN-032 obsoleto).
- **Cambios fuera del repo:** `GOOGLE_CLIENT_ID` temporal puesto y retirado de los tres Workers; secreto `SUPABASE_SERVICE_ROLE_KEY` añadido a `onza-clientes-dev`; migraciones 037–038 aplicadas en `onza-dev` y registradas.
- **Pendientes / siguiente paso:** PEN-035 (único paso que necesita a Manu), PEN-038 a PEN-041.

### D-2026-11-28-03 · Acceso con Google en los tres portales (migración 036) y bloqueo de configuración de autenticación

- **Fecha:** 2026-11-28 (America/Costa_Rica)
- **Persona:** Manu (encargo: Google como único acceso de Mega Admin y de Negocios; clientes con Google; sin contraseñas de Onza ni recuperación en estos flujos).
- **IA:** Claude Code · claude-sonnet-5-5 (cambio a claude-haiku-5-5 al final de la sesión)
- **Rama y commits:** `feat/portales` · commit de esta entrada (ver `git log`).
- **Auditoría:** el proveedor Google estaba **apagado** en `onza-dev` (sin client ID). `site_url` y `uri_allow_list` apuntaban al demo de Vercel, no a los portales (por eso el correo de recuperación no llevaba a ninguno). El token de Management API **no tiene `project_admin_write`**: no se pudo cambiar la configuración de autenticación ni desde la API ni desde el MCP.
- **Qué cambió:** migración **036** (+ reversión): `private.auth_is_google()` lee `app_metadata.provider` (lo fija el servidor, no el usuario). El operador (`is_platform_operator`) y las membresías de empresa (`org_role`, `org_venue_access`) exigen Google; una sesión con contraseña o con otro proveedor es denegada aunque el correo esté verificado. Pantallas: Mega Admin y Negocios muestran solo «Continuar con Google» (sin contraseña ni recuperación); clientes activa el botón de Google (Apple sigue «Próximamente»). Helper `src/lib/auth/google.ts`.
- **Hallazgo de seguridad al escribir la prueba:** `private.org_role` no es ejecutable por `authenticated` (correcto); la prueba mide lo que ve la sesión por RLS.
- **Verificado:** `vitest run tests/db` → 22 archivos / 201 pruebas (nuevas `tests/db/google-only.test.ts`: operador con contraseña denegado, proveedor `apple` denegado, membresía con `email` no ve su empresa y sí con Google, `user_metadata` no falsea el proveedor); `vitest run tests/platform tests/lib tests/account` → 11 / 92; `tsc` y `eslint` sin errores. En `onza-dev`: respaldo lógico previo (`backup/onza-dev-2026-11-28-pre-036.json`, fuera del repo), migración 036 aplicada y registrada (36 migraciones), `auth_is_google` no ejecutable por `authenticated`. En vivo: los tres portales publicados muestran «Continuar con Google»; Mega Admin sigue 404 sin sesión; `GET /auth/v1/authorize?provider=google` responde **400** (proveedor apagado, esperado).
- **No verificado:** el flujo real de Google (no se puede completar mientras el proveedor esté apagado); TOTP real; redirecciones reales de vuelta a cada portal; denegación en vivo con cuenta autenticada (las pruebas la cubren en base de datos).
- **Decisiones:** (a) el proveedor del token es la fuente de verdad, no `user_metadata`. (b) No se borró el correo/contraseña de clientes (flujo existente). (c) El acceso heredado de personal por contraseña (`/equipo/acceso`, membresías de local) **sigue activo**: exige decisión porque hoy opera el local.
- **Pendientes / siguiente paso:** PEN-035 a PEN-037.

### D-2026-11-28-02 · Tres portales (Clientes, Negocios, Mega Admin) sobre `onza-dev`, publicados para prueba

- **Fecha:** 2026-11-28 (America/Costa_Rica)
- **Persona:** Manu (encargo: tres portales web independientes sobre la misma infraestructura, en desarrollo, con respaldo previo y versión de prueba en internet).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `feat/portales` (une `feat/unificado` y `feat/mega-admin`) · commits en la rama; no se tocó `main` ni producción.
- **Qué cambió:** `ONZA_PORTAL` hace que cada Worker sirva solo las rutas de su portal (404 para lo ajeno; raíz de negocios → `/panel`, de admin → `/admin`); enlaces entre portales con `portalHref`; `/panel` salió del marco de consumidor; entornos `*-dev` de Wrangler; en la sesión de Claude Code se publicaron con assets en KV (`wrangler.portales.jsonc`). En `onza-dev`: respaldo lógico y migraciones **033–035** aplicadas (historial: 35); cuenta del operador creada (contraseña aleatoria descartada; se define con recuperar contraseña).
- **Hallazgos corregidos:** `/api/delivery` es del checkout del cliente y del personal (estaba asignada solo a negocios); enlaces cruzados (`¿Sos personal?`, `Acceso para clientes`, `/onza`, sesión activa) apuntaban a rutas de otro portal; `/panel` mostraba la navegación de consumidor.
- **Verificado:** `vitest run` 69 archivos / 453 pruebas antes del último ajuste (más `tests/platform/portal.test.ts`, 39 pruebas); en `onza-dev`: conteos iguales antes y después (9 locales, 44 pedidos, 32 usuarios), 35 migraciones, RLS en todas las tablas, operador inaccesible para `anon`/`authenticated`; sobre las URL públicas con Chromium: `verify-portales.mjs` 33/33 y `verify-portales-flujo.mjs` (cliente pide con pago simulado en Clientes → personal acepta y marca listo en Negocios → el cliente lo ve) OK.
- **No verificado:** TOTP real y revocación de sesión contra Supabase (las acciones sensibles del operador no se ejercieron en vivo; el asistente de nueva empresa solo se probó en local); activación de invitaciones con la clave de servicio; subdominios propios (Vercel inalcanzable, sin zona en Cloudflare); Safari de iPhone. Los pedidos de prueba quedaron en Patio Central (pago simulado).
- **Decisiones:** (a) mismo build con `ONZA_PORTAL` en vez de tres apps (se reutiliza todo). (b) `*.workers.dev` en lugar de subdominios: son URL de desarrollo. (c) Respaldo = exportación lógica (JSON de `public`, fuera del repo): el proyecto no tiene copias automáticas ni PITR. (d) Datos de prueba (empresa QA, cuentas, local listado) se retiraron; la cuenta QA de negocio no se pudo borrar (restricción por referencias) y quedó bloqueada con clave rotada.
- **Cambios fuera del repo:** hosts de `onza-*-dev.onza.workers.dev` y del proyecto `onza-dev` permitidos en la red del entorno; Workers `onza-clientes-dev`, `onza-negocios-dev`, `onza-admin-dev` y el KV `onza-dev-portales-assets` en la cuenta de Cloudflare.
- **Pendientes / siguiente paso:** PEN-031 a PEN-034. Manu: abrir el portal admin, usar «recuperar contraseña» para el correo del operador y activar TOTP.

### D-2026-11-28-01 · Mega admin (superadministrador de un solo correo) y panel de empresa

- **Fecha:** 2026-11-28 (America/Costa_Rica)
- **Persona:** Manu (encargo: panel de superadministrador para operar un SaaS multiempresa, accesible solo para `admin.choliempresas@gmail.com`, y panel de empresa).
- **IA:** Claude Code · claude-sonnet-5-5 (parte con claude-haiku-5-5)
- **Rama y commits:** `feat/mega-admin` (nueva, sale de `claude/eloquent-hamilton-rw4w0y`) · hash en el commit de esta entrada. No se tocó `main`.
- **Qué cambió:** migraciones **033–035** con su reversión en `supabase/rollbacks/`: operador único con comprobación en la base (correo verificado = correo del token = correo vigente), segundo factor de 15 minutos para toda acción, auditoría de solo inserción; empresas, estado de locales, membresías de 8 roles, invitaciones por hash (7 días, un solo uso) y clientes con seudónimo por empresa, todo con RLS; funciones del panel y de la empresa. Capa de aplicación: guard por petición (404 / `SESSION_REVOKED` / `REAUTH_REQUIRED`), registro de denegaciones sin token, **inventario de rutas con denegación por defecto** (en el proxy y en una prueba), API `/api/platform-admin/*` y `/api/panel/*`. Interfaz en `/admin/*` (resumen, asistente de 4 pasos, empresas, establecimientos, usuarios, auditoría, seguridad) y `/panel/*` (resumen, clientes, menú, horarios, personal, activación de invitación). Detalle, criterios y limitaciones en `docs/Onza-Mega-admin.md`.
- **Hallazgos corregidos en el camino:** (1) las páginas del panel respondían HTTP **200** a quien no es operador porque `notFound()` llega con la respuesta ya iniciada (el `loading.tsx` global): ahora la decisión se toma en el proxy y es un 404 real; (2) las funciones validaban la entrada antes de comprobar al operador, lo que delataba su existencia con un error distinto a `NOT_FOUND`: ahora la comprobación es lo primero que se evalúa; (3) la política de `venues` obligaba a dar al rol anónimo siete funciones: se redujo a un único predicado, y la prueba de permisos existente lo detectó; (4) varias ambigüedades variable/columna de plpgsql; (5) el inicio de sesión del operador podía quedar colgado si fallaba la consulta del nivel de verificación.
- **Verificado:** `npm run typecheck`, `npm run lint` (0 errores), `npx vitest run` → 65 archivos / 407 pruebas (nuevas: operador 11, organizaciones 8, funciones 22, reversión 2, guard y API 14, inventario de rutas 6, validación por país 5; ampliada la de permisos y la política de acceso). Recorrido con **navegador real** (`scripts/verify-platform-local.mjs`, 33 comprobaciones, dos corridas en frío): 404 reales en las 10 rutas del panel para sin sesión, consumidor, administrador de local, barra y otro correo verificado; inicio de sesión del operador; asistente completo con validación de cédula jurídica y teléfono; publicar y suspender con confirmación y motivo; auditoría con IP y petición; invitación con contraseña elegida por la persona, un solo uso y panel de empresa; quien pertenece a una empresa recibe 404 en el panel de plataforma y su API; sin desbordes en 390 px. El entorno local de pruebas (`scripts/local-shim`) ahora emite tokens con correo verificado y, solo con `SHIM_MFA_EMAILS`, un segundo factor simulado.
- **No verificado:** **nada se aplicó ni se desplegó en ninguna base remota** (no se autorizó); el segundo factor real (TOTP del proveedor), la revocación real de sesiones y la activación de invitaciones con la clave de servicio no se probaron contra Supabase real, solo contra el entorno local y con simulaciones; iPhone y Android físicos; el panel en Cloudflare o Vercel.
- **Decisiones:** (a) el panel vive en `/admin` (estático) y convive con `/admin/[venueId]` (uuid); la API en `/api/platform-admin`. (b) `/admin/acceso` es la única ruta visible sin ser operador. (c) El acceso anterior por rol `onza` (`/onza`, `/api/onza`, `/api/platform`) **no se tocó**: queda listado como `legacy-onza` en el inventario; no cumple «un solo correo» y hay que decidir si se retira (PEN-028). (d) Editar menú y plano desde la plataforma queda en solo lectura (PEN-029). (e) Sin servicio de correo: los enlaces de invitación se copian a mano.
- **Pendientes / siguiente paso:** PEN-028 a PEN-030. Para activarlo: respaldar `onza-dev`, aplicar 033–035 y confirmar que el correo del operador existe y está verificado.

### D-2026-11-27-10 · Unificar la Fase 1 con la rama del juego en `feat/unificado`

- **Fecha y hora:** 2026-11-27 18:47 (America/Costa_Rica)
- **Persona:** Manu (encargo: «pushea todo al git y que todo quede unificado»; eligió rama de integración sin tocar `main`, botones demo apagados por defecto y confirmó que la otra sesión había terminado).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `feat/unificado` = `feat/workers` (`340c2cc`) + merge de `claude/eloquent-hamilton-rw4w0y` (`6e027e3`). `main` no se tocó.
- **Qué cambió:** quedan juntos la Fase 1 y la fidelización, monedas, XP, avatares, tienda, importador CSV y ONZA Social (028–032). Entre las dos versiones de Workers queda la de la Fase 1 (assets estándar, `cf:build` que filtra secretos y su guardia); se quitaron `cloudflare/worker.js` (assets desde KV, un atajo para el proxy de la sesión remota), `scripts/cloudflare-upload-assets.mjs` y los scripts `cf:upload-assets` y `cf:deploy`. De la otra rama se conserva `AVATAR_ASSET_ORIGINS` en la CSP. El acceso demo ahora exige `DEMO_LOGIN_ENABLED=true` además de `DEMO_MODE=true`, y ningún despliegue lo activa.
- **Corrección del diario:** las dos ramas usaron IDs repetidos. Hay dos `D-2026-11-27-06` («Migrar el hosting…», de la rama del juego, y «Quitar lo de demo…», de `main`) y dos `D-2026-11-27-07` (Fase 1 y «Cuentas demo…»). No se renumeraron entradas. En la tabla de pendientes, los `PEN-015` a `PEN-019` **de las entradas de la rama del juego** pasan a ser `PEN-020` a `PEN-024`; los que citan las entradas de `main` y de la Fase 1 no cambian. En D-2026-11-27-08 (secrets) se redactó una contraseña escrita en claro; es el único texto previo editado.
- **Verificado:** `npm run check` (61 archivos / 351 pruebas y build); `npm run db:types:offline` sin cambios en los tipos; `npm run cf:build` con `.env.local` presente: sin secretos en el bundle y 2458,63 KiB gzip de 3072. En workerd local contra el shim, que carga 028–031: `verify-entrega-lugar` 43/43, `verify-entrega-mapa` 51/51, `verify-admin-noche` 17/17 y `verify-amigos-actividad` 26/26, sin errores en el log; `/api/demo-session` → 404 y sin botones demo en `/acceso` ni `/equipo/acceso`.
- **No verificado:** las pantallas nuevas del juego en navegador; la 032 (Storage) en el shim; el código de la rama del juego no se revisó línea por línea (solo pasa sus pruebas y las de la Fase 1); el estado real de `onza-dev` y del Worker `onza-demo`; despliegue en Cloudflare; CPU por petición; teléfonos físicos.
- **Pendientes / siguiente paso:** PEN-025 y PEN-026 primero. Después, revisar el PR. Integrarlo a `main` publica en Vercel Production el juego completo.

### D-2026-11-27-07 · Fase 1: Onza compila y corre en Cloudflare Workers (sin desplegar)

- **Fecha y hora:** 2026-11-27 15:21 (America/Costa_Rica)
- **Persona:** Manu (encargo: plan de Workers, limpieza, personaje y noche social; aprobó el plan con ajustes y pidió ejecutar solo la Fase 1).
- **IA:** Claude Code · plan con claude-opus-5-5, ejecución con claude-sonnet-5-5
- **Rama y commits:** `feat/workers` · `82d01cc` (plan), `2ad5127`, `573bdf9`, `b5e5cb9`, `3445281`; esta entrada va en el commit siguiente. `main` no se tocó.
- **Qué cambió:** la app se empaqueta con `@opennextjs/cloudflare` 1.20.19 y `wrangler` 4.169.0, con entornos `preview` y `production` (`npm run cf:*`). El origen permitido sale solo de `APP_ORIGIN`, el ID de correlación usa `cf-ray`, la CSP ya no abre la barra del Preview de Vercel y se borraron `vercel.json`, `configure-vercel-env.mjs` y `verify-vercel-demo.mjs`. Vercel sigue desplegando por su integración con Git. Sin cambios de base de datos ni migraciones (R4: no aplica).
- **Hallazgo de seguridad:** `opennextjs-cloudflare build` copia **todos** los valores de `.env*` a `.open-next/cloudflare/next-env.mjs`, que viaja dentro del Worker. En la primera compilación local quedaron ahí las variables de `.env.local`, incluida la `service_role`. **No se desplegó ni se subió nada.** Ahora `scripts/cf-build.mjs` deja solo las `NEXT_PUBLIC_*`, busca los secretos en todo el bundle y borra la salida ante cualquier fallo; `scripts/cf-guard.mjs` hace que `wrangler` rechace un bundle armado a mano (comprobado).
- **`proxy.ts`:** se queda como está. El adaptador lo soporta como middleware de Node, marcado **experimental**; funcionó en workerd local. Plan B, no aplicado: `src/middleware.ts` en edge.
- **Node en Workers:** el ticket de retiro (`node:crypto`, AES-256-GCM) y el QR de servidor (`qrcode.toDataURL`) funcionan sin cambios con `nodejs_compat`.
- **Tamaño:** 2364,96 KiB gzip en local y 2364,42 KiB en CI, de 3072 KiB del plan Free (quedan unos 707 KiB).
- **Archivos clave:** `wrangler.jsonc`, `open-next.config.ts`, `scripts/cf-build.mjs`, `scripts/cf-guard.mjs`, `scripts/configure-workers-secrets.mjs`, `scripts/lib/worker-env.mjs`, `public/_headers`, `.github/workflows/`, README «Despliegue».
- **Verificado:** `npm run check` (54 archivos / 268 pruebas y build). CI del push en verde: run 46069266701 (`checks`, `security`, `supabase-integration`, `workers-build`). `npm run cf:build` con `.env.local` presente: 7 secretos buscados, ninguno en el bundle. En **workerd local** contra `scripts/local-shim`: `verify-entrega-lugar` 43/43, `verify-entrega-mapa` 51/51, `verify-admin-noche` 17/17 y `verify-amigos-actividad` 26/26 (login, pedido, barra, ticket con QR y entrega con código), sin errores en el log del Worker; hoja de QR del admin con 34 PNG válidos; headers en un estático y en `/api/health`; POST con origen ajeno → 403; `opennextjs-cloudflare preview` lee `.dev.vars.preview` y no `.env.local`. `scan-secrets` sin hallazgos.
- **No verificado:** despliegue real en Cloudflare; CPU por petición y el tope de 10 ms del plan Free (en local no se aplica); `wrangler tail`; recorrido en un Worker de preview; `verify:hosted:*` y `verify-dominio-picnic` contra Workers (escriben en `onza-dev` y no se corrieron); `verify:hosted:*` tampoco contra Vercel; `configure-workers-secrets.mjs` contra una cuenta real (solo su validación, con pruebas); el workflow `Deploy Workers` (apagado hasta crear la variable); Realtime y Storage desde el Worker (el shim no los tiene; el navegador se conecta directo a Supabase); teléfonos físicos. El despliegue Preview de Vercel de esta rama no se revisó.
- **Decisiones:** plan Free primero (Manu); si no alcanza, se pregunta antes de pasar a pago. `verify-local-flow` falla 2 controles igual con `next start`, así que se usaron los cuatro recorridos vigentes; solo se le agregó `SHIM_PORT`. No se detuvo un shim de una sesión anterior que seguía en el 54321: se usó el 54323. La reversión de «pedir no crea check-in» (ahora: borrador privado) quedó aprobada para la Fase 4 y todavía no está implementada.
- **Pendientes / siguiente paso:** pasos manuales del README y PEN-017. La Fase 2 espera el aviso de Manu.

### D-2026-11-27-09 · Fidelización, Avatar Coins, XP, tienda de avatares y ONZA Social

- **Fecha:** 2026-11-27 (America/Costa_Rica)
- **Persona:** Manu (encargo: plataforma social de bares con cashback, Avatar Coins, tienda de avatares, importador CSV y siete funciones sociales, sin diseños definitivos).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `claude/eloquent-hamilton-rw4w0y` · hash en el commit de esta entrada. No se tocó `main`.
- **Qué cambió:** tres sistemas independientes con libros append-only: **cashback** (puntos con valor, 1 punto = ₡1, rescatado de `claude/kind-cannon-4gv720` y renumerado a 028), **Avatar Coins** y **XP** (029). Avatares con 12 ranuras, catálogo con `sku`, inventario, tienda y equipado (030) con **importador CSV** (vista previa exacta, aplicar, historial; las compras se conservan al actualizar por `sku`). Social (031–032): ranking entre amigos y por bar, mapa de bares desbloqueables por visita verificada, «quién está en el bar» con avatares y privacidad, Drink Stories (bucket privado, reportes, moderación) y el modelo de «enviar un trago». Pantallas de cliente (`/juego`, `/avatar`, `/tienda`, `/ranking`, `/bares`, `/historias`), pestaña «Fidelización y social» del local y `/onza/economia`, `/onza/catalogo`, `/onza/moderacion`. Detalle y reglas en `docs/Onza-Juego-y-economia.md`.
- **Hallazgos corregidos en el camino:** (1) una función interna `private.coin_grant` era ejecutable por cualquier cuenta autenticada (default PUBLIC de las funciones nuevas): se revoca explícitamente en cada migración y hay pruebas que lo comprueban; (2) las expresiones regulares de PostgreSQL no admiten `{3,500}` (rechazaba toda referencia de diseño); (3) las rutas nuevas quedaban visibles sin sesión: se agregaron a `CUSTOMER` en `access-policy.ts`; (4) los triggers de economía podían bloquear una entrega si fallaban: ahora son a prueba de fallos.
- **Base de datos:** migraciones 028–032 aplicadas en `onza-dev` (cada una en una transacción) y registradas en el historial. Antes y después: los conteos de las tablas existentes no cambiaron. RLS en todas las tablas nuevas, sin permisos directos, funciones internas no ejecutables por el cliente, bucket `stories` privado. Hay 13 artículos provisionales (`prov_*`).
- **Verificado:** `npm run typecheck`, `npm run lint` (0 errores), `vitest run` 58 archivos / 338 pruebas (nuevas: 21 de economía, 18 de tienda e importador, 16 de social y almacenamiento, 8 del parser CSV, 18 del cimiento de cashback, más las rutas en la política de acceso). Asesor de seguridad de Supabase sin hallazgos críticos nuevos. En vivo en `onza-demo.onza.workers.dev`: login demo, las 7 pantallas del cliente cargan con datos reales, errores en español, 403 sin `Origin`, comandos de ONZA negados a un cliente. Administración de ONZA probada contra la base real dentro de una transacción revertida: configuración, vista previa del CSV (1 crear, 1 actualizar, 1 error, catálogo intacto) y rechazo a un cliente.
- **No verificado:** compra de un artículo, equipado y ganancias con un pedido entregado de punta a punta en el demo (cubierto por pruebas de base, no por navegador); subida real de una historia a Storage; tablero de ranking con varias cuentas; pantallas de ONZA y de la pestaña del local en navegador (compilan y sus RPC están probadas, sin recorrer); iPhone y Android físicos.
- **Decisiones:** (a) las monedas y el XP se otorgan al **entregar** (no al cobrar); el cashback sigue al **cobrar**. (b) Visita verificada = pedido entregado, no check-in. (c) Rankings por bar opt-in. (d) Comprar monedas solo con pago simulado (`assertMockPayments`); BAC sigue sin configurar. (e) **Enviar un trago queda apagado** (`social_gifts_available=false`): cobrar y crear el pedido exige cambiar `onza_command`, reservado a una etapa autorizada. (f) Los diseños no bloquean nada: el SVG provisional se reemplaza por `asset_ref`/`preview_ref` del CSV.
- **Pendientes / siguiente paso:** ver PEN-015 a PEN-019. Primero: probar a mano el recorrido con una cuenta y un pedido entregado, y aprobar el diseño del pedido regalado.

### D-2026-11-27-08 · Secrets de cuentas demo cargados en el Worker de Cloudflare

- **Fecha:** 2026-11-27 (America/Costa_Rica)
- **Persona:** Manu (pasó las credenciales en el chat y pidió dejar activos los botones demo).
- **IA:** Claude Code · claude-haiku-5-5
- **Rama y commits:** `claude/eloquent-hamilton-rw4w0y` · hash en el commit de esta entrada.
- **Qué cambió:** en el Worker `onza-demo` se cargaron como secrets `DEMO_CUSTOMER_*`, `DEMO_BARTENDER_*`, `DEMO_ADMIN_*` y `PICKUP_TOKEN_ENCRYPTION_KEY` (reemplaza la clave generada en D-2026-11-27-06, así los tickets de retiro de `onza-dev` vuelven a poder abrirse). No se guardaron valores en el repo.
- **Verificado:** `POST /api/demo-session` con `Origin` del Worker devuelve 200 para cliente, bartender y admin.
- **No verificado:** el recorrido en el navegador después del login (destino de cada rol); Vercel no tiene estas variables.
- **Pendientes:** rotar la clave de servicio, la clave de cifrado de retiro y las contraseñas demo, porque aparecieron en el chat. Cambiar la contraseña demo publicada (redactada acá; sigue en el historial de git) por contraseñas nuevas.

### D-2026-11-27-11 · Cuentas demo en la pantalla de acceso (ID corregido; antes D-2026-11-27-07, repetido)

- **Fecha:** 2026-11-27 (America/Costa_Rica)
- **Persona:** Manu (encargo: agregar la opción de cuentas demo sin quitar los accesos actuales; no entrar como invitado).
- **IA:** Claude Code · claude-haiku-5-5 (la implementación se hizo en sesión con claude-sonnet-5-5)
- **Rama y commits:** `claude/eloquent-hamilton-rw4w0y` · hash en el commit de esta entrada. No se tocó `main`.
- **Qué cambió:** en `/acceso` aparece «Entrar como cliente demo»; en `/equipo/acceso`, «Entrar como bartender demo» y «Entrar como admin demo». Solo se muestran con `DEMO_MODE=true`. Los formularios de correo y contraseña y los proveedores siguen igual. Las credenciales quedan en el servidor: el botón llama a `POST /api/demo-session` con un rol; no hay invitado.
- **Archivos clave:** `src/app/api/demo-session/route.ts`, `src/features/demo/server/demo-accounts.ts`, `src/features/demo/components/demo-login.tsx`, `src/app/acceso/page.tsx`, `src/app/equipo/acceso/page.tsx`.
- **Otros cambios:** `.open-next/**` excluido del lint (el lint marcaba 1974 errores solo en el build generado); `.open-next`, `.wrangler` y `.dev.vars` en `.gitignore`.
- **Verificado:** `npm run typecheck` (sin errores); `npm run lint` (0 errores, 2 advertencias); `vitest run tests/` 52 archivos / 257 pruebas OK; `opennextjs-cloudflare build` OK; despliegue en `onza-demo.onza.workers.dev`. En vivo: `/acceso` muestra los botones; `POST /api/demo-session` sin `Origin` da 403, con rol inválido 422 y, sin credenciales cargadas, 503 `DEMO_NOT_CONFIGURED`.
- **No verificado:** entrar de verdad con las cuentas demo en Cloudflare (faltan sus secrets); en Vercel no se desplegó este cambio ni se cargaron las variables `DEMO_*`; prueba en iPhone/Android.
- **Pendientes / siguiente paso:** cargar `DEMO_CUSTOMER_*`, `DEMO_BARTENDER_*` y `DEMO_ADMIN_*` como secrets del Worker (`wrangler secret put`) y en Vercel si se quiere el mismo comportamiento allí; luego probar cada botón.
- **Nota:** `AGENTS.md` pide no lanzar producción con accesos públicos de demo; estas cuentas quedan activas solo mientras `DEMO_MODE=true`, que hoy está en el demo público. Decidir si se apaga para producción real.

### D-2026-11-27-06 · Migrar el hosting de Vercel a Cloudflare Workers

- **Fecha y hora:** 2026-11-27 13:50 (America/Costa_Rica)
- **Persona:** Manu (encargo: migrar todo a Cloudflare con dominio de Cloudflare y los datos de Onza).
- **IA:** Claude Code · claude-sonnet-5-5 (la sesión empezó con claude-haiku-5-5; la migración se hizo con Sonnet)
- **Rama y commits:** `claude/eloquent-hamilton-rw4w0y` · hash en el commit de esta entrada. No se tocó `main`.
- **Qué cambió:** la app se construye con OpenNext (`@opennextjs/cloudflare` 1.20.19, `wrangler` 4) y corre como Worker `onza-demo` en **https://onza-demo.onza.workers.dev** (subdominio `onza.workers.dev` creado en la cuenta). Usa el mismo Supabase `onza-dev`: no se creó un proyecto nuevo porque la credencial de la sesión solo ve `onza-dev` y no puede crear proyectos ni leer organizaciones. Vercel sigue activo y sin cambios.
- **Archivos clave:** `wrangler.jsonc`, `open-next.config.ts`, `cloudflare/worker.js`, `scripts/cloudflare-upload-assets.mjs`, scripts `cf:*` en `package.json`.
- **Archivos estáticos desde KV:** `wrangler deploy` no puede subir assets detrás del proxy de la sesión (el token temporal de subida da 401). Se sirven desde Workers KV (namespace `onza-assets`, binding `ASSETS_KV`, 77 archivos) con un envoltorio mínimo del worker. Con una cuenta o runner normal se puede volver al binding `assets` estándar y borrar el envoltorio.
- **Secrets en el Worker:** `SUPABASE_SERVICE_ROLE_KEY` (leída de `onza-dev` por la API de gestión, sin imprimirla) y `PICKUP_TOKEN_ENCRYPTION_KEY` **nueva**. La clave anterior no estaba disponible, así que los tickets de retiro abiertos en `onza-dev` ya no se pueden abrir; los nuevos sí. Variables no secretas en `wrangler.jsonc` (`APP_ORIGIN`, `DEMO_MODE`, `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`, `ACCOUNTS_REQUIRED=true`). La URL y la clave publicable de Supabase se incrustan en el build. No se cargaron contraseñas demo.
- **Verificado:** `opennextjs-cloudflare build` y `wrangler deploy` terminan sin error. En el dominio: `/` y `/v/sala-norte` redirigen a `/acceso` (login obligatorio) y `/login` a `/equipo/acceso`; `/acceso` 200; CSS y fuente servidos desde KV con su tipo; cabeceras de seguridad y CSP con el origen de `onza-dev`.
- **No verificado:** login real y flujos de pedido, retiro, QR y Realtime en el dominio nuevo (no hay contraseñas demo en esta sesión; `scripts/verify-dominio-picnic.mjs` apunta al dominio de Vercel); Storage; `/api/team` con la nueva clave de servicio; iPhone y Android físicos. OpenNext avisa que el middleware de Node (`src/proxy.ts`) es **experimental** en Cloudflare: el redirige-a-login funciona, pero el resto no se probó.
- **Cambios fuera del repo:** se permitió el host `onza-demo.onza.workers.dev` en la red del entorno de Claude Code «Onza» para poder probar.
- **Pendientes / siguiente paso:** correr el recorrido completo contra el dominio nuevo con las cuentas demo; decidir si se apaga Vercel y si se conecta el repo a Cloudflare (Workers Builds) para desplegar en cada push; un Supabase nuevo requiere una organización a la que la sesión tenga acceso.

### D-2026-11-27-12 · Quitar lo de demo y diagnosticar el registro (ID corregido; antes D-2026-11-27-06, repetido)

- **Fecha:** 2026-11-27 (America/Costa_Rica)
- **Persona:** Manu (encargo: arreglar que no llega el correo al crear cuenta y quitar todo lo que diga demo o pruebas, de cara al lanzamiento).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `fix/registro-y-textos` → `main` por fast-forward · `8fbe29a`; esta entrada y el ajuste del verificador van en el commit siguiente.
- **Causa del registro:** `onza-dev` exige confirmar el correo y no aparece un SMTP propio. Un alta con una dirección sin uso devolvió 429 `over_email_send_rate_limit`. La app lo mostraba como «No pudimos completar el registro».
- **No resuelto:** apagar la confirmación desde el CLI lo bloqueó el clasificador de permisos del agente (control de seguridad). No se buscó un atajo. **El registro sigue igual** hasta hacer PEN-015. Solo mejoró el mensaje de error (probado con pruebas unitarias, no contra el alojado).
- **Cambios en la app:** sin la nota «Menú de demostración», sin el ejemplo simulado de Actividad, sin los botones que fingían respuestas del proveedor de pagos y sin la leyenda del plano. Los textos de pago dicen que Onza no cobra y que se paga en el local; la barra «marca como cobrado» y las devoluciones se «registran». Políticas reescritas como «versión preliminar, pendiente de revisión legal». Un local sin publicar ya no abre por enlace directo. Siguen internos (no visibles): `DEMO_MODE`, `demo_listed`, versión `demo-v1`, carpetas `demo-*` y pagos `mock`.
- **Base de datos:** `demo_listed=false` en `mil948`, `apotecario`, `stiefel-pub`, `wilk` (bares reales con menús inventados; sin la nota parecerían suyos) y `otro-bar` (de prueba). Publicado: solo `picnic`. No se borró nada. Volver: `update public.venues set demo_listed=true where slug in (...)`.
- **Verificado:** `npm run check` (53 archivos / 259 pruebas y build); recorridos locales 51/51, 43/43, 17/17 y 26/26 (este último cuatro veces seguidas, después de hacer que la prueba espere la carga de la página); CI completa en `8fbe29a`; dominio sirviendo `8fbe29a` según el log del build; 19 comprobaciones en el dominio, más sin textos de demo en Explorar, políticas, checkout y pedidos, y `/v/mil948` no encontrado.
- **No verificado:** registro de una cuenta nueva; el check-in en el dominio en esta corrida (la cuenta demo de cliente tenía uno activo de otra persona y no se tocó); iPhone y Android físicos.
- **Rastros de prueba en el demo:** dos corridas cortadas (por correr antes de que cambiara el dominio) dejaron los pedidos `15b1c7db` y `c2f09051` abiertos; vencen solos. Quedan además los pedidos entregados de las verificaciones.

### D-2026-11-27-05 · Consolidar en `main` y publicar el demo

- **Fecha:** 2026-11-27 (America/Costa_Rica)
- **Persona:** Manu (encargo: una sola versión oficial en `main` y en onza-demo.vercel.app, con permiso para subir, integrar, migrar el demo y desplegar).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `feat/noche-picnic-social` subida hasta `dd75aa4`, más `238aa87` (deploy). `main` avanzó por fast-forward `e415735` → `238aa87`, sin force-push. Esta entrada va en un commit posterior de documentación y scripts sobre `main`.
- **Qué entró:** Picnic con mapa y pin, cliente, barra, admin por momentos, Actividad y Amigos. La auditoría (`audit/seguridad-escala`) ya estaba en `main`. `fix/hosted-integration` y `review/rescate-entrega` no tenían commits fuera de `main`.
- **Qué no entró (ramas conservadas, ver PEN-013):** las dos de invitado, la de fidelización y `feat/mapa-interactivo`. Entre los dos mapas se conservó el de Picnic (026): está integrado con los datos de Picnic y probado de punta a punta; el otro no tiene plano de Picnic y no se volvió a probar en esta sesión. El generador de tipos ya incluía el arreglo (`update_profile_details`) que traían dos de esas ramas.
- **Base de datos (`onza-dev`):** estaba en 012. Se aplicaron **013–027** (15). Antes: volcado con `pg_dump`, restaurado en un PostgreSQL 17 local desechable (conteos idénticos a los remotos), dry-run y `db push` ensayados sobre esa copia, y dry-run remoto con la misma lista. Después: historial en 27 y ninguna tabla existente cambió su número de filas. Además: `accounts_required=true`.
- **Picnic:** bloque de `supabase/seed.sql` (5 productos, 13 lugares, plano ilustrativo) y las 3 cuentas demo del equipo asignadas. Los demás locales no cambiaron (mismo hash antes y después). Son datos simulados; la cabecera del local dice «Menú de demostración». Sin coordenadas.
- **Vercel:** variables de Production cargadas desde `.env.local` por stdin (sin `SUPABASE_SERVICE_ROLE_KEY`), `vercel.json` sin el bloqueo de `main`, y el dominio `onza-demo.vercel.app` desatado de la rama `fix/hosted-integration`.
- **Verificado:** `npm run check` local (52 archivos / 257 pruebas y build). CI en verde en `dd75aa4` y `238aa87`: checks, security y Supabase completo en el runner (27 migraciones, seed, pgTAP, `full-demo` y `pickup`). Build de Production desde `238aa87` según el log de Vercel. En el dominio, 22/22 con las cuentas demo: Picnic en Explorar, menú, pedido con pin, llegada a la barra sin recargar (Realtime), mismo pin (0.6625, 0.3200 en ambos y en la base), entrega con código y cobro simulado, admin, Actividad y check-in de Amigos.
- **No verificado:** iPhone y Android físicos; QR de mesa y retiro en barra en el dominio (sí en local); amistad entre dos cuentas en el dominio (sí en local); Storage real (subida de avatar o imágenes) en el demo.
- **Cómo probar el demo:** automático, `node scripts/verify-dominio-picnic.mjs`. A mano, con las cuentas de `.env.local` (`DEMO_CUSTOMER_*`, `DEMO_BARTENDER_*`, `DEMO_ADMIN_*`):
  1. Teléfono: entrar en `/acceso`, abrir Picnic, agregar un trago, ir a «Confirmar pedido», elegir «Llevarlo a mi mesa», tocar el plano y pedir.
  2. Computadora: `/equipo/acceso` con el bartender, Picnic, «Ver en el mapa», aceptar, marcar listo y entregar con el código que muestra el teléfono.
  3. Admin: `/equipo/acceso` con la cuenta admin, Administrar Picnic («Ahora» y «Resumen y CSV»).
  4. `/actividad` (el ejemplo está en `?ejemplo=1`) y `/amigos`.
  - Por QR de mesa: `/v/picnic?spot=50000000-0000-4000-8000-000000000007`.
- **Respaldo y vuelta atrás:** en esta máquina, `~/Documents/Onza/Onza-respaldo-ramas/2026-11-27-consolidacion/`: bundle de todas las ramas y `onza-dev-antes-013.dump` (contiene cuentas de Auth; no compartir ni versionar). No hay migraciones de reversa. El deployment anterior sigue en Vercel (`dpl_8emjFDVbshCsg5xBBsiaKNFSpEqT`), pero no se probó contra la base ya migrada.
- **Limpieza:** borradas por estar completas dentro de `main`: `feat/noche-picnic-social` (local y remota), `feat/entrega-mapa` y `feat/entrega-mesa-admin` (locales), `fix/hosted-integration` y `review/rescate-entrega` (remotas). Las variables de Preview atadas a `fix/hosted-integration` siguen en Vercel sin uso. Quedan sin versionar `.claude/` y `docs/Onza-Plan-seguridad-y-escala.md` (documento personal; copia en el respaldo).

> Más recientes arriba.

### D-2026-11-27-04 · Actividad y amigos: mínimo de 5 personas, «Estoy acá» desde el local y amigos dentro de Actividad

- **Fecha y hora:** 2026-11-27 02:20–02:50 (America/Costa_Rica)
- **Persona:** Manu (encargo «Continuá… luego Heatmap y Find Friends»).
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `feat/noche-picnic-social` · commit de este bloque (ver `git log`), sobre `eebe593`.
- **Research:** búsqueda web disponible. Supresión de conteos chicos: [SharedStreets](https://medium.com/sharedstreets/aggregating-trip-data-using-k-anonymization-727d5a6413f3) usa un mínimo de 5; [un estudio sobre series de ubicación agregadas](https://arxiv.org/pdf/1902.07456) muestra que suprimir bajo 10 protege poco ante inferencia de pertenencia; [Transport for NSW](https://arxiv.org/pdf/1704.08547) advierte que un valor suprimido se recalcula si se publica el total. Detalle en `docs/Onza-Noche-decisiones.md` §2.
- **Qué cambió:** el mapa de actividad muestra un local recién desde **5** personas activas (antes 3). Se corrigió dentro de la migración 027 porque nunca se aplicó fuera de shims efímeros; si ya se hubiera aplicado en alguna base, iría en una migración nueva. Nunca se publica un total, así que no hay de dónde restar. El local tiene un enlace discreto «Estoy acá» → `/amigos?local=<slug>` con el local ya elegido, sin tocar el camino QR → pedir. `/actividad` suma «Tus amigos»: quién comparte su local y hasta qué hora, solo amistades aceptadas (misma regla de `social_overview`). Shim con un quinto cliente ficticio, `diego@correo.demo`.
- **Archivos clave:** `supabase/migrations/202611270027_social_activity.sql`, `src/app/actividad/page.tsx`, `src/app/v/[slug]/page.tsx`, `tests/db/social.test.ts`, `scripts/verify-amigos-actividad.mjs`, `scripts/local-shim/index.mjs`.
- **Verificado:** `tests/db/social.test.ts` 8/8 con el umbral nuevo (4 personas ocultas, 5 visibles; vencido, cerrado y sin coordenadas no cuentan). `npm run check` en verde (52 archivos / 257 pruebas, build). Regresión completa en instancia separada (:54322/:3200, shim recién iniciado en cada uno): `verify-entrega-mapa` 51/51, `verify-entrega-lugar` 43/43, `verify-admin-noche` 17/17 y `verify-amigos-actividad` **26/26** (nuevas: «Estoy acá» desde el local; en Actividad la amiga ve «María… Picnic, hasta las…» y un tercero no; 4 personas ocultas y 5 visibles). `scan-secrets` sin hallazgos; detector de Impeccable sin hallazgos. Capturas «después» regeneradas.
- **No verificado:** Supabase real y la 027 en una base remota; coordenadas verificadas de locales reales (ninguno las tiene, así que la actividad real muestra el estado vacío); mapa base con calles (sin proveedor elegido); vencimiento con reloj real en navegador (cubierto en la base).
- **Pendientes / siguiente paso:** revisar con volumen real si el mínimo sube a 10 (PEN-012); cargar coordenadas con fuente y fecha; elegir proveedor de mapa base si se quieren calles.

### D-2026-11-27-03 · Administración: «Antes de abrir», retrasos en preparación y un cierre que se lee solo

- **Fecha y hora:** 2026-11-27 01:50–02:20 (America/Costa_Rica)
- **Persona:** Manu (encargo «Continuá… después seguí con el admin»).
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `feat/noche-picnic-social` · commit de este bloque (ver `git log`), sobre `3c2e982`.
- **Research:** la búsqueda web **volvió a funcionar** en esta parte. Listas de apertura y cierre de bar ([Toast](https://pos.toasttab.com/blog/on-the-line/bar-opening-and-closing-checklists), [Clover](https://blog.clover.com/free-bar-opening-and-closing-checklists), [WebstaurantStore](https://www.webstaurantstore.com/article/131/bar-closing-checklist.html)): antes de abrir se revisa el stock y lo que falta, y al cerrar se cuadra y se registran diferencias. Temporizadores de cocina ([Shift4 SkyTab](https://shift4.zendesk.com/hc/en-us/articles/4940115080083), [MenuTiger](https://menutiger.helpscoutdocs.com/article/383-how-do-i-change-the-appearance-and-preparation-times-for-my-kitchen-display-system-kds), [GoTab](https://docs.gotab.io/operator/kds-printers-additional-display-setup/kds-ticket-timer/), [Toast KDS](https://doc.toasttab.com/doc/platformguide/platformKDSOverview.html)): dos umbrales, aviso y alerta, en minutos y configurables; no hay un valor estándar.
- **Qué cambió:** «Ahora» suma (1) **«Antes de abrir»** mientras el local está cerrado: productos disponibles, agotados, horario, entrega en el lugar si aplica y capacidad, cada uno con su atajo, más «Abrir el local»; (2) **retraso en preparación**: aviso desde 10 min y alerta desde 15 (fijos por ahora, marcado como `shortcut` en `src/features/admin/attention.ts`). «Al cerrar» muestra **No entregados** (cancelados, vencidos o sin retirar), **Ventas netas (simuladas)** y la mediana de aceptación junto a la de preparación; «Pedidos activos» salió de ahí porque vive en «Ahora». La lista de Entrega y la de «Antes de abrir» usan un solo componente `Checklist` (`primitives.tsx`). Arreglado: las horas del gráfico se veían corridas y desvanecidas porque heredaban la animación global `.tick` del carrito (ahora `.chart-tick`).
- **Archivos clave:** `src/features/admin/{attention.ts,components/now-panel.tsx,components/admin-panel.tsx}`, `src/features/analytics/components/{admin-summary,summary-chart}.tsx`, `src/components/ui/primitives.tsx`, `scripts/verify-admin-noche.mjs`, `tests/admin/attention.test.ts`.
- **Verificado:** `npm run check` en verde (52 archivos / 257 pruebas; nuevas: umbrales de retraso; build). Instancia separada (:54322/:3200, shim recién iniciado): `verify-admin-noche` **17/17**. Cubre: entrada en «Ahora» y navegación agrupada; cerrar → «Antes de abrir» → abrir; pedido nuevo y en preparación en el pulso; pausar y reanudar; teléfono sin desplazamiento horizontal y pestañas bajo la cabecera; precio editado que el cliente ve; agotar en Menú y reactivar desde «Ahora»; pedido cancelado que cuenta en «No entregados»; montos rotulados como simulados. Detector de Impeccable sin hallazgos. Capturas en `docs/evidence/noche/admin/`.
- **No verificado:** el aviso de retraso en navegador (el shim no adelanta el reloj; está cubierto por la prueba unitaria). `verify-pulido-e4` completo (necesita `verify-pulido-all`, que reinicia el shim de :54321, que no es de esta sesión). Realtime real.
- **Pendientes / siguiente paso:** umbrales de retraso por local si un dueño los pide; bloque de actividad y amigos.

### D-2026-11-27-02 · Picnic y barra: el punto marcado se nombra bien y el seguimiento muestra las mesas

- **Fecha y hora:** 2026-11-27 01:30–01:50 (America/Costa_Rica)
- **Persona:** Manu (encargo «Continuá… cerrá y probá Picnic y barra»).
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `feat/noche-picnic-social` · commit de este bloque (ver `git log`), sobre `b54178c`.
- **Qué cambió:** Un pin entre mesas ya no se lee «Llevar a Punto en el mapa»: la barra dice «Llevar al punto marcado · Jardín», el retiro «Entregar en el punto marcado» y el cliente «Entrega en el punto marcado» (`placePhrase` en `src/features/delivery/types.ts`, una sola regla). El plano del seguimiento del cliente muestra las mesas numeradas, igual que en la barra (antes solo la imagen). El recorte del pin en la tarjeta de la barra se amplió menos (200 %) para ubicar la mesa de un vistazo.
- **Archivos clave:** `src/features/delivery/types.ts`, `src/features/orders/components/order-detail.tsx`, `src/features/staff/components/queue.tsx`, `src/features/pickup/components/pickup-panel.tsx`, `scripts/verify-entrega-mapa.mjs`.
- **Verificado:** instancia local separada (shim propio en :54322 y build servido en :3200; los servidores de :3100/:54321 tienen datos viejos y no se tocaron), cada recorrido con el shim recién iniciado: `verify-entrega-mapa` **51/51** (nueva: el seguimiento muestra ≥10 mesas numeradas) y `verify-entrega-lugar` **43/43**. `npm run check` en verde (51 archivos / 255 pruebas, con 3 casos nuevos de `placePhrase`; build). Capturas en `docs/evidence/noche/{verificacion-mapa,verificacion-lugar,despues}`.
- **No verificado:** Realtime real, Safari e iPhone/Android físicos.
- **Pendientes / siguiente paso:** el título del plano ampliado en la barra todavía dice «Punto en el mapa» (es el valor guardado en la base); bloque de administración.

### D-2026-11-27-01 · Picnic de punta a punta, administración por momentos de la noche, actividad y amigos

- **Fecha y hora:** 2026-11-27 00:13–01:10 (America/Costa_Rica)
- **Persona:** Manu (encargo «ONZA — Rediseño de producto, implementación y orden del código», sesión nocturna sin confirmaciones).
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `feat/noche-picnic-social` desde `d8a596d` (`feat/entrega-mapa`). Commits: `920be7c` (trabajo previo del mapa que estaba **sin commit**, guardado tal cual), `31bd6f3` (Picnic y barra), `2185a2b` (admin), `5f0d128` (actividad y amigos), `05184e8` (pulido), `f33eba7` (demo local, entorno, limpieza) y el cierre documental. Sin push, sin deploy, sin migraciones remotas.
- **Qué cambió:** (1) La barra ve el pin del cliente **en la tarjeta**: un recorte del mismo plano, centrado en el punto, sin abrir nada. El checkout ya no repite el lugar: se confirma junto a «Pedir». (2) Admin por momento: *Durante la noche* (Ahora, Pedidos), *Antes de abrir* (Menú y precios, Capacidad, Entrega y QR, Perfil y horario, Equipo) y *Al cerrar* (Resumen y CSV). «Ahora» es la entrada, con nuevos, preparando, listos y activos frente a la capacidad, pausa y agotados. (3) Migración **027**: check-in voluntario «Estoy acá» con vencimiento, `/actividad` con niveles por local (nunca conteos, mínimo 3 personas), ejemplo simulado aparte, y `/amigos` con solicitud por @usuario o enlace, compartir apagado por defecto y corte inmediato. Pedir no hace check-in. (4) Pulido con Hallmark e Impeccable: tokens `--onza-fixed-*`, sin etiquetas en mayúsculas espaciadas, deshabilitados legibles, barra inferior de 4 destinos. (5) `npm run demo:local`, `.env.example` documentado por variable, README «Probar en cinco minutos»; fuera `pickup-service.ts` y `findEnabledSpot` (sin usos).
- **Archivos clave:** `docs/Onza-Noche-decisiones.md` (referencias, crítica, decisiones, qué falta), `supabase/migrations/202611270027_social_activity.sql`, `src/features/social/*`, `src/app/{amigos,actividad}`, `src/app/api/social`, `src/features/delivery/components/order-map-button.tsx`, `src/features/admin/{admin-tabs.ts,components/now-panel.tsx}`, `scripts/{demo-local,shots-noche,verify-amigos-actividad}.mjs`, evidencia en `docs/evidence/noche/` (antes, después, verificaciones).
- **Verificado:** antes de tomarlo como base, el trabajo sin commit del mapa pasaba tipos, lint y 245 pruebas. Al cerrar, `npm run check` en verde: tipos, lint, 51 archivos / 255 pruebas (8 nuevas de base para lo social: alcance, conteos chicos, vencimiento, revocación, terceros, «pedir no hace check-in»; 2 de proyección) y build. En navegador (Chromium vía Playwright, contra un shim propio en :54322 y un build en :3200, cada recorrido con el shim recién iniciado): `verify-entrega-mapa` **50/50** (QR de mesa → login → pin → pedido → el mismo pin en la barra → entrega con código; retiro en barra; mapa en admin), `verify-entrega-lugar` **43/43** (incluye pausar y reanudar desde «Ahora», CSV y lugares), `verify-amigos-actividad` **23/23** (solicitud, aceptación, compartir, dejar de compartir, tercero sin acceso, cuenta del equipo rechazada, 2 personas ocultas y 3 visibles como nivel). Menú en teléfono (360 px, recorrido aislado contra el mismo shim): editar el precio de Gin tonic persiste y el cliente lo ve (₡5 400); agotar desde Menú aparece en «Ahora» y se reactiva desde ahí. `verify-pulido-e4` quedó al día con las etiquetas nuevas y con Ana admin de dos locales, pero no vale suelto: necesita los pedidos que dejan los grupos anteriores de `verify-pulido-all`, que no se corrió porque reinicia el shim en :54321, que es de otra sesión. Detector de Impeccable sin hallazgos; Hallmark sin fallos salvo cinco excepciones documentadas. `scan-secrets`: sin claves versionadas y `.env.local` ignorado.
- **No verificado:** Supabase real (Auth, Realtime, Storage) y migraciones 025–027 en cualquier base remota. Safari, iPhone y Android físicos (toque del plano, QR real). Vencimiento con el reloj real en navegador (sí en la base, `tests/db/social.test.ts`). El arranque completo de `npm run demo:local`: hay un `next dev` de la sesión anterior en :3100 (PID 23281) que no se detuvo, y Next permite uno por carpeta. Sí se comprobaron sus mensajes de falla (puerto ocupado y `next dev` duplicado). La búsqueda web general quedó bloqueada; las referencias salen de páginas abiertas una por una (ver la nota).
- **Decisiones:** se partió del trabajo sin commit del mapa porque era lo más reciente y completo. Se guardó en su propio commit y con respaldo en `~/Documents/Onza/Onza-respaldo-ramas/2026-11-27-wip-entrega-mapa/`. No se detuvieron procesos ajenos (:3100 y :54321). Lo social vive en `src/features/social` y su propia API (`/api/social`), no en los comandos de pedidos. Las tablas no tienen permisos directos. Mapa de actividad esquemático, sin dependencia nueva: no hay coordenadas verificadas ni proveedor de mapa base. Detalle y alternativas en `docs/Onza-Noche-decisiones.md`.
- **Pendientes / siguiente paso:** revisar la rama. Aplicar 013–027 en un proyecto aislado y repetir los tres recorridos con Realtime real. Cargar coordenadas verificadas (PEN-012). Probar en teléfono físico el plano de Picnic y el recorte del pin en la barra. Opcional: tiempos de aceptación y preparación por producto en «Al cerrar», que hoy son por noche.

### D-2026-11-26-01 · Entrega en el lugar (mesa, zona o puesto), flujo de Picnic y mejoras del administrador

- **Fecha y hora:** 2026-11-26 (America/Costa_Rica)
- **Persona:** Manu (encargo «Revisá la plataforma de Alberto y usala como referencia para mejorar Onza»).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `feat/entrega-mesa-admin` desde `main` (`e415735`), solo commits locales (sin push, sin deploy, sin migraciones remotas): ver `git log main..feat/entrega-mesa-admin`.
- **Qué cambió:** Migración **025**: cada local (o evento) elige si entrega solo en la barra (por defecto, nada cambia), en el lugar del cliente o ambas, con lugares nombrados y validados (mesas, zonas, puestos). El servidor valida el lugar al pedir y al cambiarlo; el cliente puede corregirlo hasta la entrega; la cola del equipo muestra «Llevar a Mesa 7 · Jardín» y «Entregar en…»; la entrega se confirma con el mismo QR/código privado del retiro y queda dónde, cuándo y quién. Admin: pestaña **Entrega** (configuración, lugares, alta por rango, QR y hoja imprimible), panel **Ahora** con reanudar en un toque y **Exportar CSV**. Picnic como demo ficticio en `seed.sql`. Se corrigió el middleware: al pasar por el acceso descartaba la query y el QR de una mesa perdía su lugar.
- **Archivos clave:** `supabase/migrations/202611260025_location_delivery.sql`, `src/features/delivery/*`, `src/features/orders/components/{checkout,order-detail}.tsx`, `src/features/staff/components/queue.tsx`, `src/features/admin/components/{admin-panel,now-panel}.tsx`, `src/app/admin/[venueId]/qr`, `src/app/api/{delivery,export}`, `scripts/verify-entrega-lugar.mjs`, `docs/Onza-Entrega-en-el-lugar.md` (comparación, decisiones, cómo probar, pendientes).
- **Verificado:** `npm run check` en verde (46 archivos / 218 pruebas, antes 44 / 195; build correcto). 15 pruebas de base nuevas sobre PGlite con roles y RLS, matriz de permisos actualizada, y recorrido en navegador contra el shim local con Chromium (43 comprobaciones a 360/390/1280 px): Picnic de punta a punta, local normal con retiro por código, y administración. Evidencia en `docs/evidence/entrega-lugar/`.
- **No verificado:** Supabase real (Auth, Realtime, Storage: el shim no los tiene), Safari/iPhone y escaneo real del QR, migración sobre `onza-dev` o un proyecto aislado (no se aplicó nada remoto), datos reales de Picnic.
- **Decisiones:** hallazgo: en la referencia, el flujo de Picnic no está en `main` sino en la rama `claude/map-in-settings` y usa un mapa con punto, no mesas; se implementaron lugares nombrados validados. Confirmación con el QR/código privado de Onza (sin segundo código). `create_order` se envuelve (`create_order_base` queda intacta) en vez de copiarse de nuevo. Un evento es un local. No se copió código de la referencia (sin licencia). Detalle y alternativas en `docs/Onza-Entrega-en-el-lugar.md`.
- **Pendientes / siguiente paso:** aplicar 013–025 en un proyecto aislado y repetir el recorrido con Realtime real; probar en iPhone y Android; cargar los datos reales de Picnic desde Administración → Entrega.

### D-2026-11-23-01 · Consolidar Onza en `main` y preparar el repo público

- **Fecha y hora:** 2026-11-23 (America/Costa_Rica)
- **Persona:** Manu (encargo «Consolidá Onza y publicá la versión más actual en main… repo público, única fuente de trabajo»).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `main` por fast-forward desde `00a29b8`, sin force-push: `1f26065` (consolidación), `1dbe72a`, `22c28d5`, `850ebf9`, `aaa882b` (ajustes de CI y de pruebas e2e descritos abajo). Repo `msalas0810/onza` pasado a **público**.
- **Qué cambió:** `audit/seguridad-escala` ya contenía `main`, `fix/hosted-integration` (incluye los cambios de Codex), `review/rescate-entrega` (`1090b4e`), `feat/plan-pulido` y `feat/local-mvp`: ninguna rama tenía trabajo único. README nuevo y mínimo (clonar, correr, abrir un PR); el README anterior se conserva en `docs/Onza-Guia-tecnica.md`. `vercel.json` desactiva el despliegue automático de `main` mientras la base alojada no tenga 013–024. CONTRIBUTING actualizado (ya hay remoto).
- **Archivos clave:** `README.md`, `docs/Onza-Guia-tecnica.md`, `vercel.json`, `CONTRIBUTING.md`.
- **Verificado:** `npm run check` (tipos, lint, 195 pruebas, build) en verde antes del commit de consolidación. Revisión de secretos: patrones de claves/JWT/PEM/URLs con credenciales sobre todo el historial (0 coincidencias), los 3 valores secretos de `.env.local` buscados en árbol, historial y bundle (ausentes), `.env.local` ignorado.
- **Verificado además (CI de GitHub, Supabase local real con Docker, datos ficticios):** el job `supabase-integration` quedó en verde en `aaa882b`: login real de cliente, barra y administrador, pedido, aceptación y «listo» recibidos por Realtime, retiro concurrente con un solo ganador, cobro simulado `unknown` → conciliado, entrega, rechazo del código consumido, resumen del administrador y alternativa manual sin cámara. Antes de esos ajustes fallaba por dos regresiones de pruebas (no de la app): los escenarios de pago quedaron cerrados por defecto desde la migración 021 (la CI ahora los habilita solo en su base efímera) y las pruebas seguían los textos de antes del rescate. Tras el push de `main` Vercel no creó ningún despliegue (sin estado «Vercel» en el commit; el demo siguió respondiendo 200).
- **No verificado:** Storage real (portada/avatar), expiración y revocación de sesión con Auth real, cierre solo en este dispositivo con Auth real (siguen en PEN-009); el efecto de `vercel.json` se infiere de la ausencia de despliegue, no se vio el panel de Vercel.
- **Decisiones:** el guardia de `vercel.json` vive en el repo y no toca la configuración del proyecto Vercel. Se retira cuando 013–024 estén aplicadas y las variables de Production configuradas. Ramas remotas `fix/hosted-integration` y `review/rescate-entrega` conservadas (alimentan el demo y el Preview ya compartidos); están integradas en `main` y se pueden borrar después. Respaldo de todas las ramas (bundle) y del plan sin versionar en `~/Documents/Onza/Onza-respaldo-ramas`. `docs/Onza-Plan-seguridad-y-escala.md` queda fuera del repo (respaldado en `~/Documents/Onza`).
- **Pendientes / siguiente paso:** aplicar 013–024 en un proyecto aislado y luego en el remoto elegido; retirar el bloque de `vercel.json`; revisar la licencia de Particle Wave y definir una `LICENSE` del repo.

### D-2026-11-21-01 · Auditoría defensiva de seguridad y escala, con correcciones

- **Fecha y hora:** 2026-11-21 00:00–02:00 (America/Costa_Rica)
- **Persona:** Manu (encargo «Hacé el audit defensivo de seguridad y escala de Onza e implementá las correcciones»).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `audit/seguridad-escala` desde `1090b4e` (local, **sin push, sin deploy, sin migraciones remotas**) · `2b7d769`, `9d240ab`, `08062f2`, `cc70ba5`, `8f15892`, `a4abec0` y el cierre documental.
- **Qué cambió:** Sesiones: cerrar sesión ya no cierra todas las sesiones de la cuenta (solo este dispositivo; «en todos» es explícito), una pestaña se entera si otra cierra sesión o cambia de cuenta, y un fallo transitorio de Auth o de la base muestra «reintentá» (503) en vez de tratar a la persona como sin sesión o como cuenta personal. Permisos: migraciones **021** (la cuenta del equipo, la sesión invitada y el perfil incompleto no compran ni llamando a la RPC directo; pagos simulados cerrados por defecto; el cliente no lee `actor_id` ni `metadata` de los eventos), **022** (sin escritura directa en tablas públicas pese a los permisos por defecto de Supabase), CSP parcial y cabeceras anti-clickjacking, imágenes solo del Storage propio, registro estructurado con ID de correlación. Escala: migración **023** (`order_list(venue)` de ~3,3 s a ~0,1 s con 20 000 pedidos del local, índice del barrido, informes sin desborde de `integer`) y **024** (límite de validación de retiros de 10 a 60 por minuto: decisión de seguridad a confirmar).
- **Archivos clave:** `docs/Onza-Auditoria-seguridad-y-escala.md` (informe, matriz de roles, hallazgos, pendientes), `docs/Onza-Runbook-operacion.md`, `supabase/migrations/202611210021…24`, `supabase/ops/pg_cron_auto_accept.sql` (no aplicada), `supabase/hosted-auth-hardening.toml` (propuesta), `scripts/audit/*`, `scripts/verify-audit-sesiones.mjs`, `tests/db/audit-permissions.test.ts`, `src/proxy.ts`, `src/components/ui/auth-sync.tsx`, `src/lib/{audit-log,storage-url}.ts`, `docs/evidence/audit/`.
- **Verificado:** `npm run check`: tipos y lint sin errores, 44 archivos / 195 pruebas (antes 41 / 157), `next build` correcto. Matriz de permisos (30 pruebas; 8 de ellas fallan sin 021 y 4 sin 022). Postgres 17 real y aislado (embedded-postgres): `concurrency.mjs` 31/31 (12 escenarios, sin duplicados ni deadlocks), `migrations.mjs` 14/14 (base vacía vs salto desde 012 con 100 000 pedidos: mismo esquema final, datos intactos). Navegador contra el servidor local simulado: `verify-audit-sesiones` 44/44 y `verify-pulido-all` sin regresiones. Carga sintética en la capa de base de datos (100 sesiones, 30 checkouts/min por 15 min, 60/min por 3 min): sin errores inesperados ni duplicados; antes/después de 023 en `docs/evidence/audit/`. `npm audit` 0 vulnerabilidades; `scan-secrets` sin hallazgos.
- **No verificado:** Supabase Auth real (cookies, refresh y expiración reales; revocación de sesión), PostgREST, Realtime (latencia y plazo de revocación), Storage real, correo, `onza-dev` (no se tocó), Safari/iPhone/iPad/Android físicos, carga de Next/PostgREST/Realtime, hardware de Supabase, MFA. `scripts/verify-local-flow.mjs` está desactualizado frente a la interfaz del rescate (no se comprobó si ya fallaba antes).
- **Decisiones:** `Cliente` y `Equipo` siguen siendo cuentas distintas (el plan suponía una sola identidad); cierre por dispositivo; el SQL 001–020 no se modificó (todo cambio es una migración posterior); no se reemplazó `onza_command` (las reglas viven en triggers). `docs/Onza-Plan-seguridad-y-escala.md` sigue sin versionar y sin cambios; los ajustes al plan están en el informe, §2.
- **Pendientes / siguiente paso:** (1) revisar la rama; (2) en un **proyecto Supabase aislado** (no `onza-dev`): `npx supabase db push --dry-run` debe listar 013–024 → aplicar → `update private.configuration set accounts_required=true` si la app usa `ACCOUNTS_REQUIRED=true`; (3) probar sesiones, Storage y Realtime reales ahí (hace falta Docker para el entorno local completo); (4) decidir el programador (`pg_cron`), el endurecimiento de Auth y el límite de 60 retiros/min; (5) recomendado: `order_list(venue)` que devuelva solo activos + últimos 20 cerrados (siguiente cuello medido).


### D-2026-11-19-05 · Rescate: auditoría con la app abierta, brechas cerradas y limpieza

- **Fecha y hora:** 2026-11-19 12:45–13:30 (America/Costa_Rica)
- **Persona:** Manu (encargo «Auditá y completá Onza»).
- **IA:** Claude Code · claude-sonnet-5-5
- **Rama y commits:** `review/rescate-entrega` desde `feat/plan-pulido` `83ba141` · `41505e1`, `22c698b`, `d10c97a`, `be18740`, `bde956f`, `13d369b`, `4c2a848` y el cierre documental. Sin push, sin tocar producción ni el Preview.
- **Qué cambió:** «Tus locales» ya no tapa badges ni parte nombres (acciones debajo, al lado en escritorio). Cuenta: nombre, @usuario y trago favorito (opcional) editables (migración aditiva 020). Acceso: título corto y «Próximamente» dentro del botón a 320 px. Se retiró `three`/ParticleWave sin uso. Higiene: fuentes y referencias archivadas fuera del repo, `design/bocetos` retirado.
- **Archivos clave:** `docs/Onza-Matriz-de-entrega.md`, `docs/Onza-Estructura-del-repo.md`, `docs/evidence/rescate-mediciones.md`, `src/app/equipo/locales/page.tsx`, `src/features/account/components/profile-editor.tsx`, `supabase/migrations/202611190020_profile_details.sql`, `scripts/verify-tus-locales.mjs`, `scripts/verify-rescate-*.mjs`.
- **Verificado:** `npm test` 41 archivos/157 pruebas, typecheck, lint y build; `node scripts/verify-pulido-all.mjs` (E1–E6, video, acceso estrecho, cuenta, Tus locales 143/143) y e2e `venue-card` 14/14, todo en Chromium contra el servidor local aislado. Capturas antes/después abiertas e inspeccionadas.
- **No verificado:** dispositivos físicos y Safari, cámara real, Realtime, Storage, correo, migraciones 013–020 en Supabase real. La transcripción y el ZIP de capturas no estaban en el Mac. Matriz: 23 verificados, 7 parciales.
- **Decisiones:** se mantiene la línea «sin relación comercial con el local» (decisión de Manu pendiente, C05). No se recodificó el video móvil (ffmpeg local roto). No se agregó índice: la medición no mostró cuello de botella.
- **Pendientes / siguiente paso:** instalar `jsqr@1.4.0` (denegado dos veces por el entorno), probar Storage/Realtime/correo en un proyecto Supabase aislado, programar `auto_accept_tick`, pruebas físicas.


### D-2026-11-19-04 · Implementar las seis entregas del plan de pulido en rama local

- **Fecha y hora:** 2026-11-19 03:20–05:10 (America/Costa_Rica)
- **Persona:** Manu (encargo nocturno sin confirmaciones intermedias).
- **IA:** Claude Code · claude-opus-5-5
- **Rama y commits:** `feat/plan-pulido` desde `fed5794` · `47c3bf1`, `7bfb779`, `4c24f05`, `0250975`, `dd21af8`, `d1dc154`, `f785f01` y el cierre documental. Sin push.
- **Qué cambió:** E1 plazo de 5:00 desde la cola, cupos sin pedidos vencidos ni inciertos fuera de plazo, intento de checkout por cuenta (sin bloqueo tras rechazos), agotar/archivar/restaurar sin perder productos. E2 lockup único con punto rojo, accesos con vidrio y alta sin tabs, Explorar con sugerencias, pedidos por noche operativa, Cuenta con avatar privado. E3 entrada por rol, barra con una mano, retiro QR primero con código agrupado, «¡Disfrutá!». E4 Admin en teléfono, resumen por período, portada/logo con punto focal. E5 límite por cancelaciones en observación y lista de espera. E6 aceptación automática apagada por defecto.
- **Archivos clave:** `supabase/migrations/202611190013…19`, `src/features/orders/components/checkout.tsx`, `src/features/staff/components/queue.tsx`, `src/features/pickup/components/pickup-panel.tsx`, `src/features/admin/components/admin-panel.tsx`, `src/features/analytics/components/*`, `src/components/ui/brand.tsx`, `docs/plan-pulido-registro.md`.
- **Verificado:** `npm test` 40 archivos/155 pruebas (PGlite, migraciones reales), typecheck, lint, build y `check-kit`. Regresión final con `node scripts/verify-pulido-all.mjs` (Chromium contra `scripts/local-shim`, datos limpios por grupo): E1 10/10, E2 27/27, E3 21/21, E4 21/21, video por dispositivo 11/11, E5 9/9, E6 9/9; video también 11/11 en WebKit (emulación); e2e de tarjeta 14/14.
- **No verificado:** Safari y dispositivos físicos (solo emulación), cámara real, subida real a Storage (avatar, portada, logo), Realtime y correo (el shim no los tiene), migraciones en Supabase real. Nada se aplicó a `onza-dev` ni a producción.
- **Decisiones:** ver secciones de decisiones en `docs/plan-pulido-registro.md`. Se conserva una línea «sin relación comercial con el local» en la cabecera del local (locales reales sin acuerdo). Este commit también incluye las entradas D-2026-11-19-01..03 que Codex dejó solo en local.
- **Pendientes / siguiente paso:** bloqueos con comando exacto en el registro: decodificador QR alternativo (instalar `jsqr@1.4.0` fue denegado), cron para `auto_accept_tick`, Storage real, fotos con permiso, prueba física.


### D-2026-11-19-03 · Compartir el fondo de video con el acceso de personal

- **Fecha** 2026-11-19 (America/Costa_Rica).
- **Persona** Manu. **IA** Codex · GPT-6.2-sol.
- **Rama y commit** `fix/hosted-integration` · `fed5794`.
- **Qué cambió** `/equipo/acceso` comparte el fondo y los assets del acceso de clientes. Video horizontal en computadora e iPad y vertical en iPhone. Conserva el formulario laboral y su composición.
- **Verificado** Build y ESLint. En Chromium, capturas de escritorio e iPhone y comprobación local y por HTTPS de ambos accesos en escritorio, iPhone e iPad emulados. Solo se descarga el MP4 correspondiente. Fallback al póster y login laboral real hasta barra de Mil948 aprobados. Preview READY `dpl_8emjFDVbshCsg5xBBsiaKNFSpEqT`.
- **Pendiente** Safari en dispositivos físicos. Diario actualizado localmente.


### D-2026-11-19-02 · Llevar el video horizontal a iPad y computadora

- **Fecha** 2026-11-19 (America/Costa_Rica).
- **Persona** Manu. **IA** Codex · GPT-6.2-sol.
- **Rama y commit** `fix/hosted-integration` · `2d3925d`.
- **Qué cambió** `/acceso` usa video horizontal 1440×810 en computadora y ambas orientaciones de iPad. iPhone usa el video vertical existente. Google y Apple figuran como “Próximamente” y están deshabilitados. Correo, personal y enlaces legales conservan sus destinos. El iPad usa su pantalla completa con el sombreado de la referencia.
- **Verificado** Build y ESLint aprobados. Capturas de Chromium comparadas con el HTML. En local y por HTTPS se comprobaron cuatro vistas, rotación del iPad, una sola variante de video por dispositivo, 0.75×, fallback a póster, ausencia de solicitudes OAuth y login real por correo hasta Mil948. MP4 H.264 de 24 fps con una única pista de video.
- **Preview** READY `dpl_DfAUM4t1974yiWxj81PeDgQbr2u3`. Alias https://onza-demo.vercel.app/acceso confirmado.
- **Pendiente** Safari en iPad e iPhone físicos. Diario local excluido del commit de la app.


### D-2026-11-19-01 · Portar el acceso móvil con video aprobado

- **Fecha:** 2026-11-19 (America/Costa_Rica).
- **Persona:** Manu. **IA:** Codex · GPT-6.
- **Rama:** `fix/hosted-integration`; commit del cambio consultable en git log.
- **Qué cambió:** solo `/acceso` móvil hasta 600 px, según HTML local aprobado. MP4 y póster extraídos del HTML; original y referencia fuera del repositorio. Duotono, sombras, medidas, botones y ajuste bajo preservados; escritorio Particle Wave y equipo conservados. Autenticación existente sin modificaciones.
- **Verificado:** build y ESLint de TSX aprobados; captura 390×844 comparada con HTML; once controles puntuales locales, incluidos login correo real con destino, invocación OAuth interceptada, personal, video inline/muted/loop 0.75×, fallback por autoplay bloqueado, movimiento reducido y cero MP4 en escritorio. MP4 avc1/H.264, 540×960, 993 cuadros, escala 12288 y delta 512 (24 fps), única pista de video sin audio.
- **No verificado:** iPhone físico y Google completo; Preview READY `dpl_EaMpDDEUmjZx2NiUWu3pypsgQXqu` y alias confirmados; once controles anteriores también aprobados por HTTPS. URL inmutable: https://onza-demo-o3skldnzv-msalas0810s-projects.vercel.app. Commit `3babdcb`.
- **Decisión:** diario conservado solo localmente; el usuario exige que el nuevo commit contenga exclusivamente `/acceso` y assets de producción.


### D-2026-11-17-07 · Preparar accesos del demo en onza-dev

- **Fecha y hora:** 2026-11-17 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Codex · GPT-6
- **Rama y commits:** `fix/hosted-integration` · base `af932d3`; ajuste en el commit de esta entrada.
- **Qué cambió:** actualización por fast-forward desde árbol limpio. Identidad onza-dev confirmada por CLI, ref `ukdjuubekpanizcmppod`. Contraseñas de las cuatro cuentas demo existentes solicitadas actualizadas en Auth y sincronizadas solo en el entorno local; cuenta Onza intacta. Migraciones aditivas 011/012 revisadas con dry-run y aplicadas sin reset. Seed real ejecutado: cinco locales, 24 productos, tres locales ficticios ocultos y 15 asignaciones laborales. Cliente sin membresías; los dos bartenders y admin comparten Mil948 abierto.
- **Corrección necesaria:** el login cliente rechazaba una contraseña aceptada por Auth con “Usá al menos 8 caracteres.”. Se reprodujo en Preview; el mínimo se aplica ahora solo al registro. No se versionan credenciales ni scripts temporales.
- **Verificado:** typecheck, ESLint del formulario y diff-check; login por Auth y formulario, acceso al mismo local y roles en cuatro sesiones independientes contra servidor local con Supabase real. Preview existente READY y alias confirmados para `af932d3` antes del ajuste.
- **No verificado:** no se repitió suite completa ni pedidos, alta laboral, cambios temporales, cámara, audio ni teléfonos físicos.
- **Cierre HTTPS:** `bea7907` publicado, Preview READY `dpl_E2CuD4eFbPYKrjrQwNAxZDp6aSVd`; alias `https://onza-demo.vercel.app` confirmado. Los cuatro logins por Auth y formulario, roles, cliente sin membresías y acceso a Mil948 pasaron en sesiones independientes. Evidencia sin credenciales: `docs/evidence/demo-access-ready.json`. Configuración local sincronizada con cuentas obligatorias y escenarios de pago apagados; archivo ignorado, modo 0600. Scripts temporales eliminados.
- **Pendientes / siguiente paso:** prueba física de Manu; sin credenciales locales faltantes para el alcance solicitado.


### D-2026-11-17-06 · Implementar F2–F6 del rediseño V1 y verificar el recorrido real en local

- **Fecha y hora:** 2026-11-17 09:00 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Claude Code (identificador de modelo no se registra en el repo por política de la sesión)
- **Rama y commits:** `fix/hosted-integration` · commits de F2, F3, F4–F5 y F6–F7 (ver `git log`); F1 `8cb0b41` intacta.
- **Qué cambió:** tokens negro/ivory/oxblood y hoja global portada de las maquetas; primitivas (Button, Field, Toggle, SegmentedControl, QuantityStepper con papelera, Notice, Sheet, ConnectionBanner). Cliente: Explorar con portada protagonista y sin distancias inventadas, menú compacto, carrito por cuenta con revisión de agotados y precios, checkout con errores por código y confirmación con vasito, pedido con línea de tiempo y ticket, hoja de sesión vencida. Equipo: marco propio, acceso directo al local, `/equipo/locales`, `/equipo/clave`, barra densa con rechazo en hoja y validar retiro en hoja. Administración con pestañas por URL (Resumen, Pedidos, Menú, Disponibilidad, Negocio, Equipo). Migración **011** (staff_accounts, clave temporal en base de datos, equipo por local) y **012** (`demo_listed`), ambas aditivas. Seed de cinco locales reales con menús y precios simulados. Sin dependencias nuevas; el acceso con Particle Wave conserva su composición.
- **Archivos clave:** `src/styles/globals.css`, `src/components/ui/*`, `src/features/{catalog,orders,staff,admin,team,pickup}`, `src/app/{equipo,staff,admin,v,cart,checkout,orders,cuenta}`, `supabase/migrations/20261117001{1,2}_*.sql`, `fixtures/real-venues.json`, `scripts/{local-shim,seed-real-venues.mjs,verify-local-flow.mjs}`.
- **Verificado (local):** `tsc`, `eslint`, `vitest` (107 pruebas, incluidas 9 de SQL del equipo en PGlite, política de acceso y seed), `next build`; Playwright de `design-system`, `venue-card`, `product-image` y `local-ui` contra la app; `scripts/verify-local-flow.mjs`: **65 controles** del recorrido real (cliente pide → barra acepta → listo → ticket → validar → entregar; cancelar antes de aceptar y carrera aceptar/cancelar; rechazo con motivo; aislamiento entre cuentas y locales; alta con contraseña temporal, cambio obligatorio también por API, quitar acceso a un solo local y rechazo posterior; agotado y precio nuevo; sesión vencida; sin conexión; 14 pedidos en la barra). Capturas en `docs/evidence/v1/`.
- **Verificado en CI (GitHub Actions, commit `709b42e`):** jobs `checks` (typecheck, lint, 107 pruebas, build, `design-system` y `local-ui`) y `supabase-integration` (Supabase local real en Docker: pruebas SQL y los E2E en vivo `full-demo` —cliente → barra → ticket → retiro concurrente → administrador— y `pickup`) en verde. Vercel construyó el Preview del mismo commit (estado `success`); **no se abrió ni se probó** desde la sesión.
- **No verificado:** **nada contra `onza-dev`; el Preview solo está construido, no recorrido** (la red del entorno bloqueó Vercel y `*.supabase.co`; el conector de Supabase ve otra organización). El servidor local es PGlite con las migraciones reales, **no Supabase**: sin Realtime, Storage, correo, Google ni límites de tasa. Teléfonos físicos, lector de pantalla, sonido/vibración/Wake Lock. Las pruebas E2E en vivo (`full-demo`, `hosted-ux`, `pickup`) y `scripts/verify-*.mjs` se ajustaron a la interfaz nueva pero no se ejecutaron.
- **Decisiones:** coordenadas, fotos y logos de los locales quedan vacíos (no se inventan; la carpeta `public/demo-venues/real/` documenta cómo agregarlos con procedencia); el frontend nuevo no depende de la migración 012 (si falta la columna lista todos); Explorar y el resto conservan el comportamiento existente donde P-1–P-7 siguen pendientes; el rechazo, la clave temporal y el quitar acceso se resuelven en SQL y en la API, no solo en la interfaz.
- **Pendientes / siguiente paso:** ver "Siguiente tarea exacta". Sin resolver: R3 y R5 (P-4), `onza_command` no impide a una cuenta del equipo crear pedidos llamando el RPC directo (la ruta de la app sí lo impide), PEN-001.

### D-2026-11-17-05 · Plan V1 y maquetas navegables F1 (sin tocar la app)

- **Fecha y hora:** 2026-11-17 02:10 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Claude Code (identificador de modelo no se registra en el repo por política de la sesión)
- **Rama y commits:** `fix/hosted-integration` · commit de esta entrada (hash en git log)
- **Qué cambió:** plan ejecutable V1 con fases F1–F7, estado, instrucciones consolidadas, propuestas P-1–P-7, bloqueos y criterios pendientes (`docs/plan-v1.md`). F1 ejecutada: maquetas HTML navegables de cliente, empleado y administrador con plantillas compartidas, tokens negro/ivory/oxblood con contrastes medidos, catálogo de componentes con procedencia, reglas de movimiento y estados, lógica del servidor simulada (permisos, versiones, idempotencia, stock, sesión vencida, revocación por local, clave temporal) y vista de flujo cruzado. Guía de implementación `design/maquetas-v1/GUIA.md`. Bocetos anteriores marcados históricos; AGENTS y hosted-ux-plan apuntan al plan nuevo. **No se tocó la app, Supabase ni Vercel.**
- **Archivos clave:** `docs/plan-v1.md`, `design/maquetas-v1/` (`index.html`, `app.html`, `flujo.html`, `componentes.html`, `GUIA.md`, `assets/`, `data/venues.js`, `verificacion.json`, `capturas/`), `scripts/verify-maquetas.mjs`.
- **Verificado:** `node scripts/verify-maquetas.mjs` en Chromium: 51/51 controles (recorridos entre dos y tres marcos, desbordes en 360/390/1440 claro y oscuro, cero errores de consola); 9 capturas inspeccionadas.
- **No verificado:** la app real (la red del contenedor bloqueó `onza-demo.vercel.app` y `*.supabase.co`; el conector de Supabase ve otra organización); teléfonos físicos, lector de pantalla real, sonido/vibración/Wake Lock en dispositivo; coordenadas, fotos y logos de los bares (OSM, Wikimedia y sitios bloqueados; quedaron `null`, sin inventar). El "hero adjunto" no llegó a la sesión; referencia: acceso actual del repo. No se ejecutó `npm run check` porque no cambió código de la app.
- **Decisiones:** diseño F1 delegado por Manu y sujeto a su revisión; propuestas P-1–P-7 sin aprobar; sin dependencias nuevas (NumberFlow queda como P-7). Bares reales con fuentes, sin relación comercial ni autorización; permisos pendientes antes del lanzamiento.
- **Pendientes / siguiente paso:** revisión visual de Manu; decidir P-1–P-7 y `GUIA.md` §9; luego F2. Bloqueos para F5–F7 en `docs/plan-v1.md` §9 (red, acceso a `onza-dev`, `SUPABASE_SERVICE_ROLE_KEY` de servidor en Vercel, fotos/logos).

### D-2026-11-17-04 · Publicar y comprobar el acceso visual

- **Fecha y hora:** 2026-11-17 00:27 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Codex · GPT-6 (identificador exacto no expuesto)
- **Rama y commits:** `fix/hosted-integration` · `346df98` código publicado; cierre documental en el commit de esta entrada (hash en git log).
- **Qué cambió:** push del hito y del cierre local previo preservado. Vercel generó automáticamente el Preview `dpl_DKAJXz6f2NgWYEPjHdMnc7DvpcFS`, READY, SHA exacto `346df9830520821bb0951385bcedf577bca6fc54`, target=null, source=git. Alias habitual actualizado automáticamente. Sin despliegue manual, cambios de configuración, Supabase, main ni recursos nuevos.
- **Verificado:** 28 controles puntuales HTTPS contra `https://onza-demo.vercel.app`, iguales al alcance visual local; capturas de escritorio/móvil inspeccionadas. Login real por correo de la cuenta demo existente hasta `/v/sala-norte`, destino QR conservado; limpieza de WebGL al navegar al portal laboral; teclado, scroll, Apple deshabilitado, invocación OAuth interceptada, reduced motion, visibilidad simulada y fallos WebGL. Cero errores de ejecución. JSON en `docs/evidence/access/hosted-*.json`.
- **No verificado:** Google completo, correo real de confirmación/recuperación, teléfonos físicos. No se ejecutaron flujos de pedido ni suites ajenas al cambio.
- **Pendientes / siguiente paso:** prueba física de Manu; ningún bloqueo de publicación pendiente.

### D-2026-11-17-03 · Rediseñar el acceso con Particle Wave original

- **Fecha y hora:** 2026-11-17 00:23 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Codex · GPT-6 (identificador exacto no expuesto)
- **Rama y commits:** `fix/hosted-integration` · commit de esta entrada, hash en git log; `dde9764` previo conservado.
- **Qué cambió:** solo acceso cliente y fondo reutilizable. Component.tsx original de Hossain Jahed suministrado por Manu: mismas ecuaciones, puntos cuadrados, cámara y grilla de escritorio; oxblood, velocidad 60% con delta time, fade ligado al alto del titular. SVG originales del vaso y wordmark, ivory sobre negro; Google, Apple deshabilitado y correo desplegable con registro/recuperación; portal laboral conservado. Densidad/DPR móvil limitados, pausa oculta, reduced motion estático, liberación de WebGL y fallback negro. Sin cambios de Supabase, banderas, permisos, pedidos ni main.
- **Archivos clave:** `src/components/backgrounds/particle-wave.tsx`, `src/app/acceso/`, `src/features/account/components/auth-form.tsx`, tokens de acceso, dependencias y atribución en `THIRD_PARTY_NOTICES.md`. Verificador existente adaptado para abrir correo; sin suites nuevas.
- **Verificado:** `npm run typecheck`, `npm run build`, ESLint de los TSX modificados y del verificador, Prettier y `git diff --check`. Chromium contra build local: 28 controles puntuales, capturas 1440×900 y 390×844 inspeccionadas, 320 px sin desborde, scroll al abrir correo, foco de teclado, registro/validación/recuperación, OAuth con destino conservado (navegación interceptada), reduced motion, visibilidad simulada, pérdida/fallo WebGL y cero errores de ejecución. Limpieza de buffers/programa/contexto al navegar y login real con cuenta demo existente hasta el menú de destino. Evidencia en `docs/evidence/access/`.
- **No verificado:** todavía publicación de este cambio; Google completo y correos reales, teléfonos físicos. No se repitieron auditorías de pedidos ni la suite global, por alcance explícito.
- **Decisiones:** código de 21st.dev bloqueado en la consulta inicial; no se fabricó sustituto. Se retomó únicamente tras recibir el original. Revisión estática independiente: se corrigió ubicación del error de correo para que quede junto al envío en móvil.
- **Pendientes / siguiente paso:** push y verificación del despliegue existente, con Preview manual del mismo proyecto solo si el automático no aparece. Sin recursos nuevos ni pagos.

### D-2026-11-16-06 · Activar cuentas en el demo existente y verificar retiro

- **Fecha y hora:** 2026-11-16 22:00 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Codex · GPT-6 (identificador exacto no expuesto)
- **Rama y commits:** `fix/hosted-integration` · `d2de7de` desplegado; cierre documental local posterior (hash en git log).
- **Qué cambió:** fetch/pull --ff-only desde árbol limpio; migración aditiva 010 aplicada únicamente a onza-dev tras dry-run. Cliente demo con correo separado preparado mediante seed existente. Auth callbacks y variables Preview configurados conservando secretos y propiedades previas. Cuentas obligatorias activadas después de migración/cuentas; pagos mock, escenarios de prueba apagados. Nuevo Preview READY; alias onza-demo.vercel.app confirmado. Sin cambios al código de aplicación ni a main.
- **Archivos clave:** `docs/vercel-demo.md`, `scripts/verify-accounts-demo.mjs`, `docs/evidence/accounts-demo-verification.json`.
- **Verificado:** identidad onza-dev ukdjuubekpanizcmppod; dry-run posterior sin pendientes; build Vercel READY dpl_BvikC3oVNDNYytjyLGeBUgk374fU para SHA d2de7de55c821a50c761d997f7c57d30c31631d7. Dieciséis controles HTTPS reales en dos contextos independientes, login por formularios, onboarding con datos ficticios, pedido/refresco, preparar/listo, número público rechazado, retiro privado, entrega y código consumido rechazado; separación cliente/equipo; cero errores de navegador. Script revisado con node --check y ESLint. No se repitieron las 88 pruebas ni se generaron galerías.
- **No verificado:** teléfonos físicos, cámara/audio/GPS, correos reales y Google. La confirmación de entrega fue simulada en navegador, sin bebida física.
- **Decisiones:** conector Vercel devolvió 403 para variables; CLI local autorizada permitió configurarlas sin imprimir secretos. Se conservaron confirmación por correo, contraseñas previas, clave de tickets y controles de protección. El primer intento del verificador se detuvo por dos botones Ingresar; se acotó el selector al formulario, sin cambiar la aplicación.
- **Pendientes / siguiente paso:** prueba física de Manu. Google/SMTP, borrado de cuenta, textos legales, R5/R6 y otros pendientes permanecen explícitos; fuera de este encargo.

### D-2026-11-17-02 · Integrar el diseño aprobado: cuentas, onboarding y portal del equipo (detrás de bandera)

- **Fecha y hora:** 2026-11-17 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Claude Code · `claude-sonnet-5-5`
- **Rama y commits:** `fix/hosted-integration` · hash en `git log` (commit de esta entrada)
- **Qué cambió:** acceso `/acceso` (correo+contraseña con confirmación, Google, Apple deshabilitado "Próximamente", recuperación, "¿Sos personal?"), `/onboarding` (nombre, @usuario único, teléfono +506 no verificado, nacimiento con 18+ validado en SQL, condiciones con fecha y versión, dos preferencias desmarcadas), `/cuenta` (apariencia, preferencias, privacidad), `/equipo/acceso` (portal laboral; `/login` y `/settings` redirigen), `/sesion-activa` (sesión del tipo equivocado: continuar o usar otra cuenta, sin cierre automático). Política de acceso en `src/proxy.ts` + `src/lib/access-policy.ts`; QR conserva destino con `next`. Servidor: las cuentas con membresía nunca crean pedidos; con la bandera, hace falta sesión no anónima y perfil. Retirados los selectores de "resultado simulado" (cliente y barra); el servidor fuerza `approved` salvo `ENABLE_PAYMENT_SCENARIOS=true` (solo pruebas). Migración **aditiva** `202611170010_customer_accounts.sql` (tabla `profiles`, RPC `current_account`, `complete_onboarding`, `update_preferences`). Todo detrás de `ACCOUNTS_REQUIRED` (apagado por defecto): sin la variable el demo desplegado conserva el flujo invitado (R4). Reutilizados backend de pedidos, Realtime, retiro con código privado, cancelación antes de aceptación e idempotencia, sin cambios.
- **Archivos clave:** `supabase/migrations/202611170010_customer_accounts.sql`, `src/proxy.ts`, `src/lib/access-policy.ts`, `src/lib/account.ts`, `src/features/account/`, `src/app/{acceso,onboarding,cuenta,sesion-activa,equipo,auth,confirmar,recuperar,restablecer}`, `src/features/orders/server/order-service.ts`, `tests/db/accounts.test.ts`, `tests/lib/access-policy.test.ts`, `docs/vercel-demo.md`.
- **Verificado (offline, en este entorno):** `tsc --noEmit`, `eslint`, `vitest` completo (26 archivos, 88 pruebas: +6 SQL de cuentas y recorrido con dos sesiones registradas independientes —cliente→barra acepta→listo→número público no retira→código privado entrega una sola vez; cancelación solo antes de aceptar; otra cuenta no ve el pedido—, +8 de política de acceso), `next build`. Pantallas `/acceso`, `/recuperar`, `/equipo/acceso` renderizadas en 360/390/1440, claro/oscuro, sin desborde.
- **No verificado:** este entorno no alcanza `*.supabase.co` ni Vercel y no tiene credenciales; el Supabase MCP conectado pertenece a otros proyectos y no se tocó. Por eso: la migración **no está aplicada** a `onza-dev`, **no hay deploy nuevo**, no se corrió el recorrido E2E con dos navegadores contra Supabase real, ni confirmación por correo, Google, `/auth/callback` ni onboarding en vivo; tampoco la revisión visual de menú y barra con datos reales ni pruebas en teléfono. Las pruebas SQL (PGlite) no sustituyen a Supabase real.
- **Decisiones:** el tipo de cuenta lo decide la base (membresía), no el navegador ni metadatos. Staff creado fuera del autoservicio. Google solo en el acceso de clientes. Borrado de cuenta (R3), nueva versión de condiciones (R5) y borrador tras sesión vencida (R6) quedan sin implementar.
- **Pendientes / siguiente paso:** ver `docs/vercel-demo.md` ("Cuentas de cliente y portal del equipo"): aplicar migración 010, desplegar, `npm run demo:seed-users` con `DEMO_CUSTOMER_*`, Redirect URLs de Auth, luego `ACCOUNTS_REQUIRED=true` y redeploy; después ejecutar el recorrido real en teléfono + computadora y ajustar menú/barra al boceto; R3, R5, R6; Google y SMTP propio.


### D-2026-11-17-01 · Consolidar decisiones y bocetos navegables (sin tocar la app)

- **Fecha y hora:** 2026-11-17 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Claude Code · `claude-sonnet-5-5`
- **Rama y commits:** `fix/hosted-integration` sobre `820faec` · sin commit ni push (cambios en el árbol de trabajo; ZIP entregado aparte)
- **Qué cambió:** **Documentación (E0):** sección 0 nueva en `Onza-Product-Blueprint-v3.md` con lo acordado, dependencias manuales, lo implementado/verificado (con la evidencia existente) y lo pendiente, más las reglas R1–R6 (identidades personal/laboral y linking de Auth, acceso equivocado, borrado de cuenta, migraciones expandir→desplegar→contraer, nuevas condiciones, logout vs. sesión vencida). Secciones contradictorias marcadas como históricas; `AGENTS.md` apunta al blueprint; `Onza-UX-v2.md` y `docs/hosted-ux-plan.md` con aviso/plan vigente. **Bocetos (E1):** prototipo estático en `design/bocetos/` (cliente, cuenta, equipo, barra y administración) con datos ficticios en memoria. **Son bocetos para aprobar, no funciones implementadas**; la app no cambió.
- **Archivos clave:** `Onza-Product-Blueprint-v3.md` (sección 0), `AGENTS.md`, `docs/hosted-ux-plan.md`, `design/bocetos/` (README, `index.html`, `assets/`, `capturas/`).
- **Verificado:** en Chromium (Playwright) recorrido cliente completo con guardas de sesión, carrito de un local con reemplazar/conservar, dock solo en el local dueño, ciclo Recibido→Preparando→Listo→Entregado con la barra, validación de retiro (número público rechazado, código inválido, código correcto), cancelación solo antes de aceptación, sesión equivocada sin cierre automático, empleado sin acceso a compra ni a administración. Sin desbordes horizontales en 360, 390 y 1440 px, claro y oscuro, en las 24 pantallas; sin errores de consola. Capturas inspeccionadas.
- **No verificado:** no se ejecutó la suite de la app (no se tocó código de producto). Los bocetos no se probaron en teléfonos físicos ni con lector de pantalla. Lo descrito como "implementado" en el blueprint se tomó de entradas y evidencia previas; no se re-ejecutó. Comportamiento exacto del linking de Supabase: a confirmar en su documentación antes de implementar R1.
- **Decisiones:** el plan canónico es `docs/hosted-ux-plan.md` (nueva sección "Plan vigente 2026-11-17"). Las reglas R1–R6 se especifican, no se implementan. Los textos legales del boceto son de ejemplo.
- **Pendientes / siguiente paso:** Manu aprueba o ajusta los bocetos. Después, etapas E2–E6 del plan solo con autorización expresa, empezando por una migración aditiva (R4). Dependencias manuales en la sección 0.3 (Google OAuth, SMTP propio, URLs de Auth, textos legales).


### D-2026-11-16-05 · Publicar y comprobar el Preview del hito

- **Fecha y hora:** 2026-11-16 13:23 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Codex · modelo exacto no registrado
- **Rama y commits:** `fix/hosted-integration` · `e1e8987` publicado; esta entrada/evidencia se incorpora en el cierre documental posterior (hash en git log).
- **Qué cambió:** Preview actualizado en el proyecto existente onza-demo desde el código revisado. No se modificaron settings, variables, automatizaciones, protección o recursos. README e informe enlazan la URL probada y distinguen las limitaciones físicas.
- **Verificado:** GitHub Actions [43937917513](https://github.com/msalas0810/onza/actions/runs/43937917513): checks y supabase-integration exitosos. Vercel `dpl_3m1TeU5CtKXozzjJKtBDmYDFtjn4` READY y target=null (Preview), commit exacto e1e8987. Nueve controles HTTPS entre dos sesiones reales: checkout mock, aceptar/preparar/listo, ticket privado, número público rechazado, campo de personal vacío, validación manual, cobro mock/entrega y código consumido rechazado; cero errores de ejecución. Evidencia `docs/evidence/hosted-ux/preview-verification.json`. Comparación administrativa confirma proyecto, deployment de producción, rama production, automatizaciones y protección intactos. Escaneo exacto de credenciales locales sobre los 75 archivos del hito: cero coincidencias; .env.local ignorado.
- **No verificado:** GPS/cámara/audio/safe areas de dispositivos físicos. No se promete funcionamiento en segundo plano ni cobros reales. No se reprodujo la ausencia original del ticket ni React/use.
- **Decisiones:** la auto-revisión rechazó inicialmente target=staging; no creó despliegue. La API rechazó también el literal preview. Se consultó la documentación oficial: omitir target crea Preview. Esa solicitud explícitamente corregida creó solo el Preview autorizado, sin personalizaciones de entorno ni producción.
- **Pendientes / siguiente paso:** abrir el Preview en teléfono como cliente y en otro perfil de computadora como personal; probar QR/código presentado por el cliente. Los locales demo no tienen coordenadas reales: buscar por nombre es el comportamiento inmediato correcto.


### D-2026-11-16-04 · Corregir retiro, carrito y flujos compartidos

- **Fecha y hora:** 2026-11-16 13:13 (America/Costa_Rica)
- **Persona:** Manu
- **IA:** Codex · modelo exacto no registrado
- **Rama y commits:** `fix/hosted-integration` · sin commit al redactar; el cierre posterior registra el hash real del hito.
- **Qué cambió:** retiro con credencial privada de 12 caracteres, distinta del número público, sin precarga en barra; validación SQL con límite de intentos y consumo único. Ticket recuperable y fallback de QR sin cambiar claves. Carrito editable, dock contextual, cambio explícito de local. Explorar ordenado por disponibilidad, ubicación efímera opcional y coordenadas administrables. Ajustes de tema, navegación por contexto y menú/seguimiento compactos. Realtime principal con recuperación acotada y vencimiento puntual.
- **Archivos clave:** `docs/hosted-ux-plan.md`, `docs/hosted-ux-verification.md`, migraciones 008/009, `src/features/{orders,pickup,catalog}`, componentes UI compartidos.
- **Verificado:** `npm run check` (typecheck/lint/74 pruebas/build); 11 casos E2E relevantes aprobados contra onza-dev (con reejecución específica del caso de layout corregido), 7 controles de componentes. Carrera real de tres pedidos con un ganador por pedido; captura repetida/conciliación/recuperación UI; consumo de código, permisos y 29 controles alojados, incluyendo Storage real y restauración. Cliente 360/390/1440 y personal/admin en ambos temas, sin overflow. Cinco capturas, ticket redactado. Revisión independiente estática sin bloqueos.
- **No verificado:** GPS, cámara, audio y safe areas de teléfonos físicos. Geolocalización del navegador emulada para permisos/timeout/imprecisión; ranking con coordenadas solo en fixtures unitarias, porque los locales demo no tienen coordenadas reales. No se reprodujo el error histórico React/use. Publicación/CI/Preview pendientes del cierre.
- **Decisiones:** proyecto real confirmado `onza-dev`; 005–007 ya aplicadas, distinto del diario anterior. Solo nuevas migraciones 008/009, sin reset. 19 tickets cifrados válidos legibles, cuatro payloads históricos malformados, ninguno activo; sin fallos de autenticación AES y sin rotar clave. El número público ya no reclama retiros, pero complete/capture conservan replays idempotentes del responsable validado. Detectado rechazo de Origin en alias actuales: allowlist exacta de URLs asignadas por Vercel al Preview, conservando APP_ORIGIN y sin cambiar configuración.
- **Pendientes / siguiente paso:** cierre de publicación, CI y Preview. Después validación en dispositivos físicos y datos reales de locales. Ver informe para límites exactos.


### D-2026-11-16-03 · Imagen editable para cada trago, en la lista de tragos de cada bar

- **Fecha y hora:** 2026-11-16 ~02:45 (America/Costa_Rica)
- **Persona:** dueño del proyecto
- **IA:** Claude Code · `claude-sonnet-5-5`
- **Rama y commits:** `fix/hosted-integration` · `5b6acc7` (código, migración, pruebas, ilustraciones); el commit siguiente trae esta entrada, el README, `docs/implementation-status.md` y las capturas
- **Qué cambió:** `products.image_url` y la función `update_product_image` (solo admin del local dueño del trago; solo acepta `product-*` en la carpeta del propio local del bucket `venue-images`, con los mismos límites y políticas que las imágenes de bares). El editor de trago de la administración sube, cambia y quita la imagen; la lista de tragos de cada bar y la página del trago la muestran en marco fijo con bordes redondeados y marcador de posición. Seis ilustraciones originales por tipo de trago y un seed idempotente que asigna una a cada trago demo.
- **Archivos clave:** `supabase/migrations/202611160007_product_images.sql`, `src/features/catalog/components/product-image.tsx`, `src/features/admin/components/product-editor.tsx`, `scripts/seed-product-images.mjs`, `public/demo-products/`.
- **Verificado:** `tsc`, `eslint` y `next build` sin errores; `vitest`: 62 pruebas pasan (16 nuevas); Playwright: 61 pasan y 2 se omiten como antes. Permisos: un admin no puede cambiar tragos de otro local (en ambos sentidos), ni bartender, invitado o anon; probado con mutaciones que fallan si se debilita la migración. Marco de 88 × 110 px con radio ≥ 12 px con y sin imagen en 5 anchos, claro y oscuro; imagen rota y ausente; capturas de la lista y el detalle reales con datos ficticios en `docs/evidence/product-*.png`.
- **No verificado:** nada contra `onza-dev`: las pantallas reales se renderizaron contra un servidor REST falso. No se probó la subida real a Storage ni el guardado desde una sesión de admin, ni los límites de tamaño y MIME del bucket. La rama "el trago se guardó pero la imagen falló" está implementada y sin probar de extremo a extremo. Dispositivos físicos.
- **Decisiones:** se reutilizó el bucket y las políticas de Storage existentes (sin migración de Storage nueva). La imagen no sube `products.version` para no invalidar carritos. El campo antiguo de foto de 5 MB (`photo_path`) salió del editor, pero se sigue mostrando como respaldo hasta que el admin suba una imagen nueva. El conector de Supabase de esta sesión sigue viendo otra organización, así que no se aplicó nada a `onza-dev`.
- **Pendientes / siguiente paso:** PEN-007 y PEN-008. Desde la computadora con la CLI autenticada: `npm exec supabase -- db push --remote=ukdjuubekpanizcmppod --dry-run --skip-vault` (revisar el listado), luego sin `--dry-run` y con `--yes`, y `npm run demo:seed-product-images` (y `demo:seed-venue-images` si no se corrió).

### D-2026-11-16-02 · Portada y logo editables por cada bar, con tarjeta nueva

- **Fecha y hora:** 2026-11-16 ~02:30 (America/Costa_Rica)
- **Persona:** dueño del proyecto
- **IA:** Claude Code · `claude-sonnet-5-5`
- **Rama y commits:** `fix/hosted-integration` · `3f58c54` (código, migraciones, pruebas, arte demo); el commit siguiente trae esta entrada, el README, `docs/implementation-status.md` y las capturas
- **Qué cambió:** tarjeta de local con portada y fade a oscuro, logo cuadrado redondeado en la esquina inferior izquierda y, a su derecha, nombre, ubicación opcional y "Ver tragos →"; se quitó el badge Abierto/Cerrado. Nueva pestaña Perfil en la administración (portada, logo, nombre y ubicación, con vista previa). Placeholders si falta la imagen o no carga. Migraciones aditivas: columnas `cover_url`/`logo_url`, función `update_venue_branding` y bucket público `venue-images` (2 MB, jpg/png/webp) con escritura solo para admins del local dueño de la carpeta. Arte demo original y seed idempotente.
- **Archivos clave:** `supabase/migrations/202611160005_venue_images.sql`, `...0006_venue_images_storage.sql`, `src/features/catalog/components/venue-card.tsx`, `src/features/admin/components/venue-profile.tsx`, `src/features/admin/venue-image.ts`, `scripts/seed-venue-images.mjs`, `public/demo-venues/`.
- **Verificado:** `tsc`, `eslint` y `next build` sin errores; `vitest`: 46 pruebas pasan (23 nuevas); Playwright: 41 pasan y 2 se omiten como antes. Incluye aislamiento (un admin no toca nombre, ubicación ni imágenes de otro local; bartender, invitado y anon tampoco), políticas de Storage sobre un esquema `storage` simulado, validación de archivos, contraste medido y capturas de la home en móvil y escritorio, claro y oscuro (`docs/evidence/venue-list-*.png`). Las pruebas de aislamiento se comprobaron con mutaciones: fallan si se debilita la migración.
- **No verificado:** nada contra `onza-dev`. La home real se renderizó contra un servidor REST falso, no contra Supabase. No se probó la subida real a Storage ni el guardado con una sesión de admin, ni los límites de tamaño y MIME del bucket (los aplica el servicio Storage). Dispositivos físicos.
- **Decisiones:** el conector de Supabase de esta sesión ve otra organización (proyectos "Pedidos SaaS" y "pedidos-staging", no `onza-dev`), así que no se aplicó nada a ciegas. Nombre y ubicación se editan solo en Perfil (salieron de Ajustes). Se guarda la URL pública y la función SQL solo acepta URLs del bucket y de la carpeta del propio local. SVG excluido por poder contener scripts. El seed no pisa imágenes que un admin haya subido.
- **Pendientes / siguiente paso:** PEN-007 y PEN-008. Para `onza-dev`, desde la computadora con la CLI autenticada: `npm exec supabase -- db push --remote=ukdjuubekpanizcmppod --dry-run --skip-vault` (debe listar solo `0005` y `0006`), luego sin `--dry-run` y con `--yes`, y `npm run demo:seed-venue-images`.

### D-2026-11-16-01 · Crear el diario de cambios y el protocolo de lectura para IA

- **Fecha y hora:** 2026-11-16 (hora no registrada)
- **Persona:** dueño del proyecto (colaborador de `msalas0810/onza`)
- **IA:** Claude Code · `claude-sonnet-5-5` (sesión en la nube, repo clonado de `main`)
- **Rama y commits:** `docs/diario-de-cambios`, creada desde `fix/hosted-integration` (`bdda420`) · el hash de este commit lo da `git log` (no se puede escribir dentro del propio commit)
- **Qué cambió:** se creó este diario y se hizo obligatorio leerlo antes de programar. `AGENTS.md` (Codex y otros) y `CLAUDE.md` (Claude Code) ahora mandan a leerlo primero. La plantilla de PR pide registrar la entrada.
- **Archivos clave:** `DIARIO.md`, `AGENTS.md`, `CLAUDE.md`, `.github/pull_request_template.md`.
- **Verificado:** se leyó la documentación completa del repo (`README`, `AGENTS`, `CONTRIBUTING`, `docs/01` a `05`, `implementation-status`, `github-vercel`, `review-notes`, `local-execution-plan`, `VALIDACION`) y la estructura de `src/`, `supabase/`, `scripts/`.
- **No verificado:** no se corrió ninguna prueba ni la app; este cambio es solo documentación. Sí se comprobó con `git ls-remote` que `fix/hosted-integration` está en `bdda420` y que `main` sigue en `cd0faa6`. No se comprobó el estado de CI. El dueño confirmó que el demo desplegado es `bdda420` (Ready en Vercel); eso no se verificó desde esta sesión.
- **Decisiones:** un solo archivo en la raíz para que sea imposible no verlo. El historial previo se reconstruyó **solo** de lo que el dueño pegó en el chat, y está marcado como tal.
- **Pendientes / siguiente paso:** retomar **INC-001**. El diario se integró a `fix/hosted-integration` por squash merge (sin PR). La rama remota `docs/diario-de-cambios` **no se pudo borrar desde la sesión** (el proxy bloquea el borrado) y debe borrarla el dueño en GitHub. Falta integrar `fix/hosted-integration` a `main`, solo por PR y con decisión del dueño.

### D-2026-11-16-00 · Desplegar el demo en Vercel *(reconstruida)*

- **Fecha y hora:** 2026-11-16 ~00:23 (America/Costa_Rica)
- **Persona:** dueño del proyecto
- **IA:** no registrado (sesión en el entorno local del dueño)
- **Rama y commits:** `fix/hosted-integration` · `ee82a7b` según el reporte original. El dueño luego confirmó que el demo desplegado es `bdda420` (Ready en Vercel)
- **Qué cambió:** demo desplegado en Vercel contra el mismo Supabase `onza-dev`, pagos mock. Sin merge a `main`, sin base nueva, sin recursos pagados.
- **Archivos clave:** `docs/github-vercel.md`, `docs/implementation-status.md`.
- **Verificado (según el reporte de la sesión):** catálogo, sesión invitada, pedido, reserva mock, persistencia al refrescar, login del bartender y Realtime por WebSocket sobre HTTPS.
- **No verificado:** retiro con código y validación de entrega. El dueño reportó que no apareció el código y que la entrega no pidió validación (**INC-001**).
- **Decisiones:** el Preview conserva la protección de acceso de Vercel.
- **Pendientes / siguiente paso:** INC-001.
- *Fuente: texto pegado por el dueño en el chat. No se verificó contra el repo.*

### D-2026-11-15-02 · Conectar Supabase `onza-dev` y verificar el flujo real *(reconstruida)*

- **Fecha y hora:** 2026-11-15, noche (America/Costa_Rica)
- **Persona:** dueño del proyecto
- **IA:** no registrado
- **Rama y commits:** `fix/hosted-integration` (publicada en GitHub; sin hashes registrados)
- **Qué cambió:** migraciones aplicadas al proyecto alojado, Auth anónimo, Realtime y permisos explícitos con RLS, datos ficticios y usuarios demo idempotentes.
- **Verificado (según el reporte):** flujo completo entre sesiones, persistencia, dobles envíos y dobles capturas; Realtime por WebSocket; 19 controles de permisos y aislamiento; 28 vistas móvil/escritorio en claro y oscuro; 23 pruebas de dominio y 2 E2E reales; typecheck, lint y build.
- **No verificado:** dispositivos físicos, fotos finales, CI. El error React `use()` quedó como "no reproducido" (**PEN-001**).
- **Pendientes / siguiente paso:** ver "Pendientes abiertos".
- *Fuente: texto pegado por el dueño en el chat.*

### D-2026-11-15-01 · Construir las seis etapas del MVP local *(reconstruida)*

- **Fecha y hora:** 2026-11-15 ~21:41 a 22:32 (America/Costa_Rica); duración informada 50 min
- **Persona:** dueño del proyecto
- **IA:** no registrado (el prompt se llama `PROMPT-CODEX-MVP-LOCAL.md`)
- **Rama y commits:** `feat/local-mvp` · cuatro commits locales, `2fc5335` es el último de código; el último de `main` clonado es `cd0faa6`
- **Qué cambió:** cliente, checkout mock, seguimiento, barra, retiro por QR o código y administración. Migraciones con RLS, seeds, CI y documentación para GitHub y Vercel.
- **Archivos clave:** `src/`, `supabase/migrations/202611150001_core.sql` a `...0003_platform.sql`, `supabase/seed.sql`, `docs/implementation-status.md`.
- **Verificado (según el reporte):** typecheck, lint y build; 23 pruebas de dominio y SQL; 16 pruebas de navegador.
- **No verificado:** aceptación multiusuario con Supabase real (no había Docker ni proyecto). 2 pruebas E2E omitidas a propósito.
- *Fuente: texto pegado por el dueño y `docs/implementation-status.md`.*

### D-2026-11-14-00 · Kit de planificación y especificación *(reconstruida)*

- **Fecha y hora:** anterior al 2026-11-15; `VALIDACION.md` está fechado el 2026-11-16 (sin concordancia confirmada)
- **Persona:** dueño del proyecto
- **IA:** no registrado
- **Rama y commits:** `main` · sin hash registrado
- **Qué cambió:** especificación `docs/01` a `docs/06`, marca SVG, tokens de diseño, fuente Inter, fixtures, contratos TypeScript y prompts de ejecución.
- **Verificado:** según `VALIDACION.md`, 42 pares de contraste, 8 SVG y fixtures; todo es del paquete de planificación, no de una app.
- *Fuente: `VALIDACION.md` y `README.md`.*
