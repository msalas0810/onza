# ONZA Social · preview interactivo (`/preview/social`)

Maqueta de la capa social de ONZA para revisar producto y diseño. **No es una función implementada**: todo vive en el navegador con datos ficticios.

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
| `avatar.tsx` | Renderizador SVG provisional por capas sobre dos cuerpos base (m/f) |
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

`slot` ∈ `hairStyle, hairColor, skin, eyeColor, expression, facial, glasses, hat, top, topColor, pants, pantsColor, shoes, build, accessory, animation, frame`. `base` = `m`, `f` o `both`. Cada PNG se dibuja en un lienzo de 200×340 en el orden de capas del renderizador. Una fila con un `id` nuevo agrega la pieza al editor y, si tiene precio, a la tienda. Cubierto por `tests/preview-social/store.test.ts`.

## Reglas de producto que la maqueta ejemplifica

- Tres saldos separados: **cashback** (1 punto = ₡1, lo fija cada local, canje con tope de 30% del pedido en la maqueta), **Avatar Coins** (solo cosméticos) y **XP** (niveles, rankings; sin valor monetario).
- El XP por pedido es fijo y tiene tope por sesión; los rankings no usan volumen de alcohol y lo dicen en pantalla.
- Un regalo con alcohol exige edad verificada en ambas personas, producto disponible, presencia voluntaria activa y aceptación del destinatario. La UI explica el motivo, pero la regla se vuelve a aplicar en el reductor.
- El código de entrega solo se activa con check-in del destinatario en ese bar.

## Verificación

```bash
npx vitest run tests/preview-social
npm run dev
ONZA_APP=http://127.0.0.1:3000 PLAYWRIGHT_CHROMIUM=/ruta/a/chromium npx playwright test -c playwright.local.config.ts social-preview
```
