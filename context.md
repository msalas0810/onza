# Onza · contexto portable

> Actualizado: 2026-12-06 (America/Costa_Rica). Base: `main` `d794bb8` (PR #28, 2026-12-03 13:01) y `dev` `8229263`.
> Para cualquier IA o persona que retome Onza sin la conversación anterior. Si algo aquí choca con el código o con `DIARIO.md`, gana lo verificable: comprobalo y anotalo en el diario.
> Sin secretos ni datos personales. Los nombres de variables de entorno sí; sus valores nunca.

## 0. Cómo usar este archivo

1. Leé primero `DIARIO.md` («Estado actual», «Pendientes abiertos», últimas entradas) y `AGENTS.md`. Ojo: AGENTS.md cita archivos que ya no existen (ver §13).
2. Distinguí niveles de evidencia: **local** (simulador PGlite), **CI** (Supabase local en Docker), **vista previa** (`onza-branch-preview` contra `onza-dev`), **producción** (no existe).
3. Distinguí **lo que pidió el fundador** (§12) de **lo que está construido**.
4. Al terminar una sesión: entrada nueva en `DIARIO.md` con la plantilla del archivo.

## 1. Producto

- **Qué es:** web app (sin app nativa ni landing) para pedir tragos en bares y discotecas de Costa Rica. El cliente pide desde la mesa o la barra, sigue el estado y retira con un QR y un **código privado** (distinto del número público del pedido). La barra trabaja una cola en vivo. El administrador del local maneja menú, disponibilidad, equipo y cierre.
- **Pagos:** **todo simulado.** `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`; `BacPaymentProvider` falla explícitamente (falta acuerdo y manual de BAC, `docs/pagos-bac.md`). En el piloto el local cobra con sus propios medios (datáfono, efectivo) y la barra **marca en Onza que cobró**. «Cobrado» en Onza = marcado por la barra, no dinero confirmado.
- **Piloto:** un local socio, una barra de retiro, menú corto. Local de demo: **Picnic** (`supabase/seed.sql`), con menú, mesas y plano **inventados** (PEN-011/016).
- **Documento canónico de producto:** `docs/producto/blueprint.md` §0 (antes `Onza-Product-Blueprint-v3.md`). En la práctica varias decisiones de §0 fueron superadas (ver §11). Fidelización y juego se construyeron por pedido explícito pero §0 no se actualizó (PEN-024).

## 2. Roles (como están implementados)

| Rol | Acceso hoy | Alcance |
|---|---|---|
| Invitado | Sesión anónima de Supabase; requiere `GUEST_ORDERS=true` en la app y `accounts_required=false` en la base | Explorar, pedir, seguir. Sin puntos ni social |
| Cliente | Google o formulario de correo | Lo del invitado + puntos/cashback + social (si `ONZA_SOCIAL=true`) |
| Empleado (barra) | Google por invitación; en `onza-dev` todavía contraseña (`staff_password_login=true`) | `/staff/<local>`, `/equipo` |
| Administrador del local | Igual que empleado; membresía `admin` en `public.memberships` (las 8 funciones de empresa de `org_memberships` se sincronizan: owner/admin/venue_manager/ops_manager → admin; cashier/kitchen/staff → bartender; analyst → nada) | `/admin/<uuid-del-local>` y la barra |
| Empresa | `org_memberships` | `/panel/*` (resumen, ventas, menú, inventario, horarios, personal, clientes seudonimizados) |
| Mega Admin (operador) | Un único correo de operador con Google + TOTP en 15 min para lo sensible (048, 052) | `/admin/*` de plataforma; cualquier otra cuenta recibe 404 real |

Regla de seguridad: autenticado no es staff (un invitado también es `authenticated`). `private.is_staff(venue, admin_only)` exige no anónimo, sesión Google (o la bandera de contraseña de demo), sin cambio de contraseña pendiente y membresía.

## 3. Flujos principales

1. **Cliente:** Explorar → `/v/<slug>` (o QR de mesa `?spot=`) → carrito → checkout (mayoría de edad, términos, retiro en barra o entrega en el lugar, canje de puntos opcional) → `/orders/<id>`: Recibido → Preparando → Listo (QR + código privado) → Entregado. Cancela solo antes de que lo acepten. El motivo de un rechazo llega al cliente solo con la migración 059.
2. **Barra:** cola en vivo (Realtime) Nuevos / Preparando / Listos → Aceptar o Rechazar (con motivo) → Marcar listo → **Validar retiro** (escanear o escribir código) → Marcar como cobrado → Confirmar entrega. Herramientas: «Agotados» (057), aviso de atrasados, aceptación automática (apagada por defecto), pausar.
3. **Administrador del local:** ver §7.
4. **Mega Admin:** alta de empresas y locales, pedidos, clientes, finanzas, economía, avatares, moderación, historial y papelera, auditoría, seguridad.
5. **Social** (solo con `ONZA_SOCIAL=true`; el desarrollo sigue en `dev`): `/amigos` (amistades, Mis drinks, salidas), `/juego`, `/avatar`, `/tienda`, `/ranking`, `/bares`, `/historias`, `/actividad` (el mapa). Regalos apagados (`social_gifts_available=false`).

Estados de pedido: `pending_authorization, queued, preparing, ready, delivered, canceled, expired, uncollected`. Ventanas: aceptar en 5 min; preparar hasta 2 h; retirar en 20 min.

## 4. Identidad visual

- **Logo:** el vasito (shot) + wordmark, SVG en `brand/svg/` (`onza-shot`, `onza-wordmark`, `onza-lockup`, variantes `-white`, `onza-app-icon`, `favicon`). Nunca reemplazarlo por texto ni emoji.
- **Paleta «black ivory oxblood (V1, 2026-11-17)»** (`design/tokens.json`, `design/tokens.css`): marca oxblood `#741F2C`. Oscuro: fondo `#0D0D0E`, superficie `#18181A`, elevada `#202023`, texto `#F4F1ED`, texto de marca `#E2A2AB`, gráfico `#B33A4C`. Claro: fondo marfil `#F4F1ED`, texto `#0D0D0E`. Temas `light`/`dark` por `:root[data-theme]`, por defecto el del sistema (selector en `/cuenta`).
- Contraste auditado (`design/contrast-audit.md`). Inter Variable local. Toque mínimo 44 px, controles 48, barra 56. Movimiento corto (100–600 ms) y respeta movimiento reducido. Sin gradientes decorativos, carruseles ni métricas ficticias.
- Excepción: la UI social agrega un acento violeta (`src/features/social-ui/social-ui.css`).

## 5. Arquitectura

- Next.js 16.4.6 (con cambios incompatibles respecto de versiones anteriores: leer `node_modules/next/dist/docs/` antes de escribir código), React 19.3.1, TypeScript 6 estricto, zod 4, Supabase (`supabase-js` 2.119, `ssr` 0.12), Radix Dialog, lucide-react. Node 24 (`.nvmrc`). Monolito modular; sin microservicios, Redis, GraphQL ni agentes de IA.
- **Supabase:** Postgres con RLS en todo, Auth, Storage, Realtime. Migraciones `supabase/migrations/` 001–059 (058 solo en `dev`); rollbacks en `supabase/rollbacks/`. **La próxima es la 060.** Regla R4: expandir → desplegar → contraer, solo aditivas.
- Comando central: `public.onza_command` (versión vigente en 013) con helpers redefinidos después. Bitácora de transiciones en `order_events`. Precios congelados por renglón (`order_items.unit_price_minor_snapshot`). Montos en centésimos de colón.
- **Hosting:** Cloudflare Workers con OpenNext (`scripts/deploy/cf-build.mjs` filtra a `NEXT_PUBLIC_*` y busca secretos en el bundle). Vercel **apagado** (`vercel.json`). Un solo build; `ONZA_PORTAL` elige `clientes`, `negocios` o `admin`.
- **Demo local:** `npm run demo:local` (simulador `scripts/local-shim` con migraciones reales sobre PGlite, datos ficticios, pagos simulados; salta 048–052; su Realtime solo avisa cambios). Entrada por rol en `/interno` con código de tester (en `README.md`). `--scenarios` habilita la simulación de noche (`npm run test:shift:local`).

## 6. Ramas y despliegue

- **Ramas permanentes (desde 2026-12-03):** `main` = servicio de barra estable (social apagado salvo `ONZA_SOCIAL=true`); `dev` = social (amigos, avatar, mapa), contiene `main`. Cambios del núcleo: PR corto a `main`, después `main` → `dev`. Las ramas `claude/*` de sesión se integran por PR.
- Clon superficial: la historia local empieza en `8f15892` (2026-11-21); SHAs más viejos del diario no se resuelven aquí.

| Entorno | Desde | Base | Estado |
|---|---|---|---|
| `onza-branch-preview.onza.workers.dev` | `deploy-dev-preview.yml` al empujar a **`claude/serene-bohr-guegup`** (única rama autorizada; otras se integran con push de avance rápido) | `onza-dev` | Funciona; `GET /api/health` informa `commit`. Última verificación: `main` `1540f79`, luego vuelta a `dev` |
| `onza-negocios-dev`, `onza-admin-dev` | despliegue desde sesión | `onza-dev` | Configurados |
| `onza-clientes-dev` | otra cuenta de Cloudflare | `onza-dev` | `configuration_required` (PEN-057) |
| `onza-sandbox.onza.workers.dev` | despliegue desde sesión (2026-11-29) | `pedidos` (001–047) | Operativo, un clic por rol con código |
| `onza-demo` (Worker viejo) | build de 2026-11-27 con `.env` adentro | `onza-dev` | Riesgoso, sin tocar (PEN-026) |
| `onza-demo.vercel.app` | Vercel apagado | `onza-dev` | Código viejo; retirar (acción de Manu) |
| Producción (`onza` Worker) | `deploy-workers.yml`, bloqueado por `CLOUDFLARE_DEPLOY_ENABLED` | — | **Nunca desplegada** |

- **`onza-dev`:** aplicadas 001–056. Faltan **057, 058 (dev) y 059** (PEN-056). `accounts_required=false`, contraseña del equipo encendida hasta probar Google real (PEN-046/048).
- **CI** (`.github/workflows/ci.yml`, en `main`, `dev`, `feat/**`, `fix/**`): `npm run check` + E2E de design-system y local-ui; build de Workers; seguridad; integración con Supabase local (pgTAP, `full-demo`, `pickup`, `busy-shift`; en `dev` también `social-live`).
- Publicar `main`: `docs/operacion/publicar-main.md`.

## 7. Panel del dueño hoy (`/admin/<uuid>`)

- Archivo: `src/app/admin/[venueId]/page.tsx` → `AdminPanel` (`src/features/admin/components/admin-panel.tsx`). Pestañas por `?tab=` agrupadas por momento (`admin-tabs.ts`): **Durante la noche** Ahora, Pedidos · **Antes de abrir** Menú y precios, Capacidad, Entrega y QR, Perfil y horario, Equipo, Fidelización (y social) · **Al cerrar** Resumen y CSV. Escritorio: barra lateral; teléfono: fila deslizable (Resumen queda fuera de pantalla).
- **Ahora** (`now-panel.tsx`): Nuevos/Preparando/Listos/Activos de capacidad; filas de atención (más viejo esperando, listos sin retirar, atrasados ≥ 10/15 min, incidencias de cobro, agotados) con «Ir a la barra»; Abierto/Pausado/Cerrado; «Agotados ahora». Pedidos en vivo con `useLiveOrders`; el panel ignora su estado de conexión; productos y estado del local no se refrescan si los cambia la barra.
- **Pedidos:** Activos / Todos (máximo 100, sin filtro por noche ni búsqueda); acciones: transferir retiro, registrar devolución, cancelar por soporte.
- **Resumen y CSV** (`src/features/analytics/components/admin-summary.tsx`): período día/semana/mes/año; Entregados, No entregados, Ventas netas, Preparación (mediana); **Cierre de caja** (`close-out.tsx`) con Cobrado, Devuelto, Neto para comparar con la caja, Pagado con puntos e incidencias; «Lo que más tarda» (estimación por producto, ≥ 3 pedidos); Pendiente de cobro; Pedidos por hora; Productos; Exportar CSV (14 columnas, sin datos de clientes, ≤ 5 000 filas).
- **Empresa `/panel/ventas`:** Ventas netas, Cobrado, Reembolsado, Entregados, Ticket promedio, No entregados, Puntos canjeados, Comisión de Onza, conciliación, cierre por día, por local, top 15, CSV. **Inventario** solo en `/panel/inventario`.
- Permisos: `requireVenue(venueId, true)` → `has_venue_access` → `private.is_staff(v, true)`; acciones de admin verificadas también dentro de `onza_command`.
- Plan de rediseño: `docs/negocio/panel-del-dueno.md` (aprobado como plan el 2026-12-06; la entrega R1 no empezó y espera confirmación de Manu).

## 8. Analítica: definiciones vigentes y trampas conocidas

- Noche operativa 06:00–06:00 `America/Costa_Rica`; `orders.business_date` se fija al crear el pedido.
- `venue_summary_range` (016/023): pedidos por `coalesce(queued_at, created_at)`; **dinero por hora de la operación de pago**; `reserved_now_minor` es saldo actual, no del período.
- `venue_finance_report` (041): todo por `business_date` (noche del pedido); incidencias `entregado_sin_cobro`, `cobrado_sin_entrega`, `cobro_por_confirmar`, `monto_distinto`.
- **Trampa:** «Ventas netas» del Resumen y «Neto para comparar con la caja» pueden diferir para la misma noche. `/panel` «Ventas entregadas» suma `total_minor`, y su «Hoy» usa fecha calendario (entre 00:00 y 06:00 excluye la noche en curso). Facturación y listas de plataforma también usan fecha calendario.
- Marcas de tiempo: `created_at`, `queued_at`, `preparing_at` (= aceptado), `ready_at`, `delivered_at`; cancelación, vencimiento y devolución solo como `order_events.created_at`. Sin marcas por renglón, sin estación, sin medio de pago, sin IVA/servicio/propina, sin costos, sin tabla de eventos de analítica.
- Disponibilidad: sin bitácora propia; desde 053 `private.admin_versions` guarda cambios de `products` y `venues` con actor y hora.
- Devolución parcial no implementada (una sola devolución por pago).

## 9. Capacidades verificadas por nivel de evidencia

| Capacidad | Local | CI | Vista previa | Producción |
|---|---|---|---|---|
| Pedido → barra → retiro → entrega | sí | sí (Realtime) | sí como invitado en el último código; flujo con cuenta en `8f318e0` | no |
| Agotados (057), motivo de rechazo (059) | sí | sí | **no** (sin aplicar) | no |
| Cierre de caja, CSV, noche cargada | sí (también recorrido del 2026-12-06) | sí (17 comportamientos, 0 discrepancias) | no comprobado | no |
| Mapa social, «Nadie» (058) | sí | sí (#26) | no | no |
| Mega Admin UI | sí (TOTP simulado) | pruebas de base | solo puertas 404 | no |
| Google real | — | — | solo se dibuja el botón | no |
| Pagos | simulados | simulados | simulados | ninguno |

Nunca verificado: teléfono físico, cámara, sonido, vibración, push, lector de pantalla, Google y TOTP reales, CPU de Workers, cobro real.

## 10. Bloqueos

- **De Manu:** aplicar 057/058/059 en `onza-dev` (PEN-056); cuenta de Cloudflare de `clientes-dev` (PEN-057); revocar el token `sbp_` filtrado y borrar los registros de Actions que lo contienen (PEN-051); rotar contraseñas demo, `service_role` y clave de retiro (PEN-025, el repo es público); un inicio real con Google para apagar contraseñas (PEN-046/048); endurecer Auth; retirar Vercel y el Worker `onza-demo`; variables y secretos para publicar `main` (PEN-017).
- **Producto/legal:** proyecto de producción separado, menús y acuerdos reales, textos legales (PEN-016); BAC (PEN-006); pago de regalos (PEN-020/033); revisión ética/legal de «Mis drinks».
- **Técnicos:** E2E `full-demo` intermitente (PEN-054); sin programador durable (PEN-005); sin límite en `/api/auth/google` (PEN-039); verificadores viejos (PEN-019/037/038); sin PITR (PEN-034).

## 11. Decisiones superadas y abiertas

- **Superadas:** cliente sin login → login obligatorio (blueprint §0) → solo Google → **Google o invitado** (049/051; invitado sin puntos). Personal con contraseña → solo Google → contraseña reencendida en `onza-dev` mientras no se pruebe Google. Solo empleado/administrador → empresas con 8 funciones + Mega Admin único. Vercel → Cloudflare Workers. `main` única → `main` + `dev`. Maqueta social → implementación real detrás de `ONZA_SOCIAL`.
- **Abiertas:** blueprint §0 desactualizado (fidelización, juego, empresas, invitados); mantener o retirar el login por correo del cliente (PEN-040); mínimo del mapa 5 vs 10 (PEN-012); preórdenes con el local cerrado (PEN-044); casa del dueño `/admin/<local>` vs `/panel`; medio de pago y «anular cobro» en el cierre; POS del local (Kiopos sin confirmar).

## 12. Pedidos del fundador vs lo entregado

| Pedido (Manu) | Entregado |
|---|---|
| 11-26 «Usá la plataforma de Alberto como referencia» | Entrega en mesa, «Ahora», CSV, hojas de QR (sin copiar código) |
| 11-27 «Seguí con el admin» | Admin por momento de la noche, checklist «Antes de abrir», avisos de atraso, «Al cerrar» |
| 11-28 Super admin multiempresa con un solo correo | Mega Admin + empresas (033–035, 048) |
| 11-29 Completar lo que falta para operar | Inventario, comisiones, finanzas y conciliación, canje, referidos, preórdenes (039–044) |
| 11-30/12-01 Mega Admin como centro integral | Mega Admin 2.0 (053–054); faltan módulos de `docs/negocio/mega-admin-2.md` §5 |
| 12-03 Demo para dueños de bar | Agotados, cierre de caja, simulación de noche, guion `docs/demo-cinco-minutos.md` |
| 12-06 Plan del panel del dueño + este archivo | Plan aprobado (D-2026-12-06-01); ningún cambio de producto todavía |

## 13. Fuentes faltantes o renombradas

- **Renombrados en `d474420` (2026-11-29):** `Onza-Product-Blueprint-v3.md` → `docs/producto/blueprint.md`; `docs/02-arquitectura.md` → `docs/arquitectura.md`; `docs/03-bac-y-pagos.md` → `docs/pagos-bac.md`; `docs/Onza-Portales.md` → `docs/portales.md`; `docs/Onza-*` de negocio → `docs/negocio/*`; auditoría → `docs/seguridad/auditoria.md`; runbook → `docs/operacion/runbook.md`.
- **Borrados en `d474420`:** `docs/plan-v1.md`, `design/maquetas-v1/`, `docs/implementation-status.md`, `docs/01`, `04`, `05`, `Onza-UX-v2.md`, `docs/Onza-Guia-tecnica.md` (el README lo enlaza), `docs/evidence/`.
- **Nunca versionado:** `design/bocetos/` (AGENTS.md dice que está en el historial: es incorrecto).
- **No encontrado:** el `context.md` «adjunto» mencionado en la sesión del 2026-12-06; cualquier mención de Kiopos en el repo.
- Consecuencia: AGENTS.md, el protocolo del diario y el README tienen referencias rotas; corregirlas en una tarea de documentación aparte.

## 14. Índice de fuentes

- Diario: `DIARIO.md` (D-2026-12-06-01 = esta reconstrucción y el plan del panel).
- Producto: `docs/producto/blueprint.md`; plan: `docs/plan-maestro.md`; demo: `docs/demo-cinco-minutos.md`, `docs/demo.md`; portales: `docs/portales.md`; acceso: `docs/seguridad-acceso.md`; negocio: `docs/negocio/*.md` (incluye `panel-del-dueno.md`); operación: `docs/operacion/*.md`; pagos: `docs/pagos-bac.md`.
- Diseño: `design/tokens.json`, `design/tokens.css`, `design/contrast-audit.md`, `brand/`.
- Panel: `src/app/admin/[venueId]/page.tsx`, `src/features/admin/*`, `src/features/analytics/*`, `src/app/panel/*`.
- Datos: `supabase/migrations/202611150001_core.sql`, `…0013_order_window_availability.sql`, `…0016_summary_range.sql`, `…0019_auto_accept.sql`, `…0023_scale_fixes.sql`, `…0025_location_delivery.sql`, `…0041_finance_reports.sql`, `…0053_admin_history.sql`, `…0057_bar_availability.sql`, `…0059_order_cancel_note.sql`.
- Pruebas: `tests/e2e/busy-shift.spec.ts`, `tests/analytics/*`, `tests/db/finance.test.ts`.
- PR fusionados recientes: #14 `e4aab75` (agotados, cierre), #22 `1e27cf7` (059), #25 `1540f79` (Realtime), #28 `d794bb8` (cabecera tablet). Solo en `dev`: #16 `8001983`, #20 `ad63727`, #26 `5cfa736`.

## 15. Reglas para la próxima IA

- Leer el diario antes de escribir código; no trabajar sobre `main` ni desplegar sin pedido explícito.
- No inventar nada de BAC; no presentar pagos simulados como dinero cobrado; no afirmar que algo funciona sin evidencia.
- Precio, permisos y estado se verifican en el servidor; no confiar en lo que mande el navegador.
- Migraciones: aditivas, numeradas desde la 060, con rollback y pruebas de `tests/db`.
- UI en español de Costa Rica (voseo), nombres de dominio en inglés en el código, tokens de diseño para todo color y espaciado.
- Sin secretos en el repo (es público).
