# Onza · Arquitectura final (después de la implementación POS)

Fecha: 2026-12-11. Complementa `docs/arquitectura.md` y `ONZA_POS_ARCHITECTURE_CURRENT.md` (estado de la auditoría del 2026-12-10).

## Principios que se mantienen

- **Monolito modular**: Next.js 16 (App Router) en Cloudflare Workers (OpenNext) + Supabase (Postgres, Auth, Storage, Realtime). Sin microservicios, colas externas ni Redis.
- **La base decide**: cada escritura es una función `security definer` con `search_path=''` que valida sesión, nivel por local, estado del local/empresa, montos e idempotencia. RLS complementa (lectura) y nunca es la única barrera.
- **Un solo motor por dominio**: no se duplicaron pedidos, pagos, catálogo, clientes ni inventario.

## Superficies

| Superficie | Rutas | Para quién |
|---|---|---|
| Consumer | `/`, `/v/[slug]`, `/amigos`, `/juego`… | Clientes |
| Business (panel) | `/panel/*` (grupos General, Operación, Productos, Finanzas, Crecimiento, Administración) | Dueños, gerencia, analistas |
| POS (equipo) | `/staff/[venueId]` (barra), `/staff/[venueId]/caja`, `/staff/[venueId]/caja/recibo/[checkId]`, `/staff/[venueId]/kds` | Cajeros, bartenders, meseros, cocina |
| Connect | No implementado (ver `ONZA_INTEGRATIONS_DIRECTORY.md`) | Proveedores externos |
| Mega Admin | `/admin/*` | Operador de plataforma |

Los módulos se habilitan por local en `public.venue_modules` (`pos`, `tables`, `kds`, `inventory`, `recipes`, `purchasing`, `invoicing`, `connect`, `events`, `loyalty`, `offline`, `devices`, `ai`). La suscripción de pago por módulo **no** está implementada (Q06 parcial).

## Modelo de datos nuevo (066–071)

```
venues ─┬─ venue_modules
        ├─ pos_settings (IVA, servicio, topes, tolerancia)
        ├─ pos_terminals (register/handheld/kds/printer…, verification: theoretical|simulated|verified)
        │     └─ cash_sessions (turno, fondo, business_date) ─ cash_movements (append-only)
        ├─ pos_checks (quick|tab|table, spot_id, número por día) ─ pos_check_lines (kds_status, station, modifiers)
        │     ├─ pos_tenders (método, monto, propina, referencia segura)
        │     └─ pos_refunds (append-only)
        ├─ modifier_groups ─ modifier_options ; product_modifier_groups
        ├─ pos_product_codes (sku, barcode, cabys, station) ; pos_category_settings (station)
        ├─ inventory_items ─ recipes (producto → insumos) ; inventory_movements (append-only)
        ├─ pos_settlements (declarado por medio y fecha, append-only)
        └─ time_entries (asistencia)
private.pos_commands (idempotencia) · private.staff_pins (sal + hash) · platform_audit (auditoría existente)
```

## Decisiones

- **D-2026-12-11-02 · Venta presencial en `pos_checks`, no en `orders`.** El pedido digital es prepagado y tiene su máquina de estados, QR y retiro; la cuenta de caja se abre, crece y se paga después. Comparten catálogo, precios, stock (`private.stock_take`), roles, auditoría y fecha de negocio. Los informes suman ambos canales.
- **Inventario único.** `private.stock_on_item` se reemplazó con la misma conducta y `stock_take`/`stock_give_back` además descuentan o devuelven recetas. La app y la caja no pueden vender de más un producto con stock (prueba `pos.test.ts` › inventario compartido).
- **D-2026-12-11-03 · Insumos que no bloquean la venta.** Sin existencias de un insumo, la venta pasa y el insumo queda en negativo y señalado. Costo con promedio ponderado en la recepción.
- **Cobros registrados, no procesados.** Efectivo, datáfono externo, SINPE, transferencia, vale. La pasarela integrada sigue en `PAYMENT_PROVIDER=mock`; BAC, Omvo Pay y PowerTranz están en `src/features/payments/server/registry.ts` como bloqueadas, con sus bloqueadores.
- **Jornada de negocio** con corte a las 06:00 de Costa Rica para turnos, cuentas, asistencia y conciliación.
- **Mesa pagada conserva su `spot_id`** (historial y cocina); la mesa queda libre porque la unicidad solo cuenta cuentas abiertas.
- **Concurrencia**: `select … for update` en cuenta, turno, producto e insumo; al tocar dos cuentas se bloquean en orden de id para evitar interbloqueos.

## Capa de aplicación

- `src/features/pos/`: `schemas.ts` (zod, lista cerrada `POS_RPC`), `server/pos-service.ts` (llama la función), `client.ts`, `money.ts` (vuelto, división exacta, billetes), `messages.ts`, `local-store.ts` (favoritos por dispositivo), componentes (terminal, cobro, autorización, modificadores, cocina, administración, insumos, conciliación, asistencia).
- Ruta única: `POST /api/pos/commands` (ver `ONZA_API_DOCUMENTATION.md`).
- Islas cliente: terminal de caja, cobro, cocina (sondeo cada 5 s con corrección del reloj del servidor). Las páginas son de servidor.
- Seguridad de rutas: inventario deny-by-default (`route-inventory.ts`) y patrón de portal (`portal.ts`).

## Lo que no cambió

Pedidos digitales (`onza_command`), pagos mock del pedido, QR de retiro, fidelización, juego y social, Auth (sesión invitada todavía activa por decisión previa).
