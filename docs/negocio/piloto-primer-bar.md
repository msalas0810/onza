# Instalar Onza en el primer bar de Costa Rica: operar junto al POS, integrarse o reemplazarlo

> Fecha: 2026-12-17 (America/Costa_Rica). Estado: **recomendación**, sin código nuevo. Todo lo marcado **[propuesto]** no existe todavía.
> Marcas de evidencia: **[P]** documentación primaria leída en esta sesión · **[S]** fuente secundaria (blog, resumen de buscador) · **[R]** verificado en el código de este repo · **[N]** no verificado.

## 1. Recomendación en cuatro líneas

1. **Elegida: operar junto al POS actual (alternativa A) con una referencia mínima de conciliación.** El POS sigue siendo el sistema de caja, de factura electrónica y de inventario. Onza solo recibe el pedido anticipado y lo muestra en la tablet o PC que el bar ya tiene.
2. **Integrarse (B) se decide después de la visita**, y solo si el POS del bar tiene una API que se pueda usar sin acuerdo comercial. Hoy no se sabe cuál POS usa el bar.
3. **Reemplazar (C) queda descartado para el primer bar.** Onza no emite comprobantes electrónicos, no tiene modo sin conexión y no cobra (pagos `mock`).
4. **Experimento más barato:** una noche tranquila, en el bar, con el bartender y 5–10 invitados que piden con el menú real. Sin clientes públicos y sin pagos reales. Costo: cerca de cero en efectivo y un día de una persona (sección 10).

## 2. Qué es Onza hoy y por qué eso decide la respuesta

| Hecho | Evidencia |
| --- | --- |
| Onza es un pedido anticipado con cola en vivo para la barra. El cliente pide, la barra acepta, marca listo, valida el retiro (QR o código privado), marca «cobrado» y entrega. | [R] `src/features/staff/components/queue.tsx`, `docs/producto/blueprint.md` |
| Pagos simulados: `PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`. «Cobrado» en Onza significa «la barra marcó que cobró», no dinero confirmado. | [R] `AGENTS.md`, `context.md` §1, `docs/pagos-bac.md` |
| Las facturas de Onza (migración 040) son internas y **no tienen validez fiscal**. Facturación electrónica de Hacienda: pendiente (PEN-042). | [R] `docs/negocio/operacion-comercial.md` |
| La barra deshabilita todos sus botones sin red (`disabled={!online}`). No hay cola local ni sincronización diferida. | [R] `queue.tsx` líneas 440–901, `use-live-orders.ts` |
| Inventario propio: un producto **sin fila de stock es ilimitado**; con stock, el pedido descuenta unidades en la misma transacción. | [R] `supabase/migrations/202611290039_inventory.sql` |
| El POS de Onza (PR #56, migraciones 066–071) está abierto y su propio texto dice: «sin factura electrónica ni modo sin conexión: **todavía no sirve como POS principal**». | [R] PR #56 `msalas0810/onza` |

Consecuencia directa: en Costa Rica el bar tiene que seguir emitiendo su comprobante electrónico por cada venta. Onza no puede hacerlo, así que **alguien más tiene que seguir siendo la caja**.

## 3. Qué se verificó en fuentes primarias y qué no

### 3.1 Capacidades de POS verificadas en documentación del fabricante [P]

| POS | ¿Se puede **crear** un pedido en el POS desde fuera? | ¿Avisos en tiempo real? | Acceso | Veredicto para Onza |
| --- | --- | --- | --- | --- |
| **Loyverse** (spec OpenAPI 3.0, `https://developer.loyverse.com/docs/API-Reference__v1.0.yaml`) | **No hay tickets abiertos.** `POST /receipts` «Create a sales receipt» crea una **venta ya cerrada** (con `payments`). Acepta `store_id` (obligatorio), `order` (texto libre, p. ej. `ORDER-103885`), `source`, `line_items`, `payments`, `note`. | Webhooks: `receipts.update`, `inventory_levels.update`, `items.update`, `customers.update`, `shifts.create`. Reintenta 200 veces en 48 h. Los webhooks creados con OAuth van firmados (HMAC-SHA1, `X-Loyverse-Signature`). | **Autoservicio:** token personal desde el back office, u OAuth 2.0 creando una app en el panel de desarrolladores (scopes como `RECEIPTS_WRITE`, `RECEIPTS_READ`, `INVENTORY_READ`). 300 solicitudes por 300 s por cuenta. Un `402` indica suscripción vencida. | **Integración documentada y sin acuerdo comercial.** Sirve para **conciliar y descontar inventario después de la venta**. **No sirve para empujar la comanda a la pantalla del POS.** |
| **Lightspeed Restaurant K-Series** (`api-portal.lsk.lightspeed.app`, `.md` de cada guía) | **Sí:** `POST /o/op/1/order/local` (en mesa) y `/o/op/1/order/toGo`; pagos y lectura de órdenes abiertas (`/o/op/1/order/table/getCheck`). | Webhooks con `endpointID`, pero **no** para integraciones a la medida. | «Reservado a **partners de Lightspeed** y comercios **aprobados**.» El acceso a la medida es un **complemento de pago**, **un API client por negocio**, y **no admite** el scope `orders-api`, ni webhooks, ni notificaciones en tiempo real (hay que consultar cada cierto tiempo). | **Documentado, pero inyectar pedidos exige acuerdo de partner.** Por la vía a la medida solo se leen finanzas e ítems. |

Fuentes: [Loyverse API](https://developer.loyverse.com/docs/), [Lightspeed: introducción](https://api-portal.lsk.lightspeed.app/quick-start/intro), [Lightspeed: integraciones a la medida](https://api-portal.lsk.lightspeed.app/quick-start/custom-integrations), [Lightspeed: alcances](https://api-portal.lsk.lightspeed.app/quick-start/authentication/access-scopes), [Lightspeed: pedidos en línea](https://api-portal.lsk.lightspeed.app/guides/integration-guides/online-ordering/online-ordering-features).

### 3.2 Hacienda y BCCR

| Tema | Lo que se confirmó | Lo que **no** se pudo confirmar |
| --- | --- | --- |
| Versión vigente de comprobantes | [P] La página de Anexos y Estructuras de Hacienda ([ATV](https://atv.hacienda.go.cr/ATV/ComprobanteElectronico/frmAnexosyEstructuras.aspx)) publica la **versión 4.4** con XSD de Factura, Tiquete, Nota de Crédito/Débito, Recibo Electrónico de Pago, Reglamento y Resolución. [S] Obligatoria desde el 1-sep-2025 tras una prórroga ([KPMG](https://kpmg.com/cr/es/home/tendencias/2025/02/newsflash-febrero-2025.html)). | El texto de la Resolución, del Reglamento y la guía de la API: los enlaces de esa página devolvieron **404** desde esta sesión. |
| API de recepción | [P] El host `api.comprobanteselectronicos.go.cr` existe y exige token (`Missing Authentication Token`). [S] Muestras de código usan `POST /recepcion/v1/recepcion` con XML firmado en base64 y esperan HTTP 201. | Forma de obtener el token y reglas de quién puede emitir. No se autenticó ni se envió nada. |
| Quién factura | [S] Alegra describe que el comercio conecta su usuario API y su llave criptográfica a TRIBU-CR. | Si un tercero (Onza) puede emitir en nombre del bar, y con qué certificación. |
| Contingencia sin internet | [S] El Reglamento define el **comprobante provisional** para contingencia; los POS lo emiten sin internet y después lo reemplazan por el definitivo. | Plazo exacto y condiciones legales. **Confirmar con el contador del bar.** |
| SINPE Móvil para comercios | [S] No apareció una API pública del BCCR para cobrar a comercios; hay productos bancarios (p. ej. BAC Simple Pay, SINPE Móvil Empresarial de Davivienda). | Cualquier integración de cobro. El PDF de la norma del BCCR respondió 404. |
| BAC | [R] No hay manual ni acuerdo (PEN-006). Onza no inventa endpoints. | Todo. |

### 3.3 No verificados

Odoo POS, Alegra POS, Aldelo y otros POS que se mencionan en el mercado local: **no leí su documentación de desarrolladores**. Si el bar usa uno de ellos, el primer paso de la visita es pedir su documentación de API, no asumirla. Tampoco verifiqué si Loyverse o Lightspeed emiten comprobantes electrónicos de Hacienda en Costa Rica ni si Lightspeed K-Series se vende aquí.

## 4. Las tres alternativas

| Criterio | A. Junto al POS (recomendada) | B. Integrarse | C. Reemplazar |
| --- | --- | --- | --- |
| Qué hace el bartender | Ve el pedido en Onza y lo registra/cobra en su POS como siempre; marca «cobrado» en Onza | Igual, pero el POS recibe la venta o la referencia solo | Todo en Onza |
| Factura electrónica | Sigue en el POS: **sin riesgo fiscal nuevo** | Sigue en el POS | **Imposible hoy** (Onza no emite) |
| Qué pasa si cae Onza | El bar vende normal con su POS | Igual, con huecos de conciliación | **Se cae la caja** |
| Qué pasa si cae internet | La caja depende solo de su POS (modo contingencia del proveedor); Onza se pausa | Igual | No hay modo sin conexión |
| Dependencia de terceros | Ninguna | Alta: documentación, partner, precio y versión del POS del bar | Hacienda, BAC, hardware |
| Trabajo de Onza | Pequeño: un campo de referencia y un reporte de conciliación **[propuesto]** | Medio por cada POS distinto | Muy grande (PR #56 cubre ~74 % de funciones y 0 % verificado en producción) |
| Tiempo a la primera noche | Días | Semanas (si el POS lo permite) | Meses |
| Reversible | Sí, en minutos | Parcial | No |
| Riesgo de doble digitación | **Sí, es la principal fricción** | Bajo si hay API de pedidos | No |

## 5. Qué ve y hace el bartender (tablet o PC del bar) **[R]**

No se instala nada: se abre `https://<dominio>/staff/<local>` en el navegador que el bar ya tiene. Si la cámara no sirve, se teclea el código de retiro.

```
┌ Barra ───────────────────────────────  Agotados  Ajustes ┐
│ Qué atiendo: [Barra] [En el lugar]        ● En línea      │
│                                                           │
│ NUEVOS (2)        PREPARANDO (1)      LISTOS (1)          │
│ ┌──────────────┐  ┌──────────────┐   ┌──────────────┐    │
│ │ #4F7K  hace 1m│  │ #3D2A        │   │ #2B9C        │    │
│ │ 2× Imperial   │  │ 1× Gin tonic │   │ 1× Margarita │    │
│ │ 1× Gin tonic  │  │ Mesa 4       │   │ Retira en    │    │
│ │ ₡11 500       │  │              │   │ barra        │    │
│ │ [Rechazar]    │  │ [Marcar listo│   │ [Validar     │    │
│ │ [Aceptar]     │  │              │   │  retiro]     │    │
│ └──────────────┘  └──────────────┘   └──────────────┘    │
│ Incidencias de cobro o entrega: —                         │
└───────────────────────────────────────────────────────────┘
```

Secuencia en el turno:

1. Llega la tarjeta en **Nuevos**, con aviso en pantalla (hay un cue de audio, `AudioContext`, en `queue.tsx`; no se probó el sonido en un dispositivo físico, PEN-002).
2. **Aceptar** (o **Rechazar** con motivo). Pausar pedidos y marcar **Agotados** están en la barra.
3. **Marcar listo** cuando prepara. El cliente recibe el aviso y su QR.
4. **Validar retiro**: escanea el QR o teclea el código privado. El QR identifica una autorización de entrega y **nunca** autoriza un pago.
5. **Cobra en su POS** como lo hace hoy (efectivo, datáfono o SINPE) y marca **«Cobrado»**. En el piloto **[propuesto]** esa acción pide la referencia del recibo del POS.
6. **Confirmar entrega.** Si el cobro quedó marcado y la entrega no, la barra retoma sin volver a cobrar.

## 6. Cómo llega una comanda

```mermaid
sequenceDiagram
  autonumber
  participant C as Cliente (celular)
  participant O as Onza (Workers + Supabase)
  participant T as Tablet/PC del bar (/staff)
  participant P as POS del bar (caja y factura)
  C->>O: Crea pedido (menú y precio del servidor)
  O->>O: Valida precio, local, estado; descuenta stock solo si el producto lo lleva
  O-->>T: Realtime: tarjeta en «Nuevos» (ventana de 5 min para aceptar)
  T->>O: Aceptar → Marcar listo
  O-->>C: «Listo para retirar» + QR + código privado
  C->>T: Muestra QR o dice el código
  T->>O: Validar retiro
  T->>P: Registra la venta y cobra (efectivo / datáfono / SINPE)
  P-->>T: Recibo con número (comprobante electrónico)
  T->>O: «Cobrado» + referencia del recibo [propuesto]
  T->>O: Confirmar entrega
  O->>O: Cierra el pedido; queda para conciliación diaria
```

```mermaid
flowchart LR
  subgraph Bar
    T[Tablet/PC<br/>navegador] --- P[POS actual<br/>caja · factura · inventario]
  end
  C[Cliente<br/>celular] -->|HTTPS| O[Onza<br/>pedido · cola · QR]
  O -->|Realtime| T
  T -. referencia de recibo .-> O
  P -. exportación diaria o API si existe .-> R[(Conciliación diaria)]
  O -. CSV /api/export .-> R
  O x--x|sin pagos reales| B[BAC: no configurado]
```

## 7. Qué pasa cuando se cae internet

| Falla | Qué ocurre **[R]** salvo indicación | Qué hace el bar | Riesgo |
| --- | --- | --- | --- |
| Celular del cliente sin red | No puede pedir. Sin cambios. | Pide en barra como siempre | Ninguno |
| Wi-Fi del bar caído, tablet con respaldo de datos | Realtime se reconecta y vuelve a leer la cola | Nada; conviene tener plan de datos o hotspot en el teléfono del encargado | Bajo |
| Tablet **sin red alguna** | La barra muestra «Sin conexión» y **todos los botones se deshabilitan**. Los pedidos nuevos siguen entrando en la nube. | Seguir con el POS; avisar a los clientes con un rótulo: «Si no te llaman en 5 min, pide en barra» | **Un pedido sin aceptar puede vencer** (ventana de 5 min) y devuelve su stock. El barrido de vencidos corre solo con tráfico (PEN-005). |
| Onza o Supabase caídos | No hay cola | La barra opera 100 % con su POS | Pérdida de los pedidos pendientes de esa ventana; sin impacto en caja ni facturas |
| POS sin internet | Onza no se entera | Contingencia del POS (**[S]** comprobante provisional); anotar la referencia a mano y cargarla al volver | Conciliación atrasada. Confirmar plazo con el contador |
| Corte de luz | Igual a tablet sin red | Igual | Igual |

Decisión del piloto: **no** encender la aceptación automática. Con ella el servidor acepta pedidos que la barra no ve, y el cliente espera una bebida que nadie sabe que existe.

Antes de la noche de prueba se hace un simulacro: desconectar el Wi-Fi 10 minutos y medir cuántos pedidos vencen y cuánto tarda la tablet en recuperar la cola. Lo que no se simula (cobro en contingencia, factura provisional) se resuelve con el proveedor del POS.

## 8. Cómo se reconcilian pedidos, pagos e inventario

**Regla de propiedad (un solo dueño por dato):**

| Dato | Dueño en la alternativa A | Por qué |
| --- | --- | --- |
| Dinero cobrado y comprobante fiscal | **POS** | Onza no emite comprobantes ni mueve dinero |
| Inventario (unidades) | **POS** | Si Onza también descontara, cada venta bajaría el stock dos veces. Se cargan los productos de Onza **sin fila de stock** (ilimitados) y se usa solo «Agotados» [R]. |
| Pedido anticipado, tiempos, estado de entrega, QR | **Onza** | Es lo que Onza aporta |
| Referencia cruzada | Campo `pos_receipt_ref` en el pedido de Onza **[propuesto]** | Une las dos libretas |

**Cierre diario (30 minutos, mismo encargado):**

1. Descargar de Onza el CSV de la noche (`GET /api/export?venue=…&from=AAAA-MM-DD`, ya existe, solo administración del local [R]).
2. Exportar del POS las ventas de la misma noche (fecha operativa: Onza usa la noche de Costa Rica con corte a las 06:00 [R], el POS puede usar otro corte).
3. Cruzar por `pos_receipt_ref`. Cada pedido cae en una categoría:

| Categoría | Significa | Acción |
| --- | --- | --- |
| `coincide` | Entregado en Onza, venta en el POS, mismo monto | Nada |
| `onza_sin_pos` | «Cobrado» en Onza sin venta en el POS | **Fuga posible:** revisar con el bartender |
| `monto_distinto` | La venta del POS difiere del `total_minor` de Onza | Revisar descuentos, propina o servicio |
| `pos_sin_onza` | Venta del POS sin pedido de Onza | Normal (venta directa); se ignora |
| `anulado_con_venta` | Cancelado o vencido en Onza, pero registrado en el POS | Anular o devolver en el POS |

Meta de la prueba: **cero** `onza_sin_pos` sin explicación y el 100 % de las entregas con referencia.

## 9. Contrato de integración **[propuesto]**

Hoy Onza solo expone `/api/commands` (comandos de pedido, uso interno de la app), `/api/export` (CSV) y rutas de panel. Nada de lo de abajo existe. Se diseña para que el mismo contrato sirva en A (el bartender escribe la referencia), B con Loyverse (un puente la escribe) y B con otros POS.

**Principios:** montos en **centésimos de colón** (como `total_minor`); `CRC` únicamente; sin PII ni credenciales; **idempotencia** con `Idempotency-Key`; el servidor decide precio, local y estado (no se confía en lo que envíe el cliente); una clave de API por local, guardada con hash, que se puede revocar y no se publica como `NEXT_PUBLIC_*`.

### 9.1 Evento saliente: Onza avisa al POS o al puente

`POST` al `webhook_url` registrado del local (HTTPS). Cabeceras: `X-Onza-Event`, `X-Onza-Delivery-Id`, `X-Onza-Signature: sha256=<HMAC del cuerpo crudo>`. Se espera 2xx; si no, reintento con espera creciente y alerta en el panel.

```json
{
  "id": "evt_01JH9Z3K",
  "type": "order.accepted",
  "occurred_at": "2026-12-18T02:14:09Z",
  "venue_id": "7c2f1c1e-0f5e-4a54-9a0b-2f1e6a51c001",
  "order": {
    "id": "b5b0d3e2-5f0c-4d0a-8d2e-6a5b9a0c1111",
    "public_code": "4F7K",
    "status": "preparing",
    "fulfillment": "bar",
    "spot_label": null,
    "business_date": "2026-12-17",
    "currency": "CRC",
    "total_minor": 1150000,
    "items": [
      { "external_sku": "IMP-355", "name": "Imperial 355 ml", "quantity": 2, "unit_price_minor": 250000, "line_total_minor": 500000 },
      { "external_sku": "GIN-TON", "name": "Gin tonic", "quantity": 1, "unit_price_minor": 650000, "line_total_minor": 650000 }
    ]
  }
}
```

Tipos: `order.created`, `order.accepted`, `order.ready`, `order.delivered`, `order.canceled`, `order.expired`. Sin QR, sin código privado, sin nombre del cliente.

### 9.2 Comando entrante: el POS (o el bartender) registra el cobro

```http
POST /api/pos/v1/orders/b5b0d3e2-5f0c-4d0a-8d2e-6a5b9a0c1111/settlement
Authorization: Bearer onza_pos_live_…          # clave del local
Idempotency-Key: 4f2c9d7e-… (uuid por intento)
Content-Type: application/json

{
  "pos_system": "loyverse",
  "pos_receipt_ref": "2-1009",
  "paid_total_minor": 1150000,
  "tender": [{ "type": "cash", "amount_minor": 1150000 }],
  "settled_at": "2026-12-18T02:20:41Z"
}
```

```http
200 OK
{ "order_id": "b5b0d3e2-…", "payment_state": "recorded", "match": "coincide", "version": 7 }
```

Reglas: repetir la misma `Idempotency-Key` devuelve la misma respuesta y no duplica; otro `pos_receipt_ref` sobre un pedido ya liquidado devuelve `409 SETTLEMENT_CONFLICT`; si `paid_total_minor` ≠ `total_minor` el pedido se registra con `match: "monto_distinto"` y se muestra en «Incidencias». Esto **registra** que el bar cobró; **no** mueve dinero (`REAL_PAYMENTS_ENABLED` sigue en `false`).

### 9.3 Disponibilidad desde el POS (opcional)

```http
PUT /api/pos/v1/availability
{ "items": [ { "external_sku": "IMP-355", "available": false, "reason": "sold_out" } ] }
→ 200 { "updated": 1, "unknown_skus": [] }
```

Equivale al botón «Agotados» de la barra, que ya existe [R]. No transmite cantidades.

### 9.4 Reporte de conciliación

```http
GET /api/pos/v1/reconciliation?date=2026-12-17
→ 200
{
  "date": "2026-12-17", "currency": "CRC",
  "totals": { "orders": 41, "delivered": 38, "matched": 36, "onza_only": 1, "amount_mismatch": 1, "canceled_with_sale": 0 },
  "exceptions": [
    { "order_id": "…", "public_code": "9XPM", "kind": "onza_only", "total_minor": 390000, "delivered_at": "2026-12-18T04:02:11Z" }
  ]
}
```

### 9.5 Cómo se llenaría con cada POS

| POS | Quién escribe `pos_receipt_ref` | Estado |
| --- | --- | --- |
| Cualquiera (fase 1) | El bartender, al marcar «Cobrado» | Posible ya; requiere el campo **[propuesto]** |
| Loyverse | Puente que escucha `receipts.update` y lee el campo `order` (si el equipo lo teclea) **o** que crea la venta con `POST /receipts` (`order: "ONZA-4F7K"`, `source: "Onza"`) | API documentada [P]. Pendiente: que el POS cumpla comprobante electrónico de Hacienda [N] |
| Lightspeed K-Series | `POST /o/op/1/order/local` | Requiere acuerdo de partner [P] |
| Otros | Según su documentación | [N] |

## 10. Costo por local

Los precios de proveedores **no se verificaron en esta sesión** (las páginas de precios no estaban accesibles). Son los de mi memoria y hay que confirmarlos antes de presupuestar.

| Concepto | Quién paga | Monto | Estado |
| --- | --- | --- | --- |
| Cloudflare Workers Paid (la demo está en plan gratuito y pierde ~3 % de solicitudes, PEN-061) | Onza, **compartido entre todos los locales** | ≈ US$ 5/mes por cuenta | [N] recordado |
| Supabase Pro, proyecto de producción separado de `onza-dev` (PEN-016) | Onza, **compartido** | ≈ US$ 25/mes por proyecto | [N] recordado |
| Tablet o PC | El bar (ya la tiene) | US$ 0 | Por confirmar en la visita |
| Respaldo de datos para la tablet (SIM o hotspot) | El bar | A cotizar con su operador | [N] |
| Datáfono, comisiones de tarjeta, SINPE | El bar, sin cambio | Los mismos de hoy | Sin cambio |
| Comprobante electrónico | El bar, dentro de su POS actual | Los mismos de hoy | Sin cambio |
| API del POS | El bar | Loyverse: no vi un cargo en la spec [P]. Lightspeed: **complemento de pago por local**, monto no publicado [P]. Otros: [N] | A preguntar |
| Trabajo de Onza para A | Onza | ~1–2 días de una persona (campo + reporte) | Estimación |

Costo de infraestructura por local ≈ **US$ 30 ÷ número de locales por mes**: US$ 30 con 1 bar, US$ 6 con 5, US$ 1,5 con 20 (cifras de la tabla anterior, sin verificar). Cómo se cobra a los bares queda sin definir (PEN-016); no se asume comisión.

## 11. Preguntas para la visita al bar

**POS y fiscal**
1. ¿Qué POS usan (marca, versión, nube o local) y quién se los vendió? ¿Se puede ver una venta real?
2. ¿Cómo emiten el comprobante electrónico: el POS lo envía a Hacienda solo, o lo hace otro sistema o el contador? ¿Qué tipo de documento dan al cliente: tiquete o factura?
3. ¿Qué hace el POS cuando se cae internet? ¿Han emitido comprobantes provisionales? ¿Quién los regulariza y cuándo?
4. ¿El POS tiene API o exportación automática? ¿Quién tiene el usuario administrador? ¿Pagan algún plan por ella?
5. ¿Los precios del menú incluyen IVA y servicio del 10 %? ¿Cómo se registra la propina?
6. ¿Llevan inventario en el POS? ¿Por unidad, por receta o por botella? ¿Quién hace el conteo?

**Hardware y red**
7. ¿Qué tablet o PC tienen en la barra? ¿Navegador y versión? ¿Tiene cámara? ¿Sonido? ¿Siempre encendida?
8. ¿Wi-Fi o cable? ¿Con qué frecuencia se cae y por cuánto tiempo? ¿Hay un respaldo de datos?
9. ¿Hay impresora de comandas? ¿La cocina o la barra usan pantalla o papel?

**Operación**
10. ¿Cuántas personas hay en barra una noche fuerte? ¿Quién cobra: la misma persona que prepara?
11. ¿Cuántos pedidos por hora en el pico? ¿Cuánto tarda un trago y cuánto una cerveza?
12. ¿Cómo cobran hoy: efectivo, datáfono, SINPE? ¿Qué porcentaje de cada uno? ¿Abren cuentas por mesa?
13. ¿Qué no se vende en Onza (cuentas abiertas, promociones, combos, cortesías)?
14. ¿Cómo cierran la noche y a qué hora? ¿Quién concilia caja contra ventas?

**Acuerdo y riesgo**
15. ¿Quién decide en el bar (dueño, gerente) y quién firma? ¿Aceptan que Onza no cobre y solo reciba el pedido?
16. ¿Aceptan una noche de prueba cerrada, con invitados, antes de abrir al público?
17. ¿Su proveedor de POS les prohíbe conectar otras aplicaciones?
18. ¿Cuánto vale para ellos que el pedido llegue antes a la barra? ¿Qué número les haría seguir usándolo?

## 12. Alternativa elegida, limitaciones y experimento

**Elegida: A, junto al POS, con referencia de recibo.** Porque es la única que sale a producción sin depender de acuerdos comerciales, sin tocar el flujo fiscal del bar y sin poner la caja en riesgo si Onza falla.

**Limitaciones (dichas sin adornos):**
- **Doble digitación:** el bartender registra en el POS lo que ya ve en Onza. Es el costo real de A y el primer dato a medir.
- **Sin pagos reales:** Onza no cobra. El cliente paga en el bar, así que no se elimina la fila de cobro, solo la de pedido.
- **Sin modo sin conexión:** si la tablet pierde la red, la cola se congela y los pedidos sin aceptar pueden vencer.
- **Conciliación manual:** hasta que haya API en el POS, el cruce es CSV contra exportación. Con volumen alto no escala.
- **Base de datos de demo:** `onza-dev` no es producción (PEN-016). Antes de abrir al público hay que separarla y quitar los accesos de demostración (`AGENTS.md`).
- **Sin pruebas físicas:** cámara, audio y vibración en iPhone y Android reales siguen pendientes (PEN-002).
- **Huecos de evidencia:** lo marcado **[N]** y **[S]**, sobre todo el texto del Reglamento y el plazo de la contingencia.

**Experimento más barato (una noche, ~1 día-persona, ~US$ 0):**

| Paso | Detalle |
| --- | --- |
| Cuándo | Una noche lenta, con el bar abierto, o antes de abrir |
| Quiénes | 1 bartender + 5–10 invitados con su teléfono. **Sin clientes públicos.** |
| Datos | Menú y precios reales cargados como productos **sin stock**, en un local de prueba. Ojo: con `demo_listed=false` la página `/v/<slug>` responde 404 (PEN-065), así que el local queda listado en Explorar **solo durante la prueba** y se vuelve a ocultar después |
| Dinero | **Mock.** El bar cobra con su POS como siempre; Onza solo marca «Cobrado» |
| Simulacro | 10 minutos de Wi-Fi caído a mitad de la noche |
| Medición | Tiempo de re-digitación por pedido; % de pedidos con referencia; pedidos vencidos durante el corte; diferencia CSV de Onza vs. POS |
| **Pasa si** | Re-digitación ≤ 15 s por pedido, el 100 % conciliado, 0 pedidos perdidos sin aviso y el bartender dice que lo repetiría |
| **Falla si** | La re-digitación frena la barra, o hay una discrepancia sin explicar |

Si pasa: se agrega la referencia automática (B) según el POS que se vea en la visita. Si falla en la re-digitación: se evalúa Loyverse como POS del bar, pero **solo después de confirmar el comprobante electrónico de Hacienda** [N].

## 13. Siguiente paso concreto

1. Hacer la visita con las preguntas de la sección 11 (sobre todo 1–4, 7–8).
2. Con la respuesta sobre el POS, decidir si el campo de referencia es manual (A) o se alimenta con un puente (B).
3. Implementar `pos_receipt_ref` y el reporte de conciliación con migración aditiva (regla R4) y pruebas, y correr la noche de prueba.
