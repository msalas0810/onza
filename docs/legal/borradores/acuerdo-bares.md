# Acuerdo de servicio entre Onza y un bar · BORRADOR v0

> **Borrador sin revisión legal.** Ver `README.md`. Es un **modelo de piloto**: un local, cobro en el local, sin dinero que pase por Onza. La parte de pago en línea va en el Anexo C y **no se firma** mientras Onza no cobre.
> Debe revisarlo un abogado costarricense antes de ofrecerse a un bar real. Hasta entonces, no se carga un bar real en producción (PEN-016).

**Entre:**
- **[RAZÓN SOCIAL DE ONZA]**, cédula jurídica [NÚMERO], representada por [NOMBRE, CALIDAD], domicilio [DIRECCIÓN] («**Onza**»).
- **[RAZÓN SOCIAL DEL BAR]**, cédula jurídica [NÚMERO], nombre comercial [NOMBRE], local ubicado en [DIRECCIÓN], representada por [NOMBRE, CALIDAD] («**el Bar**»).

Fecha: [FECHA] · Versión: `acuerdo-bares-AAAA-MM-DD`

## 1. Objeto
1.1 Onza pone a disposición del Bar una plataforma de software para que sus clientes vean el menú, hagan pedidos, los sigan y los retiren con un código QR, y para que el equipo del Bar los gestione.
1.2 **El Bar es el vendedor.** Vende y entrega sus productos bajo su propia patente y responsabilidad. **Onza no vende, no entrega ni administra el dinero de esas ventas.** Este acuerdo **no** es un mandato ni una representación del Bar por parte de Onza. [ABOGADO.]
1.3 Anexos: **A** (condiciones comerciales), **B** (soporte y operación), **C** (pago en línea; **inactivo**).

## 2. Declaraciones y requisitos del Bar
El Bar declara y garantiza que, durante todo el acuerdo:
2.1 Tiene **patente municipal de licores vigente y de la clase correspondiente**, y entrega **copia** a Onza antes del alta y cada vez que se renueve. Onza podrá suspender el servicio si la patente vence o se revoca. [ABOGADO: Ley 9047.]
2.2 Cumple las normas de salud, sanitarias, laborales y tributarias que le aplican.
2.3 Los precios y los productos del menú son de su responsabilidad; las fotos y los textos que sube son suyos o tiene derecho a usarlos.
2.4 Designa por lo menos a un **administrador** del local; las cuentas del equipo son **individuales y personales** y no se comparten.

## 3. Edad y alcohol (obligaciones centrales)
3.1 **El Bar no entrega bebidas alcohólicas a menores de 18 años** ni a personas en estado de embriaguez.
3.2 **Verificación al entregar:** antes de confirmar la entrega de un pedido con bebidas alcohólicas, el equipo **revisa la identificación válida** de quien retira. Si no la muestra, **no entrega** y marca el pedido con el motivo. **[PRODUCTO: hoy no existe esta marca en Onza; es requisito de salida del piloto — `legal-cr.md` §3, P4.]**
3.3 Onza registra la hora y el usuario del equipo que confirma la entrega. **Esa constancia no reemplaza la responsabilidad del Bar.**
3.4 El Bar **responde por las multas, sanciones y reclamos** que se deriven de entregar alcohol a un menor o de incumplir su patente, y mantendrá indemne a Onza por ello, salvo dolo o culpa grave de Onza. [ABOGADO: alcance.]
3.5 El Bar no usa la plataforma para publicidad de bebidas alcohólicas que incumpla la normativa (Ley 9047 y reglamento de publicidad del Ministerio de Salud). Las promociones y campañas que el Bar cree se sujetan a esa normativa. **[ABOGADO: revisar con el reglamento.]**

## 4. Operación del pedido
4.1 El Bar **acepta o rechaza** cada pedido en **5 minutos**; si no lo hace, el pedido se anula. Puede pausar pedidos, marcar productos como agotados y configurar aceptación automática.
4.2 Cuando el pedido pasa a «Listo», el cliente tiene **20 minutos** para retirarlo.
4.3 **El cobro en el piloto lo hace el Bar** en su local, con sus medios. La barra marca «Cobrado» en Onza; **esa marca es un registro del Bar, no una prueba de pago para Onza ni para terceros.** [DECISIÓN: ¿Onza puede auditar?]
4.4 El Bar emite al cliente el comprobante o factura electrónica que corresponda por su venta. Onza no factura al cliente.
4.5 Los reembolsos y reclamos del cliente se atienden según [`reembolsos-y-cancelaciones.md`](reembolsos-y-cancelaciones.md). El Bar los resuelve y registra en Onza la devolución.

## 5. Comisión y facturación (Anexo A)
5.1 El Bar paga a Onza una **comisión de [___ %] sobre el valor de cada pedido entregado** [y una cuota mensual de ₡[___]] **[DECISIÓN: los valores de referencia de la plataforma, 6 % / 3 % / 1,5 %, son solo semillas, no una oferta]**.
5.2 La base es el valor de los pedidos **entregados y no devueltos**. En el piloto la base surge del registro de la barra; **Onza y el Bar concilian al cierre del mes** con el reporte exportable.
5.3 Onza factura al Bar cada mes con **factura electrónica** [ABOGADO + CONTADOR: IVA; y si Onza es contribuyente]. Vence a los [__] días. La mora genera [___] y permite suspender.
5.4 Onza **no cobra** al cliente ni al Bar por acumular o canjear puntos [CONFIRMAR].
5.5 Si algún día hay pago en línea, la comisión y quién asume los costos del procesador se pactan por escrito en el Anexo C. **La comisión de Onza es un precio por su servicio al Bar, separado de cualquier comisión del adquirente.** [ABOGADO: Ley 9831.]
5.6 Onza no discrimina entre medios de pago ni da trato distinto al cliente según con qué paga [relevante para pago en línea; BAC 3.1–3.2].

## 6. Puntos y promociones
6.1 Si el Bar activa el programa de puntos, él **fondea** lo que acredita y se obliga a honrarlo según [`puntos.md`](puntos.md). Onza no cobra comisión por puntos.
6.2 El Bar no ofrece puntos ni premios por cantidad de alcohol consumido.
6.3 Cerrar o cambiar el programa requiere aviso de [30] días en la plataforma.

## 7. Datos personales
7.1 **Roles.** Onza es responsable del tratamiento de los datos de las cuentas de los clientes. El Bar recibe, para cumplir cada pedido, el nombre público o @usuario, el contenido del pedido, el punto de entrega y el estado; **no** recibe correo, teléfono ni fecha de nacimiento. Respecto de esos datos, el Bar los trata como responsable propio **[ABOGADO: responsable o encargado]**.
7.2 El Bar los usa **solo para cumplir el pedido, el reclamo y sus obligaciones legales**; no los usa para marketing propio, no los cede y no los conserva más allá de lo necesario.
7.3 El Bar responde por su personal: cada empleado tiene cuenta propia, acepta las condiciones y no extrae datos de clientes.
7.4 Cada parte avisa a la otra **sin demora** de cualquier brecha de seguridad que afecte esos datos, y colabora con los plazos de notificación que exija la ley **[ABOGADO]**.
7.5 Los datos del Bar (menú, ventas, personal) los trata Onza para prestar el servicio y para reportes agregados; no los vende. Onza puede usar datos **agregados y anónimos** para mejorar el producto.
7.6 Onza no usa los datos del Bar para competir con él ni para llevar a sus clientes a otro local [DECISIÓN].

## 8. Cuentas del equipo
8.1 El acceso del equipo es por **invitación del administrador**, con la cuenta de Google que el Bar autoriza.
8.2 El administrador **revoca** el acceso de quien deje el Bar **el mismo día**. Onza puede suspender una cuenta que haga un uso indebido.
8.3 La cuenta laboral **no compra** como cliente.

## 9. Disponibilidad y soporte (Anexo B)
9.1 Onza presta el servicio con diligencia profesional pero **sin garantía de disponibilidad continua** [DECISIÓN: ¿objetivo de disponibilidad? ¿ventana de soporte sábados por la noche?].
9.2 Si la plataforma falla, el Bar puede atender y cobrar por su método habitual; Onza no responde por ventas perdidas por una caída, salvo dolo o culpa grave **[ABOGADO: límite]**.
9.3 Soporte por [canal] en [horario]. Incidente grave: [contacto y tiempo].
9.4 Onza **no instala hardware**; el Bar usa su teléfono, tableta o equipo.

## 10. Propiedad intelectual y marca
10.1 Onza conserva su software, marca y diseño. Le da al Bar una licencia no exclusiva, limitada y revocable de uso.
10.2 El Bar conserva su marca y contenido y autoriza a Onza a mostrarlos en la plataforma.
10.3 Ninguna parte usa la marca de la otra para publicidad sin autorización escrita. **No se menciona a BAC, Visa ni Mastercard ni se exhiben sus logos** sin autorización del proveedor.

## 11. Confidencialidad
Ambos protegen la información comercial y técnica no pública de la otra parte durante el acuerdo y [__] años después.

## 12. Plazo, terminación y salida
12.1 Plazo del piloto: [___] meses desde [FECHA], renovable por escrito. [DECISIÓN: exclusividad: no se pacta.]
12.2 Cualquiera puede terminarlo con aviso de [30] días. Terminación inmediata por: pérdida o revocación de la patente, incumplimiento grave de la sección 3, mora de más de [__] días, o uso indebido de datos.
12.3 Al terminar: se paga lo adeudado; se exporta el historial de pedidos y cierres; Onza **anonimiza o elimina** los datos del Bar y de su equipo según la política [PLAZO] y conserva lo que la ley obligue.

## 13. Responsabilidad
13.1 Cada parte responde por sus propias obligaciones y por los daños que cause por dolo o culpa grave.
13.2 **[ABOGADO]** Tope de la responsabilidad de Onza: [monto, por ejemplo las comisiones de los últimos 12 meses]. No se limita la responsabilidad que la ley no permite limitar.
13.3 El Bar responde frente al cliente por el producto, el precio, la preparación, la entrega y la edad; **Onza no es responsable del consumo de alcohol** del cliente.

## 14. Ley, disputas y notificaciones
Se rige por las leyes de Costa Rica. Disputas: negociación, luego [mediación / arbitraje / tribunales de San José] **[ABOGADO]**. Notificaciones al correo y domicilio de la primera página. Firma electrónica o física **[ABOGADO: modalidad y validez]**.

---

## Anexo A · Condiciones comerciales (a completar)
| Concepto | Valor |
| --- | --- |
| Comisión por pedido entregado | [___ %] |
| Cuota mensual | ₡[___] |
| Período de prueba | [___] |
| Facturación | Mensual, vence a los [__] días |
| Base de cálculo | Pedidos entregados y no devueltos del mes (registro de la barra) |
| Mora | [___] |

## Anexo B · Soporte y operación (a completar)
Canal, horario, contacto de incidentes, plazos de respuesta, ventanas de mantenimiento, lista de cuentas del equipo.

## Anexo C · Pago en línea · **INACTIVO**
Solo se firma si Onza llega a cobrar. Debe cubrir: qué contrato de pago aplica (afiliación del Bar o Facilitador de Pago de Onza; ver `docs/expedientes/bac.md`); quién es el afiliado; liquidación y retenciones; **contracargos: el Bar responde por los que nazcan de pedidos que su equipo entregó y Onza puede descontarlos de lo que le deba**; devoluciones a la misma tarjeta; cuenta bancaria del Bar; límites mensuales; conciliación; y la obligación de **no recargar** a quien paga con tarjeta. **[ABOGADO + respuesta de BAC antes de redactar.]**

---

### Notas para el abogado
- Rol de Onza: proveedor de software, no vendedor ni mandatario.
- Verificación de edad y reparto de responsabilidad (3.4, 13.3).
- Datos: responsable/encargado, brechas, retención.
- Si Onza fuera Facilitador (Anexo C), el acuerdo cambia de naturaleza (contrato de afiliación con el bar que exige BAC: naturaleza, precio, comisiones, retenciones, canales de atención, responsabilidades).
- Cláusulas que podrían calificar como abusivas si el Bar es un pequeño empresario: 5.3, 9.2, 13.2.
