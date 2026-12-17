# Plan de operación bootstrap y candidato de lanzamiento

Fecha de la verificación: **2026-12-17**. Rama `claude/awesome-albattani-8tzzbm`. Todo lo de abajo se verificó **sin comprar nada, sin activar pagos y sin escribir en la base** (solo lecturas y un recorrido de navegador sin pedidos). Las cifras de precios salen de búsquedas a las páginas oficiales el mismo día; **no pude abrir esas páginas directamente** (la red de la sesión no resuelve `supabase.com`, `developers.cloudflare.com`, `resend.com`, etc.), así que cada precio lleva su nivel de confianza y hay que reconfirmarlo en el panel antes de pagar.

El checklist de activación, el rollback y los bloqueos están en [`lanzamiento-checklist.md`](lanzamiento-checklist.md). La evidencia, en [`../evidencia/lanzamiento/`](../evidencia/lanzamiento/).

## 1. Qué es «el candidato» y qué no es

- **Candidato de lanzamiento (RC-1):** el commit de esta rama (ver `DIARIO.md`, D-2026-12-17-01). Agrega el **perfil comercial**: una forma verificable de decir «este despliegue no lleva modo demo, simuladores ni pagos reales», con prueba automática, aviso de cobro simulado distinto del de demo y un verificador de sesión limpia.
- **No es «listo para cobrar» ni «listo para producción».** Hay bloqueos que decide una persona (checklist, B1–B12). El principal: **el checkout del perfil comercial está cerrado a propósito** hasta que exista el proveedor real (sección 5.1). Por eso `production` en `wrangler.jsonc` sigue sin desplegarse y `deploy-workers.yml` sigue bloqueado.
- Pagos: `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false` en todos lados; `BacPaymentProvider` sigue fallando como no configurado.

## 2. Stack real y estado verificado hoy

| Capa | Qué usa Onza hoy | Verificado (2026-12-17) | Falta para operar |
| --- | --- | --- | --- |
| Aplicación | Next.js 16 + React 19, empaquetado con OpenNext para Cloudflare Workers (`wrangler.jsonc`) | `npm run check` y `cf:build` (ver evidencia) | — |
| Hosting | Cloudflare Workers, plan **Free**; Worker `onza-branch-preview` (demo desde `main`) | `GET /api/health` → commit `c8e7a48` (= `main`); la API de Cloudflare lista 6 Workers: la demo y 5 viejos (`onza-admin-dev`, `onza-clientes-dev`, `onza-demo`, `onza-negocios-dev`, `onza-sandbox`) que ya no se actualizan | Retirar los 5 viejos (PEN-026); Worker `onza` de producción: no existe |
| Dominio | Ninguno. Solo `onza-branch-preview.onza.workers.dev` | La cuenta de Cloudflare tiene **0 zonas** (API); el registrador no es consultable con el token de la sesión | Comprar dominio (decisión de Manu, sección 4) |
| Base | Supabase `onza-dev` (demo), 77 migraciones aplicadas, 25 MB, 38 pedidos | SQL de solo lectura; **plan, región y tamaño de cómputo de `onza-dev` no se pueden leer desde la sesión** (el conector de Supabase solo ve otro proyecto, `pedidos`, pausado, que no es de Onza; la Management API rechaza el token) | Proyecto Supabase **de producción**, separado (PEN-016) |
| Archivos | Supabase Storage: `venue-images` y `menu-photos` (públicos), `avatars` y `stories` (privados) | 8 objetos, 225 kB en total; límites por archivo 1–50 MB | Fotos finales con derechos (PEN-003) |
| Correo | **Ninguno propio.** Auth usa el SMTP integrado de Supabase: solo entrega a miembros del equipo y con límite por hora | Documentado en PEN-015; sin SMTP nadie fuera del equipo puede crear cuenta con correo (Google e invitado sí) | SMTP con dominio verificado + plantillas con `token_hash` |
| Monitoreo | `observability.enabled` en `wrangler.jsonc` (Workers Logs) y `GET /api/health`; sin alertas | Nadie se entera si la demo se cae | Chequeo externo + alerta (sección 3.5) |
| Backups | Ninguno automático confirmado; hubo un respaldo **lógico** manual (`backup_reset_20261210`). `pg_cron` disponible pero **sin instalar** | Consulta de solo lectura | Plan con backups + prueba de restauración (checklist B8) |
| Pagos | Mock | `/api/health` → `payments: mock_only` | Acuerdo escrito con el adquirente (`docs/pagos-bac.md`) |

Otros hechos útiles: el repo es **público** (GitHub Actions gratis); KV de Cloudflare tiene 4 espacios (uno es de assets de la demo); R2 no está activado en la cuenta.

## 3. Operación bootstrap: recomendación por componente

### 3.1 Dominio
- Un `.com` en un registrador que cobre al costo (Cloudflare Registrar lo hace: «solo el precio del registro y de ICANN»; **orden de US$10–12 al año, no confirmado: ver el precio en el panel**). Tener el dominio en la misma cuenta de Cloudflare permite enrutar el Worker (`routes` en `wrangler.jsonc`) y activar el correo después.
- `.cr` **no** conviene para empezar: los revendedores lo listan entre US$70 y US$391 al año (rango muy disperso, sin lista oficial de NIC Costa Rica).
- Con dominio propio hay que actualizar, en este orden: `APP_ORIGIN` (secreto del Worker; sin él todos los POST dan 403), *Redirect URLs* y *Site URL* de Supabase Auth, los orígenes autorizados del cliente OAuth de Google, y `NEXT_PUBLIC_*`. Apple Pay exige dominio propio.

### 3.2 Hosting (Cloudflare Workers)
- **Free:** 100.000 solicitudes por día y **10 ms de CPU por solicitud**; al pasar el tope diario devuelve error 1027. **Paid:** mínimo US$5 al mes por cuenta, 10 millones de solicitudes y 30 millones de ms de CPU incluidos, luego US$0,30 por millón de solicitudes y US$0,02 por millón de ms. Fuente: documentación de Workers (confianza alta).
- Ya está medido en esta cuenta (PEN-061): con Free, ~3 % de las solicitudes se cortan por CPU. Para una demo se tolera; para un bar que está cobrando una noche de sábado, no. **Recomendación: Workers Paid desde el primer local real.**
- Gratis comercial: no encontré en la documentación de límites ninguna cláusula que prohíba uso comercial del plan Free; la restricción es técnica (CPU y tope diario), no legal. Confirmar en los términos de servicio al pagar.
- **El Worker ya está al 94 % del tope de tamaño de Free:** `cf:build` midió 2887 KiB de 3072 KiB (comprimido). Una dependencia más puede impedir publicar en Free. El tope de Paid es mayor (confianza media; verificar en `workers/platform/limits`). Segunda razón técnica para Paid.
- Los Workers viejos no cuestan nada pero confunden y guardan secretos: retirarlos (PEN-026).

### 3.3 Base (Supabase)
- **Free:** 500 MB de base, 1 GB de archivos, 5 GB de salida de datos, 50.000 usuarios activos al mes, 200 conexiones Realtime simultáneas máximas, **pausa del proyecto tras una semana sin actividad**, 2 proyectos activos, **sin backups automáticos**. **Pro:** US$25 al mes, 8 GB de base, 100 GB de archivos, 250 GB de salida, 100.000 usuarios activos, backups diarios con 7 días, sin pausa; incluye US$10 de crédito de cómputo (cubre una instancia Micro). Restauración a un punto en el tiempo (PITR): complemento de pago, **US$100 al mes por 7 días** (confianza media: una de las fuentes de la búsqueda tenía varios meses de antigüedad).
- Gratis comercial: no encontré restricción comercial para Free. El obstáculo es operativo: **una pausa de una semana** (un bar que cierra por vacaciones) o **ningún backup** son inaceptables con pedidos reales.
- La base de producción **debe ser otro proyecto**, no `onza-dev` (PEN-016): `onza-dev` tiene fixtures, cuentas de prueba, la contraseña del equipo activa y flags de demo encendidos (línea base en [`../evidencia/lanzamiento/linea-base-onza-dev.md`](../evidencia/lanzamiento/linea-base-onza-dev.md)).

### 3.4 Archivos (Storage)
Supabase Storage alcanza: hoy 225 kB; por local, unas 30 fotos de producto de ~150 kB más portada, ≈5 MB. Veinte locales ≈ 100–150 MB, lejos del GB de Free y de los 100 GB de Pro. No hace falta R2 ni un CDN. Revisar: `menu-photos` y `venue-images` son públicos por diseño; `avatars` y `stories` son privados (la consulta de preparación lo comprueba).

### 3.5 Correo, monitoreo y alertas
- **Correo transaccional** (confirmación, recuperación, invitaciones): Resend. **Free:** 3.000 correos al mes, **100 por día**, 3 dominios (permite dominio propio). **Pro:** US$20 al mes, 50.000 al mes, sin tope diario, US$0,90 por 1.000 extra. Alcanza con Free: el acceso del equipo y de la mayoría de los clientes es con Google. Pasar a Pro si se supera 100 por día o 3.000 por mes. Cloudflare Email Routing (gratis) solo **recibe/reenvía**; enviar a destinatarios arbitrarios exige Workers Paid y otro producto: no sirve de reemplazo para el SMTP de Auth. Confianza alta en las cifras de Resend; términos comerciales del plan Free: no encontré restricción.
- **Salud:** `GET /api/health` ya responde estado, pagos y commit. `.github/workflows/uptime.yml` (este candidato) lo consulta cada 15 minutos desde GitHub Actions (gratis en un repo público) y **falla el job si no responde 200 «configured»**: GitHub avisa por correo a quien lo mantiene. Es una alerta de pobre, con cron que puede atrasarse; sirve hasta tener ingresos. Inactivo hasta definir la variable de repositorio `UPTIME_URL` y hasta que el workflow esté en la rama por defecto.
- **UptimeRobot** no se recomienda como primera opción: la búsqueda dio fuentes contradictorias sobre si el plan gratis admite uso comercial; si se usa, leer sus términos vigentes.
- **Errores y registros:** Workers Logs (ya activo). Los números exactos del plan Free cambian el 1 de diciembre de 2026 (pasa a la facturación de Observabilidad; la documentación mostraba 200.000 eventos al día y 3 o 7 días de retención según la página): **verificar en el panel**. Sentry: plan Developer gratis (1 usuario, ~5.000 errores al mes; Team ~US$26 al mes, 50.000 errores); no encontré restricción comercial, pero no la pude verificar. Añadir Sentry cuando haya más de una persona respondiendo incidentes.

### 3.6 Backups y restauración
1. Con Supabase **Pro**: backups diarios (7 días). PITR solo si perder hasta 24 h de pedidos duele más que US$100 al mes (con Onza sin cobrar en línea, el daño es el historial de pedidos y la fidelización; con dinero de por medio, la cuenta cambia).
2. Mientras tanto, y también con Pro: volcado lógico semanal (`supabase db dump` / `pg_dump`) a un almacenamiento **privado y cifrado** fuera de Supabase. R2 (10 GB gratis, pide activarlo con medio de pago) o un Drive privado sirven. No dejar el volcado como artefacto de un repo público.
3. **Prueba de restauración antes del primer local real** (`runbook.md` §3 la pide desde noviembre y nunca se hizo): restaurar en un proyecto aislado, correr `npx supabase db push --dry-run` («up to date») y recorrer un pedido. Anotar cuánto tardó. Sin esa prueba **no se puede afirmar** que existe recuperación.
4. `pg_cron` está disponible en Supabase pero sin instalar: activar `supabase/ops/pg_cron_auto_accept.sql` en producción (PEN-005); sin programador las expiraciones solo avanzan cuando hay tráfico.

## 4. Costos para 1, 5 y 20 bares

### Supuestos (todos son supuestos; ninguno está medido con un bar real)
| # | Supuesto | Valor |
| --- | --- | --- |
| A1 | Pedidos por bar | 120 por noche, 13 noches al mes = **1.560 al mes** (1 bar ≈ 1,6 mil; 5 ≈ 7,8 mil; 20 ≈ 31 mil) |
| A2 | Solicitudes al Worker por pedido (cliente + barra; sin Realtime, que va directo a Supabase) | 40 → 62 mil, 312 mil y 1,25 millones de solicitudes al mes. **Medirlo con `wrangler tail`.** |
| A3 | Conexiones Realtime en el pico por bar | 50 clientes con pedido abierto + 3 pantallas de barra = **53** |
| A4 | Crecimiento de la base | 5 KB por pedido con índices → 8 MB, 39 MB y 155 MB al mes |
| A5 | Correos por mes | 10 % de los clientes nuevos crea cuenta con correo; 20 bares ≈ 60 correos |
| A6 | Pagos | No hay comisiones de adquirente: no existen precios de BAC y no se pidieron |
| A7 | Moneda y fiscalidad | Dólares estadounidenses, sin impuestos ni cambio de moneda |

### Resultado (dólares al mes)
| Concepto | 1 bar | 5 bares | 20 bares | Por qué |
| --- | --- | --- | --- | --- |
| Dominio | ~1 | ~1 | ~1 | ~US$10–12 al año (sin confirmar) |
| Cloudflare Workers Paid | 5 | 5 | 5 | A 20 bares, una noche pico (20 × 125 pedidos × 40) ≈ 100 mil solicitudes: roza el tope diario de Free. Antes ya cortaba ~3 % por CPU |
| Supabase Pro | 25 | 25 | 25 | Con 5 bares el pico (265 conexiones) pasa las 200 de Free; con 20 (≈1.060) pasa las 500 incluidas de Pro: **el sobrecargo por conexión no lo pude confirmar** |
| Cómputo de la base | 0 (Micro, cubierto) | 0–5 | 5–50 | Subir de Micro a Small o Medium solo si la CPU se mantiene alta y las lecturas pasan 500 ms (`runbook.md` §4) |
| Correo (Resend) | 0 | 0 | 0 | Free alcanza |
| Monitoreo | 0 | 0 | 0 | Workers Logs + chequeo de GitHub Actions |
| **Total base** | **≈ 31** | **≈ 31–36** | **≈ 36–81** | |
| Opcional: Sentry Team | — | — | 26 | Más de una persona atendiendo errores |
| Opcional: PITR de Supabase | — | — | 100 | Cuando perder 24 h de pedidos cueste más |
| **Total con opcionales** | — | — | **≈ 162–207** | |

Piso «todo gratis» (no recomendado con pedidos reales): US$0 + dominio. Rompe en: Workers por cortes de CPU y tope diario; Supabase por pausa a 7 días, sin backups y 200 conexiones; Resend por 100 correos al día.

### Qué se puede usar gratis, comercialmente, y cuándo pagar
| Servicio | Gratis alcanza para… | Pagar cuando… | Riesgo si no pagás |
| --- | --- | --- | --- |
| Workers | Demos y pilotos sin pedidos concurrentes | Primer local real (ya medido: ~3 % de cortes) | Pedido cortado en plena noche |
| Supabase | Desarrollo y demos | **Antes del primer local real**: pausa semanal, sin backups, más de ~3 bares (conexiones) | Pérdida de datos o caída por pausa |
| Resend | Hasta 100 correos al día | Más de 100 al día o 3.000 al mes | Cuentas que no confirman |
| Dominio | — | Antes de enseñarle la dirección a un bar | Dirección `workers.dev` poco seria; Apple Pay imposible |
| Sentry | 1 persona, ~5.000 errores | Segunda persona o más errores | Errores sin atender |
| PITR | — | Cuando haya dinero en tránsito o cuando 24 h de historial valgan más de US$100 al mes | Perder hasta 24 h de pedidos |
| GitHub Actions | Repo público: gratis | Si el repo pasa a privado | — |
| Vercel Hobby | **No usar para comercial** (la capa gratis es para uso personal; dato de conocimiento previo, no reverificado). Onza ya no depende de Vercel | — | — |

## 5. Experiencia comercial separada de fixtures y simuladores

### 5.1 El perfil comercial no recibe pedidos (decisión: checkout cerrado)
Dos guardas independientes exigen demo para aceptar un pedido:
- **Servidor:** `assertMockPayments()` (`src/features/payments/server/provider.ts`) exige `DEMO_MODE=true` y se llama en `executeCommand` y en la lectura de pedidos.
- **Base:** `public.onza_command` lanza `DEMO_NOT_ENABLED` si `private.configuration.demo_enabled` es falso (`202611190013_order_window_availability.sql`, línea 139). Además, `staff_password_login` y los flags de demo solo pueden encenderse con `demo_enabled`.

Consecuencia: una base de producción con `demo_enabled=false` (lo que AGENTS.md exige) **rechaza todos los pedidos**, y la base con `demo_enabled=true` es una base de demo. **Decisión de Manu (2026-12-17):** se deja así a propósito. El checkout comercial queda cerrado (`checkoutOpen()` devuelve `false`; el servidor responde `CHECKOUT_CLOSED` con HTTP 409 y la página muestra «Pedidos próximamente») hasta que exista el proveedor real. `onza_command` no se tocó (regla R4; PEN-020). El cobro simulado vive solo en la demo.

### 5.2 Dónde vive cada cosa
| Elemento | Es… | Dónde vive | Qué lo mantiene fuera del perfil comercial |
| --- | --- | --- | --- |
| Menús, mesas y planos de Picnic, Patio Central, La Ronda | Fixture | Datos de `onza-dev` (`supabase/ops/demo-restore-*.sql`, `fixtures/`) | La base de producción es otro proyecto, sin esos datos. `launch-readiness.sql` cuenta empresas `is_demo` y locales visibles de ellas (hoy 3 y 3 en `onza-dev`) |
| `fixtures/real-venues.json` (nombres reales de locales, p. ej. Mil948) | Fixture con **nombres reales sin autorización** («Onza no tiene relación comercial ni autorización de estos locales») | Repo y datos de demo | Los scripts `seed-*` exigen `DEMO_MODE=true`; **bloqueo B6**: no mostrarlos públicamente en producción sin acuerdo |
| Cuentas `@onza.test`, `cliente_demo`… | Fixture | `auth.users` de `onza-dev` | La consulta de preparación cuenta 9 hoy; producción debe tener 0 |
| Acceso de un clic (`/interno`, `/api/demo-session`) | Simulador | Código; solo con `ONZA_ENV=sandbox` + `DEMO_MODE=true` + `DEMO_LOGIN_ENABLED=true` | Ya devuelve 404 (probado en la demo alojada) |
| Resultados de pago simulados (rechazo, timeout) | Simulador | `ENABLE_PAYMENT_SCENARIOS` + `allow_scenarios` en la base | Falso en ambos (línea base: `allow_scenarios=false`); el perfil comercial **falla** si el primero es `true` |
| `/design-system` | Herramienta interna | Código | **Mejora de este candidato:** ahora responde **404 real** (antes la página de «no encontrado» salía con HTTP 200); el verificador lo comprueba |
| Contraseña del equipo (`staff_password_login`) | Simulador de acceso | Base (`onza-dev`: encendida) | Solo puede encenderse con `demo_enabled` (migración 045); producción debe tenerla apagada: control 2 de la consulta |
| Cobro simulado | Registro mock | `private.payments.provider='mock'` | Se **identifica como simulado** en cliente (checkout y pedido), en `/admin/pedidos` (origen «Simulado») y `/admin/finanzas` |

### 5.3 Cómo se dice «cobro simulado» (cambio de este candidato)
`src/lib/payment-mode.ts` ahora redacta el aviso según el perfil:
- demo: «Demostración: Onza no cobra nada. Pagás en el local con tus medios; no pedimos tarjeta.»
- comercial (mock): «**Cobro simulado**: Onza no cobra en línea. Pagás en el local con tus medios; no pedimos tarjeta.»
Con un proveedor real habilitado (hoy imposible) desaparece el aviso de simulación. Nunca hay campos de tarjeta: el verificador falla si encuentra uno.

## 6. Verificación hecha (2026-12-17)
Capturas y JSON en [`../evidencia/lanzamiento/`](../evidencia/lanzamiento/). Resumen:

| Qué | Resultado |
| --- | --- |
| `npx tsc --noEmit`, `eslint .` | sin errores (2 advertencias que ya existían) |
| `npx vitest run` | 128 archivos, 804 pruebas verdes (incluye las nuevas: perfil, aviso de cobro, puerta de producción, salud) |
| `npm run build` y `npm run cf:build` | correctos; «Bundle sin secretos»; Worker 2887 KiB de 3072 KiB |
| Recorrido de sesión limpia, **demo alojada** (`c8e7a48`, versión anterior al candidato) | 18 de 19: falla solo `/design-system` (HTTP 200 en vez de 404); lo corrige este candidato |
| Recorrido de sesión limpia, **candidato en perfil demo** (build local contra `onza-dev`, solo lectura) | 19 de 19 |
| Recorrido de sesión limpia, **candidato en perfil comercial** (mismo build, `ONZA_ENV=production`, `DEMO_MODE=false`) | 21 de 23. Aviso «Cobro simulado», sin «Demostración», sin tarjeta, 404 en `/interno`, `/design-system` y `/api/demo-session`. **Las 2 fallas son reales y esperadas:** el verificador del equipo ve el acceso con contraseña porque la **base** `onza-dev` tiene `staff_password_login=true`. El perfil comercial exige además una base comercial (bloqueo B2) |
| `launch-readiness.sql` sobre `onza-dev` | 7 de 14 filas fallan, como corresponde a una base de demo (línea base) |

**No verificado:** pedidos en el perfil comercial (cerrado a propósito; se verificó que `POST /api/commands` con `create` responde 409 `CHECKOUT_CLOSED` sin tocar la base); la lectura de planes y precios en las páginas oficiales (la red de la sesión no las resuelve); plan, región y cómputo de `onza-dev`; un inicio de sesión real de Google; iPhone y Android físicos; restauración de backups; correo real. El recorrido de sesión limpia crea un usuario **anónimo** en la base de la demo (el botón «Continuar como invitado»); no se creó ningún pedido.
