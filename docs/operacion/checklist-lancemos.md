# Checklist corto para el día que Manu diga «lancemos»

Presupuesto autorizado hoy: **₡0**. Cobros a clientes: **desactivados**. Nada de esto está hecho ni comprado. Precios: los de Cloudflare, Supabase y Resend salen de búsquedas a sus páginas oficiales del 2026-12-17 (no pude abrir las páginas); reconfirmalos en el panel antes de pagar. Todo lo que no se confirmó dice **por cotizar**. Detalle y bloqueos: [`lanzamiento-checklist.md`](lanzamiento-checklist.md); costos por 1, 5 y 20 bares: [`lanzamiento-bootstrap.md`](lanzamiento-bootstrap.md).

**Qué significa «lanzar» hoy:** abrir el perfil comercial con el catálogo público de bares con acuerdo y el **checkout cerrado** («Pedidos próximamente»). Pedidos con cobro real llegan después, con BAC (paso 10). La demo con pagos simulados sigue disponible para mostrar Onza.

## Imprescindible para el primer bar

| # | Qué hacés | Dónde | Costo | ¿Tercero? | Cómo verificamos |
| --- | --- | --- | --- | --- | --- |
| 1 | Elegir el primer bar y firmar acuerdo: nombre, menú, precios y fotos con derechos | Con el bar | ₡0 | El bar (acuerdo escrito) | Locales sin acuerdo fuera de Explorar (fila 8 de `launch-readiness.sql` en 0) |
| 2 | Revisión legal de términos, privacidad y venta de licor (el checkout aún dice `demo-v1`) | Abogado/a | **por cotizar** (única vez) | Sí: abogado/a; licencias del bar | Versiones reales cargadas y aceptadas en la base |
| 3 | Comprar el dominio | Registrador (Cloudflare Registrar, mismo panel de los Workers) | **por cotizar** al año | Registrador | `https://<dominio>/api/health` responde |
| 4 | Pasar la cuenta de Cloudflare a Workers Paid | dash.cloudflare.com → Workers → Plans | ~US$5 al mes (reconfirmar) | Cloudflare | Cortes por CPU en 0 (`wrangler tail`); Worker pasa de 2887 KiB sin error |
| 5 | Crear proyecto Supabase **Pro** nuevo, con backups diarios | supabase.com → New project | ~US$25 al mes (reconfirmar; incluye crédito de cómputo Micro) | Supabase | Plan Pro visible; `supabase db push --dry-run` lista exacta (reconciliar antes las migraciones POS/fiscal, PEN-067) |
| 6 | Ejecutar `supabase/ops/launch-readiness.sql` en el proyecto nuevo | SQL Editor | ₡0 | — | Filas 1–5 y 7–14 en «sí» (el 4 ahora debe ser `false`) |
| 7 | SMTP propio (Resend Free) con el dominio, plantillas con `token_hash`; captcha o límite a inicios anónimos; contraseña mínima 8 | Resend + Supabase → Authentication | ₡0 hasta 3.000 correos/mes y 100/día | Resend; verificación DNS | Llega confirmación y recuperación a un correo externo |
| 8 | Rotar credenciales expuestas (PEN-025/051) y generar `PICKUP_TOKEN_ENCRYPTION_KEY` de producción | Supabase y GitHub | ₡0 | — | Registros de runs viejos borrados; secreto nuevo cargado con `configure-workers-secrets.mjs --env production` |
| 9 | Publicar con `deploy-workers.yml` y probar la sesión limpia | GitHub Actions (a mano, desde `main`) | ₡0 | — | `BASE=https://<dominio> npm run verify:launch -- --expect commercial` en verde (perfil `commercial`, checkout cerrado, equipo solo Google) |
| 9b | Probar la restauración del backup en un proyecto aislado | Supabase | ₡0 (proyecto temporal gratis; confirmar el límite de 2 proyectos) | — | `db push --dry-run` = «up to date» y tiempo anotado |
| 9c | Activar la alerta: variable `UPTIME_URL` | GitHub → Settings → Variables | ₡0 | — | Forzar un fallo y recibir el correo de GitHub |
| 9d | Probar Google real (cliente, empleado, operador) y un iPhone y un Android físicos | Dispositivos | ₡0 | Google (cliente OAuth con el dominio nuevo) | Recorrido anotado en `DIARIO.md` |

Total recurrente imprescindible: **~US$30 al mes** (Workers Paid + Supabase Pro) **más el dominio, por cotizar**, más el costo legal, por cotizar.

## Para cobrar de verdad (después, con BAC)

| # | Qué hacés | Dónde | Costo | ¿Tercero? | Cómo verificamos |
| --- | --- | --- | --- | --- | --- |
| 10 | Obtener acuerdo escrito, manual técnico, sandbox y credenciales de prueba | BAC (`docs/pagos-bac.md`) | Comisiones y cuotas: **por cotizar** | **BAC**: alcohol, retiro presencial, plataforma multi-bar, una afiliación por bar o acuerdo de plataforma | Documento firmado y credenciales de sandbox en manos de Manu |
| 11 | Implementar `BacPaymentProvider` contra el manual y abrir `checkoutOpen()` solo con el proveedor real | Código (otra etapa, otra aprobación) | ₡0 de infraestructura; tiempo de desarrollo | BAC valida casos de prueba y autoriza la salida | Pruebas de idempotencia, timeout, captura, anulación y devolución en sandbox; autorización escrita de BAC |
| 12 | Facturación electrónica fiscal y verificación de edad | Contador/a, Hacienda | **por cotizar** | Hacienda, contador/a | Definido por escrito |

## Upgrades que pueden esperar

| Cuándo | Upgrade | Costo | Señal para pagarlo |
| --- | --- | --- | --- |
| Más de 100 correos al día o 3.000 al mes | Resend Pro | ~US$20 al mes (reconfirmar) | Cuentas que no confirman |
| 5 bares o más | Subir el cómputo de la base (Small o Medium) | **por cotizar** (el crédito de Pro cubre Micro) | CPU sostenida alta, lecturas p95 > 500 ms |
| 20 bares | Revisar el límite de conexiones Realtime de Pro | **por cotizar** (cargo por exceso sin confirmar) | Pico de ~53 conexiones por bar |
| Más de una persona atendiendo errores | Sentry Team | ~US$26 al mes (reconfirmar) | Más de ~5.000 errores al mes |
| Dinero en tránsito | PITR de Supabase | ~US$100 al mes por 7 días (reconfirmar) | Perder 24 h de pedidos cuesta más |
| Volcados fuera de Supabase | R2 | ₡0 hasta su cuota gratuita; pide medio de pago (**por cotizar** si se supera) | Se decide el respaldo externo |
| Apple Pay / Google Pay | Merchant ID y dominio verificado | **por cotizar** | Lo permita BAC |

## Rollback (resumen)
Worker: `npx wrangler rollback --env production`. Variables: volver al valor anterior y publicar. Dominio: dejar vivo el `workers.dev`. Migraciones: no se revierten, se corrigen con otra aditiva. Datos: restaurar backup en proyecto aparte. Detalle en `lanzamiento-checklist.md`, sección 3.

## Pregunta exacta para BAC
> Para una plataforma que permite pedir bebidas alcohólicas a varios bares y retirarlas presencialmente con un código QR, donde cada bar es un comercio distinto: ¿qué producto o contrato de BAC lo admite (dado que el contrato de e-commerce publicado F-CRI-0006171 V5 prohíbe en 3.11 «Licores, Market Place y Facilitadores de Pago»), debe cada bar afiliarse por separado o existe un acuerdo de plataforma, y pueden entregarnos el manual técnico, las credenciales de sandbox y la lista de costos de autorización, captura, anulación y devolución?

Las otras nueve preguntas están en `docs/pagos-bac.md`. No se envió ninguna.
