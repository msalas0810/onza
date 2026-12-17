# Contrato de movimientos de puntos

17 de diciembre de 2026 · D-2026-12-17-01. Para quien construya o lea movimientos de puntos desde otro frente (caja/POS, campañas, reportes, soporte). Describe **lo que el código de hoy hace**, comprobado con `tests/security/points-ledger-contract.test.ts` (5 pruebas) y `tests/db/loyalty.test.ts`/`economy.test.ts`; lo que falta o se propone está marcado como **propuesta, no implementado**.

## 1. Tres libros, no mezclarlos

| Libro | Tabla | Unidad | Alcance | Se acumula cuando… |
|---|---|---|---|---|
| **Puntos de fidelidad** | `private.loyalty_ledger` (+ `loyalty_allocations`) | punto entero; **1 punto = ₡1 = 100 unidades menores** | por cliente **y por local** | el pago pasa a `captured` |
| **Monedas** (Avatar Coins) | `private.coin_ledger` + `coin_balances` | moneda entera | por cuenta, global | el pedido pasa a `delivered` (o compra de paquete) |
| **XP** | `private.xp_ledger` + `xp_totals` | entero | por cuenta, global | el pedido pasa a `delivered` |

Este contrato es sobre todo del primero (el que un local entiende como «puntos»). Monedas y XP siguen las mismas ideas con otras tablas (sección 6).

## 2. Quién puede escribir (nadie, salvo funciones del servidor)

- Los tres libros están en `private`: **ni `anon`, ni `authenticated` (cliente, barra o administrador del local) tienen privilegio alguno** sobre ellos. Se comprueba en las pruebas (`permission denied`).
- Cada libro tiene un disparador de «solo se agrega»: **`update` y `delete` se rechazan**, incluso para el dueño del esquema.
- Los únicos escritores son funciones `SECURITY DEFINER` con `search_path` fijo, invocadas por disparadores sobre el pedido y el pago, o por RPC que validan `auth.uid()`:
  - `private.loyalty_award(order)`, `private.loyalty_reverse(order)`, `private.loyalty_expire(venue, customer)`;
  - `public.loyalty_redeem_order(order, points)` (el cliente sobre su propio pedido) y `private.loyalty_restore_redeem(order)`;
  - `private.coin_grant/coin_spend/coin_revoke`, `private.xp_grant/xp_revoke`, y `economy_admin_command` (ajustes de monedas/XP por el Mega Admin con motivo).
- **El otro frente no inserta filas en estos libros ni llama a estas funciones `private`.** Si necesita un movimiento nuevo, pide una función nueva y aprobada (sección 7).
- **Una compra hecha como invitado (`orders.guest`) nunca acumula puntos**, ni siquiera después de reclamarla con `claim_guest_orders` (migración 051); una cuenta del equipo no puede comprar (`STAFF_CANNOT_ORDER`). El perfil de cuenta **no** se exige para los puntos de fidelidad, pero sí para monedas y XP (invariante I7).

## 3. Movimientos que existen hoy

`private.loyalty_ledger.kind` solo admite **`earn`, `reversal`, `expire`, `redeem`**. No hay `adjust` manual para puntos de fidelidad.

| Hecho | Disparador | Movimiento | Dedupe / idempotencia | Se deshace con |
|---|---|---|---|---|
| Pago `authorized → captured` | `loyalty_payment_status` | `earn` (+N, `funder`, `expires_at`, `campaign_id` opcional) | `loyalty_award` no hace nada si ya hay un `earn` del pedido; índice único `(order_id, campaign_id)` salvo `restore` | `reversal` |
| Pago `→ refunded` | `loyalty_payment_status` | `reversal` (−lo que quede de cada abono) + asignación | índice único `(order_id, campaign_id)` para `reversal`; solo consume lo no consumido | — |
| Cliente canjea puntos en su pedido (solo con pago `authorized`) | `loyalty_redeem_order` | `redeem` (−N) + asignaciones FIFO por vencimiento | un solo canje por pedido (`ALREADY_REDEEMED`) | `earn` con `metadata.restore` |
| Pedido cancelado/vencido antes de cobrar, o reembolsado | `zz_loyalty_redeem_release` / `…_refund` | `earn` de devolución (`metadata.restore=true`, mínimo 7 días de vigencia) | índice único `(redeem_id, earn_id)` | — |
| Un abono cumple su vigencia | `loyalty_expire` (al consultar saldo o canjear) | `expire` (−lo que quede) + asignación | solo consume el remanente | — |

**Orden en el tiempo (importante para quien lea el libro):** los puntos se acreditan **al cobrar**, no al entregar. Monedas y XP, **al entregar**. Un reembolso revierte los tres. Un pedido cobrado y no entregado ya tiene sus puntos.

**Redondeo y base:** `puntos = floor(floor(línea × base_en_efectivo / total) × porcentaje / 10000)`, donde `base_en_efectivo = total − canjeado × 100`. Lo canjeado **no acumula**. Presupuestos de campaña: se recorta al tope restante.

## 4. Invariantes (las 7 se comprueban con SQL; deben devolver 0 filas)

```sql
-- I1 un abono nunca se consume por encima de lo que valía
select e.id from private.loyalty_ledger e join private.loyalty_allocations a on a.earn_id=e.id
 where e.kind='earn' group by e.id,e.points having sum(a.points)>e.points;
-- I2 el consumo (reversa, vencimiento, canje) es negativo y su suma coincide con lo asignado
select c.id from private.loyalty_ledger c left join private.loyalty_allocations a on a.consumer_id=c.id
 where c.kind in ('reversal','expire','redeem') group by c.id,c.points
 having c.points>=0 or -c.points<>coalesce(sum(a.points),0);
-- I3 ningún cliente tiene saldo negativo en un local
select customer_id,venue_id from private.loyalty_ledger group by customer_id,venue_id having sum(points)<0;
-- I4 un solo abono por pedido y campaña (las devoluciones de canje llevan «restore»)
select order_id from private.loyalty_ledger where kind='earn' and not (metadata ? 'restore')
 group by order_id,coalesce(campaign_id,'00000000-0000-0000-0000-000000000000'::uuid) having count(*)>1;
-- I5 por pedido no se revierte más de lo acumulado
select order_id from private.loyalty_ledger where order_id is not null and kind in ('earn','reversal')
 group by order_id having sum(points)<0;
-- I6 un abono exige pedido y quien lo financia; es positivo y vence
select id from private.loyalty_ledger where kind='earn' and (order_id is null or funder is null or points<=0 or expires_at is null);
-- I7 ninguna compra de invitado acumula puntos
select l.id from private.loyalty_ledger l join public.orders o on o.id=l.order_id where l.kind='earn' and o.guest;
```

**Saldo** de un cliente en un local = `sum(points)` de sus filas. No hay tabla de saldo (a diferencia de monedas): el saldo siempre se calcula del libro, así no puede desviarse.

Las pruebas ejercitan acumular, canjear, cobrar un pedido canjeado (el cobro baja en el valor del canje), reembolsar los dos pedidos, cancelar un pedido canjeado antes de cobrar (los puntos vuelven **una sola vez**, y no se puede canjear de nuevo en el mismo pedido) y vencer abonos (una segunda pasada devuelve 0). Tras cada paso, I1–I7 dan 0.

## 5. Casos borde que el otro frente debe conocer

1. **Borrar un pedido borra sus asientos.** `platform_order_delete` → `private.order_purge` desactiva el «solo se agrega» de forma temporal y **elimina** los asientos de puntos del pedido (y sus asignaciones). El saldo del cliente baja sin dejar rastro en el libro; el rastro queda solo en el historial del Mega Admin. Es el **único** camino que quita asientos. Restaurar el pedido desde una copia (`docs/operacion/restauracion.md`) reinserta esos asientos. *Decisión pendiente de producto: ¿conviene un asiento compensatorio en vez de borrar?*
2. **Reembolso con saldo insuficiente (monedas/XP).** `coin_revoke` revierte «hasta donde alcance el saldo» y deja una señal `reversal_shortfall` en `private.economy_flags`. El faltante **no** se persigue. Para puntos de fidelidad no aplica: la reversa solo consume el remanente de los abonos del pedido y nunca deja saldo negativo (I3).
3. **Un solo programa por local.** Los puntos no viajan entre locales; el programa compartido entre locales está pendiente (PEN-022).
4. **Zona horaria y día de negocio.** Vigencias y reglas por día/hora usan `America/Costa_Rica`; el día de negocio corta a las 06:00. Un movimiento «de las 02:00» pertenece a la noche anterior.
5. **Invitados.** Un invitado que luego crea cuenta reclama sus pedidos (`claim_guest_orders`) pero **no** recibe puntos por ellos, ni retroactivos (migración 051); tampoco monedas ni XP. Cambiarlo es decisión de producto.
6. **Eventos repetidos.** Todos los movimientos de pedido son idempotentes por pedido (índices únicos y comprobación previa); repetir un cobro, un reembolso o una entrega no duplica puntos (probado en secuencia con PGlite y con conexiones simultáneas reales en `scripts/security/review-concurrency.mjs`).

## 6. Monedas y XP (resumen)

- `coin_ledger.idempotency_key` es **único por cuenta**; las claves de pedido son `order:<id>` (premio) y `order-rev:<id>` (reversa); las de compra, `purchase:<id>` y `purchase-rev:<id>`. Repetir la clave no hace nada.
- `coin_balances.balance` es una tabla de saldo **derivada**: debe ser igual a `sum(coin_ledger.amount)` por cuenta. Comprobación: ver `docs/operacion/restauracion.md` §5.
- Límites: tope diario de monedas por cuenta, máximo de pedidos premiados por día y mínimo entre premios (`economy_settings`); lo que se recorta deja `daily_cap`/`order_reward_limited` en `economy_flags`.
- Los triggers de economía **nunca bloquean un pedido**: ante un error dejan `trigger_error` en `economy_flags` y el pedido sigue. Revisar esa tabla es parte de la operación.
- `coins_purchase_settle` y `coins_purchase_refund` son solo del servidor (`service_role`): un cliente no puede confirmar su propia compra. Repetir el evento (mismo o distinto `provider_ref`) acredita una sola vez; el **segundo `provider_ref` distinto se ignora sin dejar señal** (ver riesgos pendientes).

## 7. Qué se le pide al otro frente

**Hacer**

1. Tratar el libro como **de solo lectura** para todo reporte: usar `sum(points)` por cliente y local, nunca un saldo propio.
2. Pedir un movimiento nuevo como **una función `SECURITY DEFINER` única y aprobada**, con la regla R4 de migraciones (aditiva), sin tocar `onza_command`. *Propuesta, no implementada:* `private.loyalty_post(p_kind, p_venue, p_customer, p_order, p_points, p_idempotency_key, p_source_type, p_source_id, p_meta)` con los mismos controles que hoy tienen los disparadores (perfil, no equipo, no invitado) y una clave de idempotencia **estable y generada en origen** (id de la venta en caja, no la hora ni un contador de pantalla), de modo que reenviar una venta sin conexión no duplique.
3. Acumular **solo con el pago confirmado** (`captured`) y nunca para compras de invitado y con el **monto neto** ya descontado el canje; nunca desde un total que mande el navegador o el dispositivo (regla de `AGENTS.md`: precio y estado se verifican en el servidor).
4. Para una venta de caja que **no** es un pedido de Onza: hoy `earn` exige `order_id` (restricción de la tabla). Hay dos caminos, a decidir con producto: (a) crear primero un pedido/venta en Onza y acumular sobre él; (b) una migración que permita un origen distinto de pedido, con su propia clave única. No se puede resolver con una fila suelta.
5. Devolver siempre un resultado distinguible: `aplicado`, `repetido` (misma clave) o `rechazado` (con código). Un `repetido` nunca es un error.

**No hacer**

- Insertar, actualizar o borrar en `loyalty_ledger`, `loyalty_allocations`, `coin_ledger`, `xp_ledger` o sus saldos, ni desde el navegador ni con `service_role`, salvo por las funciones anteriores.
- Usar `order_purge` o «Eliminar pedido» para «corregir» puntos.
- Acumular para compras de invitado ni para cuentas del equipo.
- Calcular puntos en el cliente o confiar en un `role`, `venue_id`, total o estado que mande el cliente.
- Compartir ids de cuentas, correos o saldos reales en el repo o en `DIARIO.md` (el repositorio es público).

## 8. Cómo comprobarlo

```bash
npx vitest run tests/security/points-ledger-contract.test.ts tests/db/loyalty.test.ts tests/db/economy.test.ts
```

Contra una base real: correr las 7 consultas de la sección 4 y la de saldos de monedas; todas deben dar 0 filas.
