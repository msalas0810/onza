# Guía visual de Onza — «Comanda»

Para que el próximo componente se vea como Onza sin pedirle permiso a nadie. Corta a propósito: si una regla no cabe acá, no es una regla.

**Idea en una línea:** una noche en negro con la precisión de una comanda impresa. Papel marfil solo donde algo se escanea o se imprime; el vino, solo donde hay que mirar.

Código vivo: `design/tokens.json` (contrato) → `design/tokens.css` (generado) · `src/styles/globals.css` (base) · `src/styles/comanda.css` (la capa de identidad, se carga al final) · `src/components/ui/primitives.tsx` (botones, campos, avisos, listas). `/design-system` los muestra con estados y temas. La exploración de tres direcciones y por qué ganó esta está en `docs/diseno/exploracion/` (`direcciones.png`).

## Lo que ya estaba aprobado y no se toca

El vasito, el wordmark `onza` con su punto vino, el vino `#741F2C`, Inter local y los accesos con video. Todo lo demás se ordena alrededor.

## Los dos gestos propios

**1. La tira.** Todo lo que es una cuenta, un pedido o un cierre se arma como una tira de comanda:
- cifras grandes, tabulares, con cero tachado (`.num`, `font-variant-numeric: tabular-nums slashed-zero`);
- puntos de fuga entre concepto y monto (`.leaderline` + `.leader`): menú, carrito, ticket, cierre de caja;
- perforación punteada (`border-top: 2px dashed var(--onza-border)`) para separar bloques de una misma tira;
- bordes con muesca (zigzag por `mask`) solo en papel: ticket de retiro y cierre de caja;
- una banda lateral de 6 px (`--onza-layout-band-width`) que dice la edad o el estado (`.ocard[data-age]`, `.readiness`, `.attention`).

**2. El punto.** El punto vino del wordmark es el único acento recurrente: cierra los títulos (`.page-head h1`, `.title-dot`, `.product-head h1`), marca la pestaña activa, el nodo vivo de una línea de tiempo y el atraso. Si querés llamar la atención y no es un punto, un filo o un pedido atrasado, probablemente no tiene que ser vino.

## Reglas de color (tokens, nunca hex)

- Superficies: `--onza-bg` < `--onza-surface` < `--onza-surface-raised`. En oscuro no hay losas claras grandes (deslumbran con poca luz); en claro tampoco hay blanco puro.
- Acción principal: **neutra** (marfil sobre negro, tinta sobre marfil) = `Button variant="primary"`. El vino (`variant="brand"`) es solo para el gesto que cierra la tarea: «Pedir · ₡…», «Marcar listo». Una pantalla, un vino.
- Edad de un pedido: `--onza-age-calm` (en curso), `--onza-age-warm` (ámbar, empieza a pesar), `--onza-age-late` (vino, atrasado). Se lee por la **banda y el tamaño del número**, no solo por el color.
- Papel (`--onza-paper`, `--onza-ink`): ticket con QR y cierre de caja. Nada más.
- Estados (éxito/aviso/peligro) siempre con texto o forma además del color; contraste en `design/contrast-audit.md`.
- Sin degradados, brillos ni fondos decorativos. Tampoco morado ni azul: lo social usa el vino y el oro de las monedas (`--sx-*` en `social-ui.css` derivado de tokens).

## Tipografía

Inter variable (`/fonts/InterVariable.woff2`), `font-feature-settings: "cv11"` (la *a* de un piso, como el wordmark). Títulos de pantalla 2.5 rem, peso 600, `letter-spacing: -0.045em`, `text-wrap: balance`. Cifras héroe (`--onza-type-numeral-*`, 40 px; minutos de una comanda 2.5 rem). Etiquetas pequeñas en mayúsculas con tracking (`.eyebrow`, `--onza-layout-eyebrow-tracking`: 11 px, 700). No hay segunda familia.

## Forma

Radios: control 10, media 14, hoja 20, `strip` 10 (tiras), píldora solo para chips y estados (`--onza-radius-*`). Espaciado de la escala `--onza-space-*`. Controles ≥ 44 × 44 px (barra 48). Foco siempre visible (`--onza-focus`, 3 px).

## Un patrón, un componente

| Significado | Componente | No hacer |
|---|---|---|
| Acción | `Button` / `ButtonLink` (`primary`, `secondary`, `quiet`, `danger`, `brand`) | Botón nuevo por rol |
| Estado | `StatusBadge` (punto + texto) | Píldora rellena de color |
| Aviso persistente | `Notice` (filo izquierdo) | Toast para algo crítico |
| Línea de cuenta | `.leaderline` + `.leader` | Dos columnas sueltas |
| Cifra de un tablero | `.now-strip`, `.metrics`, `.kpis` (tira perforada) | Cuatro tarjetas iguales |
| Comanda | `.ocard[data-age]` | Tarjeta con chip de minutos |
| Acciones secundarias de una fila | `RowMenu` («···») | Cuatro botones por fila |
| Qué falta | `Checklist` + `venueReadiness()` | Texto suelto |

## Por rol

- **Cliente** (una mano, poca luz): lista en filas, no en tarjetas; el nombre manda y el precio va al final de la fila con puntos de fuga; botón «+» de 44 px a la derecha; sin foto no hay marco vacío (monograma o tipografía). Pedir = vino. Retiro = ticket marfil con QR.
- **Barra** (15 comandas): número de comanda y **minutos** gigantes a la derecha, banda lateral de edad, una sola acción neutra por tira, el vino solo en lo atrasado. La cola en vivo conserva posición.
- **Dueño** (10 segundos): cifras de «Ahora» como tira, color por edad del más viejo (no por cantidad), cada cifra abre los pedidos detrás (`?tab=pedidos&estado=…`). Cierre de caja como tira de papel con neto grande.
- **Mega Admin** (denso): lo urgente primero (`Requiere atención`), una acción principal por fila y el resto en «···», y «Para operar» en lista y ficha (`src/features/platform/readiness.ts`).

## Movimiento

Corto y con significado: `--onza-motion-pop` (420 ms: agregar al carrito, total que marca), `--onza-motion-print` (520 ms: el ticket «se imprime»), `dot-ping` en «listo». Bajo `prefers-reduced-motion` todo queda en 0 ms. Nada decorativo y nada en bucle.

## Antes de dar por bueno un componente nuevo

1. ¿Usa solo tokens? (`python3 scripts/dev/generate-tokens.py --check`)
2. Tapá el logo: ¿sigue pareciendo Onza (tipografía, punto, tira)?
3. Probalo en 320 px, oscuro y claro, con un nombre larguísimo y una cifra de seis dígitos en colones.
4. Foco con teclado y 44 px de alto.
5. ¿Hay un vino de más? Quitá uno.
6. Capturalo con `scripts/design/capture.mjs` y mirá la hoja de contacto, no solo la pantalla.

## Cómo se capturó el antes y el después

`node scripts/design/capture.mjs --out <carpeta> [--only grupo] [--device m390,desk] [--theme dark]` recorre todas las pantallas por rol con la misma noche sembrada (ver `scripts/design/lib.mjs`) en móvil 390 y 320, iPad vertical y horizontal y escritorio, en claro y oscuro. `scripts/design/sheets.py` arma las hojas de contacto; `a11y.mjs` (desborde, palabras partidas, 44 px, foco y movimiento reducido por rol a 320 y 390), `flow.mjs` (cliente → barra → entrega → dueño → cierre) y `hosted.mjs` (invitado en el sitio alojado) son las comprobaciones que hay que pasar antes de publicar; `scripts/design/gallery.py` arma `docs/diseno/galeria/index.html`; las pantallas de Amigos y Juego (solo en `dev`) tienen la suya en `docs/diseno/galeria-social/index.html` (se arma con `capture.mjs --only social` y `gallery.py … --out docs/diseno/galeria-social`).
