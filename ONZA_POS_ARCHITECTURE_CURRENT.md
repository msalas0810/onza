# Onza · Arquitectura actual (estado 2026-12-10)

Fuentes: `package.json`, `src/app/**`, `src/features/**`, `supabase/migrations/**`, `DIARIO.md`. Cifras de la base: consultas de solo lectura a `onza-dev`.

## Componentes

| Capa | Qué hay | Referencia |
|---|---|---|
| Frontend | Next.js con App Router, desplegado en Cloudflare Workers (OpenNext). Demo en `onza-branch-preview`. | `package.json` (`cf:deploy:demo:session`), `.github/workflows/deploy-demo.yml` |
| Backend | Rutas `app/api/*` que llaman a funciones SQL `security definer`. Sin servicio de dominio aparte. | `src/app/api/orders/route.ts`, `src/features/orders/server/order-service.ts` |
| Base de datos | Supabase `onza-dev` (proyecto único). Esquemas `public` y `private`. | `supabase/migrations/` (001–062) |
| Tiempo real | Canal Realtime por pedido y por local. | `src/features/orders/use-live-orders.ts`, migración `202611150002_realtime_storage.sql` |
| Pagos | Contrato de proveedor con operaciones durables; solo mock. `BacPaymentProvider` falla explícitamente. | `src/features/payments/contracts/payment-provider.ts`, `server/provider.ts` |
| Auth | Invitados (`GUEST_ORDERS`), cuentas de cliente, Google para personal, contraseña temporal del equipo (flag `staff_password_login`). | `src/lib/access-policy.ts`, `202611280036_google_only_access.sql` |
| Multi-tenant | Organización → locales → membresías por rol. RLS y funciones `private.is_staff`, `org_has_role`. | migraciones 034, 038, 052, 062 |
| Almacenamiento | Buckets de imágenes de locales, productos, avatares e historias. | migraciones 006, 007, 015, 032 |
| Admin | Mega Admin (`/admin`) con RPC `platform_*` (47 funciones), MFA sensible. | migraciones 033–035, 047, 053 |
| Pruebas | Vitest (`npm test`), Playwright (`test:e2e`), CI en `.github/workflows/ci.yml`. | `package.json` |

## Flujo de pedido actual

1. El cliente arma el carrito y llama a `onza_command` (`action=create`) con `idempotencyKey`, `expectedPriceMinor`, `redeemPoints`, `delivery` y `scheduledFor` (`command-schema.ts`).
2. `private.create_order` valida local abierto, ventana de pedido, precio, puntos y lugar (migraciones 013, 018, 019, 026).
3. Se crea el pedido, el pago en `private.payments` y la operación `authorize`, todo en una transacción. El escenario simulado es `approved` salvo que esté habilitado.
4. El trigger `order_items_stock` descuenta stock con bloqueo de fila (039).
5. El local acepta (manual o `auto_accept`), prepara, entrega. La entrega usa pickup token o spot.
6. La captura y la cancelación liberan stock, revierten puntos y referidos (029, 039, 042).

**Consecuencia arquitectónica.** El modelo es **pedido prepagado**. No existe cuenta abierta ni cobro en caja. Cambiar a un modelo de tab o de caja exige rediseñar `orders`, `payments` y el flujo de captura.

## Modelo de datos (tablas y funciones principales)

- Públicas: `venues`, `categories`, `products`, `orders`, `order_items`, `order_events`, `memberships`, `org_memberships`, `organizations`, `loyalty_*`, `preorders`, `waitlist`, `delivery_spots`, `venue_maps`, `friendships`, `drink_*`, `avatar_*`, `stories`, `coin_*`, `invoices` (facturación de la plataforma).
- Privadas: `private.payments`, `payment_operations`, `commands`, `pickup_tokens`, `product_stock`, `stock_movements` (solo inserción), `audit`, `rate_limits`, `login_attempts`, `platform_operators`, `organization_secrets`.
- Funciones de pedido: `private.create_order`, `private.accept_order`, `private.expire_order`, `private.queue_order`.
- Funciones de dinero: `private.payment_net_of_redeem`, `private.payment_commissions`, `private.loyalty_*`, `private.referral_*`.

## Qué no existe en la arquitectura

- Modelo de caja, turno, fondo, movimiento de efectivo.
- Modificadores, variantes con precio propio, combos.
- Ingredientes, recetas, unidades de medida, costos.
- Propinas, descuentos, cortesías, impuestos.
- Facturación electrónica y comprobantes.
- Impresión (salvo QR de mesa en el navegador).
- Cola offline, sincronización, resolución de conflictos.
- Webhooks, API pública con claves, MCP.
- Ambiente de producción separado.

## Riesgos de arquitectura

- Un solo proyecto Supabase para demo y datos reales (PEN-016).
- Plan gratuito de Workers con cortes por CPU (PEN-061).
- Un único operador de plataforma por trigger (048). Sin segundo operador de solo lectura (PEN-062).
- Acceso por contraseña del equipo activo mientras Google no esté probado (PEN-046, PEN-048).
- Contradicción entre el diario y la base consultada (H9 en `ONZA_POS_AUDIT.md`).
