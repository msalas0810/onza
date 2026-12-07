# Panel del dueño del local · plan de UI, UX y analítica

> 2026-12-06 · Pedido por Manu · Claude Code. **Aprobado como plan** (D-2026-12-06-01). Ningún cambio de producto hecho todavía: la entrega R1 (B9) espera confirmación explícita.
> Todos los números de los ejemplos y wireframes son **ficticios**; los pagos del piloto son **simulados**. Las capturas y los wireframes de la sesión quedaron fuera del repo (scratchpad efímero); B7 describe cada pantalla para poder regenerarlos.

## B1. Cómo se obtuvo la evidencia

- **Demo local real** (`scripts/dev/demo-local.mjs --prod --scenarios`: migraciones reales sobre PGlite, datos ficticios, pagos simulados), corrido en una copia aislada para no tocar el árbol de trabajo. Entrada por `/interno` como «Administrador de negocio» → Picnic → `/admin/20000000-0000-4000-8000-000000000004`.
- **Tres momentos**, en teléfono (390×844) y computadora (1440×900), tema oscuro:
  - *Noche tranquila:* sin pedidos.
  - *Noche cargada:* 12 pedidos con 5 clientes ficticios por `/api/commands` (3 entregados, 3 listos, 2 preparando, 3 nuevos, 1 cancelado con motivo) y Mojito marcado agotado desde la barra.
  - *Cierre:* la barra entrega lo pendiente, cancela 1, deja 1 vencer, y la administración registra 1 devolución. Resultado: «Cuadra», cobrado ₡86 000, devuelto ₡10 000, neto ₡76 000 (simulado).
- **Límites:** el simulador no es Supabase (su Realtime solo avisa que hubo cambios; salta 048–052). No se probó la vista previa alojada (faltan `QA_*`), ni un teléfono físico, ni `/panel/*` con una cuenta de empresa (la cuenta demo no tiene empresa). Los tiempos de la noche simulada son de segundos, no realistas.

## B2. Lo que funciona y se conserva

- Navegación agrupada por momento («Durante la noche / Antes de abrir / Al cerrar», `src/features/admin/admin-tabs.ts`); en escritorio ya se ve bien.
- Filas de atención de «Ahora» con acción directa («Ir a la barra») y el control «Abierto / Pausado / Cerrado».
- Estados del cierre (`Sin pedidos / n abiertos / n por revisar / Cuadra`) y los textos de cada incidencia con su acción (`src/features/analytics/close-out.ts:24-41`).
- Honestidad en pantalla: «Onza no procesa pagos», «No son ventas hasta marcarlos como cobrados», «Todavía no alcanza para comparar».
- Corte de noche 06:00–06:00 Costa Rica, igual en SQL y app (coincide con la práctica de POS: ver B12).
- CSV sin datos de clientes; gráfico con «Ver tabla»; actualizaciones optimistas con reversión y mensaje en la fila.

## B3. Los cinco problemas más importantes

| # | Pantalla | Qué quería decidir el dueño | Qué lo impidió (evidencia) | Corrección |
|---|---|---|---|---|
| 1 | Resumen y CSV; `/panel`, `/panel/ventas` | «¿Cuánto vendimos esta noche y me cuadra la caja?» | **Cuatro definiciones de «ventas».** La tarjeta «Ventas netas» (`venue_summary_range`) cuenta el dinero por **hora del cobro/devolución**; «Neto para comparar con la caja» (`venue_finance_report`) por **noche del pedido**. Una devolución hecha otro día cae en noches distintas en la misma pantalla. `/panel` «Ventas entregadas» suma `total_minor` (pedido, no cobro), y su «Hoy» usa la fecha calendario, así que entre 00:00 y 06:00 **excluye la noche en curso**. | Un diccionario único de métricas (B6). Para una noche, la cifra rectora es la del cierre (noche del pedido). La vista por rango dice «por fecha de cobro» y explica la diferencia cuando la hay. Corrección de `/panel` en R2 (SQL). |
| 2 | Cierre de caja → Pedidos «Todos» → CSV | «Mi datáfono suma menos: ¿qué pedidos explican la diferencia?» | Las incidencias muestran `#código` **sin enlace**. «Todos» corta en 100, sin filtro por noche, sin búsqueda, sin motivo de cancelación/devolución. El único camino es el CSV en una hoja de cálculo, y el CSV no trae hora de aceptación ni motivos. | Cada cifra del cierre abre una hoja con sus pedidos (código, hora, total, cobrado, quién entregó, búsqueda, filtros) cuya suma = la cifra. Las incidencias abren el pedido. Usa las filas que el cierre **ya trae** (`venue_orders_export`): sin consulta nueva. |
| 3 | Ahora | «En 20 s: ¿estoy perdiendo pedidos y qué hago?» | El panel **ignora** el estado de conexión que `useLiveOrders` calcula (`admin-panel.tsx:150`): no hay «Reconectando» ni hora del dato. Agotados y estado del local **no se refrescan** si los cambia la barra. El agotado queda abajo con un interruptor rotulado «Disponible» en una fila roja. «Pendiente de cobro» está en Resumen y siempre muestra el **ahora**, aunque se mire una noche pasada. No hay ni una cifra de la noche en «Ahora». | Indicador «En vivo · hace 4 s» y estado persistente «Sin conexión desde 23:41» con cifras atenuadas. Agotados sube a las filas de atención. Refresco de productos con cada cambio de pedidos y cada 60 s (como la barra). Tarjeta «Esta noche» con lo marcado como cobrado y lo pendiente; «Pendiente» sale del Resumen histórico. |
| 4 | Resumen («Preparación», «Lo que más tarda») | «¿Me faltó gente en barra? ¿Qué cambio el próximo sábado?» | «Preparación (mediana)» mide **aceptar → listo**: deja fuera la espera hasta aceptar y el retiro, que es lo que vive el cliente. «Lo que más tarda» asigna el tiempo del pedido entero a **cada producto** (culpa al Mojito en pedidos mixtos). No hay comparación con una noche parecida. | Tiempo principal «de pedir a listo», con sus dos tramos y la muestra (n). Por hora, no solo la noche entera. Tiempo por producto solo con pedidos de un único producto (o se retira). Nueva sección «Planear» con noches comparables. |
| 5 | Navegación en teléfono | «Cerrar la noche desde el celular» | Nueve pestañas en una fila deslizable; «Resumen y CSV» queda **fuera de pantalla**. El Resumen abre con dos párrafos de explicación antes de las cifras. | En teléfono, barra inferior de 4: **Ahora · Pedidos · Cierre · Ajustes** (Ajustes agrupa las seis de configuración). Mismos `?tab=` (no se rompen enlaces). En el cierre primero el estado, después las cifras; las notas pasan al pie. |

## B4. Diseño por momentos

| Momento | Pregunta del dueño | Primera pantalla (sin tocar nada) | Al abrir (detalle) |
|---|---|---|---|
| **Durante el servicio** (Ahora) | ¿Se está trabando algo? ¿Qué hago ya? | Frescura del dato · máximo 3 filas de atención ordenadas por urgencia (por vencer, agotados, listos sin retirar, atrasados) con su acción · franja Nuevos/Preparando/Listos/Activos · «Esta noche»: marcado como cobrado y por cobrar · «Última hora»: pedidos y de pedir a listo (n) · Abierto/Pausado/Cerrado | Pedidos activos; barra; agotados |
| **Cierre** (después de medianoche la noche sigue hasta 06:00) | ¿Cuadra? Si no, ¿qué pedidos? | Estado (Cuadra / n abiertos / n por revisar) · incidencias primero · **Neto Onza para comparar** · Cobrado (marcado), Devuelto, Pagado con puntos · Pedidos de la noche, Entregados, No entregados, Abiertos · Exportar CSV | Hoja de pedidos detrás de cada cifra; pedido individual; CSV |
| **Planear** (lunes, escritorio) | ¿Cómo me fue frente a noches parecidas? ¿Dónde reforzar? | Pedidos por hora: esta noche vs mediana de los 4 mismos días anteriores con pedidos · de pedir a listo por hora con n · productos (unidades, agotado desde) | Elegir otra noche; tabla; CSV |

Movimiento solo donde un estado cambia y conviene notarlo: transición corta del número al cambiar un contador (`--onza-motion-state`, 220 ms) y entrada de una fila de atención nueva. Nada con `prefers-reduced-motion`. Sin animaciones decorativas ni en gráficos.

## B5. Recorrido de prueba

**23:45, Picnic, sábado. Varios pedidos esperan, el Mojito se agotó y el dueño tiene 20 s en el teléfono.** (Wireframe A)

1. *Ve (0–3 s):* «● En vivo · hace 4 s». Arriba, una fila roja: **«5 esperan que los acepten · el más viejo lleva 3:40 · vence en 1:20»**. Debajo, una amarilla: **«Mojito agotado · desde 23:20 · lo apagó Jorge · nadie puede pedirlo»** (la hora y quién llegan con R2; en R1 dice «Mojito agotado»). La franja marca **Nuevos 5** con contorno.
2. *Infiere (3–8 s):* el cuello de botella es **aceptar**, no preparar (Preparando 7 está dentro del límite). En 80 s el pedido más viejo vence y el cliente se queda sin trago. El agotado ya está resuelto para el cliente (no lo puede pedir); falta decidir si se repone.
3. *Toca (8–15 s):* «Ir a la barra» → `/staff/<local>` pestaña Nuevos → **Aceptar** el más viejo (acción existente). Si la barra no da abasto, vuelve y toca **Pausado** (existente). Alternativa: encender «Aceptación automática» en Capacidad (existente, solo admin).
4. *Después:* cuando llega la hierbabuena, «Ofrecer» vuelve a habilitar el Mojito (interruptor existente, ahora en la fila de atención). «Esta noche: ₡412 500 marcado como cobrado» da contexto sin competir con lo urgente.

**00:40, misma noche (hasta las 06:00 sigue siendo el sábado). El datáfono más el efectivo no coinciden y aparece un total discutido.** (Wireframes C y D)

1. Abre **Cierre** desde la barra inferior: «Noche del sáb 12 dic · 06:00 a 06:00 · 1 por revisar».
2. Primero la incidencia: «#K7Q2MX · Entregado sin cobro marcado · ₡10 000 · 23:58 · entregó Luis» → **Ver** abre el pedido. Confirma con Luis si se cobró y lo marca (acción existente de la barra).
3. Compara su caja (₡398 000 en datáfono + efectivo **por pedidos Onza**) con **Neto Onza para comparar ₡412 500**. El texto recuerda que la caja también tiene ventas sin Onza.
4. Toca **Cobrado (marcado) ₡425 000** → hoja «Cobrado · 89 pedidos», ordenada por hora, con búsqueda y filtros por quien entregó; el pie dice «Suma de la lista = Cobrado». Encuentra #A41C9P (₡15 000, 23:52, Luis).
5. *Límite honesto:* si un pedido se marcó cobrado pero el cliente no pagó, hoy **no existe «anular cobro»**: solo «Registrar devolución» (si se devolvió dinero). Tampoco se registra el **medio de pago** (datáfono/efectivo/SINPE), así que no se puede cuadrar por medio. Ambas cosas tocan comandos de pago y quedan fuera de este alcance (preguntas en B10).

## B6. Diccionario de métricas (trazado al esquema)

Reglas comunes:
- **Zona y noche:** `America/Costa_Rica` (UTC−6, sin horario de verano). Noche operativa de 06:00 a 06:00. `orders.business_date` = `(now() CR − 6 h)::date` al crear el pedido (`supabase/migrations/202611150001_core.sql:21`). La app usa la misma regla (`src/features/analytics/business-date.ts`).
- **Montos:** enteros en centésimos de colón (100 = ₡1). En el piloto el proveedor es siempre `mock` (`private.payments.provider`). «Cobrado» = **la barra marcó que cobró** con sus medios; **nunca** «dinero recibido».
- **Canal:** todo es **solo canal Onza**. Las ventas totales del local no existen en Onza.
- **Excluidos siempre:** pagos `failed` (autorización simulada rechazada).
- **Muestras pequeñas:** siempre se muestra n. Mediana de la noche con n ≥ 5; mediana por hora con n ≥ 10; p90 con n ≥ 20. Por debajo: «Pocos datos (n)». Comparaciones desde 3 noches comparables. Nunca se extrapola ni se rellena.

| Métrica (etiqueta) | Fuente | Cálculo | Estados incluidos | Cancelación / devolución | Pedido, cobrado o entregado | Clase |
|---|---|---|---|---|---|---|
| Esperan que los acepten (n, más viejo, vence en) | `order_list` vía `/api/orders` | `status='queued'`; edad = ahora − `queued_at`; vence = `deadline` (`queued_at` + 5 min) | queued | — | operativo | **Hoy** |
| Listos sin retirar | igual | `status='ready'`; ahora − `ready_at`; vence a los 20 min → `uncollected` | ready | — | operativo | **Hoy** |
| Atrasados en preparación | igual + `attention.ts` | preparing con ahora − `preparing_at` ≥ 10 min (aviso) / 15 (alerta) | preparing | — | operativo | **Hoy** |
| Agotado ahora | `products` | `available=false and archived=false` | — | — | — | **Hoy**. «Desde HH:MM · por quién»: **cambio pequeño** (RPC de lectura sobre `private.admin_versions`, existe desde 053) |
| Marcado como cobrado esta noche | `venue_finance_report` (041) | Σ`captured_minor` − Σ`refunded_minor` de pedidos con `business_date` = esta noche | todos salvo pago `failed` | la devolución resta en la noche **del pedido** | cobrado (marcado) | **Hoy** |
| Por cobrar en pedidos abiertos | `venue_summary_range.reserved_now_minor` | Σ`authorized_minor` con pago `authorized`, **en este momento** | abiertos | — | pedido | **Hoy** (solo en Ahora; nunca bajo un período pasado) |
| Última hora: pedidos y «de pedir a listo» | filas de `venue_orders_export` | pedidos con entrada en los últimos 60 min; mediana `ready_at − created_at` de los listos en esa ventana | los que llegaron a listo | los cancelados no entran en el tiempo | operativo | **Hoy, aproximado** (la exportación trae `created_at`, no `queued_at`; difiere en preórdenes y autorizaciones pendientes). Exacto: **cambio pequeño** |
| Neto Onza para comparar (cierre) | `venue_finance_report` | Cobrado − Devuelto, por `business_date` | salvo `failed` | una devolución tardía cambia la noche original; el aviso «ajustado después del cierre» requiere la hora de la devolución (`payment_operations.created_at` existe pero no se expone): **cambio pequeño** | cobrado (marcado) | **Hoy** |
| Cobrado (marcado) / Devuelto / Pagado con puntos | igual | Σ`captured_minor` / Σ`refunded_minor` / `redeemed_minor`×100 de entregados | igual | los puntos vuelven al anular (042) | cobrado | **Hoy** |
| Pedidos de la noche / Entregados / No entregados / Abiertos | `finance_report` + estado de cada fila de la exportación | total sin `failed`; delivered; canceled+expired+uncollected (desglose por estado con la exportación); abiertos = total − entregados − no entregados | — | un pedido entregado y devuelto sigue «Entregado» | entregado | **Hoy**. Motivo de cancelación por pedido: **cambio pequeño** (`order_cancel_note`, 059, sin aplicar en `onza-dev`) |
| Por revisar | `finance_report.issues` | `entregado_sin_cobro`, `cobrado_sin_entrega`, `cobro_por_confirmar`, `monto_distinto` | — | — | — | **Hoy** |
| Pedidos por hora de entrada | `venue_summary_range` (hora) | por hora local de `coalesce(queued_at, created_at)`, 06→05 | salvo `failed` | cuentan los cancelados (fue demanda) | pedido | **Hoy** |
| Noches comparables | `venue_summary_range` × 4 noches | mismo día de la semana, últimas 4 noches con ≥ 1 pedido; mediana por hora | igual | igual | pedido | **Hoy** (4 llamadas). RPC única: cambio pequeño, opcional |
| De pedir a listo por hora | exportación (aprox.) / `venue_timing_stats` (019, sin usar: espera y preparación por hora × tamaño, con n) | mediana por hora con n ≥ 10 | listos | — | operativo | **Hoy aprox.**; exacto con cambio pequeño |
| Productos de la noche | `venue_summary_range.products` | unidades de pedidos entregados | delivered | **a verificar** si incluye entregados luego devueltos | entregado | **Hoy** |
| Ticket promedio | `finance_report.average_ticket_minor` | neto ÷ entregados | — | el neto ya resta devoluciones | cobrado | **Hoy**; secundario (solo Planear) |

**Lo que los datos no permiten concluir (y qué falta):**
- *Tiempo de preparación por trago:* solo hay marcas por pedido (`preparing_at`, `ready_at`), no por renglón. Alternativa honesta: usar solo pedidos de un único producto. Exacto: marcas por renglón (instrumentación en la barra).
- *Venta perdida por agotado:* no se registra quién quiso pedirlo (no hay tabla de eventos de analítica; `docs/negocio/mega-admin-2.md:83`). Solo hay un indicio de demanda rechazada por **capacidad** en `private.waitlist` (018): cambio pequeño para contarlo.
- *Margen:* no existe costo por producto. Dato externo.
- *Ventas totales del local y participación de Onza:* requieren el POS (ver B11).
- *Cuadre por medio de pago:* no se registra el medio al marcar cobrado. Cambio en el comando de pago (fuera de alcance).
- *IVA 13 %, servicio 10 %, propinas:* no se modelan. El editor pide «Precio final en colones»; se asume que el precio ya los incluye (validar).
- *Rendimiento por persona:* `order_events.actor_id` existe, pero es sensible y no entra en la primera pantalla.

## B7. Wireframes anotados (datos ficticios)

Hechos en HTML con `design/tokens.css` reales y renderizados a PNG durante la sesión (fuera del repo).

- **Teléfono:**
  - A · Ahora 23:45: frescura, 3 filas de atención con acción, franja Nuevos/Preparando/Listos/Activos, «Esta noche», «Última hora», estado del local, barra inferior de 4.
  - B · **Sin conexión** (el estado más importante): banner persistente con la hora del último dato, cifras atenuadas «a las 23:41»; abajo, el texto para la noche vacía («Todavía no entró ningún pedido esta noche. El local está Abierto y recibiendo.»).
  - C · Cierre 00:40: incidencia primero, neto, cifras tocables (›), aviso de caja con ventas fuera de Onza.
  - D · Hoja «Cobrado · 89 pedidos»: búsqueda, filtros, filas con hora, quién entregó y devolución, pie «Suma de la lista = Cobrado».
- **Escritorio:**
  - E · Ahora en dos columnas; la barra lateral existente suma «Cierre» y «Planear» bajo «Al cerrar».
  - F · Planear: pedidos por hora de esta noche contra la mediana de los 4 sábados anteriores (línea punteada), de pedir a listo por hora con n y «Pocos datos», productos, estado sin noches comparables.
- **Identidad:** vasito blanco (`brand/svg/onza-shot-white.svg`), oxblood `#741F2C` solo para la acción principal, `--onza-chart` para barras, tema oscuro con contraste auditado (`design/contrast-audit.md`), cifras tabulares, controles ≥ 44 px. Rojo/amarillo como borde de fila **más** texto: el color nunca es la única señal.

## B8. Componentes de Onza que se reutilizan

- `Sheet` (`src/components/ui/sheet.tsx`): hojas de detalle de cifras y de pedido.
- `SegmentedControl`, `Toggle`, `StatusBadge`, `Price`, `Notice`, `EmptyState`, `Button`, `TextField` (`src/components/ui/primitives.tsx`).
- `NowPanel` y sus filas de atención (`src/features/admin/components/now-panel.tsx`), `attention.ts`.
- `CloseOut` y `close-out.ts` (estados e incidencias); `SummaryChart` (`summary-chart.tsx`, con «Ver tabla»): se le agrega la serie de comparación.
- `StaffShell`/`ConnectionBanner`; `useLiveOrders` (ya expone `connection`/`error`).
- **Unificar:** hoy hay cuatro estilos de tarjeta de cifra (`.metric`, `.now-strip`, `.close-figures`, `platform.module.css .kpi`). AGENTS.md pide un componente por patrón: un `Metric` tipado en `primitives.tsx` para el panel del local, con su sección en `/design-system`.

## B9. Secuencia de implementación

### R1 · «Noche confiable» (recomendada como primera entrega)

**Por qué esta:** ataca los problemas 1, 2, 3 y 5 (confianza en la plata, reconciliación y servicio) **sin migraciones, sin tocar pedidos ni pagos, sin depender de Manu para aplicar SQL** en `onza-dev` (donde ya faltan 057–059). Se puede demostrar con el guion de cinco minutos. Va a `main` por PR corto y después `main` → `dev`.

1. **Diccionario de métricas** `src/features/analytics/metrics.ts`: etiquetas, definiciones, umbrales de muestra y textos de B6, con pruebas en `tests/analytics/`.
2. **Ahora** (`now-panel.tsx`, `admin-panel.tsx`): frescura y estado sin conexión desde `useLiveOrders`; agotados como fila de atención; refresco de productos y estado del local con cada `revision` y cada 60 s; tarjeta «Esta noche» (cierre de esta noche, como mucho una consulta cada 30 s); «Última hora» desde las filas de la exportación.
3. **Cierre** (`admin-summary.tsx`, `close-out.tsx`): orden estado → incidencias → neto → pedidos; hojas de detalle con búsqueda y filtros; códigos de incidencia como botones; «Pendiente de cobro» solo en Ahora; la tarjeta por rango se rotula «por fecha de cobro» y muestra la diferencia con el cierre cuando la hay. Etiqueta visible «Cierre» (el id `resumen` se mantiene).
4. **Navegación en teléfono:** Ahora · Pedidos · Cierre · Ajustes; escritorio sin cambios salvo nombres.
5. **Tiempos:** «Preparación (mediana)» → «De aceptar a listo»; se agrega «De pedir a listo»; «Lo que más tarda» pasa a pedidos de un único producto con n ≥ 5.
6. **Componente `Metric`** y sección en `/design-system` con estados (normal, pocos datos, sin conexión, vacío).
7. **Textos:** la barra dice «Administración → Disponibilidad» y la pestaña se llama «Capacidad» (`src/features/staff/components/queue.tsx:904`).

### R1.5 · «Planear» (también sin migraciones)

Pestaña `planear` en `admin-tabs.ts` («Al cerrar»): pedidos por hora con noches comparables (4 llamadas a `venue_summary_range`), de pedir a listo por hora con n, productos, estado sin comparables.

### R2 · Instrumentación pequeña (migración 060+, aditiva según R4, la aplica Manu)

- `venue_orders_export` con `queued_at`, `preparing_at`, motivo de cancelación/devolución y hora de devolución.
- RPC de lectura de historial de disponibilidad para el admin del local (sobre `admin_versions`).
- `org_summary` y los valores por defecto de `org_finance_report` con corte de noche (arregla «Hoy» después de medianoche en `/panel`).
- Índice `orders(venue_id, business_date)`; conteo de rechazos por capacidad (`private.waitlist`).

### R3 · Datos externos (trabajo aparte)

Exportación del POS (Kiopos u otro), costos para margen, medio de pago al marcar cobrado (etapa de pagos), BAC.

**Rutas y componentes afectados (R1/R1.5):** `/admin/[venueId]` (`?tab=ahora|pedidos|resumen|planear`); `src/features/admin/{admin-tabs.ts, attention.ts, components/admin-panel.tsx, components/now-panel.tsx}`; `src/features/analytics/{close-out.ts, metrics.ts (nuevo), components/admin-summary.tsx, components/close-out.tsx, components/summary-chart.tsx}`; `src/components/ui/primitives.tsx`; `src/app/design-system/page.tsx`; `src/features/staff/components/queue.tsx` (texto); pruebas `tests/analytics/*`, `tests/admin/*`, `tests/e2e/busy-shift.spec.ts`.

**Dependencias de datos de R1:** solo RPC existentes (`venue_finance_report`, `venue_orders_export`, `venue_summary_range`, `order_list`). Nada nuevo en la base.

**Criterios de aceptación de R1:**
- `npm run check` en verde; CI completa de la PR en verde (incluida `busy-shift`).
- `busy-shift` ampliada: «Esta noche» en Ahora = neto del cierre; la suma de cada hoja de detalle = su cifra (cobrado, devuelto, entregados, no entregados); cada incidencia abre su pedido; con `setOffline(true)` aparece «Sin conexión desde…» y las cifras se atenúan; al volver, refresca sin recargar.
- Un agotado marcado desde la barra aparece en el Ahora del admin en ≤ 60 s sin recargar.
- Mirando una noche pasada no aparece «Por cobrar».
- Con menos muestra que el umbral se ve «Pocos datos (n)», nunca una mediana.
- Capturas a 320, 390, 768 y 1440 px, oscuro y claro, sin desbordes; solo teclado y lector de pantalla en las hojas (el foco vuelve a quien abrió); movimiento reducido sin animaciones.
- Copia revisada: ningún texto dice «recaudado», «ingresos» ni sugiere dinero confirmado.

## B10. Preguntas que de verdad necesitan a alguien

**Para Manu:**
1. ¿La pantalla principal del dueño en el piloto es `/admin/<local>` (recomendado: es la del guion y el piloto es de un local) y `/panel` queda para empresas con varios locales?
2. ¿«Kiopos» es el nombre exacto y lo usa Picnic? En el repo no hay ninguna mención; en la web solo aparece **HIOPOS** (POS con oficina en Costa Rica), sin confirmar que sea el mismo.

**Para validar con un dueño de bar en Costa Rica (supuestos marcados):**
1. ¿A qué hora cierran y cuándo hacen el cierre? (Supuesto: corte a las 06:00.)
2. ¿Los pedidos de Onza también se pasan por su POS? ¿Cuadran datáfono, efectivo y SINPE por separado? (Define «comparar con la caja» y si hace falta el medio de pago.)
3. ¿Los precios del menú ya incluyen IVA y el 10 % de servicio? (Supuesto: precio final.)
4. A las 11:45, desde el teléfono, ¿qué deciden: aceptar, reponer, pausar, llamar a alguien?
5. ¿Comparan con «el sábado pasado» o con «un sábado normal»? ¿Qué noches no son comparables (feriados, eventos)?

## B11. Nota de descubrimiento futura: Kiopos (o el POS del local)

No es parte de esta entrega. Qué preguntar:
- **Al local:** qué POS usa y quién es dueño de los datos; si pasa los pedidos de Onza también por el POS; cómo registra efectivo, tarjeta y SINPE; a qué hora hace su cierre (Z) y si la noche se corta igual; cómo anula y devuelve; si ya exporta algo hoy y quién lo recibe.
- **Al proveedor:** formatos de exportación (CSV, API) y frecuencia; identificador único por tiquete y por renglón; marcas de hora y zona; si puede guardar una **referencia externa** (el código público de Onza) en el tiquete para conciliar uno a uno; cómo representa anulaciones, devoluciones, descuentos, servicio e IVA; catálogo con SKU para mapear productos; número de comprobante electrónico de Hacienda; permisos, consentimiento y costo de acceso; límites de uso.
- **Clave de conciliación propuesta:** `public_code` de Onza en la referencia del tiquete + noche operativa + monto. Sin eso, la conciliación sería por hora y monto (frágil).

## B12. Fuentes externas que cambiaron decisiones

- Toast, *Close Out Day, Z Report, and Auto-Capture*: el día de negocio se cierra automáticamente a las 4:00 a. m. → se **mantiene el corte de 06:00** y se muestra la ventana explícita en pantalla. https://support.toasttab.com/en/article/Close-Out-Day-Z-Report-Auto-Capture
- Square, *Close of day reporting* («Reporting Day», por defecto según horario o 5:00 a. m.) → misma decisión, y el corte se vuelve **pregunta de validación** con el dueño. https://squareup.com/help/us/en/article/6594-end-of-day-reporting-with-square-for-restaurants
- Toast, *Understanding average fulfillment timers* (promedio móvil sobre una ventana reciente, 120 min por defecto) → en servicio se usa **«última hora»**, no la mediana de toda la noche. https://doc.toasttab.com/doc/platformguide/platformKitchenAvgFullfillmentTimer.html
- Toast, *View Refunds in Toast Reporting* (las devoluciones afectan el día de la devolución; su propia documentación es inconsistente) → Onza **elige y rotula** la base: el cierre por noche del pedido con aviso de ajuste; el rango por fecha de cobro. https://support.toasttab.com/en/article/How-Do-Refunds-Appear-in-Toast-Reporting
- Cobertura del MEIC y la Ley 9116 (servicio 10 % obligatorio en el precio anunciado; 51 % de restaurantes inspeccionados no lo informaba bien) → no se descompone el precio; se pregunta si incluye IVA y servicio. https://delfino.cr/2026/10/meic-detecta-incumplimientos-en-el-73-de-los-restaurantes-inspeccionados

## Verificación

- **Hecho:** recorrido real en el demo local (tres momentos, teléfono y escritorio), capturas, CSV descargado y revisado, lectura de migraciones 001–059 y del código del panel.
- **No hecho:** vista previa alojada, teléfono físico, `/panel/*` con cuenta de empresa, Supabase real.
- **Para R1 (cuando se confirme):** criterios de B9 con `npm run check`, `npm run demo:local -- --scenarios` + `npm run test:shift:local`, Playwright a cuatro tamaños y CI de la PR.
