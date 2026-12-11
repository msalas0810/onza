# Onza · Documentación de la API de caja (POS)

Fecha: 2026-12-11. Fuente de verdad: `src/features/pos/schemas.ts` (validación zod), `src/app/api/pos/commands/route.ts` (ruta) y las migraciones `202612110066`–`202612110071` (reglas en la base). Esta API es **interna del portal del equipo**: no es una API pública para terceros (P01 sigue NO IMPLEMENTADA).

## Ruta

`POST /api/pos/commands`

- **Sesión:** cookie de Supabase de una cuenta laboral (`companySession`). Un invitado anónimo o un cliente reciben `NOT_AUTHORIZED` desde la base aunque estén autenticados.
- **Origen:** solo el mismo origen (`rejectForeignOrigin`). Cuerpo JSON de hasta 40 000 bytes.
- **Un comando por solicitud.** El cuerpo es un objeto con `command` y sus campos. Lista cerrada (`POS_RPC`): ningún otro nombre llega a la base.
- **Nada del navegador se cree:** precio, impuesto, servicio, totales, rol, local y estado los calcula o comprueba la base. `expectedPriceMinor` solo sirve para detectar un precio cambiado (`PRICE_CHANGED`).
- **Montos:** enteros en céntimos de colón (`*Minor`). Tasas en puntos básicos (`*Bp`; 1300 = 13 %).
- **Fechas de negocio:** `YYYY-MM-DD`, con corte a las 06:00 de Costa Rica.

### Respuesta

```json
{ "ok": true, "result": { } }
```

```json
{ "ok": false, "error": "APPROVAL_REQUIRED", "message": "Esta acción necesita autorización de gerencia." }
```

Códigos HTTP: `NOT_FOUND`/`PRODUCT_NOT_FOUND` 404 · `SESSION_REQUIRED` 401 · `NOT_AUTHORIZED`/`APPROVER_NOT_AUTHORIZED` 403 · `INVALID_INPUT`/`CARD_DATA_FORBIDDEN`/`REFERENCE_REQUIRED` 422 · `APPROVAL_REQUIRED` 428 · `APPROVAL_INVALID` 401 · `PIN_LOCKED` 423 · `RATE_LIMITED` 429 · `CONNECTION_ERROR` 503 · cualquier otro código de negocio 409 · desconocido 500 (se registra sin datos internos). El texto de cada código está en `src/features/pos/messages.ts`.

### Niveles

`private.pos_level(venue)`: 0 sin acceso · 1 cocina/analista · 2 vender (`staff`) · 3 caja (`cashier`, `bartender`) · 4 gerencia (`owner`, `admin`, `venue_manager`, `ops_manager`, `onza`, operador de plataforma). Las membresías de empresa cuentan solo con inicio de sesión de Google; las membresías históricas de local, con la sesión del equipo. Escribir en un local o empresa suspendidos devuelve `VENUE_SUSPENDED` / `ORGANIZATION_SUSPENDED`; leer sigue permitido.

**«+ gerencia»** significa: la sesión es de nivel 4, o el cuerpo trae `approval: { userId, pin }` de una persona de nivel 4 en ese local. El PIN se guarda con sal y hash (`private.staff_pins`); cinco intentos fallidos lo bloquean 15 minutos (`PIN_LOCKED`).

### Idempotencia

Los comandos marcados «sí» exigen `idempotencyKey` (8–100 caracteres). La base guarda la respuesta en `private.pos_commands` por (clave, local): repetir la misma clave devuelve el mismo resultado sin volver a cobrar, agregar o recibir. Ante un timeout, el cliente reintenta **con la misma clave**.

### Medios de cobro (`check_pay.tenders[].method`)

`cash` · `card_external` (datáfono del banco, fuera de Onza) · `sinpe` · `transfer` · `voucher` · `other`. Son **registros** de lo cobrado en el local: Onza no procesa tarjetas ni consulta bancos. `reference` nunca puede parecer un número de tarjeta (13–19 cifras): `CARD_DATA_FORBIDDEN`. SINPE, transferencia y vale exigen referencia (`REFERENCE_REQUIRED`).

## Comandos

| Comando | Función en la base | Nivel mínimo | Idempotente | Campos |
|---|---|---|---|---|
| `pin_set` | `public.pos_pin_set` | cuenta laboral (cualquier rol) | — | pin |
| `module_set` | `public.venue_module_set` | 4 | — | venueId, module, enabled |
| `settings_save` | `public.pos_settings_save` | 4 | — | venueId, taxRateBp, serviceRateBp, discountWithoutApprovalBp, cashOutWithoutApprovalMinor, closeDifferenceToleranceMinor, receiptFooter |
| `terminal_save` | `public.pos_terminal_save` | 4 | — | venueId, id, name, kind, verification, status |
| `terminal_heartbeat` | `public.pos_terminal_heartbeat` | 1 (lectura) | — | id, status |
| `session_open` | `public.pos_session_open` | 3 | — | terminalId, openingFloatMinor |
| `cash_move` | `public.pos_cash_move` | 3 (+ gerencia sobre el tope) | — | sessionId, kind, amountMinor |
| `session_close` | `public.pos_session_close` | 3 (+ gerencia si la diferencia supera la tolerancia) | — | sessionId, countedCashMinor, denominations, note |
| `session_report` | `public.pos_session_report` | 3 (lectura) | — | sessionId |
| `check_open` | `public.pos_check_open` | 2 | sí | venueId, kind, name, spotId, guests, serverId, sessionId, service, idempotencyKey |
| `check_update` | `public.pos_check_update` | 2 | — | checkId, name, spotId, guests, serverId |
| `check_add` | `public.pos_check_add` | 2 | sí | checkId, items, idempotencyKey |
| `check_send` | `public.pos_check_send` | 2 | — | checkId |
| `line_void` | `public.pos_line_void` | 2 (+ gerencia si ya fue enviada) | — | lineId, restock |
| `line_comp` | `public.pos_line_comp` | 2 + gerencia | — | lineId, comp |
| `check_discount` | `public.pos_check_discount` | 2 (+ gerencia sobre el tope) | — | checkId, kind, value, reason |
| `check_service` | `public.pos_check_service` | 2 + gerencia | — | checkId, waived |
| `check_move_lines` | `public.pos_check_move_lines` | 2 | sí | fromCheckId, toCheckId, name, lines, lineId, quantity, idempotencyKey |
| `check_merge` | `public.pos_check_merge` | 2 | — | fromCheckId, toCheckId |
| `check_void` | `public.pos_check_void` | 2 (+ gerencia con líneas enviadas) | — | checkId |
| `check_pay` | `public.pos_check_pay` | 2 | sí | checkId, sessionId, tenders, idempotencyKey |
| `tender_void` | `public.pos_tender_void` | 3 (+ gerencia) | — | tenderId |
| `refund` | `public.pos_refund` | 3 + gerencia | sí | tenderId, amountMinor, reason, sessionId, restock, lineId, quantity, idempotencyKey |
| `check_get` | `public.pos_check_get` | 2 (lectura) | — | checkId |
| `board` | `public.pos_board` | 2 (lectura) | — | venueId |
| `catalog_extras` | `public.pos_catalog_extras` | 1 (lectura) | — | venueId |
| `modifier_group_save` | `public.pos_modifier_group_save` | 4 | — | venueId, groupId, name, minSelect, maxSelect, position, options, id, priceDeltaMinor, available |
| `modifier_group_archive` | `public.pos_modifier_group_archive` | 4 | — | groupId |
| `product_modifiers_set` | `public.pos_product_modifiers_set` | 4 | — | productId, groupIds |
| `product_codes_save` | `public.pos_product_codes_save` | 4 | — | productId, sku, barcode, cabysCode, station, taxRateBp |
| `category_station_save` | `public.pos_category_station_save` | 4 | — | categoryId |
| `kds_board` | `public.pos_kds_board` | 1 (lectura) | — | venueId, station |
| `kds_bump` | `public.pos_kds_bump` | 1 | — | lineIds, status |
| `inventory_item_save` | `public.inventory_item_save` | 4 | — | venueId, itemId, name, unit, reorderLevel, archived |
| `recipe_set` | `public.recipe_set` | 4 | — | productId, components, itemId, quantity |
| `inventory_receive` | `public.inventory_receive` | 4 | sí | itemId, quantity, totalCostMinor, supplier, reference, note, idempotencyKey |
| `inventory_waste` | `public.inventory_waste` | 3 | — | itemId, quantity |
| `inventory_count` | `public.inventory_count` | 4 | — | venueId, counts, itemId, counted, note |
| `inventory_overview` | `public.inventory_overview` | 1 (costos solo 4 o analista) | — | venueId, from, to |
| `settlement_record` | `public.pos_settlement_record` | 4 | — | venueId, businessDate, method, declaredMinor, reference, note |
| `reconciliation` | `public.pos_reconciliation` | 4 o analista | — | venueId, from, to |
| `clock` | `public.pos_clock` | 1 | — | venueId, action |
| `clock_status` | `public.pos_clock_status` | 1 (lectura) | — | venueId |
| `time_adjust` | `public.pos_time_adjust` | 4 | — | entryId, clockIn, offset, clockOut |
| `timesheet` | `public.pos_timesheet` | 4 o analista | — | venueId, from, to |
| `loss_signals` | `public.pos_loss_signals` | 4 o analista | — | venueId, from, to |

## Ejemplos

Abrir una mesa, agregar dos productos y cobrar mitad SINPE, mitad efectivo:

```json
{ "command": "check_open", "venueId": "<local>", "kind": "table", "spotId": "<mesa>", "guests": 2, "idempotencyKey": "open-7c1f…" }
{ "command": "check_add", "checkId": "<cuenta>", "items": [{ "productId": "<producto>", "quantity": 2, "modifierIds": ["<opción>"] }], "idempotencyKey": "add-91aa…" }
{ "command": "check_send", "checkId": "<cuenta>" }
{ "command": "check_pay", "checkId": "<cuenta>", "sessionId": "<turno>", "idempotencyKey": "pay-03be…",
  "tenders": [ { "method": "sinpe", "amountMinor": 500000, "reference": "SINPE 88112233" },
               { "method": "cash", "amountMinor": 1132700, "tenderedMinor": 1200000 } ] }
```

Cortesía autorizada con el PIN de gerencia en el terminal del bartender:

```json
{ "command": "line_comp", "lineId": "<línea>", "reason": "Cliente frecuente", "approval": { "userId": "<gerente>", "pin": "4826" } }
```

## Otras rutas que usa la caja

- Páginas del servidor (sin API propia): `/staff/[venueId]/caja`, `/staff/[venueId]/caja/recibo/[checkId]`, `/staff/[venueId]/kds`, `/panel/caja`, `/panel/insumos`. Leen con las mismas funciones (`pos_board`, `pos_catalog_extras`, `pos_check_get`, `pos_sessions_list`, `pos_sales_report`, `pos_audit_list`, `inventory_overview`, `pos_reconciliation`, `pos_timesheet`, `pos_loss_signals`).
- `pos_sessions_list`, `pos_sales_report` y `pos_audit_list` no están en `POS_RPC`: solo las llaman páginas del servidor.
- Pedidos digitales del cliente: sin cambios (`/api/orders`, `onza_command`).

## Tablas nuevas visibles con RLS

`public.venue_modules`, `public.pos_terminals`, `public.pos_checks`, `public.pos_check_lines`, `public.modifier_groups`, `public.modifier_options`, `public.product_modifier_groups`: `select` para `authenticated` con política `pos_level(venue) >= 1`. Sin `insert/update/delete` directos: toda escritura pasa por las funciones. El resto (`cash_sessions`, `cash_movements`, `pos_tenders`, `pos_refunds`, `pos_commands`, `staff_pins`, `inventory_*`, `recipes`, `pos_settlements`, `time_entries`, `pos_product_codes`, `pos_category_settings`) vive en el esquema `private`, sin acceso directo.
