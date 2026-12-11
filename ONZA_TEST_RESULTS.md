# Onza · Resultados de pruebas

Fecha: 2026-12-11 · Rama `claude/compassionate-feynman-rp7d7p` · Código probado: `6f6b69a` (los commits posteriores solo agregan documentación). No se hizo ningún cobro real: todos los pagos son registros o el proveedor mock.

## Resumen

| Prueba | Comando | Resultado |
|---|---|---|
| Suite completa (unitarias + PostgreSQL real en PGlite con roles y RLS) | `npx vitest run` | **128 archivos, 807 pruebas en verde**, EXIT=0, 871 s |
| Tipos | `npx tsc --noEmit` | Sin errores |
| Lint | `npx eslint .` | 0 errores, 2 avisos previos (`scripts/deploy/upload-assets-kv.mjs`) |
| Build de producción | `npm run build` | EXIT=0 |
| E2E de caja contra el simulador local | `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test pos --trace off` | 1 passed |
| Secretos | `node scripts/audit/scan-secrets.mjs` | Sin hallazgos |
| Rollback de migraciones | `tests/db/platform-rollback.test.ts` | 063 y 066–071 se revierten limpias en orden inverso |

## Pruebas nuevas (38)

| Archivo | Pruebas | Qué demuestran |
|---|---|---|
| `tests/db/pos.test.ts` | 18 | Permisos y aislamiento (cliente sin caja, local ajeno invisible, bartender vende y cobra, solo gerencia configura); Mega Admin opera con su cuenta y queda auditado; un turno por terminal; el cierre calcula la diferencia y una grande exige nota y gerencia; jornada nocturna con corte a las 06:00; precio e impuesto desde la base, servicio sobre la base sin IVA; pago mixto y parcial; **el mismo cobro repetido no cobra dos veces**; **nunca guarda un número de tarjeta**; agregar con la misma clave no duplica; **caja y app comparten stock y ninguna vende de más**; anular devuelve unidades o deja merma; cortesía con PIN de gerencia y bloqueo por PIN errado; topes de descuento; una cuenta abierta por mesa, división y unión conservan montos; devolución acotada a lo cobrado e idempotente; anular un cobro reabre el saldo; informe con IVA, servicio, propinas, cortesías y canal digital |
| `tests/db/pos-kitchen.test.ts` | 5 | Modificadores con precio de la base y reglas de mínimo/máximo/agotado/ajenos; solo gerencia los administra; SKU y barras únicos por local, CABYS de 13 dígitos; cocina ve solo lo enviado, por estación, y rol `kitchen` de empresa puede marcar; mesa pagada conserva su mesa y la libera |
| `tests/db/inventory-recipes.test.ts` | 5 | Receta descontada en caja y devuelta al anular; el pedido digital usa el mismo motor y devuelve una sola vez; sin insumo no se bloquea la venta; costo promedio ponderado, recepción idempotente, merma y conteo valorizados; aislamiento y bartender sin costos |
| `tests/db/pos-reconciliation.test.ts` | 2 | Estados pendiente/cuadra/diferencia, correcciones append-only; solo gerencia declara; sin datos de tarjeta |
| `tests/db/staff-time.test.ts` | 2 | Entrada/salida única, jornada nocturna, corrección con motivo; señales por persona con su volumen de ventas |
| `tests/payments/registry.test.ts` | 1 | Ninguna pasarela real habilitada ni con capacidades verificadas |
| `tests/pos/money.test.ts` | 5 | Lectura de colones, división exacta, vuelto y billetes, conteo de gaveta, códigos de error |
| `tests/e2e/pos.spec.ts` | 1 | Navegador: turno, mesa, cocina y cobro mixto |

Pruebas existentes ajustadas: `audit-permissions` (tablas nuevas con `select` para `authenticated` bajo RLS), `platform-rpc` (la auditoría del alta de empresa no contiene «token»), `platform-rollback` (revierte primero las migraciones nuevas), `route-inventory` y `migration-lists`.

## Invariantes pedidas y su estado

| Invariante | Estado | Dónde |
|---|---|---|
| Aislamiento entre locales y empresas | Probado | `pos.test.ts`, `pos-kitchen.test.ts`, `inventory-recipes.test.ts`, `pos-reconciliation.test.ts` |
| Permisos por nivel, invitado ≠ personal | Probado | `pos.test.ts` |
| Sobreventa (caja y app por el mismo stock) | Probado en una conexión | `pos.test.ts` |
| Cobros duplicados | Probado (idempotencia por clave) | `pos.test.ts` |
| Canjes duplicados / webhooks duplicados | **No aplica todavía**: la caja no canjea puntos y no hay webhooks de pasarela (bloqueadas). Las pruebas existentes de fidelización y pedidos siguen en verde | Suite existente |
| Jornada nocturna | Probado | `pos.test.ts`, `staff-time.test.ts` |
| Mega Admin con auditoría | Probado | `pos.test.ts`, `platform-rpc.test.ts` |
| Regresión de lo existente | 807 de 807 en verde | Suite completa |
| **Concurrencia real** (dos sesiones a la vez) | **No probada**: PGlite usa una sola conexión; el job `supabase-integration` de CI necesita Docker, que el contenedor de la sesión no tiene (PEN-058, PEN-067) | — |

## No probado

- Entorno alojado: 066–071 no están aplicadas en `onza-dev` (PEN-065).
- Dispositivos físicos: tableta, teléfono, impresora, lector y gaveta.
- Inicio de sesión real con Google para roles de empresa en la caja.
- Carga sostenida de la cocina (sondeo cada 5 s) en el Worker alojado.
