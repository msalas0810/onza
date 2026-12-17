# Expediente legal · Onza en Costa Rica

**Estado:** borrador revisable · 2026-12-17 · escrito por una IA. **No es asesoría legal.** Es el mapa de trabajo que debe llevarse a un abogado costarricense, con lo que ya se sabe, lo que no y lo que hay que decidir.
**Borradores de texto** (términos, privacidad, acuerdo con bares, reembolsos y puntos): [`../legal/borradores/`](../legal/borradores/README.md).
**Expediente hermano (dinero y BAC):** [`bac.md`](bac.md).

## 0. Cómo leer los niveles de evidencia

| Marca | Significa |
| --- | --- |
| **[V]** | Leído en el texto original en esta sesión (contratos de BAC y estudio del BCCR). |
| **[S]** | Reportado por un resultado de búsqueda web (resumen de la ley o de un despacho). **El texto oficial no se leyó**: los sitios legales (SCIJ, PGR, Asamblea) no estaban habilitados en la red de la sesión. Hay que cotejar número de artículo y vigencia. |
| **[A]** | Conocimiento general de quien redactó, sin fuente consultada. Tratarlo como pregunta, no como dato. |
| **[P]** | Decisión de producto o del fundador, no una norma. |

Ninguna marca equivale a validación jurídica. Si un dato [S] o [A] pesa en una decisión, se cita al abogado.

## 1. Resumen

1. **El piloto puede salir con un riesgo legal acotado si Onza no toca dinero y no vende alcohol**: el bar vende y cobra, Onza presta el software. Esa frontera es la que más protege, y los textos tienen que sostenerla (quién vende, quién cobra, quién verifica la edad).
2. **Cuatro cosas bloquean el piloto**, aunque no haya cobro real: (a) términos y privacidad revisados por un abogado, con el consentimiento de datos como cláusula aparte; (b) contrato firmado con el bar (patente vigente, verificación de edad en la entrega, comisión); (c) decidir la retención de datos al borrar una cuenta; (d) apagar o no publicar lo que no tiene respaldo legal (regalos de tragos, compra de monedas, tienda, campañas de alcohol).
3. **El mayor riesgo regulatorio no está en el pago, está en el alcohol:** la edad, la publicidad de bebidas alcohólicas y el juego de puntos, ranking e historias alrededor del consumo. Va primero al abogado.
4. **Si algún día el dinero pasa por Onza** (Facilitador de Pago), entran SUGEF, PCI DSS, retenciones de impuestos y contracargos al 100 %. Es una decisión de negocio, no un trámite (`bac.md` §3).
5. **Plazo ya conocido:** la Ley 10946 de Gobernanza de los Servicios Digitales y el Comercio Electrónico, publicada el 24 de junio de 2026, **entra en vigor el 24 de junio de 2027 [S]**. Los textos se escriben ya pensando en ella.

## 2. Obligaciones por actor

La columna «Hoy en Onza» dice qué existe en el repo; no certifica que funcione en producción.

### 2.1 Onza (la empresa que opera la plataforma)

| Obligación | Base | Hoy en Onza |
| --- | --- | --- |
| Tratar datos personales con consentimiento informado y expreso, que conste por escrito (también por medio electrónico); si el consentimiento va dentro de un contrato, **cláusula específica e independiente** | Ley 8968 y Reglamento (Decreto 37554-JP) **[S]** | Aceptación de términos y privacidad con fecha y versión (`TERMS_VERSION`, `PRIVACY_VERSION`). **Falta** que el consentimiento de datos sea una cláusula separada y que se pueda mostrar la prueba por usuario. |
| Informar finalidad, destinatarios y cómo ejercer acceso, rectificación y supresión | Ley 8968 **[S]** (el número de artículo no se pudo confirmar) | `/policies` es breve y remite a «el equipo del local» para borrar datos. |
| Inscribir bases de datos en la PRODHAB | Ley 8968: **la fuente consultada indica que las bases internas no requieren inscripción ante la PRODHAB [S]**. Que el registro aplique a bases destinadas a distribución o comercialización es recuerdo de quien redactó **[A]**. | No hay análisis. El panel de empresa ve «clientes seudonimizados» y hay campañas: **preguntar** si eso cambia la respuesta. |
| Transferencia de datos al exterior | Ley 8968 **[S]** | Supabase, Cloudflare y Google reciben datos. **La región del proyecto Supabase no consta en el repo.** Verificar y documentar. |
| Mantener información al consumidor, términos, política de privacidad y de devoluciones antes de contratar | Ley 7472 art. 34 y capítulo de comercio electrónico (Decreto 40703-MEIC) **[S]**; Ley 10946 desde 2027 **[S]** | Páginas breves. Faltan retracto, garantía, contacto y quién es el vendedor. |
| Contratos de adhesión: sin cláusulas abusivas; la Comisión Nacional del Consumidor puede anularlas (salvo materia financiera) | Ley 7472 art. 42 y Ley 10360 **[S]** | Términos por redactar (`terminos.md`). |
| Tributar su propia renta y su IVA por la comisión que cobra al bar; emitir factura electrónica | Normativa tributaria; IVA general 13 % **[S]**; facturación electrónica obligatoria para contribuyentes del IVA **[S]** | `private.invoices` son «estados internos», **no** facturas de Hacienda (migración 040). Falta resolver si Onza es contribuyente, a quién y cómo factura. Los hosts de Hacienda sí están habilitados para desarrollar. |
| Registrar la aceptación de cada versión nueva y bloquear la compra sin ella | Diseño del producto (R5) **[P]** | Especificado en el blueprint; verificar que corra. |
| Borrado de cuenta funcional | Ley 8968 (supresión) **[S]** y R3 **[P]** | El blueprint lo marca como pendiente; el texto de `/policies` dice que se pide a un local o a Onza. **Validar el estado real antes del piloto.** |
| Conservar evidencia por contracargos | BAC V5 7.3: 18 meses **[V]** (solo aplica con cobro en línea) | `order_events` y snapshots existen. |

### 2.2 El bar (el comercio)

| Obligación | Base | En el acuerdo y en el producto |
| --- | --- | --- |
| **Patente municipal de licores vigente** y operar solo en lo que ella cubre | Ley 9047, art. 3 **[S]** | Pedir copia al firmar; el Mega Admin tiene un «qué falta para operar» (D-2026-12-11-05): **agregar «patente de licores cargada y vigente»** [P]. |
| **No vender a menores de 18 años**; revisar la identificación | Ley 9047 y, según una fuente, la Ley 7633 art. 5 reformada por la Ley 8183 con multas de uno a cinco salarios base **[S]**: **el abogado debe confirmar la norma vigente** | El acuerdo pone la verificación **en la barra, al entregar**, y Onza guarda el registro (§3). |
| Facturar la venta al cliente (IVA 13 %, servicio 10 % si corresponde) y emitir comprobante electrónico | Normativa tributaria **[S]**; en restaurantes se cobran IVA y servicio **[S]**; no está claro cómo aplica a un retiro en barra **[A]** | Onza no factura el trago. |
| Responder por la calidad, el precio y la entrega de lo que vende | Ley 7472 **[S]**; BAC V5 12.2 («BAC no es responsable por la calidad de los productos») **[V]** | `terminos.md` aclara que el vendedor es el bar. |
| Cobrar a quien pague con tarjeta igual que a quien no (sin recargo) | BAC V5 3.2 **[V]** | Solo con cobro en línea. |
| Atender reclamos y devoluciones de sus ventas | Ley 7472 **[S]** | `reembolsos-y-cancelaciones.md`. |
| Proteger los datos que ve (nombre público del cliente, pedido, punto de entrega) y no usarlos para otro fin | Ley 8968 **[S]** | `acuerdo-bares.md`: el bar es responsable de su personal. |
| Pagar a Onza su comisión | Acuerdo [P] | `acuerdo-bares.md` y migración 040. |

### 2.3 Empleado y administrador del bar

| Obligación | Hoy en Onza |
| --- | --- |
| Cuenta individual; no compartirla; no comprar con ella (la cuenta laboral nunca compra) | Implementado en R1 y la auditoría. |
| No tomar datos del cliente fuera de Onza ni usarlos para marketing propio | El personal **no** recibe correo, teléfono ni fecha de nacimiento (blueprint §0.1). |
| Verificar la identificación al entregar y marcar que lo hizo | **No existe el campo.** Es el cambio de producto más importante para el alcohol. |
| Confidencialidad | Cláusula en el acuerdo del bar; ver §5 y `privacidad.md`. |

### 2.4 Cliente

| Obligación | Hoy en Onza |
| --- | --- |
| Tener **18 años o más** | Fecha de nacimiento declarada y casilla de mayoría de edad en el checkout. **Una fecha declarada no es verificación** (blueprint §0.1). Los **invitados** no dan fecha de nacimiento: solo la casilla. **Preguntar** al abogado si basta. |
| Datos veraces y cuenta personal | Onboarding. |
| No compartir el QR de retiro | Texto en `/policies`. |
| Uso responsable de la comunidad (historias, amistades, ubicación) | Módulo social, apagado por defecto (`ONZA_SOCIAL`). |

### 2.5 Operador de la plataforma (Mega Admin, personal de Onza)

Acceso restringido a un correo con Google y TOTP, bitácora de cambios (migraciones 048, 052, 053). Falta: política interna de acceso a datos de clientes y de reporte de incidentes. Si hay una **brecha de seguridad**, el abogado debe indicar si existe plazo de notificación a la PRODHAB y a los afectados **[A]**.

### 2.6 Proveedores y encargados

| Proveedor | Datos que recibe | Qué falta |
| --- | --- | --- |
| Supabase (base, autenticación, almacenamiento) | Todo el dato personal | Contrato de tratamiento; ubicación del proyecto de producción (hoy `onza-dev`); copias de seguridad (PEN-034). |
| Cloudflare (Workers) | Tráfico y cabeceras | Contrato; no se guarda dato personal propio. |
| Google (inicio de sesión) | Correo, nombre y foto del usuario | `/policies` ya declara el uso limitado y la política de datos de las API de Google. |
| BAC o el adquirente que se elija | Datos del pago (no tarjeta) | Solo si hay cobro en línea. |

### 2.7 Autoridades y por qué importan

| Autoridad | Qué toca |
| --- | --- |
| Municipalidad | Patente de licores del bar (Ley 9047 **[S]**). |
| Ministerio de Salud | Regula y controla la publicidad de bebidas alcohólicas (Ley 9047 art. 12 **[S]**). |
| MEIC / Comisión Nacional del Consumidor | Consumidor, cláusulas abusivas, comercio electrónico. |
| PRODHAB | Datos personales. |
| Ministerio de Hacienda | IVA, renta, factura electrónica; retenciones si Onza es Facilitador (B8 **[V]**). |
| SUGEF y BCCR | Facilitador de pago, Ley 7786 arts. 15 y 15 bis, Acuerdos SUGEF 11-18 y 13-19 **[S]**; tope de comisiones de adquirencia, Ley 9831 **[V]**. |

## 3. Alcohol y edad (prioridad del abogado)

Hechos del producto:
- Onza **no vende alcohol**: el bar, con su patente, vende y entrega. Onza toma el pedido y lo ordena.
- La edad se declara; **nadie la verifica** hasta que la barra pide la identificación al entregar. Ese control sucede **fuera de Onza** y hoy no queda registrado.
- El producto social incluye puntos, ranking, historias con foto y etiquetas de bar y bebida, y «Mis drinks». El juego tiene un «anti-exceso» (`docs/negocio/juego-y-economia.md`).

Lo que se debe pedir al abogado:
1. ¿Qué responsabilidad tiene Onza, como intermediario, si un bar entrega a un menor un pedido hecho por Onza? ¿Alcanza la declaración de edad más la verificación obligatoria en la entrega? ¿Es necesario verificar la edad con documento al crear la cuenta?
2. **Publicidad**: ¿recomendar, premiar o rankear el consumo de bebidas alcohólicas dentro de la app es «publicidad» sujeta al reglamento del Ministerio de Salud **[S]**? ¿Qué restricciones tienen las promociones del bar, las campañas, las historias etiquetadas y los puntos por pedido?
3. Si algún día hay entrega a mesa o a un tercero («enviar un trago»): quién verifica al destinatario. **Hoy está apagado**; mantener apagado hasta responderlo.
4. Menores de edad en la app: si hay una cuenta con una edad falsa, qué debe hacer Onza al enterarse.

Medida recomendada [P], independiente de lo que diga el abogado: **hacer obligatoria, en la pantalla de entrega de la barra, la confirmación «verifiqué la identificación» antes de «Confirmar entrega»**, guardar en `order_events` quién, cuándo y el resultado, y rechazar la entrega sin esa marca en pedidos con bebidas alcohólicas. Es cambio de la etapa de pedidos (`onza_command`), por lo que requiere autorización según `AGENTS.md`. **No se implementó.**

## 4. Impuestos y facturación

| Tema | Lo que se sabe | Duda |
| --- | --- | --- |
| IVA | General 13 % **[S]**. Los resultados de búsqueda no cubren el caso de una plataforma que intermedia pedidos en bares. | ¿La comisión de Onza al bar está gravada con IVA? [A] sí, como servicio; confirmar con contador. |
| Servicio 10 % | En restaurantes, además del IVA **[S]** | ¿Aplica en un retiro en barra? ¿Se muestra en el precio del menú? |
| Precio al consumidor | Debe verse completo antes de pagar [A] (Ley 7472) | Confirmar que el precio del menú incluye IVA y, si aplica, servicio. El checkout lo muestra como total; verificar el desglose. |
| Factura electrónica | Obligatoria para contribuyentes del IVA **[S]** | Bar → cliente: es del bar. Onza → bar: de Onza. |
| Comisiones de Onza | Registradas en `private.payment_commissions` «al capturar» (migración 040) | Hoy, con cobro en el local, el «capturado» es la marca de la barra. |
| Si Onza fuera Facilitador | BAC exige que Onza retenga IVA y renta y los declare **[V, B8]** | Todo el capítulo tributario cambia. |
| Puntos y descuentos | ¿Un punto canjeado reduce la base imponible del bar? [A] | Contador y abogado: `puntos.md` §6. |
| Venta de monedas virtuales (futuro) | Servicios digitales con IVA: la presencia de IVA a servicios digitales en prensa **[S]** sugiere que aplica | Hoy está simulada y fuera del piloto. |

## 5. Datos personales: inventario

| Dato | Dónde se genera | Quién lo ve | Riesgo |
| --- | --- | --- | --- |
| Correo, nombre, @usuario | Cuenta | Onza; el bar ve nombre público o @usuario [P] | Bajo |
| Teléfono (no verificado) | Onboarding | Onza | Medio |
| Fecha de nacimiento | Onboarding | Onza; **no** el bar | Medio |
| Pedidos, montos, puntos, hora y punto de entrega | Pedido | Onza; el bar ve los suyos | Medio |
| «Estoy acá» (ubicación en el local), amistades, mapa | Módulo social | Amistades según la privacidad que se elija; total si hay 5 o más | **Alto**: revela dónde está alguien y que bebe |
| Historias (foto o video, 24 h), etiquetas | Módulo social | Según privacidad; moderación de Onza | **Alto**: imagen de personas, posibles menores |
| Foto de perfil de Google | Inicio de sesión | Onza | Bajo |
| Cuenta laboral (correo, rol, local) | Invitación | Onza; el administrador del local | Medio |
| Bitácora de acciones | Servidor | Onza | Bajo; no debe guardar tarjeta (`audit-log.ts`) |
| Tarjeta | **No se guarda** | n/a | Se mantiene así |

Decisiones que hay que tomar y escribir [P]:
- **Plazo de retención** de pedidos, bitácoras y datos tras borrar la cuenta. El blueprint (R3) lo deja pendiente: «es una decisión legal». Propuesta para discutir: pedidos anonimizados por trazabilidad; registros de cobro, mínimo 18 meses si hay tarjeta (BAC 7.3 **[V]**); contables, lo que diga el contador.
- ¿Quién es **responsable** y quién **encargado** frente al bar? Propuesta del borrador: Onza es responsable de los datos de la cuenta del cliente; el bar recibe lo necesario para cumplir el pedido y lo trata como responsable propio de esa parte.
- Qué se considera **dato sensible** (la ley costarricense lista categorías como salud, origen racial o vida sexual **[A]**): ¿el consumo de alcohol, combinado con ubicación, queda cerca? Preguntar.
- Fotos y videos: derecho de imagen, menores, consentimiento de las personas que aparecen, y quién responde por el contenido.

## 6. Contratación electrónica y consumidor

- **Retracto:** la Ley 7472 prevé 8 días para rescindir una compra electrónica «siempre que la naturaleza del bien lo permita» **[S]**. Un trago preparado a pedido no parece admitirlo, pero **hay que informarlo** (art. 34 **[S]**) y decir cuándo se puede cancelar. `reembolsos-y-cancelaciones.md` lo hace.
- **Aceptación de términos:** `checkbox` con fecha y versión, y registro del texto aceptado. La validez de la aceptación electrónica descansa en la normativa de documentos y firmas digitales **[A]** (Ley 8454); confirmar.
- **Ley 10946 (24-jun-2026 / vigente 24-jun-2027) [S]:** obliga a dar información previa sobre condiciones, garantías, retracto y devoluciones en operaciones electrónicas y regula a los intermediarios en línea. Una fuente observa que no prevé representante local para plataformas extranjeras. Comparar el articulado con los borradores **antes de junio de 2027**.
- **Contrato de adhesión:** los términos de Onza lo son. Evitar cláusulas de exoneración total, renuncias generales o jurisdicciones lejanas, que son el patrón de las cláusulas abusivas (art. 42 **[S]**).
- **Idioma:** español, claro, sin textos de relleno.

## 7. Dinero y regulación financiera

| Situación | Consecuencia |
| --- | --- |
| **Piloto con cobro en el local** | Onza no administra fondos de terceros. No entra en regulación de pagos. Riesgo residual: el término «Cobrado» en Onza no es dinero confirmado; los textos no deben prometer que el pago «se completó». |
| **Cobro en línea con el bar como afiliado** | Bloqueado por BAC V5 3.11 sin excepción escrita (`bac.md`). |
| **Onza como Facilitador de Pago** | Inscripción SUGEF como sujeto obligado (Ley 7786 arts. 15 y 15 bis **[V, B8]**; Acuerdos 11-18 y 13-19 **[S]**), KYC de cada bar, PCI DSS, inscripción anual ante las marcas, retenciones de impuestos, 100 % de los contracargos **[V, B8]**. Que un facilitador esté expresamente cubierto por el art. 15 bis **no se pudo confirmar [S]**. |
| Fintech que mueve dinero | Un dictamen de la PGR de 2024 (PGR-C-196-2024) indica que las fintech pueden mover dinero pero **no captar depósitos [S]**. Relevante si Onza acumula saldos de clientes o de bares. |
| **Saldos a favor del cliente** (puntos con valor, cashback, devoluciones pendientes) | No se encontró una norma que defina un monedero prepago de un proveedor no bancario **[S]**. Mientras los puntos no se compren con dinero ni se conviertan en efectivo, el riesgo es menor; `puntos.md` lo limita. |
| Tope de comisión de adquirencia | 1,95 % local y 2,50 % transfronterizo, Ley 9831 y propuesta 2026 del BCCR **[V, B12]**. La comisión de Onza al bar debe estar **separada y no ser una comisión de tarjeta**; preguntar al abogado y a BAC. |

## 8. Puntos, monedas, regalos y social

| Función | Estado | Observación legal |
| --- | --- | --- |
| **Puntos / cashback** (1 punto = ₡1, financiado por el local o por Onza, vencen, no canjeables todavía en el checkout) | Libro implementado; **sin canje** | Es una promoción del bar y de Onza; términos claros, vencimiento informado, qué pasa al reembolsar. Tratamiento tributario por definir. `puntos.md`. |
| **Avatar Coins** | Solo simuladas; «no convertibles a efectivo ni a cashback» | Mantenerlas **sin valor en efectivo y sin reventa** para no acercarse a dinero electrónico. Su venta por dinero real queda fuera del piloto. |
| **Regalos de tragos** | Apagados | Necesitan: pago, verificación del destinatario, edad. No activar. |
| **Mapa «Estoy acá», amistades, historias** | Apagado por defecto | Datos de alto riesgo (§5). Fuera del piloto salvo decisión expresa. |
| **Sorteos o premios por azar** | No existen | Si algún día se hacen, consultar las reglas de rifas y sorteos **[A]**. No hay nada que validar hoy. |
| **Anti-exceso** | Reglas de límite de pedidos (juego-y-economia §Anti-exceso) | No sustituyen la obligación del bar de no servir a quien esté ebrio **[A]**; los términos no deben insinuarlo. |

## 9. Qué se resuelve cuándo

### 9.1 Antes del piloto (bloquea la salida)

| # | Tarea | Quién | Estado |
| --- | --- | --- | --- |
| P1 | Abogado revisa y firma `terminos.md`, `privacidad.md` y `reembolsos-y-cancelaciones.md`; se publican con su versión nueva (`TERMS_VERSION`, `PRIVACY_VERSION`) | Manu + abogado | Borradores listos |
| P2 | Consentimiento de datos como **cláusula aparte** en el onboarding (hoy es una sola aceptación) | Producto | Pendiente |
| P3 | Contrato firmado con el bar piloto, con patente vigente en copia (`acuerdo-bares.md`) | Manu + abogado | Borrador listo |
| P4 | Verificación de identificación en la entrega, **obligatoria y registrada** | Producto | **No existe**; requiere etapa autorizada |
| P5 | Decidir retención al borrar cuenta y confirmar que el borrado funciona de punta a punta | Manu + abogado + producto | Pendiente |
| P6 | Proyecto de producción separado de `onza-dev`, región conocida, sin cuentas ni pedidos demo (PEN-016, AGENTS) | Manu | Pendiente |
| P7 | Social, regalos, tienda, monedas y campañas **apagados** en el entorno del piloto | Manu | Banderas existen; verificar |
| P8 | Corregir `/policies`: «2 minutos» frente a 5 reales; quitar lo que no aplica; enlazar versiones | Producto | Pendiente |
| P9 | Resolver cómo factura Onza su comisión al bar (¿contribuyente? ¿factura electrónica?) | Manu + contador | Pendiente |
| P10 | Contacto de privacidad y de reclamos publicado (correo y razón social) | Manu | Pendiente |
| P11 | Confirmar con el abogado si basta la declaración de edad para **invitados** o si el piloto exige cuenta | Abogado | Pendiente |

### 9.2 Puede esperar (después del piloto, antes de escalar o de cobrar)

| # | Tarea | Disparador |
| --- | --- | --- |
| E1 | BAC: contrato, API, 3DS, captura (`bac.md`) | Decisión de cobrar en línea |
| E2 | SUGEF, PCI DSS, marcas, retenciones | Solo si Onza es Facilitador |
| E3 | Adaptar términos a la Ley 10946 | Antes del 24-jun-2027 |
| E4 | Canje de puntos en el checkout y reglas tributarias | Cuando se construya (PEN-022) |
| E5 | Venta de monedas, regalos, tienda | Decisión comercial y de pago |
| E6 | Módulo social con ubicación e historias | Revisión de §5 y de menores |
| E7 | Representación de Onza ante reclamos de varios bares (modelo de cadena) | Segundo bar |
| E8 | Política interna de incidentes y brechas | Antes de crecer, idealmente en piloto |
| E9 | Contratos de tratamiento con proveedores y revisión de transferencias | Con producción separada |

### 9.3 Lo que debe validar un abogado costarricense (preguntas)

1. **Vigencia y texto de las normas citadas [S]:** Ley 9047 y su reglamento (patente, publicidad, menores); la norma de multas a quien vende a menores (¿Ley 7633 art. 5 reformada por la 8183, u otra?); Ley 8968 y Decreto 37554-JP; Ley 7472 arts. 34, 40, 42 y Decreto 40703-MEIC; Ley 10946; Ley 8454.
2. **Rol de Onza frente al alcohol:** responsabilidad como intermediario; publicidad; gamificación; qué debe prohibir el acuerdo con el bar.
3. **Edad:** ¿basta la declaración más la verificación en la entrega? ¿invitados? ¿qué prueba guardar?
4. **Datos:** cláusula de consentimiento; responsable y encargado; PRODHAB (registro, campañas, panel del dueño con clientes seudonimizados); transferencia internacional; retención; derecho de borrado frente a obligaciones contables; datos sensibles; imágenes.
5. **Términos y adhesión:** exoneraciones, ley y jurisdicción, modificaciones unilaterales, cancelación y retracto, comunicación electrónica.
6. **Contrato con el bar:** objeto (software, no mandato de venta), exclusividad, plazo, comisión, facturación, indemnidad, confidencialidad, responsabilidad por contracargos, terminación, ley aplicable, firma electrónica.
7. **Tributario (con contador):** IVA y renta de la comisión; tratamiento de puntos y descuentos; servicio del 10 %; facturación.
8. **Dinero:** si el piloto sin cobro en línea sale de la regulación financiera; límites de la comisión de Onza frente a la Ley 9831; saldos a favor.
9. **Puntos y monedas:** naturaleza jurídica, vencimiento, y si equivalen a dinero electrónico.
10. **Sorteos y premios:** si algún día entran.

## 10. Fuentes

Búsquedas web del 2026-12-17; **no se leyó el texto oficial** de las normas marcadas [S], solo lo que reportan estas páginas:

- Ley 8968 (texto, MICITT): https://www.micitt.go.cr/sites/default/files/marco_juridico_legal/08.%20Ley%20n.%C2%B0%208968%20Ley%20de%20Protecci%C3%B3n%20de%20la%20Persona%20frente%20al%20tratamiento%20de%20sus%20datos%20personales..pdf · Reglamento: https://www.archivonacional.go.cr/web/normativa/reglamento37554.docx · Reforma en trámite, expediente 22.388: https://proyectos.conare.ac.cr/asamblea/22388%20DICTAMEN%20AFIRMATIVO%20UNANIME.pdf
- Ley 7472 (texto, Defensoría): https://dhr.go.cr/la_defensoria/leyes/ley_7472.pdf · Ley 10360 (consumidor): https://bufetedecostarica.com/acceso-a-la-justicia-para-las-personas-consumidoras-en-costa-rica-10360/
- Ley 10946 (texto): https://bufetedecostarica.com/wp-content/uploads/2026/07/gobernanza-de-los-servicios-digitales-y-el-comercio-electronico_10946.pdf · Resumen: https://www.larepublica.net/la-nueva-ley-de-gobernanza-de-los-servicios-digitales-informacion-y-las-compras-en-internet-buenas-practicas-que-evitan-sanciones/ · Guía: https://www.ecija.com/actualidad-insights/nueva-ley-de-comercio-electronico-en-costa-rica-guia-para-adaptar-su-negocio-en-los-12-meses-que-tiene-de-plazo
- Ley 9047 (texto): https://faolex.fao.org/docs/pdf/cos116547.pdf · Ley 8183 (reforma de la 7633): https://costa-rica.justia.com/nacionales/leyes/ley-8183/gdoc
- Ley 7786, arts. 15 y 15 bis, y SUGEF: https://www.crowe.com/cr/insights/resumen-ejecutivo-sobre-el-reglamento-sugef-13-19 · https://files.griddo.ecija.com/ecija-costa-rica-actividades-que-deberan-someterse-a-la-supervision-de-la-sugef.pdf
- Fintech y depósitos (PGR-C-196-2024): https://www.elfinancierocr.com/finanzas/las-fintech-pueden-captar-dinero-procuraduria-se/5OSIKE3SXFFP3E3WCDNIELKMNQ/story/
- IVA y restaurantes: https://www.larepublica.net/noticia/hacienda-responde-cinco-grandes-dudas-sobre-el-iva
- **Leídos completos [V]:** contratos de BAC y estudio del BCCR 2026 (referencias B1, B5–B12 en `bac.md`).

## 11. Inconsistencias del producto encontradas al preparar este expediente

1. `/policies` dice «Si el local no acepta el pedido en **2 minutos**, se anula». `private.accept_window()` es de **5 minutos** (migración 013) y `context.md` también dice 5. *Corregir el texto.*
2. `/policies` dice que se borra la cuenta «a pedido» escribiendo a un local o a Onza, y el blueprint define un borrado funcional (R3). *Confirmar cuál es real.*
3. `src/lib/legal.ts` marca las dos versiones como `borrador-2026-11-17`: son borradores publicados, sin revisión de abogado.
4. El checkout confirma «mayoría de edad» con una casilla; a los invitados no se les pide fecha de nacimiento. *Ver §3 y P11.*
5. «Cobrado» en el cierre de caja es una marca de la barra; los textos no deben presentarlo como pago confirmado.
