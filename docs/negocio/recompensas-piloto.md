# Piloto de recompensas: economía, prototipo y contrato con Backend

**Estado (2026-12-17): prototipo con datos ficticios, desactivado por defecto.** El contrato con Backend está **propuesto y sin confirmar**: lo que se entrega corre con un motor de referencia en memoria y con mocks. Nada de esto toca la base de datos, pagos ni cuentas reales.

## Cómo verlo

```bash
npm run demo:local -- --rewards   # enciende ONZA_REWARDS_PILOT=true solo en local
```

| Ruta | Qué muestra |
| --- | --- |
| `/recompensas` | Cliente: cómo gana (5 % + 50 % por volver en 14 días), cuánto tiene por bar, catálogo (comida, bebidas sin alcohol, experiencias, «para volver»), canje con confirmación, cupones, casos límite y movimientos. Un interruptor compara **puntos por local** y **puntos compartidos** con el mismo historial. |
| `/recompensas/dueno` | Dueño: visitas extra de equilibrio, quién financia un canje, comparación por local frente a compartido, costo neto por bar, supuestos editables y cómo medir el retorno. |

**Apagado por defecto:** sin `ONZA_REWARDS_PILOT=true` ambas rutas responden 404 desde el proxy (y las páginas se cierran con `notFound()` como segunda llave). `.env.example` lo trae en `false`, la guarda de despliegue de la demo (`scripts/lib/demo-deploy.mjs`) rechaza publicarlo encendido y `tests/rewards-pilot/flag.test.ts` comprueba los cuatro puntos. Comprobado a mano: sin la variable `/recompensas` y `/recompensas/dueno` dan 404; con ella, 200.

## Reglas del piloto

| Tema | Regla |
| --- | --- |
| Unidad | 1 punto = ₡1 nominal = 100 unidades menores (igual que el libro 028). |
| Acumulación | 5 % del efectivo pagado, redondeado hacia abajo. Solo cuentas con perfil; el invitado no gana. |
| Volver | Si la compra anterior válida fue entre 12 horas y 14 días antes, +50 % de puntos. Partir la cuenta el mismo día no cuenta. En «por local» solo cuenta la compra previa en el mismo bar; en «compartido», en cualquiera. |
| Vigencia | 90 días por abono. Se gastan primero los que vencen antes. |
| Recompensas | Comida, bebidas **sin alcohol** y experiencias (`alcohol: false` es un literal del tipo y lo comprueba `catalogProblems`). Algunas son «para volver»: cupón de 7 a 21 días utilizable desde 12 horas después del canje. |
| Cupón | Código opaco, sin datos personales ni de pago. Se usa una vez, solo en el bar donde se canjeó. Si vence sin usarse, los puntos **no** vuelven; si se anula antes de usarlo, vuelven una sola vez con al menos 7 días de vigencia. |
| Devolución parcial | Se revierte la fracción proporcional de los puntos de ese pedido (base y bono), redondeando hacia arriba a favor del local y solo sobre lo no gastado; lo ya gastado queda como `unrecoveredPoints`, visible para el dueño, y no se le cobra al cliente. |
| Comisión | Ninguna: Onza no cobra por acumular ni canjear (coincide con `fidelizacion.md`). |

## Economía (cifras de la corrida de referencia)

Escenario sembrado (`DEFAULT_SCENARIO`, semilla 20261217): 240 clientes ficticios, 3 bares ficticios, 180 días, 3 474 pedidos con ticket medio de ₡9 710. Ambos modos reciben **exactamente la misma secuencia** de visitas, devoluciones y decisiones de canje; solo cambia la regla. El comportamiento (cuánto viaja cada cliente, con qué ganas canjea) y los márgenes son **supuestos**, no mediciones.

| Medida | Por local | Compartido |
| --- | --- | --- |
| Puntos emitidos | 2 114 277 | 2 253 444 |
| Parte emitida que se canjeó | 67,0 % | 79,7 % |
| Fuga (vencido ÷ emitido neto) | 10,5 % | 3,6 % |
| Clientes que canjearon (de 240) | 199 | 213 |
| Cupones usados en una visita posterior | 92 | 117 |
| **Costo del programa por pedido** | **₡110 (1,13 % del ticket)** | **₡130 (1,34 %)** |
| **Visitas extra de equilibrio por miembro en 6 meses** | **1,16 (+8,0 %)** | **1,34 (+9,3 %)** |
| Costo total del período | ₡1 462 190 | ₡1 680 394 |

Por qué el costo por pedido es tan inferior al valor emitido (₡614 de puntos por pedido): una recompensa se paga a **costo de producto** (de 10 % a 35 % del valor nominal), no a precio de menú, y una parte de los puntos nunca se canjea.

### Fórmulas

```
costo por pedido        = puntos por pedido × parte que se canjea × costo real por punto canjeado
visitas de equilibrio   = (visitas base × costo por pedido + costo fijo por miembro)
                          ÷ (ticket × margen de contribución − costo por pedido)
```

El costo de las visitas **base** cuenta completo: son clientes que habrían venido igual y ahora se llevan una recompensa. «Parte que se canjea» incluye los puntos vigentes al cierre, devengados a la tasa de canje ya observada (por eso el costo es conservador). Las pruebas comprueban que el modelo cerrado reproduce el costo medido en el libro y que en el punto de equilibrio el resultado neto es cero.

Con los supuestos por defecto (margen de contribución 55 %, ₡60 000 por bar y mes de costo fijo, ₡25 000 al mes extra por conciliar entre bares) el equilibrio está dominado por el **costo fijo** (≈ 74 % del costo del programa), no por las recompensas. Solo con el costo variable bastarían 0,30 visitas extra (por local) y 0,36 (compartido) por miembro. El dueño edita margen, % de acumulación y costo fijo en `/recompensas/dueno`.

### Por local frente a compartido

- **Compartido** deja menos fuga y más gente canjeando (el saldo de un cliente que reparte sus visitas llega antes a una recompensa), a cambio de emitir más (el bono por volver cuenta entre bares), costar ≈ ₡20 más por pedido y exigir conciliación entre bares. Pide ≈ 0,18 visitas extra más por miembro para pagarse.
- **Por local** es simple y no requiere acuerdo entre negocios, pero quien reparte sus visitas casi nunca alcanza una recompensa.
- **Recomendación para el piloto:** arrancar **por local** y activar **compartido** solo entre bares con acuerdo escrito, porque implica una deuda entre negocios distintos (ver «Decisiones pendientes»). Es una recomendación sobre datos ficticios: la ventaja de compartir se decide midiendo con un grupo de control.

### Quién financia un canje

Cada lote de puntos conserva su emisor y su fondeador (`venue`, `sponsor`, `onza`).

- **Mismo bar:** el bar paga su propio costo de producto. Sin traspaso.
- **Compartido, otro bar:** el bar emisor le reconoce al que entrega **35 % del valor nominal** (traspaso fijo, para que ningún bar revele sus costos). Ejemplo: 1 500 puntos de limonada ganados en Bar Norte y canjeados en Terraza Sur: Norte paga ₡525; Sur entrega algo que le cuesta ₡300 y gana ₡225. El costo neto de toda la red sigue siendo ₡300.
- **Patrocinador u Onza:** pagan el costo completo de su parte; no hay traspaso entre bares. En el escenario, con un patrocinador ficticio que financia el bono de regreso, paga ₡28 de los ₡130 por pedido: cambia quién absorbe el costo, no cuánto cuesta.
- Los traspasos entre bares suman cero y los costos netos de los bares más lo que pagan patrocinador y Onza suman el costo real (invariantes probadas).

## Pruebas con datos ficticios

`tests/rewards-pilot/` (55 pruebas, todas en verde; el motor de referencia es `src/features/rewards-pilot/ledger.ts`):

| Caso pedido | Qué se prueba |
| --- | --- |
| **Eventos duplicados** | El mismo `eventId` dos veces abona una vez y devuelve el resultado original; el mismo pedido con otro `eventId` no abona dos veces; diez copias simultáneas dejan un solo lote; el reembolso repetido revierte una vez; en la simulación completa **cada evento se entrega dos veces** y el informe resultante es idéntico al de la entrega única. |
| **Devolución parcial** | Reversión proporcional y redondeada a favor del local; tres parciales suman exactamente el total y nunca más; el bono se revierte en proporción; si los puntos ya se gastaron queda `unrecoveredPoints` y el saldo no baja de cero; rechazo de reembolsar más de lo pagado y de un reembolso sin compra previa (`ORDER_NOT_FOUND`, reintentable). |
| **Dos canjes simultáneos** | Con saldo para uno, uno canjea y el otro recibe `INSUFFICIENT_POINTS`; la misma clave en paralelo da un solo cupón; la misma clave con otra recompensa es `IDEMPOTENCY_CONFLICT`; 20 intentos en paralelo canjean exactamente `floor(saldo ÷ costo)`. **Control negativo:** con el bloqueo desactivado el mismo escenario emite dos cupones con puntos para uno y la invariante de conservación lo detecta: la prueba sí ve la carrera. |
| Invariantes | La suma de asientos de cada cliente iguala la suma de sus saldos y ningún saldo es negativo; emitido + devuelto = canjeado + vencido + revertido + vigente; el modelo cerrado reproduce el costo medido; los traspasos suman cero. |

Límite de la prueba de concurrencia: el motor serializa por cliente con un candado en memoria (equivalente a `SELECT … FOR UPDATE` sobre la cuenta). Demuestra la regla y la forma de la prueba, **no** el comportamiento de PostgreSQL bajo conexiones reales (PGlite es de una sola conexión); Backend debe repetirla contra la base real, como las pruebas de retiros.

## Contrato con Backend (propuesto, pendiente de confirmar)

**Dependencia documentada:** no hay respuesta de Backend sobre este contrato; el repositorio solo tiene el libro de fidelización de **cashback por local** (028, canje en pedido en 042/051). Por eso el prototipo usa mocks: el motor de referencia **es** la especificación ejecutable. Tipos y esquemas Zod: `src/features/rewards-pilot/types.ts`.

**Entradas (eventos de Pedidos y Pagos, idempotentes por `eventId`):**

- `order.captured { eventId, orderId, customerId, venueId, paidMinor, occurredAt }`: ya existe en la práctica como el trigger sobre `private.payments` (028). Debe seguir siendo un abono por pedido.
- `order.refunded { eventId, orderId, refundedMinor, occurredAt }` con el monto **de ese reembolso**. **Hoy 028 solo revierte un reembolso total** (`refunded`); el parcial depende de que el proveedor de pagos lo soporte (PEN-042). Sin eso, la devolución parcial del piloto no puede activarse.

**Comandos (ruta con sesión; la base decide, el navegador no manda precio, local ni saldo):**

| RPC propuesta | Reglas |
| --- | --- |
| `rewards_catalog(venue)` | Recompensas activas del local y su costo en puntos. |
| `rewards_balance()` | Saldo por bar emisor, próximo vencimiento y movimientos. |
| `rewards_redeem(idempotency_key, venue, reward)` | Bloquea la cuenta (`FOR UPDATE`), repite devolviendo el mismo cupón, `IDEMPOTENCY_CONFLICT` si la clave cambió de payload, FIFO por vencimiento, escribe asientos `redeem` y el cupón en la misma transacción. Errores: `INSUFFICIENT_POINTS`, `REWARD_UNAVAILABLE`. |
| `rewards_voucher_use(voucher, venue)` | Solo la barra del bar del cupón; idempotente; `VOUCHER_WRONG_VENUE`, `VOUCHER_EXPIRED`, `VOUCHER_NOT_ACTIVE`. |
| `rewards_voucher_cancel(voucher)` | Solo si está activo; devuelve los puntos a los mismos emisores y fondeadores, una sola vez. |

**Datos nuevos (solo tablas y triggers aditivos, R4):** recompensas y cupones por local; el libro `private.loyalty_ledger` ya tiene `funder`, `campaign_id` y `redeem`/`earn` con `restore`; faltan el **emisor** por asiento para el modo compartido (hoy es `venue_id`), la tabla de **traspasos** entre bares y una **cohorte** con grupo de control para medir. El programa compartido entre locales está pendiente desde PEN-022.

**Sin cambiar:** `onza_command`, montos autorizados y capturados, pagos reales (`PAYMENT_PROVIDER=mock`, `REAL_PAYMENTS_ENABLED=false`).

## Decisiones pendientes (no resueltas en esta entrega)

1. **Modo compartido entre negocios distintos:** crea una deuda entre empresas; requiere acuerdo escrito y revisión legal/contable. No se reutiliza ninguna afiliación bancaria ni se mueve dinero entre bares: el traspaso es un registro contable que se liquida fuera de Onza.
2. Porcentaje de traspaso (35 % es un supuesto) y quién lo concilia.
3. Costos de producto reales por bar (hoy ficticios) y margen de contribución real.
4. Quién diseña el grupo de control y cuánto dura el piloto.
5. Registrar en la sección 0 del blueprint que la fidelización forma parte del producto (pendiente 8 de `fidelizacion.md`).

## No verificado

- No se probó contra PostgreSQL ni con conexiones concurrentes reales.
- No hay interfaz autenticada ni datos reales; los resultados económicos dependen de los supuestos del escenario (viajeros 45 %, probabilidad de canje 30–90 %, margen 55 %, costos fijos).
- No se probó en un iPhone físico (PEN-002) ni se midió accesibilidad con lector de pantalla; sí se revisaron foco, etiquetas y objetivos de 44 px por estructura, en 390 px y 1280 px de ancho en Chromium.
- El costo por pedido supone que el programa no cambia el ticket; el efecto sobre visitas solo se puede medir con el piloto.
