# ONZA Social · preview interactivo (`/preview/social`)

Maqueta de la capa social de ONZA para revisar producto y diseño. **No es una función implementada**: todo vive en el navegador con datos ficticios.

## Integración con la app

ONZA Social es un extra de **Amigos, Juego y Cuenta**: se abre desde «ONZA Social» en `/amigos` y `/juego`, y desde la sección «ONZA Social (extra)» de `/cuenta`. Ocupa la pantalla completa y «‹ ONZA» vuelve a Amigos. **Pedidos y Explorar no se modifican** (ningún archivo de esas áreas cambia). Dentro de la maqueta, los locales de demostración que existen en el catálogo (`realSlug`: `sala-norte`, `patio-central`, `club-cero`) enlazan con «Pedir en ONZA» a `/v/<slug>`. Los datos sociales siguen siendo de ejemplo.

## Aislamiento

- Ruta única `/preview/social`, clasificada como pública en `src/lib/platform/route-inventory.ts` (sin sesión, sin Supabase).
- Código en `src/features/preview-social/` y `src/app/preview/social/page.tsx`. Nada de lo existente (portal de clientes, negocios, Mega Admin, acceso, checkout, puntos) importa este módulo ni fue modificado, salvo la línea del inventario de rutas.
- Estilos con prefijo `.sp-` y alcance bajo `.sp-root`; oculta el encabezado y la barra de navegación del producto solo mientras la maqueta está montada.
- Estado: `localStorage` (`onza-social-preview-v1`). «Reiniciar demo» lo restaura. Pagos, pedidos, regalos y monedas son simulados; no hay formulario de tarjeta ni llamadas a proveedores.
- Los bares y personas son ficticios. Se reutilizan solo las ilustraciones del repo (`public/demo-venues`, `public/demo-products`) y los SVG de marca.
- Sin robots (`noindex`). Antes de lanzar producción esta ruta debe retirarse o protegerse (regla: nada de accesos de demo públicos en producción).

## Mapa del código

| Archivo | Contenido |
| --- | --- |
| `data.ts` | Bares (25), personas (12), bebidas, eventos, paquetes, logros y semillas coherentes entre módulos |
| `store.ts` | Reglas y reductor puro: check-in/desbloqueo, regalos (edad, disponibilidad, presencia, bloqueo), pedido simulado con tope de canje, tienda, salidas, amistad, rankings, XP/niveles |
| `avatar-parts.ts` | Catálogo de piezas (10+ opciones por categoría) y **estructura de reemplazo por CSV + PNG** |
| `avatar.tsx` | Renderizador por capas (una por pieza, en orden fijo). Sin dibujos: silueta neutra tintada con piel y ropa hasta que se registren los PNG; `PieceThumb` muestra el PNG o «PNG pendiente» |
| `app-context.tsx` | Almacén externo con persistencia, navegación por pestañas con pila propia, toasts, celebraciones |
| `screen-*.tsx`, `ui.tsx`, `social.css` | Pantallas y piezas de interfaz |

## Reemplazar los gráficos del avatar

No hay 30 avatares: hay dos bases con piezas intercambiables. Cuando lleguen los diseños definitivos:

```ts
import { parseAvatarCsv, registerAvatarAssets } from "@/features/preview-social/avatar-parts";
registerAvatarAssets(parseAvatarCsv(csvText)); // el editor, la tienda y el avatar usan el PNG sin cambios
```

Columnas del CSV (`slot` e `id` obligatorios junto con `png`; las filas inválidas se ignoran):

```csv
slot,id,label,base,png,rarity,price,unlock_level
hat,tophat,Chistera,both,/avatar/hat-tophat.png,épico,450,6
shoes,sneakers,Tenis,f,/avatar/shoes-sneakers-f.png,,,
```

`slot` ∈ `hairStyle, hairColor, skin, eyeColor, expression, facial, glasses, hat, top, topColor, pants, pantsColor, shoes, build, accessory, animation, frame`. `base` = `m`, `f` o `both`. Cada PNG se dibuja en un lienzo de 200×340 (transparente, mismo encuadre para todas las piezas) en el orden de capas: `hairStyle, pants, shoes, top, accessory, facial, expression, glasses, hat, frame`, sobre la silueta neutra. Los colores (`skin`, `hairColor`, `topColor`, `pantsColor`, `eyeColor`) solo tiñen la silueta mientras no haya PNG; si el arte final necesita variantes por color, se cargan como piezas con su propio `id`. Una fila con un `id` nuevo agrega la pieza al editor y, si tiene precio, a la tienda. Cubierto por `tests/preview-social/store.test.ts`.

## Mis drinks (contador personal)

Registro **autodeclarado** de bebidas, separado de cualquier ranking (`src/features/preview-social/drinks.ts`, `screen-drinks.tsx`):

- **Automático:** un pedido ONZA suma sus bebidas (la comida no cuenta) con usuario, bar, producto, cantidad y fecha; origen «Pedido ONZA». Un pago fallido no registra nada; una devolución anula los registros del pedido una sola vez (idempotente) y revierte cashback y monedas. «No lo tomé yo» saca un registro del contador sin tocar el pedido.
- **Manual (+ Agregar drink):** sin pago ni comprobante; tipo (cerveza, vino, cóctel, shot, licor, sin alcohol, otra), cantidad libre (solo un máximo técnico de 9.999 por registro), bar opcional, fecha y hora (se permiten fechas pasadas, no futuras), salida, compañía, foto y nota. Se edita y se elimina. Origen «Agregado por mí». No genera cashback, monedas, XP ni transacciones.
- **Duplicados:** al agregar un tipo que ya tiene un pedido ONZA ese día (mismo bar si se indica), se pregunta si es el mismo pedido y, si lo es, no se suma.
- **Compartir:** Drink Story, publicación del feed o tarjeta visual externa; la persona elige qué mostrar (contador, bebida, lugar, foto, compañía, avatar). Las publicaciones guardan solo qué mostrar y se recalculan con los registros actuales. Cada persona decide si sus amigos ven su contador del día y si aparece en el resumen de una salida.
- El total se presenta como «drinks registrados», nunca como consumo verificado, y el contador no entra en ningún ranking.

## Reglas de producto que la maqueta ejemplifica

- Tres saldos separados: **cashback** (1 punto = ₡1, lo fija cada local, canje con tope de 30% del pedido en la maqueta), **Avatar Coins** (solo cosméticos) y **XP** (niveles, rankings; sin valor monetario).
- El XP por pedido es fijo y tiene tope por sesión; los rankings no clasifican por volumen de alcohol (el contador personal existe aparte y no puntúa).
- Un regalo con alcohol exige edad verificada en ambas personas, producto disponible, presencia voluntaria activa y aceptación del destinatario. La UI explica el motivo, pero la regla se vuelve a aplicar en el reductor.
- El código de entrega solo se activa con check-in del destinatario en ese bar.

## Verificación

```bash
npx vitest run tests/preview-social
npm run dev
ONZA_APP=http://127.0.0.1:3000 PLAYWRIGHT_CHROMIUM=/ruta/a/chromium npx playwright test -c playwright.local.config.ts social-preview
```
