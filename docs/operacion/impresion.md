# Impresión térmica y gaveta

Estado: **codificación probada con pruebas automáticas; envío a hardware real NO verificado.**

## Qué hay

- `src/features/pos/printing/escpos.ts`: genera bytes ESC/POS (código de página CP858, corte parcial, gaveta `ESC p`) para el **recibo** y la **comanda por estación**. Es código puro: no toca ningún dispositivo. 8 pruebas en `tests/pos/escpos.test.ts`.
- `src/features/pos/printing/transport.ts`: envío por **Web Serial** (Chrome/Edge de escritorio y Android). No existe en Safari de iPhone.
- `src/features/pos/components/thermal-buttons.tsx`: hoja «Térmica» en la caja con recibo, comanda por estación, abrir gaveta y configuración (ancho de papel, pin de gaveta, baudios, abrir gaveta al cobrar en efectivo). La configuración vive en el navegador del dispositivo, no en la base.
- El botón «Recibo» sigue imprimiendo con el navegador (`window.print`), que es la vía para iPhone e impresoras de red o USB sin puerto serie.

## Clasificación (regla de hardware)

| Componente | Clase |
|---|---|
| Bytes del recibo y la comanda | Simulado (pruebas automáticas sobre los bytes) |
| Envío por Web Serial a la impresora | Teórico: sin impresora física probada |
| Apertura de gaveta | Teórico: la impresora no confirma que la gaveta abrió |
| Impresión del navegador | Verificado en el navegador, no en una térmica |

Hasta que alguien pruebe con la impresora y la gaveta reales del local y lo registre en `DIARIO.md`, la terminal debe quedar con verificación «teórico» o «simulado» en Ajustes y terminales.

## Cómo probar con hardware

1. Conectar la impresora por USB (puerto serie virtual) o Bluetooth SPP y emparejarla.
2. En la caja, abrir una cuenta → «Térmica» → «Imprimir recibo». El navegador pide elegir el puerto la primera vez.
3. Ajustar baudios y ancho de papel según el manual de la impresora.
4. Probar «Abrir gaveta» y cobrar en efectivo con la opción activada.
5. Anotar modelo, resultado y fecha en el diario; sólo entonces cambiar la verificación de la terminal a «verificado».

## Límites conocidos

- Sin cola de impresión: si la impresora está apagada, el trabajo falla y se avisa en pantalla; hay que reintentar.
- No hay impresión automática de comandas al enviar a cocina (la pantalla de cocina es el canal principal).
- Los caracteres fuera de CP858 se sustituyen (`₡` se imprime como `C`).
