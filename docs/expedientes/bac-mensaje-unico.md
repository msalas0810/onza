# Mensaje único para BAC · listo para enviar por una persona autorizada

> **Estado:** borrador. **No se ha enviado.** Lo envía el fundador (o quien él autorice) desde su canal con el ejecutivo de BAC; ninguna sesión de IA lo manda.
> Antes de enviar: completar los campos entre `[corchetes]`, no adjuntar contraseñas, claves ni datos de tarjetas, y dejar el sustento en `docs/expedientes/bac.md`.
> Reemplaza la lista de 10 preguntas de `docs/pagos-bac.md` («Preguntas exactas para BAC»), que queda como histórica.
> Cada pregunta es algo que **solo BAC puede contestar**: no pregunta lo que ya dicen los contratos públicos.

---

**Asunto:** Consulta comercial y técnica: plataforma de pedidos para bares con retención y cobro posterior (Costa Rica)

Estimado/a [nombre del ejecutivo]:

Soy [nombre y cargo] de [razón social de Onza], cédula jurídica [número]. Estamos construyendo Onza, una aplicación web para que la clientela de bares y discotecas de Costa Rica pida sus bebidas desde el teléfono y las retire en la barra con un código QR de un solo uso. Antes de cobrar en línea queremos saber qué producto de BAC corresponde, porque los contratos públicos que revisamos no cubren nuestro caso con claridad. Nada de lo que sigue está en producción; hoy el cobro lo hace cada bar en su local.

## Cómo funcionaría el pedido

1. La persona (mayor de edad) arma un pedido de un solo bar, de monto fijo (ejemplo: ₡5.000), y paga con tarjeta de crédito o débito.
2. Se **reserva** el monto total. El bar tiene unos minutos para aceptar; si no acepta o rechaza, la reserva se libera.
3. El bar prepara el pedido. **No se captura** al marcarlo listo.
4. La persona llega a la barra y el bar valida el QR y el código privado, revisa la identificación y entrega. **Solo en ese momento** se captura el monto.
5. Si el pedido no se retira, se cancela o hay error, se anula la reserva o se devuelve a la misma tarjeta.
6. El dinero de la venta debe ir al bar. Onza cobra al bar una comisión por el servicio (no a quien paga con tarjeta).

Onza **no guardaría** número de tarjeta, vencimiento ni CVV; querríamos un formulario alojado o tokenización de BAC y autenticación 3D Secure.

## Preguntas

**A. Qué contrato aplica**

1. Los términos F-CRI-0006171 V5 (cláusula 3.11) y F-CRI-0000642 V4 (3.11) excluyen «Licores»; el V5 también excluye «Market Place» y «Facilitadores de Pago» (3.10 y 3.11). Los pedidos de Onza son, en su mayoría, bebidas alcohólicas de bares con patente municipal. **¿Qué producto o contrato admite este caso?** Entendemos que las opciones son: (a) que cada bar se afilie al e-commerce con una excepción escrita a la cláusula 3.11; (b) que Onza sea Facilitador de Pago con los bares como Sub Comercios; o (c) otra que ustedes recomienden. Por favor indíquennos cuál es viable y cuál no.
2. En el contrato «Procesamiento con Facilitador de Pago», el texto que leímos no menciona los licores. **¿Se aceptan Sub Comercios que venden bebidas alcohólicas?** ¿Con qué categoría o código de actividad, y con qué condiciones adicionales?
3. Si fuera la opción (a): ¿puede una empresa tercera (Onza) integrar y operar el pago con las llaves del bar, dado el 3.10, sabiendo que los formularios prevén una «empresa contratada para realizar la integración»? ¿Qué firma el bar y qué firma Onza?
4. Si fuera la opción (b): ¿cuáles son **todos** los requisitos y costos previos (PCI DSS: nivel y evidencia, inscripción anual ante las marcas y su costo, inscripción como sujeto obligado ante la SUGEF, depósitos en garantía, capital, KYC de cada bar, cuentas BAC por Sub Comercio)? ¿Cuánto tarda el proceso y existe una modalidad para empezar con **un solo bar** mientras se completa?
5. El Anexo A del contrato de Facilitador dice que BAC pagará al Proveedor «los montos que se estipulan en el Anexo A», pero el texto público no trae montos. **¿Cuánto paga o cobra BAC al Facilitador?** ¿Existe un tope a lo que Onza puede cobrar al bar frente a la comisión máxima de adquirencia del BCCR (Ley 9831; 1,95 % local)? ¿Cómo debe separarse la comisión de Onza para no confundirse con la del adquirente?

**B. Qué se integra**

6. ¿Qué **gateway y versión** nos asignarían (FAC, Cardinal Commerce, Lyra, PayCom u otro)? Necesitamos el manual técnico, credenciales y endpoints de sandbox, tarjetas de prueba y los casos de prueba de certificación. ¿La integración es por API, por redirección del navegador o por formulario alojado?
7. **Autorización y captura separadas.** El glosario de los términos define `Auth` y `Capture`. Para el gateway que nos asignen: ¿se pueden ejecutar por API de servidor, la captura **horas después** de la autorización, **con 3D Secure** y con tarjetas de **débito**? ¿La vigencia de la autorización es de 5 días (V5, 2.3) o de 30 (V4, 2.3)? ¿Qué pasa si la captura llega fuera de plazo?
8. El V5 (2.2) dice que con 3D Secure el afiliado «podrá tener» la conversión a venta y los cierres «de manera automática» en el gateway. **¿Puede desactivarse la captura y el cierre automáticos** para que solo capturemos al validar el retiro? ¿A qué hora se hace el cierre, y hasta cuándo se puede anular (`Void`) una captura antes de que haya que devolver (`Refund`)?
9. Si una captura o autorización termina en *timeout*: ¿existe **consulta de estado** por referencia u orden, o una clave de idempotencia? ¿Cómo evitamos cobrar dos veces? ¿Hay notificación de resultado por callback y cómo se firma o verifica (`Key`, `Key ID`, hash)?
10. ¿Podemos usar formulario alojado o tokenización para que Onza quede fuera del manejo de datos de tarjeta? ¿Qué cuestionario o evaluación PCI corresponde en ese diseño (el V5 3.9 exime de certificar por debajo de un millón de transacciones al año; el Facilitador sí exige PCI DSS)? ¿Qué datos de la tarjeta (marca, últimos cuatro dígitos, BIN) recibimos de vuelta y podemos guardar?
11. ¿Se pueden ofrecer Apple Pay y Google Pay con este gateway? ¿Qué verificación de dominio requieren?

**C. Dinero**

12. **Tarifa para este caso**: porcentaje de comisión para bares y restaurantes con licor, tarifa por operación en dólares (US$0,11 por `auth`, `capture`, `void`, `refund` en el formulario FAC v6; US$0,12 por transacción y US$0,07 por anulación, devolución o cierre en la página pública de e-commerce: ¿cuál rige?), mensualidad, matrícula, IVA y cualquier cargo por rechazo, token o consulta. Para un pedido de ₡5.000 estas tarifas fijas pesan; necesitamos el cálculo completo con ejemplo.
13. **Liquidación**: plazo en días hábiles después del cierre; frecuencia; si es obligatorio que cada bar tenga cuenta BAC; si BAC liquida a Onza o al bar; qué reportes y archivos de conciliación entrega la Sucursal Electrónica (¿API o CSV?).
14. **Retenciones**: si Onza fuera Facilitador, ¿qué retenciones de impuesto de ventas y de renta debe aplicar a cada bar y cómo las declara? ¿Alguna otra «retención de ley o de negocio»?
15. **Anulación y devolución**: cuando se anula o se devuelve, ¿**se reintegra la comisión de procesamiento** y la tarifa por operación? ¿En cuánto tiempo ve la persona el dinero? ¿Hay devoluciones parciales y de cuántas por transacción? ¿Hasta qué plazo desde el cierre?
16. **Contracargos**: causales y plazos reales de respuesta (el V5 menciona 48 h de aviso, 72 h para reclamar y 3 días hábiles para la documentación; ¿rigen también los plazos de las marcas?), canal para responder, evidencia aceptada para «pedido retirado en persona con QR e identificación», costo de un «contracargo perdido» (V5 10.5), umbral de ratio que dispara medidas y qué pasa con tarjetas fuera del alcance del 3DS (corporativas VISA de Costa Rica y EE. UU., Diners, Discover, JCB).
17. **Reservas y garantías**: ¿se pedirá depósito en garantía o retención de liquidaciones (la página pública de e-commerce lo menciona «según análisis de riesgo»)? ¿De cuánto?
18. **Límites**: los términos fijan US$2.000 por transacción y US$10.000 al mes por afiliado. ¿El límite es por bar, por Facilitador o por afiliado de e-commerce? ¿Cómo se amplía y con qué anticipación?
19. Las cláusulas 3.1 y 3.2 prohíben discriminar o recargar el pago con tarjeta. ¿Podemos dar **puntos o cashback** del programa de Onza por compras pagadas con tarjeta sin violarlas? ¿Y si el cashback no se da por el pago en efectivo?

**D. Operación y salida a producción**

20. Pasos y plazos para la **autorización escrita de producción** (V5 10.2), costos de certificación, y qué ocurre si superamos el mes de integración (V5 3.13).
21. **Soporte**: canal y horario para un incidente un sábado a la 1 a. m., tiempo de respuesta, y quién es el contacto técnico asignado.
22. ¿Hay un **piloto** o ambiente controlado con un solo bar y montos bajos antes de la salida general?

Quedamos atentos a una reunión técnica y comercial. Con gusto compartimos la descripción completa del flujo y los diagramas.

Atentamente,
[nombre] · [cargo] · [teléfono] · [correo]

---

### Notas internas (no van en el mensaje)
- Las 22 preguntas cubren los puntos abiertos de `bac.md` §3, §4, §5 y §7. Si BAC contesta en tandas, el orden de prioridad es 1, 2, 7, 8, 12, 16.
- No mencionar cifras de ventas ni nombres de bares reales antes de tener un acuerdo de confidencialidad.
- Registrar en `DIARIO.md` la fecha de envío, a quién se envió y cada respuesta, con el documento o correo que la respalda. Una respuesta verbal no basta para escribir código.
- Si BAC dice que el caso es inviable con licor: abrir la alternativa de otro adquirente o del cobro directo al bar, y actualizar `docs/pagos-bac.md`.
