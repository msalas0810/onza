# Crítica y segunda pasada

Cómo se hizo: renderizo las tres direcciones con los mismos datos, capturo móvil 390, tablet vertical 820×1180 y tablet horizontal 1180×820, **abro las imágenes** y escribo lo que veo antes de tocar nada. Después corrijo y vuelvo a capturar. Lo que sigue es el registro, incluidos mis errores.

## Primera versión (v1)

Las tres direcciones en móvil, oscuro. De izquierda a derecha: Imprenta, Consola, Vaso.

![Menú en móvil, v1](capturas/v1/hoja-menu-m390.webp)

![Barra en móvil, v1](capturas/v1/hoja-barra-m390.webp)

![Barra en tablet horizontal, v1](capturas/v1/hoja-barra-tabH.webp)

![Menú en tablet vertical, v1](capturas/v1/hoja-menu-tabV.webp)

### Defectos (de las tres)

| # | Qué vi | Gravedad | Estado |
| --- | --- | --- | --- |
| 1 | **Las etiquetas de los botones primarios («Aceptar», «Entregar», «Validar») salían en blanco sobre blanco.** Mi reseteo `color: inherit` tenía más especificidad que el botón. Lo vi en la primera captura; si hubiera confiado en el código, habría salido así. | Bloqueante | Corregido antes de juzgar el diseño (`:where()`), y el peso de letra de los botones, que tenía el mismo defecto, también. |
| 2 | En tablet vertical, el título de sección «CERVEZAS» de Imprenta se estiraba como un bloque blanco alto y las columnas del menú quedaban desparejas. | Alta | Corregido: `align-content: start`. |
| 3 | La numeración de Imprenta repetía «04». | Media | Corregido. |
| 4 | En tablet horizontal las cifras de 40 px no se leen a un metro. Mi primer arreglo (52 px fijos) **se cortaba** en tarjetas de tres columnas (el «05:12» salía como «05:1»). | Alta | Las cifras ahora se escalan al ancho de **la tarjeta** (`cqw`) y bajan debajo del código si falta espacio. |
| 5 | Al armar la página de comparación, las maquetas de Imprenta y Consola mostraban reglas de Vaso (vasos en el menú, fondo de tarjeta). El libro era a su vez `data-dir="vaso"` y los selectores se filtraban hacia las maquetas anidadas. Las capturas sueltas **no lo mostraban**: lo encontré al abrir la página. | Alta | Corregido: el libro ya no es una «dirección», solo comparte variables. |
| 6 | Un borde de control del tema oscuro de Vaso medía 2,73:1 sobre la superficie elevada (mínimo 3:1). | Media | `line-strong` oscuro pasó de `#7A5A60` a `#8F6F76` (3,72:1). El de Consola oscuro, de `#4A5159` a `#707982`. |

### Lo que dijo cada dirección

- **Imprenta:** la voz más fuerte y la mejor lectura de la barra (banda gruesa, cifra de 60 px). Pero los nombres largos en mayúsculas («LIMONADA DE HIERBABUENA») ocupan dos líneas y «Spritz de maracuyá» agotado, tachado en 800, pesa demasiado. La sombra dura se recorta en el borde de la pantalla.
- **Consola:** correcta y sobria, pero si tapo el logo podría ser un tablero de cualquier SaaS. El precio en ámbar en toda la lista se lee como advertencia permanente.
- **Vaso (v1):** la más propia, y la única con un recurso que trabaja. Pero:
  1. El **medidor de la comanda era un vasito de 58 px** arriba a la derecha: pequeño, y competía con la cifra.
  2. El **precio quedaba relegado** (gris, 15 px) debajo del «+»: la decisión de compra pierde.
  3. Los vasos del menú tenían **colores sin significado** (verde, gris, ámbar al azar) y un número de renglón pegado: ruido.
  4. «Calma» en verde se confundía con «Listo» (también verde).
  5. En claro, el ticket y el fondo casi no se separaban, y el ámbar de texto se veía marrón como relleno.
  6. El indicador de la pestaña activa era una marquita roja suelta sobre el ícono.
  7. En el ticket, los puntos de avance estaban en vino pero el vaso en menta.

## Segunda pasada (v2): solo Vaso

Qué cambié y por qué:

| Antes | Ahora |
| --- | --- |
| Vaso de 58 px arriba a la derecha | **Vaso vertical de alto completo** a la izquierda de la comanda (48–56 px de ancho), con **línea punteada de objetivo al 70 %**. Si se pasa, rebasa hasta el borde. Se lee de lejos sin leer la cifra. |
| Calma en verde | Calma en **vino**; verde queda solo para «Listo». Una regla, un color. |
| Precio gris debajo del «+» | Precio en **texto pleno 17 px, 700**, alineado a la derecha; el «+» queda debajo para el pulgar. |
| Vasos de colores sueltos y números | Vaso **lleno** con el color de la **categoría** (cocteles vino, cervezas ámbar, sin alcohol claro). Un vaso a medias significa tiempo o avance, nunca stock ni tamaño. Lo agotado se apaga. |
| Ticket claro sin presencia | El papel del ticket, en claro, sube a `#FFFCF8` con un filo fino. |
| Ámbar de relleno marrón en claro | Token nuevo `--onza-warm-fill` (`#A87000` en claro, ≥ 3:1) para rellenos; el texto ámbar conserva `#7A5300`. |
| Marquita roja de la pestaña activa | Filo de 3 px en el borde superior de la pestaña. |
| Puntos de avance en vino, vaso en menta | Ambos en menta cuando el pedido está listo. |

### Vaso, después de la segunda pasada

Móvil 390, oscuro y claro (menú, ticket, barra):

![Vaso en móvil, oscuro](capturas/v2-vaso-m390-dark.webp)

![Vaso en móvil, claro](capturas/v2-vaso-m390-light.webp)

Tablet horizontal 1180×820 (barra, oscuro y claro):

![Barra de Vaso en tablet horizontal](capturas/v2-vaso-barra-tabH.webp)

Tablet vertical 820×1180 (menú oscuro, ticket claro, barra oscura):

![Vaso en tablet vertical](capturas/v2-vaso-tabV.webp)

## Qué se verificó

- Capturas de las tres direcciones × menú, ticket y barra × móvil 390, tablet 820×1180 y 1180×820, en oscuro (v1 y la corrección de layout compartida). **Vaso además en claro.**
- La propia página (resumen, comparación, brandbook, catálogo, migración) a 390 y a 820 px: sin desborde horizontal ni errores de consola.
- El catálogo, con un script de navegador: pedir (cargando → éxito), código de 4 cifras (válido y error), búsqueda sin resultados, sliders que filtran y que gobiernan el tablero, modal con Esc, hoja con total vivo, cajón, menú de fila con teclado, aviso breve, tablero (aceptar, marcar listo, entregar, rechazar con confirmación, hora pico de 15, vaciar), y cambio de dirección y tema.

## Lo que sigue sin resolver

- **Imprenta y Consola no tuvieron segunda pasada completa**: solo recibieron las correcciones comunes. Si Manu prefiere una de ellas, hay que dedicarle una ronda como la de Vaso antes de comparar de nuevo.
- El **texto ámbar en tema claro** cumple contraste pero se ve apagado (marrón). Habría que probar un ámbar más claro con un fondo propio.
- El **ticket** solo se maquetó en el estado «Listo». «Recibido», «Preparando» y «Entregado» se ven en el vaso del brandbook («Servir»), no en la pantalla completa.
- **Nada se probó en un dispositivo físico**, ni en Safari real, ni con VoiceOver sobre `role="meter"`, ni en una barra con luz de barra.
- Quince medidores con `clip-path` no se midieron en un Android de gama baja.
- Los puntajes de la comparación son un juicio mío, no un estudio con usuarios.
