# Demo de una noche en tres minutos (iPhone + Mac)

URL: **https://onza-branch-preview.onza.workers.dev** (sirve `main`; el commit está en `/api/health`).
Todo es de demostración: los pagos son simulados y Onza no cobra nada. Los accesos (correo o @usuario y contraseña) se entregan por privado. **Nunca van en este repo.**

## Preparación (1 minuto antes)

- **Mac, ventana normal:** `/equipo/acceso` → correo y contraseña de la **barra de Picnic**. Entra directo a la cola de Picnic.
- **Mac, ventana privada:** `/equipo/acceso` → **dueño de Picnic**. Llega a la barra («Abrir barra» es la puerta del equipo). Después, desde la barra o desde `/admin/<picnic>`: Administración → «Resumen y CSV».
- **iPhone, Safari:** `/acceso` → «Entrar» → `cliente_demo` y su contraseña.

## Guion

| Tiempo | Quién | Qué se muestra |
| --- | --- | --- |
| 0:00 | iPhone | Explorar → **Picnic** → «Agregar» un trago → «Llevarlo a mi lugar» → tocar el plano donde estás → aceptar las dos casillas → «Pedir». Queda «Recibido · esperando al local». |
| 0:30 | Mac (barra) | El pedido aparece sin recargar, con el pin en el plano y «Aceptá en m:ss». «Aceptar». |
| 0:45 | iPhone | Pasa a «Preparando» solo. |
| 1:00 | Mac (barra) | Pestaña o columna «Preparando» → «Marcar listo». |
| 1:10 | iPhone | «Listo para retirar»: QR y código privado (distinto del número del pedido). |
| 1:30 | Mac (barra) | «Validar retiro» → «Ingresar código» (o escanear el QR con la cámara del iPhone de otro) → «Marcar como cobrado» → casilla de entrega física → «Confirmar entrega». |
| 1:50 | iPhone | «Entregado». Si se intenta validar el mismo código otra vez, la barra recibe «ya entregado». |
| 2:10 | Mac (dueño) | «Resumen y CSV» → **Cierre de caja**: tocar «Cobrado» y aparece el pedido recién entregado. Pendiente de cobro muestra lo que sigue abierto. |
| 2:40 | Mac (dueño) | «Pedidos» → «Registrar devolución» en ese pedido → volver al cierre: aparece en «Devuelto» y el neto baja. |
| 3:00 | — | Cierre: el mismo flujo corre en paralelo en otro local (**La Ronda**, el bar ficticio, o Patio Central), cada uno con su barra y su dueño, sin ver nada de Picnic. |

## Qué decir si preguntan

- **Pagos:** simulados. BAC, tarjeta y Apple Pay están pendientes del acuerdo y del manual del banco. En el piloto el local cobra con su datáfono y la barra lo marca en Onza.
- **Correo de alta:** sin SMTP propio, Supabase no envía la confirmación a correos fuera del equipo (PEN-015). Para la demo se usan cuentas ya creadas.
- **Google:** el botón funciona en la web, pero todavía no se probó un inicio real. **Apple:** «Próximamente».
- **Noche operativa:** de 06:00 a 06:00, hora de Costa Rica, en colones. Una devolución se cuenta en la noche del pedido aunque se registre después. Toast la cuenta el día en que se emite; es una decisión abierta.
- **Si una página muestra «Worker exceeded resource limits»:** recargá. La demo corre en el plan gratuito de Cloudflare, que corta alguna solicitud por CPU (PEN-061). Las listas ya reintentan solas.
