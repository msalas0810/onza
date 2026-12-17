# Checklist de activación, rollback y bloqueos antes de cobrar de verdad

Complementa a [`lanzamiento-bootstrap.md`](lanzamiento-bootstrap.md). Estado a **2026-12-17**. Nada de esto está activado: este documento no compra, no despliega producción y no habilita pagos.

Leyenda de responsable: **Manu** = decisión o acción de la cuenta dueña; **Código** = cambio en el repo; **Ambos**.

## 1. Bloqueos (nadie cobra de verdad mientras alguno siga abierto)

| ID | Bloqueo | Por qué bloquea | Quién | Cierre verificable |
| --- | --- | --- | --- | --- |
| **B1** | **Producción no puede recibir pedidos.** `assertMockPayments()` exige `DEMO_MODE=true` y `onza_command` lanza `DEMO_NOT_ENABLED` si `demo_enabled` es falso | AGENTS.md prohíbe producción con demo, y sin demo la base rechaza todo pedido (5.1 del plan) | **Manu decide** entre A y B; luego Código con aprobación (toca `onza_command`, R4) | Ver «Decisión B1» abajo |
| **B2** | Base de producción inexistente y migraciones sin reconciliar | `onza-dev` tiene 77 migraciones; `main` trae 63 archivos hasta la 065. Las 14 restantes (POS, lo fiscal: `20261212…`, #56) no están en `main`, y los nombres usan dos formatos de versión | Manu crea el proyecto; Código reconcilia la numeración | `supabase db push --dry-run` sobre el proyecto vacío = lista exacta; `launch-readiness.sql` con las filas 1–5, 7–11 en «sí» |
| **B3** | Sin dominio propio | `workers.dev` no sirve para Apple/Google Pay ni da confianza; cambia `APP_ORIGIN`, Auth y OAuth | Manu | Zona en Cloudflare, ruta del Worker, `APP_ORIGIN`, Redirect URLs y orígenes de Google actualizados; `verify:launch` pasa contra el dominio |
| **B4** | Correo de Auth sin SMTP (PEN-015) y Auth sin endurecer | Sin SMTP nadie fuera del equipo crea cuenta con correo; protección contra contraseñas filtradas apagada (PEN-048); 20 avisos de «inicios de sesión anónimos» sin captcha ni límite por IP (PEN-039) | Manu (panel de Supabase) | Correo de confirmación y de recuperación llegan a una dirección externa; captcha o límite en inicios anónimos; contraseña mínima 8 |
| **B5** | Credenciales expuestas sin rotar (PEN-025, PEN-051) | Contraseñas de cuentas demo y un token `sbp_` estuvieron en repo público o registros | Manu | Rotadas; registros de los runs 46545077548 y 46688845091 borrados |
| **B6** | **Nombres reales de locales sin autorización** (`fixtures/real-venues.json`) y menús inventados (PEN-016) | Mostrar a «Mil948» u otro con precios inventados como si fuera suyo es un riesgo legal y comercial | Manu (acuerdo por local) | En producción solo hay locales con acuerdo escrito; fila 8 de la consulta en 0 |
| **B7** | Textos legales provisionales | El checkout envía `termsVersion: "demo-v1"` y `privacyVersion: "demo-v1"` fijos | Manu (revisión legal) + Código (versiones reales) | Textos revisados por una persona con criterio legal; versiones reales aceptadas y guardadas |
| **B8** | Backups y restauración nunca probados | Sin prueba no se puede afirmar recuperación (`runbook.md` §3) | Manu (plan Pro) + Código (guion) | Restauración a un proyecto aislado, `db push --dry-run` = «up to date», un pedido completo; tiempo anotado |
| **B9** | Pagos reales: sin acuerdo ni manual | Contrato público de BAC prohíbe alcohol y facilitadores de pago (3.10, 3.11); no hay manual ni sandbox. `BacPaymentProvider` falla a propósito | Manu | Acuerdo escrito que cubra alcohol, retiro y plataforma multi-bar; manual y sandbox; solo entonces se escribe código |
| **B10** | Sin pruebas en dispositivos reales ni Google real | PEN-002 (iPhone/Android: cámara, audio, safe area), PEN-046 (inicio de sesión de Google nunca probado completo), PEN-041 (primer ingreso del operador y TOTP) | Manu | Recorrido en un iPhone físico y un Android; una cuenta de Google real entra como cliente, empleado y operador |
| **B11** | Programador de vencimientos sin instalar (PEN-005) | Sin `pg_cron`, la auto-aceptación y las expiraciones solo avanzan con tráfico | Manu aplica `supabase/ops/pg_cron_auto_accept.sql` | Fila 12 de la consulta en «sí» |
| **B12** | Facturación y alcohol | Las facturas internas no tienen validez fiscal (PEN-042); la mayoría de edad es una casilla, no una verificación; licencias de venta de licor por local | Manu (contador y abogado) | Definido por escrito antes de cobrar |

### Decisión B1 (hay que elegir; no está implementada)
- **A. «Pedido sin cobro en línea» como producto comercial inicial (recomendada).** Onza no cobra: el cliente paga en el local, que ya es la experiencia actual. Cambios, todos con aprobación y pruebas de concurrencia: una migración que agregue `private.configuration.orders_enabled` (desacoplada de `demo_enabled`) y haga que `onza_command` la use en lugar de `demo_enabled`; `assertMockPayments` pasa a aceptar `DEMO_MODE=false` solo con el perfil comercial válido (`launchProfile()==="commercial"`); el registro de pago sigue siendo `mock` y se **presenta como «Cobro simulado»** (ya hecho en este candidato). `demo_enabled` queda solo para los flags de demo.
- **B. No lanzar hasta tener pagos reales** (B9). Más honesto en el cobro, pero deja de lado el piloto.
Mientras no se decida, `production` queda sin desplegar.

## 2. Checklist de activación (en orden)

Marcá cada punto solo con la evidencia al lado. Un paso que no se pudo comprobar se anota como «no verificado», no como hecho.

**Fase 0 · Antes de gastar un dólar**
- [ ] Decidir B1 (A o B) y B9 (¿hay camino a un acuerdo de pagos?). Responsable: Manu.
- [ ] Elegir y consultar con el primer bar real: acuerdo, menú, precios, horarios (B6).
- [ ] Texto legal revisado (B7).

**Fase 1 · Infraestructura mínima (primer pago de infraestructura; ≈ US$31 al mes + dominio)**
- [ ] Comprar el dominio y ponerlo en la cuenta de Cloudflare (B3). Confirmar su precio en el panel.
- [ ] Crear un proyecto Supabase **Pro** nuevo, en la región más cercana a los bares, con backups diarios (B2, B8). Anotar plan, región y cómputo (hoy no son legibles desde la sesión).
- [ ] Pasar la cuenta de Cloudflare a Workers Paid (US$5).
- [ ] Reconciliar y aplicar migraciones al proyecto nuevo con `npx supabase db push --dry-run` primero (B2).
- [ ] Ejecutar `supabase/ops/launch-readiness.sql`: todas las filas en «sí» salvo las que dependan de B1.
- [ ] Rotar credenciales (B5); generar `PICKUP_TOKEN_ENCRYPTION_KEY` nuevas para producción (el valor de demo **no** se reutiliza).
- [ ] SMTP propio con dominio verificado y plantillas con `token_hash`, captcha o límite en inicios anónimos, contraseña mínima 8 (B4).
- [ ] Programar vencimientos con `pg_cron` (B11).

**Fase 2 · Candidato en producción cerrado (sin público)**
- [ ] `npm run verify:launch -- --config` → «Todo en orden» (`production` sin demo ni simuladores).
- [ ] Cargar secretos con `scripts/deploy/configure-workers-secrets.mjs --env production --origin https://<dominio>`; nunca en `.env` del repo.
- [ ] Publicar **solo** con `deploy-workers.yml` (a mano, desde `main`, con `CLOUDFLARE_DEPLOY_ENABLED=true`).
- [ ] `BASE=https://<dominio> npm run verify:launch -- --expect commercial --out docs/evidencia/lanzamiento/produccion`: todo en verde (perfil `commercial`, sin «Demostración», 404 en `/interno` y `/design-system`, sin campos de tarjeta, «Cobro simulado» visible, equipo sin contraseña).
- [ ] Restauración probada (B8) y volcado lógico semanal configurado.
- [ ] Activar `uptime.yml` (variable `UPTIME_URL`) y confirmar que llega un correo cuando se fuerza un fallo.
- [ ] Noche de ensayo con el bar real: invitado, cliente con Google, barra, retiro con QR, entrega única; en iPhone y Android físicos (B10).

**Fase 3 · Apertura**
- [ ] Datos de prueba, cuentas `@onza.test` y empresas `is_demo` = 0 en producción (filas 7–10).
- [ ] Un responsable de guardia y un canal para quien reporte un problema.
- [ ] Anuncio solo del local con acuerdo (B6).

**Fase 4 · Cobrar de verdad (NO es parte de este candidato)**
- [ ] B9 cerrado por escrito. Nuevo plan: implementar `BacPaymentProvider` contra el manual, sandbox, conciliación, pruebas de idempotencia y de timeout, revisión de seguridad y autorización bancaria. Hasta entonces `REAL_PAYMENTS_ENABLED=false` y el verificador falla si alguien lo cambia.

## 3. Rollback

| Qué se rompió | Acción | Se revierte con | Datos |
| --- | --- | --- | --- |
| Una versión del código | `npx wrangler rollback --env production` (o `--env demo` en la demo) publica la versión anterior del Worker | Inmediato | Las migraciones son aditivas (R4): el código anterior sigue funcionando con el esquema nuevo |
| Un cambio de variables o secretos | Volver al valor anterior con `configure-workers-secrets.mjs` y publicar de nuevo | Minutos | — |
| Un mal despliegue de dominio | Dejar vivo el Worker en `workers.dev` como respaldo; quitar la ruta del dominio en Cloudflare | Minutos | — |
| Un local con problema | Mega Admin → local → pausar o suspender; el catálogo deja de aceptar pedidos de ese local | Inmediato | Se conservan |
| Abuso de invitados | Desactivar inicios anónimos en Supabase Auth o activar captcha | Minutos | — |
| Una migración mala | **No hay rollback de migraciones.** Escribir una migración correctiva aditiva; si hay pérdida, restaurar el backup en un proyecto aparte y copiar lo necesario | Horas | Depende del último backup (diario con Pro) |
| Pérdida de datos | Restaurar el último backup en un proyecto nuevo, validar con `db push --dry-run`, cambiar `NEXT_PUBLIC_SUPABASE_URL` y la clave publicable **recompilando** (son variables de build) | Horas, anotar el tiempo real en la prueba B8 | Hasta 24 h de historial con Pro sin PITR |
| Credencial filtrada | Rotar en el panel del proveedor. `PICKUP_TOKEN_ENCRYPTION_KEY` **no** se cambia con pedidos abiertos: deja ilegibles los tickets (no hay rotación con dos claves todavía) | Minutos | — |
| Pagos reales encendidos por error | Poner `REAL_PAYMENTS_ENABLED=false` y publicar; `BacPaymentProvider` falla de todos modos; el verificador y el perfil `invalid` lo detectan | Minutos | Ningún pago real existe hoy |

## 4. Evidencia mínima que debe existir antes de «cobrar»
1. `verify:launch --expect commercial` en verde contra el dominio, con capturas.
2. `launch-readiness.sql` sin filas rojas.
3. Acuerdo de pagos y manual (B9) en manos de Manu.
4. Restauración de backup probada y fechada (B8).
5. Prueba física en iPhone y Android (B10).
