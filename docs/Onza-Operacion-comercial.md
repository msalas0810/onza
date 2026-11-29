# Operación comercial de Onza (migraciones 039–044)

Qué se auditó, qué se completó y qué sigue pendiente para operar comercialmente. Todo en `onza-dev` (nunca producción). Las reglas de dinero siguen igual: pagos **mock**, `REAL_PAYMENTS_ENABLED=false`, el QR no autoriza pagos.

## Auditoría (lo que ya existía y no se tocó)
Pedidos con cola, aceptación manual y automática, retiro con QR y entrega en mesa/mapa; pago mock con autorización, captura y reembolso total; fidelización (puntos, cashback por local), monedas, XP, tienda de avatares y social; empresas, locales, roles, invitaciones y Mega Admin (operador único, MFA).

## Lo que se completó
| Área | Migración | Qué hace | Dónde se usa |
| --- | --- | --- | --- |
| Inventario | 039 | Stock por producto, descuento al pedir (bloqueo de fila: sin sobreventa), apagado automático al agotarse, devolución al anular/vencer, libro de movimientos de solo agregar | `/panel/inventario` |
| Comisiones y suscripciones | 040 | Planes, facturación por empresa, tasas por empresa/local, comisión registrada por cada cobro, facturas internas con estados | `/admin/finanzas`, ficha de empresa |
| Finanzas y conciliación | 041 | Ventas por período/local/producto, cobrado vs. reembolsado vs. comisión, exportación CSV | `/panel/ventas`, `/admin/finanzas` |
| Fidelización | 042 | Canje de puntos en el pedido (tope por local, FIFO, cobro neto, devolución al anular/reembolsar) y referidos con recompensa configurable | checkout, `/amigos`, panel de lealtad |
| Pedidos anticipados | 043 | Hora de retiro dentro de la ventana del local; entra a la cola `anticipación` minutos antes; la aceptación automática y el cupo la ignoran hasta entonces | checkout, cola del equipo, ajuste en el panel de locales |
| Mega Admin | 044 | El operador único (Google + MFA) entra a economía, catálogo, campañas y moderación (`/onza/*`) | menú de `/admin` |

Cada migración es aditiva (R4), tiene su reversión probada dos veces (`tests/db/platform-rollback.test.ts`) y su prueba (`tests/db/{inventory,billing,finance,redeem,referrals,preorders,operator-onza}.test.ts`).

## Verificación
- `vitest run`: 80 archivos, todas las pruebas pasan; `tsc` y `eslint` sin errores.
- En vivo (`scripts/verify-comercial-live.mjs`, sesiones reales en `onza-dev`): de dos pedidos simultáneos por la última unidad solo uno entra; anular devuelve la unidad; un pedido anticipado entra a la cola 15 minutos antes; hora fuera de ventana y local sin la opción se rechazan; el operador con sesión de Google entra a `/onza`, el mismo correo sin sesión de Google y un cliente no.
- Los tres Workers se publicaron de nuevo (assets en KV) y las rutas nuevas responden en el portal que les corresponde y 404 en los demás.

## Pendientes reales
1. **Google (único paso de Manu):** autorizar los tres orígenes en el cliente OAuth (ver `docs/Onza-Portales.md`).
2. **Pagos reales y conciliación bancaria:** requieren el manual y el acuerdo de BAC. Hoy: mock, reembolso total y conciliación interna (cobrado vs. reembolsado vs. comisión).
3. **Reembolso parcial:** no existe; solo total.
4. **Facturación electrónica fiscal (Hacienda):** las facturas de la 040 son internas, sin validez fiscal.
5. **Cobro automático de suscripciones:** el estado y la factura existen; el cobro depende del proveedor real.
6. **Estaciones cocina/barra:** hay una sola cola por local; no se separó por estación.
7. **Regalos entre clientes:** siguen deshabilitados.
8. **Campañas con envío (push/correo):** se administran promociones y recompensas; no hay canal de envío masivo.
9. **Pedido anticipado con el local cerrado:** exige que el local esté abierto al pedir.
