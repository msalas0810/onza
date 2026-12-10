# Onza · Roadmap en tres objetivos

Esfuerzos en semanas-persona **estimados por esta auditoría sin medición**. Antes de comprometer fechas, hay que verificar la base (ver ONZA_POS_AUDIT.md §4).

## Objetivo 1 · Plataforma complementaria compatible con POS externos

Onza pide, cobra con pasarela, entrega; el POS del local sigue siendo el sistema de caja.

| Funcionalidad pendiente | IDs | Esfuerzo | Criterio de aceptación | Bloqueador comercial |
|---|---|---|---|---|
| Verificar el flujo de pedido end-to-end en iPhone y Android | B01, B04, B14 | 2–3 | Prueba con dispositivos reales y registro en el diario | Ninguno |
| Ejecutar y ampliar RLS y concurrencia | I07, B17, F15 | 2 | Suite en CI con aislamiento y sobreventa probados | Ninguno |
| Crear proyecto de producción y backups con PITR | Q02, Q04 | 1 | Producción separada de `onza-dev`; restauración probada | Plan de Supabase |
| Recuperar y versionar las 4 migraciones no presentes en el repo | H10 | 0,5 | Repo y base con la misma lista | Ninguno |
| API de solo lectura con claves de integrador y webhooks salientes | P01, P02 | 4–6 | Clave revocable, límites, registro de llamadas | Diseño de seguridad |
| Pasarela real (cuando haya acuerdo BAC) | F06, F07, A15 | Depende de BAC | Cobro con evidencia del proveedor; reintento sin cobro duplicado | **BAC: manual y acuerdo (PEN-006)** |

**Condición de salida.** Un local pide por QR, paga con una pasarela aprobada, y el pedido llega a barra y se entrega, con evidencia en producción.

## Objetivo 2 · Onza POS para bares pequeños y medianos

Caja, turnos, cuentas abiertas, cobro en efectivo y datáfono, impuestos y comprobantes. Incluye la integración fiscal.

| Funcionalidad pendiente | IDs | Esfuerzo | Criterio de aceptación | Bloqueador comercial |
|---|---|---|---|---|
| Turno de caja, fondo, movimientos y arqueo | A03, A06, A04 | 4–6 | Cierre que cuadra con movimientos y pagos registrados | Ninguno |
| Venta presencial en caja (táctil) | A01, B03 | 6–8 | Venta de 20 productos en menos de 10 s en tablet | Diseño de UI |
| Cuenta abierta, división, transferencia de mesa | A07, A08, A09, D04 | 6–8 | Dos clientes dividen y pagan sin duplicar cobros | Cambio de modelo de cobro |
| Pagos en efectivo y registro manual | F01 | 1–2 | Movimiento de efectivo ligado al turno | Ninguno |
| Modificadores, estaciones y KDS | B06, B08, B09 | 6–8 | Una comanda por estación con modificadores | Ninguno |
| Impuestos y descuentos autorizados | C06, A12 | 3–4 | IVA por producto y descuento con permiso | Reglas tributarias |
| Facturación electrónica | G01–G04 | 10–16 | Tiquete aceptado por Hacienda en ambiente de pruebas | **Proveedor fiscal o integración directa (PEN-042)** |
| Impresión de comandas y recibos | A18, B10 | 2–3 | Impresión térmica en red probada | Hardware |
| Operación offline mínima | N01, N02 | 8–12 | Pedidos y efectivo en cola, sincronizados sin duplicar | Decisión de arquitectura |

**Condición de salida.** Un bar pequeño opera un turno completo con caja, pedidos, cobro en efectivo y datáfono, sin internet durante 30 minutos, con cierre que cuadra y factura emitida.

## Objetivo 3 · Onza POS Best-in-Class para bares, discotecas y cadenas

| Funcionalidad pendiente | IDs | Esfuerzo | Criterio de aceptación | Bloqueador comercial |
|---|---|---|---|---|
| Recetas, unidades y descuento de insumos | E02, E04, E05 | 8–12 | Venta de un cóctel descuenta cada ingrediente | Ninguno |
| Inventario físico vs teórico y mermas | E06 | 4–6 | Diferencia reportada por producto y turno | Depende de recetas |
| Multi-local, multi-barra, precios por horario | C04, C05, D05 | 6–8 | Precio y stock por local y barra | Ninguno |
| Eventos, entradas y control de aforo | M01, M02 | 8–12 | Entrada vendida y validada sin duplicar | Diseño legal de mayoría de edad |
| Reportes de rentabilidad y costos | E08, J03 | 4–6 | Margen por bebida con costo promedio | Recetas |
| Auditoría anti-pérdidas y alertas | K01, K02 | 4–6 | Alerta por descuento o anulación anómala | Permisos |
| Integraciones con POS externos | P03–P05 | 8–12 | Conector probado con un POS real | Acuerdos de terceros |

**Condición de salida.** Una cadena con varios locales, eventos e inventario de botellas opera con costos reales y factura, con auditoría y alertas, en producción separada.

## Orden recomendado

Objetivo 1 primero, porque es el único que puede venderse con lo que hay tras verificar. Luego, la caja del Objetivo 2 (A03, A01, A07) y la decisión de offline, que afecta a todo lo demás. El Objetivo 3 espera a recetas y eventos.
