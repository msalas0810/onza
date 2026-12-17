# Kit de visita al primer bar

> Fecha: 2026-12-17. Complementa `docs/negocio/piloto-primer-bar.md` (la recomendación y las 18 preguntas completas). Esta hoja es para **llevar impresa o abierta en el teléfono** durante la visita. Sin datos personales del bar en el repo: las respuestas se anotan en una copia privada.

## 1. Objetivo de la visita (una frase)

Salir sabiendo **qué POS usa el bar, cómo factura y qué hace cuando se cae internet**, y si el dueño acepta una noche de prueba cerrada. Todo lo demás es secundario.

**No** se promete: cobro con tarjeta en Onza, integración con el POS, certificación de BAC ni fecha de lanzamiento público. Onza hoy usa pagos simulados.

## 2. Antes de ir (30 minutos)

- [ ] Elegir **un solo interlocutor**: quien decide (dueño o gerente) y, si se puede, quien cobra en barra.
- [ ] Pedir al bar con antelación: que la visita sea **antes de abrir o en una hora lenta**, y que esté a mano la tablet o PC de la barra.
- [ ] Cargar el demo en el teléfono y en una tablet propia: `https://onza-branch-preview.onza.workers.dev` (puede cortar ~3 % de solicitudes, PEN-061; recargar). Probar antes la barra y un pedido de punta a punta.
- [ ] Llevar el recorrido de 3 minutos: `docs/demo-tres-minutos.md`.
- [ ] Llevar cargador, un hotspot propio y un cronómetro.
- [ ] Imprimir esta hoja y la tabla de la sección 5.

## 3. Agenda sugerida (45 minutos)

| Min | Qué | Para qué |
| --- | --- | --- |
| 0–5 | Presentación corta y objetivo. Una noche de prueba, sin dinero real. | Alinear expectativas |
| 5–20 | **Ver la barra trabajar**, sin interrumpir. Que el bartender cobre una venta real o simulada mientras se observa. | Medir y ver el POS de verdad |
| 20–30 | Demo de Onza en **su** tablet o PC (sección 4). | Probar navegador, cámara, sonido y pantalla |
| 30–40 | Preguntas prioritarias (sección 6). | Decidir A o B |
| 40–45 | Acordar la noche de prueba y quién será el contacto. | Salir con un compromiso |

## 4. Prueba en su tablet o PC (5 minutos, con el bartender mirando)

Abrir `/staff/<local>` en **su** dispositivo y comprobar:

- [ ] Carga bien en su navegador (anotar marca y versión).
- [ ] La cámara abre y lee un QR; si no, que sirva teclear el código de retiro.
- [ ] Se oye el aviso de pedido nuevo (hace falta un primer toque en la pantalla para que el navegador permita sonido).
- [ ] Los botones se leen y se tocan con el tamaño de pantalla que tiene.
- [ ] Desconectar el Wi-Fi 30 segundos: ver el aviso «Sin conexión» y que se recupere al volver.
- [ ] Cuánto tarda en cargarse con su red: anotar segundos.

Si algo falla aquí, es un hallazgo y se anota. No se arregla en la visita.

## 5. Qué observar y medir (sin preguntar)

| Dato | Cómo medirlo | Por qué importa |
| --- | --- | --- |
| Tiempo de **registrar una venta de 3 tragos** en su POS | Cronómetro, 3 veces | Es el costo de la doble digitación; la meta de la prueba es ≤ 15 s |
| Tiempo de **cobrar** (efectivo / tarjeta / SINPE) | Cronómetro | Dónde está el cuello de botella |
| Pedidos por hora en el pico | Preguntar y mirar el POS | Dimensiona la cola |
| Cuántas personas hay detrás de la barra y quién cobra | Contar | Si cobra quien prepara, la fricción sube |
| Qué papel o pantalla de comandas usan | Mirar | Si ya hay un flujo de comanda que Onza reemplaza |
| Señal móvil en la barra | Probar el teléfono propio | Respaldo si cae el Wi-Fi |
| Dónde está el router y si hay cable | Mirar | Causa más probable de cortes |

## 6. Preguntas prioritarias (las 8 que deciden)

Las 18 completas están en `piloto-primer-bar.md` §11. Estas son las que cambian la decisión. Anotar la respuesta **textual**.

| # | Pregunta | Respuesta | Si la respuesta es… |
| --- | --- | --- | --- |
| 1 | ¿Qué POS usan (marca, nube o local) y quién se los vendió? |  | **Loyverse:** candidato a integración; confirmar factura electrónica. **Lightspeed K-Series:** requiere partner, quedarse en A. **Otro:** pedir su documentación de API antes de prometer nada. **Ninguno / papel:** ver pregunta 2 |
| 2 | ¿Cómo emiten el comprobante electrónico? ¿Tiquete o factura? ¿Quién lo envía a Hacienda? |  | Si lo hace otro sistema o el contador, el POS no es la fuente de verdad y hay que mapear dos sistemas |
| 3 | ¿Qué hace el POS cuando se cae internet? ¿Han emitido comprobantes provisionales? ¿Quién los regulariza? |  | Si no tienen plan, es riesgo del bar que Onza no puede resolver; anotarlo y avisar |
| 4 | ¿El POS tiene API o exportación diaria? ¿Quién es el administrador? ¿Pagan por ella? |  | Sin exportación, la conciliación será a mano y la prueba debe ser corta |
| 5 | ¿Los precios incluyen IVA y servicio del 10 %? ¿Cómo registran la propina? |  | Define cómo se cargan los precios en Onza para que el total coincida con el POS |
| 6 | ¿Llevan inventario en el POS? ¿Por unidad, receta o botella? |  | Si sí, Onza **no** descuenta stock (productos sin stock). Si no, se puede usar el stock de Onza |
| 7 | ¿Qué tablet o PC, navegador, red y respaldo de datos tienen? |  | Si la red se cae seguido, el piloto necesita respaldo de datos antes de empezar |
| 8 | ¿Aceptan una noche de prueba **cerrada**, con invitados y sin dinero real en Onza? ¿Cuándo? |  | Si no aceptan, no hay piloto: preguntar qué los frena |

## 7. Qué decir y qué no

**Sí decir**
- Onza recibe el pedido antes de que el cliente llegue a la barra; **el bar sigue cobrando y facturando con su POS** como hoy.
- Si Onza se cae, el bar sigue vendiendo con su POS.
- La prueba es cerrada y los pagos de Onza son simulados.

**No decir**
- Que Onza cobra con tarjeta, que está certificado por BAC o que ya factura electrónicamente.
- Que se integra con su POS (hasta ver cuál es y leer su API).
- Una fecha de lanzamiento ni un precio (el modelo de cobro no está definido, PEN-016).

## 8. Reglas de privacidad en la visita

- No fotografiar clientes ni pantallas con datos de terceros. Fotos del POS solo con permiso y sin datos de tarjeta.
- No pedir ni anotar contraseñas, tokens ni llaves criptográficas. Si el bar ofrece credenciales del POS, **rechazarlas**: pedir que el administrador del bar cree después un acceso acotado o una exportación.
- No escribir el nombre del bar, del dueño ni del proveedor en archivos del repo; usar «el bar».

## 9. Cómo cada respuesta cambia la decisión

```mermaid
flowchart TD
  A[¿Qué POS usa?] -->|Loyverse| B{¿Emite comprobante de Hacienda?}
  A -->|Lightspeed K-Series| C[A: junto al POS. Inyectar pedidos exige partner]
  A -->|Otro| D{¿Tiene API documentada y sin acuerdo?}
  A -->|Papel / sin POS| E[Pregunta 2: ¿cómo factura?]
  B -->|Sí| F[B posible: puente con receipts.update y POST /receipts]
  B -->|No / no sabe| C
  D -->|Sí| F
  D -->|No| C
  E -->|Usa Tico-Factura u otro| C
  E -->|No factura| G[Alerta fiscal: no es tarea de Onza; avisar al dueño]
  C --> H{¿Acepta noche de prueba cerrada?}
  F --> H
  H -->|Sí| I[Agendar y preparar pos_receipt_ref]
  H -->|No| J[Anotar objeción y cerrar]
```

## 10. Después de la visita (mismo día)

1. Pasar las notas a una copia privada y completar la tabla de la sección 6.
2. Agregar una entrada en `DIARIO.md` **sin nombres ni datos del bar**: qué POS (marca), qué se decidió, qué falta.
3. Decidir A o B con el árbol de la sección 9.
4. Si hay noche de prueba: fijar fecha, invitados (5–10) y el simulacro de 10 minutos sin Wi-Fi.
5. Si la visita descubre un POS que no se verificó: leer su documentación de API **antes** de seguir (`piloto-primer-bar.md` §3.3).
6. Enviar al dueño un resumen de una página con lo acordado. No enviar nada con precios ni fechas que Onza no pueda cumplir.

## 11. Lo que falta resolver antes de la noche de prueba

- Menú y precios reales cargados (PEN-016) y local de prueba listado solo durante la noche (PEN-065).
- Campo `pos_receipt_ref` y reporte de conciliación (propuestos, sin migración todavía).
- Confirmar con el contador del bar el tratamiento fiscal de la contingencia y de cualquier cobro en la prueba.
- Probar en un iPhone y un Android reales (PEN-002).
