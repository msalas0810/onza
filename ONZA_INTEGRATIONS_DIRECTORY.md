# Onza · Directorio de integraciones

Fecha: 2026-12-11. Regla: **ningún proveedor se declara compatible sin pruebas**. «Verificada» exige una prueba contra el proveedor real con evidencia; no existe ninguna en este momento.

| Integración | Categoría | Estado en Onza | Qué existe | Qué falta | Evidencia |
|---|---|---|---|---|---|
| Proveedor mock | Pagos (pedido digital) | **Simulada**, activa por defecto | `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false` | — | Pruebas de pagos existentes |
| BAC Credomatic | Pagos con tarjeta | **Bloqueada** | `BacPaymentProvider` falla como no configurado; entrada en `registry.ts` | Manual oficial, contrato de afiliación, credenciales de pruebas, certificación | `tests/payments/registry.test.ts` |
| Omvo Pay | Pagos | **Bloqueada** | Entrada en `registry.ts` (`omvo_pay`), sin adaptador | Documentación oficial, contrato, ambiente de pruebas | `registry.test.ts` |
| PowerTranz | Pasarela de pagos | **Bloqueada** | Entrada en `registry.ts` (`powertranz`), sin adaptador | Documentación oficial, comercio adquirente, credenciales, certificación | `registry.test.ts` |
| Datáfono externo del banco | Tarjeta presente | **Operativa como registro** | La caja anota monto y código de autorización/lote; rechaza números de tarjeta | Integración directa (SDK del adquirente) | `pos.test.ts` |
| SINPE Móvil | Transferencia | **Operativa como registro manual** | Referencia obligatoria | Confirmación automática del banco (no hay API pública usada) | `pos.test.ts`, E2E |
| Hacienda (factura electrónica) | Fiscal | **No implementada** | Código CABYS por producto (13 dígitos) | Proveedor de facturación o firma propia, certificado, consecutivos, contingencia | `pos-kitchen.test.ts` (CABYS) |
| Google (Auth) | Identidad | Implementada | Inicio con Google para cuentas laborales | Prueba real de inicio de sesión (PEN-046) | Diario |
| Supabase | Base, Auth, Storage, Realtime | En uso | `onza-dev` | Proyecto de producción separado (Q04) | — |
| Cloudflare Workers | Hosting | En uso | Demo publicada | Plan de pago (PEN-061) | Diario |
| Importación CSV | Datos | Implementada sin verificar | Catálogo | — | Auditoría |
| Connect (agregadores de delivery, contabilidad, POS externos) | Terceros | **No implementada** | Módulo `connect` reservado en `venue_modules` | API pública, webhooks salientes firmados, catálogo de proveedores con contratos | — |
| Impresoras, lectores, gavetas, balanzas | Hardware | Ver `ONZA_HARDWARE_COMPATIBILITY.md` | Terminales con `verification` | Pruebas físicas | — |
| Servidor MCP | Integración IA | No implementada | — | — | — |

## Cómo se agrega una pasarela real (cuando haya contrato)

1. Conseguir el manual y las credenciales de pruebas del proveedor. No inventar endpoints, firmas ni webhooks.
2. Implementar el adaptador detrás de `PaymentProvider` (`src/features/payments/contracts/payment-provider.ts`), con idempotencia y consulta de estado ante timeout.
3. Cambiar su entrada en `registry.ts` solo cuando haya pruebas contra el ambiente de pruebas del proveedor, con evidencia en `DIARIO.md`.
4. Mantener `REAL_PAYMENTS_ENABLED=false` hasta la certificación y la aprobación del dueño.
