# Programa de puntos de Onza · BORRADOR v0

> **Borrador sin revisión legal.** Ver `README.md`. Describe lo que el código **ya** hace (`docs/negocio/fidelizacion.md`); el canje en el checkout **no está construido** (PEN-022) y por eso aquí aparece como «no disponible».
> **Apagado por defecto** en cada local (`enabled=false`); solo existe donde el bar lo active.

**Última actualización:** [FECHA] · **Versión:** `puntos-AAAA-MM-DD`

## 1. Qué son los puntos
1.1 Los puntos son un **beneficio promocional**: una bonificación que te da el Local, o Onza, o un patrocinador, cuando hacés pedidos. **No son dinero**, no son un depósito, no generan intereses y no se pagan en efectivo.
1.2 Cada punto tiene un valor de **₡1** solo para descontar en compras futuras **cuando el canje esté disponible**. **[Hoy el canje en el pago no está disponible; no prometer fechas.]**
1.3 No se pueden transferir, vender, regalar ni heredar. [ABOGADO: sucesión.]

## 2. Quién puede tener puntos
Solo las **cuentas de cliente con perfil completo** y mayores de 18 años. **Los invitados no acumulan.** Las cuentas laborales no compran ni acumulan.

## 3. Cómo se ganan
3.1 Cada Local decide si tiene programa, el porcentaje base y reglas especiales (por producto, categoría, día, horario, monto mínimo, tope de puntos por pedido, campañas con presupuesto). El Local te muestra las condiciones **antes de pedir** **[PRODUCTO: confirmar que se vean en el menú y el checkout]**.
3.2 Se calculan sobre el **importe pagado en efectivo**: el total menos lo pagado con puntos.
3.3 Se abonan **cuando el pedido se da por cobrado**. **[Con cobro en el local, «cobrado» lo marca la barra: es una marca de Onza, no una confirmación bancaria.]** Cada pedido genera un solo abono.
3.4 **No se ofrecen puntos por cantidad de alcohol consumida.** Hay un tope de pedidos con premio por día [ABOGADO: revisar con el reglamento de publicidad de bebidas alcohólicas; CONFIRMAR valores del anti-exceso].
3.5 **No se da más ni menos por pagar con tarjeta o con otro medio** [SOLO CON PAGO EN LÍNEA: consulta pendiente a BAC, cláusulas 3.1 y 3.2].

## 4. Cuánto duran
Cada abono **vence a los [180] días** de emitirse (`points_valid_days`, por defecto 180). Verás la fecha de vencimiento en tu saldo. Los puntos más viejos se usan primero. **[ABOGADO: ¿es válido un vencimiento tan corto como cláusula de adhesión? ¿se necesita aviso previo?]**

## 5. Cancelaciones y devoluciones
Si un pedido se devuelve o se anula después de abonarse, **se revierten los puntos** que no hayas gastado. Si ya los usaste, se descuentan de tus próximos puntos o quedan como saldo negativo a compensar [DECISIÓN].

## 6. Quién paga los puntos y por qué importa
6.1 Cada abono tiene un **fondeador**: el Local, un patrocinador identificado, u Onza. El fondeador responde por su valor.
6.2 Onza **no cobra comisión** por acumular ni canjear puntos.
6.3 **Tratamiento tributario [DECISIÓN + CONTADOR + ABOGADO]:** si un punto canjeado equivale a un descuento del Local y reduce su base imponible, o a un pago de Onza al Local, cambia el IVA del bar y de Onza. No se activa el canje hasta definirlo.

## 7. Cambios y fin del programa
7.1 El Local o Onza pueden cambiar o terminar un programa **con aviso de [30] días** en la aplicación. Los puntos **ya emitidos conservan** su valor y su vencimiento durante ese aviso; **[ABOGADO: qué ocurre con puntos no vencidos tras el cierre del programa].**
7.2 Cambiar o desactivar una regla **no modifica** los abonos ya hechos (el libro de puntos es inmutable).
7.3 Si cerramos tu cuenta, perdés los puntos, salvo que el cierre sea por decisión nuestra sin culpa tuya [ABOGADO].

## 8. Fraude
Podemos anular puntos obtenidos con pedidos falsos, cuentas múltiples o manipulaciones del programa, y suspender la cuenta; te avisamos el motivo.

## 9. Monedas del avatar y XP (no son puntos)
Las **monedas del avatar** y la **experiencia (XP)** son de la parte social y se rigen por sus propias reglas: **solo sirven dentro de Onza** para artículos digitales, **no tienen valor en efectivo**, no se convierten en puntos ni en dinero y no se pueden revender. Hoy **no pueden comprarse con dinero real**.

---

### Notas para el abogado y el contador
- Naturaleza: promoción, descuento diferido o medio de pago. Si se acerca a «dinero electrónico»: **[S]** no se encontró norma para monederos prepago de proveedores no bancarios.
- Tratamiento de IVA y renta de puntos (fondeador local, patrocinador u Onza).
- Vencimiento: validez y aviso.
- Reglas sobre promociones y sorteos: aquí no hay azar.
- Relación con el reglamento de publicidad de licores.
