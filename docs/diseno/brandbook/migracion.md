# Propuesta de migración a «Vaso»

**Estado:** propuesta. **No se tocó la app.** La migración general queda para después de que Manu elija la dirección; si elige otra (Imprenta o Consola), este documento sirve de plantilla y cambian los valores de tokens, no el plan.

## Qué cambia y qué no

| No cambia | Cambia |
| --- | --- |
| Vasito, wordmark `onza`, vino `#741F2C`, Inter local, accesos con video. | Fondo oscuro con un dejo de vino (`#0D0D0E` → `#130B0D`), radios más grandes, filas del menú como tarjetas con vaso, **comanda con medidor** en vez de banda lateral. |
| Nombres de tokens `--onza-*` y el contrato `design/tokens.json` → `tokens.css`. | Valores de algunos tokens y **tres tokens nuevos**: `--onza-line-strong`, `--onza-liquid`, `--onza-warm-fill`. |
| Reglas de seguridad, dinero, copy en voseo, 44 px, foco visible, sin degradados decorativos. | Desaparece la perforación entre bloques de la mayoría de las pantallas; queda en el **ticket** y el **cierre de caja** (papel). |
| Lógica, base de datos, pagos, Realtime. **Sin migraciones SQL.** | — |

## Mapa de tokens (valores del libro, comprobados con ratio WCAG)

| Token actual | Hoy (oscuro / claro) | Vaso (oscuro / claro) | Nota |
| --- | --- | --- | --- |
| `--onza-bg` | `#0D0D0E` / `#F4F1ED` | `#130B0D` / `#F6EEE8` | Negro cálido, no frío. |
| `--onza-surface` | `#151517` / `#EAE6E0` | `#1E1215` / `#EEE2DB` | |
| `--onza-surface-raised` | `#1E1E21` / `#FBFAF8` | `#2A1A1E` / `#FBF6F2` | |
| `--onza-text` | `#F4F1ED` / `#0D0D0E` | `#F6EFE9` / `#1A0D10` | |
| `--onza-text-muted` | `#A8A29B` / `#5F5A54` | `#B7A8A4` / `#6A5559` | ≥ 5,99:1 en ambos. |
| `--onza-border` | `#2C2B2D` / `#DCD6CE` | `#3A2529` / `#DCCBC4` | Decorativo. |
| **`--onza-line-strong` (nuevo)** | `--onza-control-border` | `#8F6F76` / `#8C6E74` | Borde de controles ≥ 3:1. |
| `--onza-brand` | `#741F2C` | `#741F2C` | Sin cambio. |
| `--onza-brand-text` | `#E2A2AB` / `#741F2C` | `#E8A5AF` / `#741F2C` | |
| **`--onza-liquid` (nuevo)** | `--onza-dot` | `#B33A4C` / `#741F2C` | Relleno del medidor. |
| **`--onza-warm-fill` (nuevo)** | — | `#EBC77E` / `#A87000` | Ámbar como relleno (≥ 3:1). |
| `--onza-age-late` | `#B33A4C` | `#FF8A99` / `#A3283A` | Texto de atraso ≥ 6:1. |
| `--onza-radius-control / media / sheet` | 10 / 14 / 20 | 14 / 22 / 28 | |
| `--onza-motion-pour` (nuevo) | — | 600 ms `ease-out`, 0 ms con movimiento reducido | «Servir» el nivel. |

El ratio de cada par se imprime en vivo en la sección Accesibilidad del libro y debe seguir pasando `python3 scripts/dev/generate-tokens.py --check`.

## Componentes

| Hoy | Mañana | Archivos probables |
| --- | --- | --- |
| `.ocard[data-age]` con banda de 6 px | `.ocard` + `<LevelGlass>` vertical de alto completo con línea de objetivo | `src/features/staff/components/queue.tsx`, `src/styles/comanda.css` |
| `.leaderline` en filas del menú | Fila-tarjeta con vaso (color por categoría) y precio a la derecha | `src/features/catalog/components/{product-menu,add-product}.tsx` |
| Estado de pedido con barra de pasos | `LevelGlass` grande con pasos (Recibido 20 % → Preparando 50 % → Listo 78 % verde → Entregado 100 %) | pantalla del pedido del cliente |
| Botones, campos, chips, hoja | Mismos componentes; radios y borde fuerte nuevos | `src/components/ui/primitives.tsx` |
| Ticket con QR y cierre de caja | Igual (papel); cambia solo la tarjeta de estado | — |
| Dueño y Mega Admin | Solo tokens; revisar densidad (los radios grandes ocupan más) | `now-panel.tsx`, `overview-view.tsx` |

**Un componente nuevo y una función pura:** `LevelGlass` (server component, props `level 0–100`, `tone`, `size`, `label`; expone `role="meter"` con `aria-valuenow` y texto «Lleva 5 min de 8») y `orderAgeLevel(minutes, slaMinutes)` con pruebas unitarias.

## Fases (cada una cierra con evidencia)

| Fase | Qué | Tamaño | Cierra con |
| --- | --- | --- | --- |
| 0 | Manu elige la dirección y responde las cinco preguntas de abajo. | — | Decisión en el diario. |
| 1 | Tokens bajo `[data-skin="vaso"]` en `html`: **conviven** con Comanda; `data-skin` por defecto sigue siendo comanda. | S | `generate-tokens.py --check` y capturas antes/después con `scripts/design/capture.mjs`. |
| 2 | Primitivas (botón, campo, chip, segmentado, hoja) con los radios y bordes nuevos. | M | `design-system.spec.ts` y `a11y.mjs` (44 px, foco). |
| 3 | **Barra:** `LevelGlass` en `queue.tsx` y umbral configurable por local (por defecto 8 min). | M | `flow.mjs`, prueba unitaria de `orderAgeLevel`, 15 comandas a 320 px y iPad horizontal. |
| 4 | **Cliente:** filas del menú, dock del carrito, nav y estado del pedido con vaso. | M | `flow.mjs` y capturas 390/320. |
| 5 | **Dueño y Mega Admin:** tokens y revisión de densidad. | S | Capturas de escritorio y `a11y.mjs`. |
| 6 | Retirar reglas muertas de `comanda.css` y de `globals.css`; `data-skin` por defecto = vaso. | S | `git grep` sin usos; CI en verde. |
| 7 | Limpieza de lo social/juego para usar `--onza-liquid`/`warm-fill` en vez de `--sx-*`. | S | Capturas de `/juego` y `/amigos`. |

**Reversibilidad:** mientras exista `data-skin`, volver atrás es cambiar un atributo. Después de la fase 6 es un `git revert`.

## Riesgos y lo que falta comprobar

- **Navegadores:** el libro usa *container queries*, `color-mix()` y `clip-path`. Soportados desde iOS/Safari 16.2; hay que confirmarlo en el iPhone más viejo que quiera soportar el equipo (PEN-002). No se probó en dispositivos físicos.
- **Lectura a distancia:** el medidor se probó en capturas de iPad horizontal, no en una barra real con luz de barra. Hay que mirar una noche real antes de la fase 6.
- **Accesibilidad:** el color nunca va solo (medidor + cifra + etiqueta). Falta una pasada con VoiceOver sobre `role="meter"`.
- **Rendimiento:** quince medidores son quince `clip-path`; no se midió en un Android de gama baja.
- **Parecido con Comanda:** Vaso conserva el punto vino y el papel del ticket; si Manu valora más la continuidad, **Imprenta** es la ruta de menor distancia.

## Cinco preguntas para Manu

1. ¿Vaso, Imprenta o Consola? (el catálogo permite probar las tres con los mismos componentes.)
2. ¿El fondo oscuro con un dejo de vino (`#130B0D`) o prefieren el negro neutro de hoy?
3. ¿Las filas del menú como tarjetas con vaso, o seguir con filas con puntos de fuga?
4. ¿El vaso del menú lleva el color de la categoría (cocteles vino, cervezas ámbar, sin alcohol claro)?
5. ¿Objetivo de preparación por defecto de 8 minutos, configurable por local?
