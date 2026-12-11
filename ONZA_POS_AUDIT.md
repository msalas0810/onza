# Onza · Auditoría funcional y técnica frente a un POS best-in-class

Fecha: 2026-12-10 · Rama auditada: `claude/jolly-planck-2ibnoq` (HEAD `d57dcb9`, #53) · Alcance: código del repo, migraciones 001–062 y 2026-12-02…12-09, y consultas de **solo lectura** a `onza-dev`.

**Qué no se hizo.** No se modificó código ni datos. No se ejecutó ninguna prueba funcional (ni `npm test`, ni Playwright, ni las pruebas de concurrencia de `scripts/audit/`). No se probó ningún flujo de extremo a extremo. No hubo transacciones ni cobros reales. No se revisó el proyecto de producción, porque hoy no existe (PEN-016, PEN-034). Por eso **ninguna funcionalidad se clasifica como OPERATIVA**: todo lo que parece funcionar figura como "IMPLEMENTADA SIN VERIFICAR" o "PARCIAL".

Archivos complementarios: `ONZA_POS_MASTER_CHECKLIST.csv` (133 funcionalidades), `ONZA_POS_GAP_ANALYSIS.md`, `ONZA_POS_ARCHITECTURE_CURRENT.md`, `ONZA_POS_ROADMAP.md`, `ONZA_POS_READINESS_REPORT.md`.

---

## 1. Resumen ejecutivo

**Qué es Onza hoy.** Una plataforma de pedidos con QR y pickup para bares, sobre Next.js (Cloudflare Workers) y Supabase. Un cliente pide desde el teléfono, el pedido se autoriza con un **pago simulado** y el local lo acepta y lo marca en barra. Incluye menú público, mapa de mesas/entrega, fidelización por puntos, un juego social, inventario de **unidades** por producto, cierre de caja informativo y un panel del Mega Admin. Los pagos reales están deshabilitados (`PAYMENT_PROVIDER=mock`, `BacPaymentProvider` falla con `PROVIDER_NOT_CONFIGURED`).

**¿POS completo, parcial o complementaria?** Es una **plataforma complementaria de pedidos prepagados**, no un POS. Le faltan los componentes que hacen a un POS: venta presencial en caja, turnos y arqueo, cuentas abiertas o tabs, cobro en efectivo y datáfono, modificadores, comandas/KDS, recetas, facturación electrónica y operación offline.

**Capacidades verificadas.** Ninguna de forma end-to-end en esta auditoría. Hay evidencia de código y de diario (ejecución en CI y en el sitio alojado registradas en el diario) para: creación de pedido idempotente con precio validado (`private.create_order`, `src/features/orders/server/command-schema.ts`), descuento atómico de stock (`supabase/migrations/202611290039_inventory.sql:47-62`, bloqueo `FOR UPDATE`), Realtime hacia el personal (`use-live-orders.ts`), y aislamiento por RLS (migraciones 004, 052, 062; `supabase/tests/rls.test.sql` tiene 14 líneas).

**Funcionalidades críticas ausentes.** Venta presencial en caja; apertura/cierre/arqueo de turno; fondo inicial e ingresos/retiros; cuentas abiertas, división y transferencia; pagos en efectivo, tarjeta, SINPE y mixtos; propinas; descuentos y cortesías; modificadores; KDS y comandas impresas; recetas e inventario de botellas; impuestos y facturación electrónica de Hacienda; modo offline; webhooks y API para terceros.

**Qué impide usarla como POS principal de un bar.** En orden de gravedad:
1. No hay cobro presencial. Todo pedido se prepaga por el flujo de pedido. El cobro real depende de BAC, sin acuerdo ni manual (PEN-006).
2. No hay turno de caja ni arqueo. El cierre compara montos marcados a mano con el datáfono (`src/features/analytics/close-out.ts`).
3. No hay facturación electrónica. Hacienda no está integrada (`private.invoices` de `040_billing.sql` es facturación de la plataforma a locales, no fiscal).
4. Sin operación offline: solo hay listeners de `window.offline` (`src/features/orders/use-live-orders.ts:192`, `src/lib/use-online.ts`). Sin service worker ni IndexedDB.
5. Sin modificadores, KDS ni impresión de comandas.
6. Un único entorno de datos (`onza-dev`). La demo pública corre en el plan gratuito de Workers y corta ~3 % de las solicitudes por CPU (PEN-061).

**Componentes reutilizables.** El núcleo de pedido idempotente (`create_order`, `commands`), el libro de stock (`private.product_stock`, `stock_movements`), la capa de Realtime, el modelo de roles y membresías por organización (`org_memberships`, `private.org_role`), el libro de puntos (`loyalty_ledger`), el cierre de caja y la exportación CSV. La arquitectura de pagos ya tiene el contrato correcto (`src/features/payments/contracts/payment-provider.ts`: operaciones durables, estado `unknown` en timeout, sin reintento ciego).

---

## 2. Hallazgos verificados con evidencia

| # | Hallazgo | Evidencia | Clasificación |
|---|---|---|---|
| H1 | El pago es simulado. El proveedor real falla explícitamente. | `src/features/payments/server/provider.ts` (`assertMockPayments`, `BacPaymentProvider`→`PROVIDER_NOT_CONFIGURED`) | SIMULADA / BLOQUEADA |
| H2 | Los escenarios de prueba (`approved`, `declined`, `timeout`) solo se aceptan si `allow_scenarios=true`. En `onza-dev` está en `false`. El servidor fuerza `approved` cuando no está habilitado. | `202611210021_audit_hardening.sql:39-47` (`guard_payment_scenario`); `src/features/orders/server/order-service.ts:47-48`; consulta SQL de solo lectura 2026-12-10 | Control correcto; riesgo si el flag se enciende en producción |
| H3 | Stock por producto con descuento atómico. Sin filas en `onza-dev`, así que el producto es ilimitado. | `202611290039_inventory.sql:47-62`; consulta: `private.product_stock` = 0 filas | IMPLEMENTADA SIN VERIFICAR; no activa en la base consultada |
| H4 | No hay recetas, ingredientes, botellas ni mermas. | `grep` de `recipe|receta|ingredient|modifier|sku|barcode|tip|propina|kds` en `src` y `supabase`: sin resultados de dominio | NO IMPLEMENTADA |
| H5 | El cierre de caja no tiene apertura, fondo ni turnos. | `src/features/analytics/close-out.ts`, `components/close-out.tsx:154-155` ("Onza no procesa pagos, así que el neto se compara con la caja y el datáfono") | PARCIAL |
| H6 | Modo offline ausente. Solo se detecta la pérdida de red. | `src/features/orders/use-live-orders.ts:192,200`; `src/lib/use-online.ts`; sin `serviceWorker`/`indexedDB` | NO IMPLEMENTADA |
| H7 | Sin webhooks ni integraciones externas con autenticación de integrador. | `grep webhook` y `grep mcp` sin resultados; `/api/*` son rutas internas | NO IMPLEMENTADA |
| H8 | Hay un flag de canje de puntos al pagar (`redeemPoints`), pero el diario dice que el canje en checkout no está hecho. | `command-schema.ts` (`redeemPoints`); `public.loyalty_redeem_order` en migraciones; PEN-022 | Contradicción: **no verificado** |
| H9 | La base consultada muestra 1 local y 0 pedidos. El diario describe varios locales (Picnic, Patio Central, La Ronda) y pedidos de prueba (PEN-063). | Consulta SQL de solo lectura, 2026-12-10 (`venues=1`, `orders=0`); `DIARIO.md` PEN-063 | Contradicción: el proyecto consultado puede no ser `onza-dev` o los datos se borraron (migración `202612090421...platform_order_delete`). **Sin resolver** |
| H10 | `onza-dev` tiene 63 migraciones registradas; el repo tiene 60 archivos. Cuatro versiones aplicadas no tienen archivo en el repo: `social_national_board` (20261207215757), `presence_nobody_hides_friends` (20261207220438), `platform_order_delete` (20261209042028) y `platform_order_delete_fix_ledger` (20261209042133). Además, las versiones de Supabase usan la marca de aplicación y no el número del archivo (p. ej. `bar_availability` es 20261207042202 en la base y 202612030057 en el repo). El diario no las menciona. | `list_migrations` (solo lectura, 2026-12-10); `ls supabase/migrations` | Desviación repo ↔ base: **código aplicado sin control de versiones** (contraviene la regla de AGENTS.md). Hay que recuperar el SQL desde la base y versionarlo |
| H11 | La seguridad de la demo tiene pendientes abiertos: credenciales publicadas en un diario (PEN-025), token `sbp_` en logs (PEN-051), Worker con `.env` copiados (PEN-026). | `DIARIO.md` PEN-025, PEN-026, PEN-051 | Riesgo alto; el dueño debe confirmar rotación |
| H12 | No hay proyecto de producción separado. Todo corre contra `onza-dev`. | `DIARIO.md` PEN-016, PEN-034 | BLOQUEADA hasta crear producción |

---

## 3. Cómo se clasificó

- Una fila por funcionalidad distinta, en `ONZA_POS_MASTER_CHECKLIST.csv` (133 filas). Donde el inventario pedía algo más amplio, se evaluó la capacidad concreta y se anotó el resto como NO IMPLEMENTADA.
- "IMPLEMENTADA SIN VERIFICAR" se usa cuando hay código y registro de diario, pero no se corrió ninguna prueba en esta sesión. **No equivale a funcionamiento.**
- "NO IMPLEMENTADA" se asignó cuando una búsqueda en código y migraciones no devolvió nada relacionado. Son búsquedas por palabra clave; una implementación con otro nombre podría haberse escapado y debe confirmarse.
- Las evidencias de producción se limitan a dos consultas de solo lectura sobre la base que respondió. No hay evidencia de la interfaz desplegada.

---

## 4. Limitaciones

- Ninguna prueba ejecutada en esta sesión: no hubo `npm test`, Playwright ni `scripts/audit/concurrency.mjs`.
- No se abrió la interfaz desplegada, ni como cliente ni como personal.
- El MCP de Supabase respondió con datos distintos a los del diario (H9). Hasta resolverlo, cualquier cifra de datos vivos es provisional.
- No se verificó el comportamiento en iPhone ni en Android (PEN-002).
- No se revisaron los advisors de seguridad y rendimiento de Supabase (la herramienta `get_advisors` no se usó en esta sesión).
