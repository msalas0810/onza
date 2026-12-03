# Demo de cinco minutos para dueños de bar (computadora + teléfono)

Todo es local, con datos ficticios y **pagos simulados**: no se cobra nada ni se toca ninguna base alojada. El servidor de
verificación no es Supabase; usalo solo en una red de confianza (el Wi-Fi propio o el hotspot del teléfono).

## Antes de la reunión (una vez, 5 minutos)

1. En la computadora: `npm ci` (Node 24) y después `npm run demo:local -- --lan`. Compila y muestra la dirección, por ejemplo
   `http://192.168.1.20:3100`. Si Windows pregunta por el firewall, permití Node en redes **privadas**.
2. En la computadora, abrí dos navegadores (o dos perfiles; comparten cookies si son el mismo) en `<dirección>/interno`. Tocá el
   rol, escribí el código `onza-demo-local-2026` cuando lo pida y volvé a tocar el rol:
   - Ventana 1 → **Empleado** → en «Tus locales», tarjeta **Picnic** → **Abrir barra**.
   - Ventana 2 → **Administrador de negocio** → tarjeta **Picnic** → **Administrar**.
3. En el teléfono, mismo Wi-Fi: `<dirección>/acceso` → **Continuar con correo** → `maria@correo.demo`, cualquier contraseña de 8 o
   más → **Continuar**. (El aviso de que Google no está disponible es normal en el demo local.)
4. Reiniciar el comando deja todo limpio. Hacelo justo antes de la reunión.

Si dice que un puerto ya está en uso (un demo anterior quedó abierto), en PowerShell:
`$env:PORT=3200; $env:SHIM_PORT=54322; npm run demo:local -- --lan`. La dirección termina entonces en `:3200`.

Sin https no hay cámara: el retiro se valida escribiendo el código. No muestres sonido ni vibración: no están probados en
teléfonos físicos.

## Guion

| Min | Quién | Qué hacés | Qué decís |
| --- | --- | --- | --- |
| 0:00 | Teléfono | Abrí `<dirección>/v/picnic?spot=50000000-0000-4000-8000-000000000007` (Mesa 7). **Agregar** en Mojito y en Cerveza → **Ver carrito** → **Continuar** → **Pedir**. | «La persona pide desde la mesa, sin hacer fila. El precio lo calcula el servidor.» |
| 1:00 | Barra | El pedido aparece solo en «Nuevos». Tocá **Aceptar** y después **Marcar listo**. | «Dos personas pueden compartir la cola; si ambas tocan, gana una y nadie prepara doble.» |
| 2:00 | Teléfono → Barra | El teléfono muestra «Listo», el QR y el código privado. En la barra: **Validar retiro** → escribí el código → **Marcar como cobrado** → marcá «Entregué» → **Confirmar entrega**. | «Cobran como hoy, con su datáfono; Onza registra que se cobró. El código sirve una sola vez.» |
| 3:00 | Barra | **Agotados** → apagá «Mojito». En el teléfono volvé al menú (recargá). | «Se acabó la hierbabuena: la barra lo saca sin llamar al dueño y nadie puede pedirlo.» Volvé a encenderlo. |
| 4:00 | Dueño | Pestaña **Ahora**: lo que espera y lo más antiguo. Pestaña **Resumen y CSV**: «Cierre de caja», «Lo que más tarda» y **Exportar CSV**. | «Al cierre: cuánto se cobró, qué se devolvió, qué no cuadra y contra qué comparar la caja.» |

Con menos de tres pedidos listos de un mismo producto, «Lo que más tarda» dice que no alcanza para comparar. Es a propósito: no se
inventan cifras. Si querés mostrarlo con datos, hacé tres pedidos antes de la reunión.

## Qué contestar con honestidad

- **¿Ya cobra?** No. No hay procesador conectado (falta el acuerdo y el manual del banco). El local cobra por su medio habitual.
- **¿Está en internet?** Esta demo no. Los entornos publicados y lo que les falta están en `DIARIO.md`, «Estado actual».
- **¿Y si se cae el internet?** La barra avisa que está sin conexión y, al volver, trae lo pendiente sin recargar. No hay modo sin
  conexión: para entregar hace falta red.
