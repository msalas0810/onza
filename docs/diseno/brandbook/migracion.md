# Propuesta de migración a «Vaso»

**Estado (2026-12-17, actualizado):** Manu eligió **Vaso**. Se ejecutaron las fases 1 a 4 (en parte) detrás de `ONZA_SKIN=vaso` / `html[data-skin="vaso"]`; **por defecto la app sigue siendo Comanda**. Ver «Avance real» al final. Lo que sigue abajo es el plan original; la fila de cada fase dice qué se hizo.

> Nota de contraste: al pasar los tokens por `generate-tokens.py` apareció un fallo que el libro no había detectado: el líquido oscuro `#B33A4C` medía 2,87:1 sobre la superficie elevada. En la app y en el libro el líquido oscuro es ahora `#C24A5C` (≥ 3,5:1).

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

## Avance real (2026-12-17)

| Fase | Estado | Evidencia |
| --- | --- | --- |
| 1 · Tokens bajo `data-skin="vaso"` | **Hecha.** Bloque `skin.vaso` en `design/tokens.json` → `design/tokens.css`; el generador valida el contraste de la piel y falla si algún par baja del mínimo. | `python3 scripts/dev/generate-tokens.py --check` |
| 2 · Primitivas | **Por tokens:** radios (control 14, media 22, hoja 28, tira 18) y borde fuerte salen de los tokens; no se tocó `primitives.tsx`. | `scripts/design/a11y.mjs` («Todo en orden» con la piel encendida) |
| 3 · Barra | **Hecha.** `LevelGlass` + `orderAgeLevel` en `queue.tsx`, mismos umbrales que la banda (10 min); 5 pruebas unitarias. Listo y tranquilo = servido (78 %, verde). | `tests/staff/order-level.test.ts`; capturas en `docs/diseno/galeria/vaso/` |
| 4 · Cliente | **Parcial.** Menú en tarjetas con precio a la derecha y seguimiento del pedido con vaso (20/50/78/100 %). **No se hizo** el vaso de color por categoría en el menú (las filas no llevan imagen ni vaso). | capturas; 86 escenas sin fallas |
| 5 · Dueño y Mega Admin | Solo tokens; revisadas en captura (no se vio desborde). Falta revisar densidad con datos reales. | capturas |
| 6 · Retirar Comanda / piel por defecto | **No.** Queda para después de probar en un iPhone físico. | — |
| 7 · Social y juego | No. Siguen con `--sx-*`. | — |

**Decisiones tomadas en el camino (respuestas por defecto a las cinco preguntas):** fondo con dejo de vino (2: sí); filas del menú como tarjetas (3: sí); vaso con color de categoría (4: pendiente, no implementado); umbral de 8 minutos configurable por local (5: **no**; se usó el umbral que la app ya tenía, 10 min, para no cambiar el comportamiento). Si Manu quiere otra respuesta, es un cambio de tokens o de una constante.

**Cómo verla:** `ONZA_SKIN=vaso npm run demo:local -- --prod --scenarios`. Sin la variable, todo igual que antes.
