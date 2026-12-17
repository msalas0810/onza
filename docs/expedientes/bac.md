# Expediente BAC · el dinero de un pedido de ₡5.000

**Estado:** borrador revisable · 2026-12-17 · lo escribió una IA a partir de documentos públicos de BAC y del BCCR. **No es asesoría legal ni una comunicación con BAC.** Nada de esto está confirmado por el banco.
**Complementa** `docs/pagos-bac.md` (condición de entrada a producción) y no lo reemplaza. Donde difieren, vale lo que aparece aquí con su cita, porque este expediente leyó los contratos completos.
**Mensaje para BAC (uno solo, sin enviar):** [`bac-mensaje-unico.md`](bac-mensaje-unico.md).
**Expediente hermano:** [`legal-cr.md`](legal-cr.md).

## 0. Respuesta corta

| Pregunta | Respuesta, con el nivel de evidencia |
| --- | --- |
| ¿Quién se afilia? | Depende del camino. **Hoy, en el piloto, nadie con BAC por Onza**: el bar cobra en el local con su propia afiliación. Para cobrar en línea hay dos caminos documentados y ninguno encaja sin permiso escrito: (A) cada bar con afiliación de e-commerce, que el contrato público **prohíbe para Licores y Market Place** (cláusula 3.11), o (B) **Onza como Facilitador de Pago** y los bares como Sub Comercios, con un contrato público aparte y requisitos pesados (§3). *Hecho documentado.* |
| ¿Quién cobra? | En (A) el bar es el Afiliado y BAC le liquida a él. En (B) BAC liquida **a Onza** y Onza paga al bar. En el piloto, el bar. *Hecho documentado para (A) y (B).* |
| ¿Qué API hace falta? | **BAC no publica una API.** Entrega el manual, las llaves y el sandbox después de contratar. Lo que sí se documenta son los **tipos de transacción** (Auth, Capture, Sale, Void, Refund, Settlement) y el flujo de 3D Secure por redirección del navegador con un *hash* firmado con `Key` y `Key ID`. El gateway concreto (FAC, Cardinal Commerce, Lyra, PayCom…) lo asigna BAC. *Hecho documentado; el protocolo exacto no se conoce.* |
| ¿Autorización y captura separadas están documentadas para ese producto? | **Sí como concepto contractual, no como API confirmada.** El glosario del contrato V5 y el del Facilitador definen `Auth` («congela los fondos… reserva el dinero para los procesos posteriores») y `Capture` («confirmación de la venta»). La autorización vale **5 días naturales** en el V5 y **30** en «otras plataformas» V4. La captura manual existe, y se hace en la Terminal Virtual de Cardinal (cláusula 9.4) o en el gateway. **Falta confirmar** que el gateway asignado la ofrezca por API junto con 3DS y que el cierre automático se pueda apagar (§4). |
| ¿Se puede probar hoy el dinero real? | No. Falta contrato, manual, sandbox y autorización escrita de producción (V5 10.2). `PAYMENT_PROVIDER=mock` sigue siendo la regla. |

## 1. Lo que se leyó y cómo reproducirlo

Los PDF se descargaron el 2026-12-17 desde `baccredomatic.com` (el host se habilitó para esta sesión). **No se guardan en el repo** (son de BAC); la huella SHA-256 permite comprobar que se leyó la misma versión.

| Ref. | Documento | Huella (16 primeros) |
| --- | --- | --- |
| **B1** | F-CRI-0006171 *Términos y Condiciones de Procesamiento de Comercio Electrónico* V5, 20 págs. https://www.baccredomatic.com/sites/default/files/2024-07/cr_carga_de_terminos_condiciones_e-commerce.PDF | `035cd29c829e3986` |
| **B5** | F-CRI-0000881 *Contrato FAC* v6 (formulario con costos), 3 págs. https://www.baccredomatic.com/sites/default/files/2023-03/F-CRI-0000881-Contrato_De_Procesamiento_De_Comercio_Electronico_FAC-v6.pdf | `1bb71950e534ef5f` |
| **B6** | F-CRI-0000642 *Otras plataformas* v4, 15 págs. https://www.baccredomatic.com/sites/default/files/2023-03/f-cri-0000642-procesamiento_de_comercio_electronico_otras_plataformas-v4.pdf | `93e705c82b1bf413` |
| **B7** | F-CRI-0006280 *PayCom* v1, 3 págs. https://www.baccredomatic.com/sites/default/files/2023-03/f-cri-0006280-contrato_de_procesamiento_de_comercio_electronico_paycom-v1.pdf | `c94e44053938ce93` |
| **B8** | *Términos y Condiciones de Procesamiento con Facilitador de Pago* v1, 26 págs. https://baccredomatic.com/sites/default/files/2023-03/cr-terminos-y-condiciones-facilitador-de-pago_v1.pdf | `4d629110d9da9f00` |
| **B9** | *Cláusulas para transacciones especiales – productos online*, 3 págs. (límites de monto). https://www.baccredomatic.com/sites/default/files/2023-03/cr-clausulas_para_transacciones_especiales_-_productos_online.pdf | `9d6306e0d6432f0b` |
| **B10** | Página pública de e-commerce (costos publicados). https://www.baccredomatic.com/es-cr/comercios-afiliados/herramientas-aceptar-pagos/e-commerce | página, sin huella |
| **B11** | Página pública «Comercios afiliados» (tope legal citado, Compra Click). https://www.baccredomatic.com/es-cr/pymes/mi-negocio-en-linea/comercios-afiliados | página, sin huella |
| **B12** | BCCR, *Fijación ordinaria de comisiones máximas del sistema de tarjetas de pago 2026* (noviembre 2026; propuesta técnica). https://www.bccr.fi.cr/content/dam/bccr/bccr-espanol/sistema-de-pagos/tarjetas-de-pago/estudio-revision-ordinaria-2026-cp.pdf | `c3f4ddfe1e94b2c8` |

`B2`–`B4` son las fuentes de `docs/pagos-bac.md`. **No se pudo leer** la página de ayuda `ayuda.baccredomatic.com` (B2): respondió 403 a la descarga directa. No se insistió.

**Lo que NO se leyó:** el contrato de datáfono/presencial, el Anexo A completo del Facilitador con montos (el texto publicado no los trae), el manual técnico (no es público), la página de Compra Click ni el contrato de Mipos. Tampoco se habló con BAC.

## 2. Qué hace falta saber del contrato público (hechos, con cláusula)

Las citas van entre comillas tal como están en el PDF.

| Tema | Qué dice | Cláusula |
| --- | --- | --- |
| Actividades prohibidas | «Facilitadores de Pago», «Licores», «Market Place», entre otras. En el V4 de «otras plataformas»: «Licores» (sin Market Place ni Facilitadores en esa lista). | B1 3.11 · B6 3.11 |
| Definición de Marketplace | «Sitio web o App donde se llevan a cabo interacciones comerciales entre diferentes empresas. Donde una empresa sirve como facilitadora de la plataforma web o app, y diferentes comercios… venden». **Onza encaja en esa definición.** | B1 II.t |
| No prestar la afiliación | El Afiliado no puede facilitar «la afiliación ni… la plataforma de comercio electrónico… a terceras personas o comercios no afiliados». | B1 3.10 |
| Autorización | «genera un cargo sobre un medio de pago… ya sea de débito o de crédito. La autorización por sí misma no realiza el débito… congela los fondos». | B1 II.s.i |
| Captura | «confirmación de la venta (Venta en firme)… Solamente las transacciones autorizadas son las que se pueden capturar». | B1 II.s.ii |
| Anulación (Void) | Solo «cuando el cierre de esta no ha sido ejecutado». El banco emisor es quien libera los fondos. | B1 II.s.iv |
| Devolución (Refund) | «parcial o total… solo se puede realizar cuando el cierre de esta ha sido ejecutado». A la misma tarjeta y moneda. | B1 II.s.vi, 4.1, 5.2 |
| Cierre / liquidación | Lote que se liquida en la cuenta del afiliado; «automático o manual». BAC paga «en el plazo pactado» (en blanco en el formulario) menos la comisión. | B1 II.s.v, 2.6 · B5 |
| Vigencia de la autorización | **5 días naturales** (V5). **30 días naturales** (otras plataformas V4). Con captura manual, no pasar de 5 días «ya que después de ese tiempo el banco emisor podría rechazar los cargos, de manera tal que el comercio perdería el dinero». | B1 2.2, 2.3 · B6 2.3 |
| Cobrar solo lo entregado | No se puede cobrar «si el producto o servicio no ha sido apropiadamente enviado o prestado»; si se hace, queda expuesto a contracargos. | B1 2.1 |
| Cierre automático | «Si la plataforma integrada es la de 3D Secure, el Afiliado podrá tener su operativa de conversión a venta y cierres en el gateway de Cardinal Commerce de manera automática.» **No dice que se pueda desactivar.** | B1 2.2 |
| Comisión | Una «tasa de descuento» porcentual descontada de la facturación antes de pagar. **El porcentaje está en blanco** en los formularios (se negocia). La cláusula 2.6 remite a «la cláusula 9.1», que en el V5 trata de otro tema: referencia interna defectuosa. | B1 2.6 · B5 · B6 9.1 |
| No trasladar la comisión | No se puede cargar al tarjetahabiente «el porcentaje de comisión» ni «discriminar el uso de Las Tarjetas» con precios o descuentos. | B1 3.2 · B8 Anexo A |
| Fraude y 3D Secure | Toda transacción especial es contracargable por fraude y la asume el comercio, **salvo** que use 3D Secure y esté protegida por las reglas de Visa y Mastercard. 3DS no cubre tarjetas corporativas VISA emitidas en USA y Costa Rica, ni Diners, Discover, JCB. Sin 3DS, 100 % del riesgo es del comercio. | B1 II.l, II.r, 7.5 |
| Otros contracargos | 3DS «no exime… de su responsabilidad por otros motivos de contracargo». | B1 7.5 |
| Plazos de un reclamo | BAC puede negar el abono y avisa «dentro de cuarenta y ocho (48) horas»; si el afiliado no reclama en **72 horas**, queda aceptado. La documentación pedida se entrega en **3 días hábiles**. Se conserva la información **18 meses**. | B1 7.1, 7.3 |
| Recuperación | BAC puede deducir de pagos futuros lo que el emisor rechace, aunque haya dado código de autorización, y debitar otras cuentas del afiliado. | B1 7.2, 4.2, 5.6, 6 |
| Cobros varios | «manejo de reclamos… contracargo perdido… TEF…» con aviso de 5 días hábiles. | B1 10.5 |
| Límites | **US$ 2.000 por transacción y US$ 10.000 por mes** (o su equivalente en colones), ampliables con aprobación. Se pueden bajar si hay contracargos. | B1 8 · B9 · B7 |
| Sitio del comercio | Checkout con términos aceptados; **políticas de cancelación/devolución y de privacidad obligatorias, expresas «en el botón de pago»**; TLS 1.2 mínimo; logos de marcas y de 3DS. BAC «validará en línea» el sitio. | B1 9.1 |
| Sugerencias antifraude | «máximo de 3 transacciones por IP en 24 horas» y por tarjeta. **Es una sugerencia**, y en un bar con Wi-Fi compartido bloquearía clientes reales. | B1 9.1 |
| Integración | BAC entrega manual (con tarjetas de prueba). **Un mes** para integrar desde que llegan manuales y credenciales, o BAC puede cobrar la mensualidad. Producción solo «con autorización por escrito de BAC». | B1 3.13, 10.2 |
| PCI DSS | El afiliado de e-commerce solo debe certificarse si procesa **más de un millón de transacciones al año**. El Facilitador **siempre** debe tener PCI DSS vigente. | B1 3.9 · B8 Anexo A |
| Datos de tarjeta | Prohibido guardar número, vencimiento y CVV. | B1 3.9 |
| Cambios y tarifas | BAC puede enmendar el contrato con 30 días para rechazar; los costos pueden ajustarse y se aceptan tácitamente a los 2 meses. | B1 14, 19 |
| Desconexión | BAC puede desconectar la pasarela tras 6 meses sin transacciones; reactivar cuesta de nuevo la implementación. | B1 10.6 |

## 3. Quién se afilia: los caminos y por qué ninguno está listo

### Camino 0 · El bar cobra en el local (piloto, vigente)
- El cliente pide en Onza y paga en la barra con el datáfono o efectivo del bar. La barra marca «Cobrado» en Onza (`context.md` §1): es una marca de Onza, **no** confirma dinero.
- BAC no interviene con Onza. La afiliación del bar es la que ya tiene. Su contrato presencial **no se revisó**, y la cláusula 3.11 de este expediente es del contrato de e-commerce.
- Es lo que dice hoy `/policies`: «Onza no cobra ni pide tarjeta».

### Camino A · Cada bar con su afiliación de e-commerce
- Bar = Afiliado; Onza = integrador técnico. BAC liquida al bar.
- **Bloqueo contractual:** 3.11 prohíbe «Licores» y «Market Place»; 3.10 prohíbe prestar la afiliación a terceros. Un pedido de bar es, por lo general, licor. Solo funciona con una **excepción escrita** de BAC.
- Los formularios dejan un campo para «empresa contratada para realizar la integración» (B7): un integrador externo está previsto. Que pueda operar con las llaves del bar y con licor, no.

### Camino B · Onza como Facilitador de Pago (único camino documentado para una plataforma multi-bar)
El contrato B8 describe la figura: «el proveedor… con la potestad de adquirir (afiliar) Sub Comercios directamente y gestionar a través del adquirente» el cobro con tarjeta. Qué exigiría a Onza (Anexo A y cláusulas):

| Exigencia | Detalle (B8) |
| --- | --- |
| Certificación | **PCI DSS vigente** con evidencia a BAC. Inscripción **anual** como Facilitador de Pago ante las marcas, pagando sus fees. |
| Regulatorio | Mantenerse inscrito como **Sujeto Obligado, artículos 15 y 15 bis de la Ley 7786, ante la SUGEF**; KYC de cada Sub Comercio (Ley 7786 y normativa conexa) y copia a BAC; cumplir regulación de SUGEF, Hacienda y BCCR. |
| Cuentas | Cada Sub Comercio con **cuenta activa en BAC a su nombre**; Onza con una cuenta BAC solo para las liquidaciones diarias. |
| Dinero | BAC liquida a Onza; **Onza paga al bar** la venta menos «la comisión de procesamiento definida por el Adquirente según la industria», **retenciones de impuestos (venta y renta)** que Onza declara a Hacienda, y «cualquier otra retención de ley o de negocio». |
| Riesgo | Onza responde por **el cien por ciento de los contracargos** (Anexo A y cláusula 11) y debe supervisar el fraude de cada Sub Comercio. |
| Contrato con el bar | Contrato de afiliación con naturaleza del servicio, precios, comisiones, retenciones, soporte y responsabilidades. Sin recargo a pagos con tarjeta; sin monto mínimo; sin impedir reclamos. |
| Operación | Disponibilidad ≥ 99 %, 24/7. Sub Comercios solo en Costa Rica. BAC puede obligar a desafiliar un Sub Comercio y afiliarlo directo. |
| Alcohol | **El texto leído no menciona licores** (ni los permite ni los excluye). No se puede concluir nada. Va a la consulta. |

Esto no es un trámite de piloto. Es un negocio regulado (PCI, SUGEF, marcas) con pasivos por contracargos. **Decisión de fondo del fundador:** si Onza quiere ser Facilitador, o si prefiere que el dinero nunca pase por Onza.

### Camino C · Onza como comercio que vende los tragos
Descartado: la patente de licores es del bar (`legal-cr.md` §3), B1 3.3 exige que la venta sea entre el sitio descrito y el tarjetahabiente, y «Licores» sigue prohibido.

### Alternativas que este expediente no investigó
Otro adquirente con marketplace y alcohol; SINPE Móvil directo al bar; link de pago del propio bar (Compra Click, B11, cuyo manual no se leyó). Son decisión comercial y, si se retoman, una pregunta más para el mensaje.

## 4. Autorización y captura separadas: qué está y qué falta

**Documentado (B1, B8):** existen `Auth`, `Capture`, `Sale`, `Void`, `Refund`, `Settlement batch`; la autorización puede ser de débito o crédito; una autorización expira (5 o 30 días según producto); la Terminal Virtual de Cardinal sirve para «capturas, anulaciones y devoluciones» pero **no** para ventas ni autorizaciones (B1 9.4).

**No documentado públicamente (va a BAC):**
1. Que el gateway que nos asignen exponga `Auth` y `Capture` por API por separado **junto con 3DS** (3DS puede ejecutar «conversión a venta y cierres… de manera automática»; si no se apaga, la captura saldría antes del retiro).
2. Captura por un monto distinto del autorizado (no lo necesitamos hoy; el pedido es de monto fijo).
3. Consulta de estado por referencia de operación, idempotencia, comportamiento ante *timeout*, y callback firmado. `docs/pagos-bac.md` ya lo trata como «deseado, no afirmado».
4. Cuánto tiempo hay entre captura y cierre para poder anular (Void) y no tener que devolver (Refund).

**Compatibilidad con el modelo de Onza (no con BAC):** `src/features/payments/contracts/payment-provider.ts` ya modela `authorize`, `capture`, `voidAuthorization`, `refund` y `getStatus`. Una hora de bar cabe sobre cualquiera de los plazos de 5 o 30 días. **No se implementó nada.** `BacPaymentProvider` sigue fallando como «no configurado».

## 5. El dinero de un pedido de ₡5.000, paso a paso

### Supuestos (todos ilustrativos; ninguno confirmado por BAC)
- Precio de ₡5.000 **con IVA incluido** (13 %): IVA = ₡5.000 × 13/113 = **₡575,22**; base = ₡4.424,78. El servicio del 10 % que cobran los restaurantes no se modela: se debe confirmar si aplica a un retiro en barra (`legal-cr.md` §4).
- Tarjeta **local** (tope BCCR de adquirencia: **1,95 %**, B12 y B11). La propuesta técnica 2026 del BCCR mantiene 1,95 % local y 2,50 % transfronterizo; es una propuesta de noviembre de 2026 y debe confirmarse la fijación vigente.
- Tipo de cambio **supuesto de ₡500 por US$** solo para convertir tarifas en dólares. No es dato de BAC ni del BCCR.
- Tarifas por operación publicadas por BAC en dólares: **US$0,11** por `auth`, `capture`, `void`, `sale`, `settlement batch` o `refund` (B5, plantilla FAC) · en la página pública, **US$0,12** por transacción Visa/Mastercard y **US$0,07** por «anulaciones, devoluciones y cierres» (B10). **Las dos fuentes difieren**; se muestran las dos como rango.
- Comisión de Onza, valores de referencia de la migración 040 (`private.plans`, «el operador los ajusta»): Gratis 6 %, Estándar 3 %, Premium 1,5 %.

### Escenario 1 · Pedido entregado (camino B, Onza como Facilitador)

| # | Momento | Qué pasa con el dinero | Quién lo hace | Evidencia que deja |
| --- | --- | --- | --- | --- |
| 1 | Cliente confirma el pedido | Autorización (`Auth`) de ₡5.000 con 3DS. **No se debita**: el banco emisor «congela» el monto. El cliente ve una retención. | Cliente + banco emisor; Onza pide la autorización a BAC | `order_events`, `payment_operations` |
| 2 | La barra acepta (máx. 5 min) | Nada se mueve. Si no acepta: Escenario 2. | Barra | `order_events` |
| 3 | «Listo para retirar» | Nada se mueve. La autorización sigue viva (5 días V5). | Barra | `order_events` |
| 4 | La barra valida QR + código privado y entrega | **Captura** (`Capture`) de ₡5.000: se vuelve «venta en firme». Aquí debe pedirse la identificación de quien retira (`legal-cr.md` §3). | Onza ordena; barra entrega | consumo del token, `order_events` |
| 5 | Cierre del lote (`Settlement batch`) | BAC cierra y presenta a cobro. Puede ser automático (3DS/Cardinal) o manual. | BAC / gateway | reporte de cierre (SEC) |
| 6 | BAC liquida a Onza, en el plazo pactado (en blanco) | Entra a la cuenta de Onza **₡5.000 − comisión de BAC − tarifas por operación**. | BAC | estado de cuenta; conciliar |
| 7 | Onza paga al bar | Onza transfiere a la cuenta BAC del bar el neto menos retenciones y menos su propia comisión. | Onza | transferencia y comprobante |
| 8 | Facturación | El bar entrega al cliente su comprobante electrónico por la venta; Onza factura al bar su comisión (servicio gravado). | Bar / Onza | facturas electrónicas |

**Cifras ilustrativas (peor caso: comisión al tope de 1,95 %, dos operaciones `auth` + `capture` a US$0,11).**

| Concepto | Gratis (6 %) | Estándar (3 %) | Premium (1,5 %) |
| --- | ---: | ---: | ---: |
| Precio pagado por el cliente | ₡5.000,00 | ₡5.000,00 | ₡5.000,00 |
| Comisión de procesamiento BAC, máx. 1,95 % | −₡97,50 | −₡97,50 | −₡97,50 |
| Tarifas por operación, `auth`+`capture` (US$0,22 a ₡500) | −₡110,00 | −₡110,00 | −₡110,00 |
| Comisión de Onza | −₡300,00 | −₡150,00 | −₡75,00 |
| **Neto al bar, antes de retenciones de impuestos** | **₡4.492,50** | **₡4.642,50** | **₡4.717,50** |

Con la tarifa pública de US$0,12 y un solo cobro (₡60 en vez de ₡110) el neto sube ₡50. **Lo que enseña la tabla:** con un ticket de ₡5.000, las tarifas por operación en dólares (₡60–₡110) pesan tanto o más que la comisión porcentual (hasta ₡97,50). Un pedido pequeño que se anula y se devuelve puede costar varias operaciones. Eso hay que cotizarlo con BAC antes de fijar el precio de Onza.

No incluidas: IVA sobre las tarifas de BAC (los formularios las listan «+ iva»), retenciones de renta y de ventas que debe aplicar y declarar el Facilitador (B8), mensualidad (US$50), matrícula (US$175 + IVA en la plantilla FAC), costo de Kount (US$0,10 por transacción revisada) y tokenización (US$0,12), si se contratan.

### Escenario 1b · Camino A (el bar es el Afiliado)
Los pasos 1 a 5 son iguales. En el 6 BAC liquida **al bar** menos comisión y tarifas; en el 7 no hay pago de Onza; **Onza cobra su comisión al bar aparte** (factura mensual contra el libro de comisiones, `private.payment_commissions`). Onza nunca tiene el dinero del bar. Es más simple, pero **bloqueado por 3.11** hasta que BAC dé una excepción.

### Escenario 0 · Camino piloto (el bar cobra en el local)
Cliente paga ₡5.000 al bar por datáfono o efectivo → el bar paga a su adquirente la comisión del bar (≤ 1,95 % si es tarjeta local: ≤ ₡97,50) → Onza no recibe nada → al cierre del mes Onza factura al bar la comisión acordada (₡150 si es 3 %, más IVA si corresponde) sobre los pedidos marcados «Cobrado». **Riesgo propio de este camino:** la base de la comisión es una marca de la barra, no un dato bancario (`context.md` §1).

### Escenario 2 · Cancelación antes de capturar

| Caso | Qué pasa | Fuente |
| --- | --- | --- |
| El cliente cancela antes de que la barra acepte (solo se permite en cola) | **Anulación** (`Void`) de la autorización. El dinero nunca salió; el banco emisor libera la retención, **en un plazo que depende del emisor**. Costo: una operación (US$0,07–0,11). | B1 II.s.iv; `blueprint` §0.1 |
| La barra rechaza (con motivo) o no acepta en 5 min (`private.accept_window()`) | Igual: `Void`. | migración 013 |
| El cliente cancela con el pedido ya en preparación | No lo permite el producto (hay que pedir ayuda al local). Decisión comercial: ver `docs/legal/borradores/reembolsos-y-cancelaciones.md`. | `/policies` |
| Pedido «listo» que nadie retira (a los 20 min pasa a `uncollected`) | **Decisión abierta:** (i) `Void` y el bar asume el trago, o (ii) captura si los términos lo anuncian con claridad en el checkout. Hasta decidirlo, el borrador propone `Void`. | migración 013, borrador de reembolsos |
| La autorización caduca (5 o 30 días) sin captura ni anulación | Quedan sin respaldo; B1 2.4 da 120 días «en estudio» y el comercio asume los contracargos. **No debe pasar**: el barrido de expiraciones (PEN-005) tendría que cubrirlo. | B1 2.4 |

### Escenario 3 · Devolución después de capturar

| Caso | Qué pasa |
| --- | --- |
| Capturado y **antes del cierre** | Se puede hacer `Void` (más barato y limpio). La ventana depende de si el cierre es automático (§4). |
| **Después del cierre** | `Refund` parcial o total **a la misma tarjeta y moneda**. El monto sale de la liquidación siguiente del Afiliado (en el camino B, de Onza, que luego lo recupera del bar). Si no hay facturación suficiente, BAC debita otras cuentas. No se devuelve efectivo. |
| Quién decide el monto | El Afiliado y su personal autorizado (B1 5.3); un error de digitación lo corrige el Afiliado (5.4). Hoy el sistema solo hace **devolución total** (`context.md`, «una sola devolución por pago»). |
| Costo | Una operación de devolución (US$0,07–0,11). **Si BAC devuelve la comisión de procesamiento en un reembolso no está dicho.** Va a la consulta. |
| Puntos y XP | La devolución revierte los puntos (`docs/negocio/fidelizacion.md`). |

### Escenario 4 · Contracargo

| Situación | Quién paga | Qué hace Onza |
| --- | --- | --- |
| Fraude (el titular no reconoce la compra) **con 3DS** autenticado, Visa/Mastercard | Queda protegido por las reglas de las marcas: «no serán objeto de reclamo por motivo de fraude» (B1 7.5). Siguen los demás motivos. | Guardar prueba de la autenticación. |
| Fraude **sin 3DS** o con tarjeta no cubierta (corporativa VISA USA/CR, Diners, Discover, JCB) | **El comercio, 100 %** (B1 7.5). En el camino B, **Onza** (B8). | Decidir si se acepta tarjeta sin 3DS; recomendado: no. |
| «No recibí el producto» / «no reconozco el cargo» | El comercio (B1 II.e, 7.2). 3DS no lo cubre. | Entregar evidencia en **3 días hábiles**; reclamar en **72 h** si BAC niega un abono. |
| Cobro duplicado o monto incorrecto | El comercio. | Idempotencia y conciliación (invariantes de `AGENTS.md`). |

**Evidencia que Onza ya produce y debería conservar 18 meses (B1 7.3):** bitácora de transiciones (`order_events`), token de retiro de un solo uso con su validación, usuario de barra que entregó, hora, snapshot de precios por renglón, versión de términos aceptada con fecha y versión (`TERMS_VERSION`). **Falta:** registrar quién y cómo comprobó la mayoría de edad en la entrega (el checkout solo guarda una fecha declarada) y la autenticación 3DS cuando exista.

**Efecto en el bar:** el contrato de Onza con el bar (`acuerdo-bares.md`) tiene que decir que el bar responde por los contracargos que se originen en pedidos que la barra entregó, y que Onza puede descontarlos de lo que le debe. Sin esa cláusula, en el camino B Onza paga y no recupera.

## 6. Cobros que la plataforma no puede hacer (restricciones de producto)
Salen de B1 3.1, 3.2, 3.6, 3.7 y B8 Anexo A, y condicionan el diseño:
- **No** cargar a quien paga con tarjeta una comisión de servicio que no pague quien paga de otro modo.
- **No** fijar mínimo de compra para aceptar tarjeta ni dividir una venta en varias transacciones.
- **No** dar preferencia a otro medio de pago (ni mostrar «paga en efectivo y recibís más puntos»). Si los puntos o el cashback solo se dan por un medio de pago, hay que consultarlo antes.
- **No** impedir ni restringir el derecho del cliente a reclamar o disputar.

## 7. Qué se puede hacer sin BAC y qué no

| Puede avanzar ya | Espera a BAC |
| --- | --- |
| Piloto con cobro en el local; contrato con el bar; términos y privacidad (`docs/legal/borradores/`) | Cualquier código de `BacPaymentProvider` |
| Libro de conciliación y comisiones por local (ya existe, migración 040) | Elegir camino A o B |
| Registrar en `order_events` la verificación de edad en la entrega | Tarifa real, plazos de liquidación y límites |
| Medir en el piloto: pedidos por noche, ticket medio, cancelaciones, devoluciones (para dimensionar tarifas por operación y el límite de US$10.000/mes) | 3DS, captura y consulta de estado reales |
| Decidir la política de `uncollected` | Certificación y autorización escrita de producción |

**Tamaño del límite:** a US$10.000 por mes y al tipo de cambio supuesto de ₡500 son ₡5.000.000, es decir 1.000 pedidos de ₡5.000 por afiliado y por mes. Un solo bar activo puede alcanzarlo; en el camino B habría que saber si el límite es por Sub Comercio o por Facilitador (consulta).

## 8. Decisiones que no son de BAC

1. **¿Facilitador o dinero que nunca toca a Onza?** Cambia el riesgo (contracargos), la regulación (SUGEF, PCI) y el contrato con el bar. Recomendación: **piloto en camino 0**; decidir camino A o B cuando BAC conteste.
2. **Política de `uncollected`:** `Void` o captura anunciada.
3. **Aceptar tarjetas sin 3DS:** recomendado no.
4. **Modelo de tarifa de Onza** (porcentual, fijo o mixto) tras conocer las tarifas por operación.
5. **Corregir `/policies`:** dice que el pedido sin aceptación se anula «en 2 minutos» y el código usa 5 (`private.accept_window()`, migración 013).

## 9. Qué no se afirma
- Que BAC apruebe un caso de licores, marketplace o facilitador, ni que lo haya rechazado: solo que el contrato público lo prohíbe en la figura de e-commerce.
- Que exista API de captura separada, de consulta de estado o de webhooks.
- Ninguna tarifa final: las cifras de §5 son un ejercicio con supuestos rotulados.
- Que el dinero llegue instantáneamente al bar.
- Cumplimiento PCI, SUGEF ni certificación alguna de Onza.
