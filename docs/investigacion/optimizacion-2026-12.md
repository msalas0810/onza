# Optimización de Onza: rendimiento, componentes, backend e investigación (2026-12-08)

Revisión completa de la app pedida por Manu: pantallas, botones y contenedores repetidos, rendimiento, lógica, backend y comparación con apps similares. Entrada en el diario: D-2026-12-07-04.

## 1. Resultado medido

JavaScript que descarga cada pantalla antes de ser interactiva (layout + página, gzip), calculado de los manifiestos de `next build` antes (`1a09684`) y después de esta rama. Script de medición: suma los `entryJSFiles` de `page_client-reference-manifest.js`.

| Pantalla | Antes | Después | Cambio |
| --- | ---: | ---: | ---: |
| Portada `/` | 140 KB | 25 KB | −82 % |
| Menú del local `/v/[slug]` | 190 KB | 44 KB | −77 % |
| Detalle de producto `/v/[slug]/p/[id]` | 138 KB | 24 KB | −83 % |
| Carrito `/cart` | 169 KB | 121 KB | −28 % |
| Checkout | 197 KB | 149 KB | −24 % |
| Pedido `/orders/[id]` | 197 KB | 149 KB | −24 % |
| Cola de la barra `/staff/[venueId]` | 203 KB | 155 KB | −24 % |
| Operación del local `/admin/[venueId]` | 229 KB | 181 KB | −21 % |
| **Promedio de las 67 pantallas** | **152 KB** | **76 KB** | **−50 %** |

Lo que se sacó del camino crítico no desaparece del todo: el cliente de Supabase se descarga después de hidratar, en un momento ocioso, y GSAP + Lenis solo en escritorio. En teléfono (el caso principal) GSAP y Lenis ya no se descargan nunca (comprobado con Playwright en emulación de iPhone 13).

## 2. Qué se cambió y por qué

### Rendimiento

1. **Scroll suave solo donde sirve.** `SmoothScroll` vivía en el layout e importaba GSAP + ScrollTrigger + Lenis en todas las pantallas (44 KB gzip). Lenis no suaviza el toque, así que en teléfonos era peso muerto. Ahora se importa de forma diferida, solo con puntero fino (mouse/trackpad) y sin «reducir movimiento». La decisión de D-2026-11-30-06 (usar Lenis) se mantiene en escritorio.
2. **Supabase fuera del arranque.** `AuthSync` (sincroniza la sesión entre pestañas) importaba el cliente de Supabase (68 KB gzip) en el layout. Ahora lo carga en `requestIdleCallback`. Las pantallas que lo necesitan de verdad (pedidos en vivo, formularios de acceso) lo siguen trayendo.
3. **Esquemas de validación aparte.** Las etiquetas y ayudantes puros (`spotText`, `statusLabels`, `SLOTS`…) vivían en el mismo archivo que los esquemas zod. Como `z.object(...)` se ejecuta al cargar el módulo, el empaquetador no puede descartarlo: importar una etiqueta arrastraba zod entero (32 KB gzip) al menú del local. Ahora los esquemas están en `features/{orders,delivery,game}/schemas.ts` y `types.ts` solo tiene tipos y funciones puras.
4. **Un solo reloj por pantalla.** `useNow` (en `src/lib/use-now.ts`) comparte un `setInterval` por intervalo con `useSyncExternalStore`. Antes, cada pedido del panel del local creaba su propio temporizador de 30 s, y la cola, el panel «Ahora» y el detalle tenían cada uno su copia de `useNow`/`minutesSince`.
5. **Formateadores cacheados.** Construir `Intl.NumberFormat`/`DateTimeFormat` es caro; `Price` creaba uno por render y la lista de entregados uno por fila.

### Consistencia visual y código repetido

1. **Dinero, números y fechas en un solo módulo** (`src/lib/format.ts`). Había cuatro formas de escribir colones: `Price` con `Intl`, `formatCrc` con `toLocaleString`, dos copias locales y una en lo social con **puntos** como separador (`₡4.500` frente a `₡4 500` en el resto de la app). Ahora todo pasa por `formatCrc`.
2. **Corrección de hora.** Las páginas del servidor formateaban fechas con `toLocaleString()` sin zona: en Cloudflare Workers (UTC) mostraban la hora 6 h adelantada respecto de Costa Rica y no coincidían con lo que pintaba el navegador. Todos los formateadores fijan `America/Costa_Rica`. Hay prueba unitaria (`tests/lib/format.test.ts`).
3. **Primitivas nuevas:** `ButtonLink` (enlace con aspecto de botón) y `SelectField` (lista desplegable con etiqueta, ayuda y error, igual que `TextField`).
4. **Reemplazos:** 64 botones y enlaces con `className="btn …"` escritos a mano → `Button`/`ButtonLink`; 12 campos de texto y 21 listas desplegables escritos a mano → `TextField`/`SelectField`; 3 avisos → `Notice`. Cuatro enlaces internos usaban `<a>` y recargaban la página entera; ahora navegan sin recargar.

### Backend

- **Migración 062** (`supabase/migrations/202612080062_rls_initplan.sql`, renumerada desde 061 porque `dev` ya aplicó otra 061): las cinco políticas RLS que el asesor de Supabase marcó con `auth_rls_initplan` evalúan `auth.uid()`/`auth.jwt()` una vez por consulta en vez de una vez por fila. `orders_read` es la más caliente: la usan la lista de pedidos del cliente y cada evento de Realtime. Mismo significado; prueba en `tests/db/rls-initplan.test.ts`. **No está aplicada en `onza-dev`** (ver §5).
- **Índices:** los de las consultas calientes ya existen (`orders_queue`, `products_menu`, `items_order`, `orders_customer`, `orders_deadline_open`). El asesor lista 43 llaves foráneas sin índice; casi todas en tablas de registro o en rutas de borrado poco frecuentes. Agregarlas en bloque encarece cada escritura sin beneficio medido, así que no se hizo. Si alguna consulta concreta se vuelve lenta, se indexa esa.

## 3. Investigación: apps similares y tendencias

Fuentes consultadas el 2026-12-08. La mayoría son de proveedores que venden estos productos: sirven como dirección, no como estudio independiente.

| App | Qué hace bien | ¿Onza lo tiene? |
| --- | --- | --- |
| Toast Mobile Order & Pay | QR único por mesa que enruta el pedido; preautorización; SMS al estar listo | QR por mesa y aviso en pantalla: sí. Preautorización: depende de BAC (PEN-006) |
| Sunday | Pagar en la mesa en segundos, propina sugerida, dividir la cuenta | No: Onza cobra por pedido. Propina y división: no |
| me&u (Mr Yum) | Sin descargar app, pedido en menos de 10 s | Sí: web, sin app |
| Dines / Pepper (pubs del Reino Unido) | Bebidas a la barra y comida a cocina, automático | Estaciones separadas: no (PEN-043) |
| Starbucks | Menú intuitivo, pago simple, recompensas, repetir pedido | Recompensas: base hecha. Repetir pedido: no |

Patrones que se repiten en las fuentes:

1. **El pago es donde más se abandona.** Billeteras (Apple Pay, Google Pay) y tarjeta guardada convierten el pago en un toque. En Onza depende del proveedor real (PEN-006).
2. **Estado visible del pedido.** Una barra de progreso o un aviso al estar listo «hace una gran diferencia». Onza ya lo tiene en vivo, con QR.
3. **No empezar de cero.** El cliente frecuente quiere repetir su ronda.
4. **Sin app.** QR → menú en el navegador. Onza ya funciona así.
5. **Rendimiento en Next.js 16:** componentes del servidor por defecto, islas de cliente pequeñas, librerías pesadas fuera del cliente. Es lo que se aplicó acá.

Fuentes:

- [Toast — Mobile Order & Pay Overview](https://support.toasttab.com/en/article/Mobile-Order-and-Pay-Overview?lang=en_US)
- [Toast — integración con Sunday](https://pos.toasttab.com/integrations/sunday)
- [CB Insights — Mr Yum vs Sunday](https://www.cbinsights.com/compare/mr-yum-vs-sunday-2)
- [Eat App — pay at table, guía](https://restaurant.eatapp.co/blog/pay-at-table-restaurant-technology-the-complete-guide)
- [Pepper — mobile ordering en el Reino Unido, 2026](https://www.pepperhq.com/blog/the-state-of-mobile-ordering-in-uk-hospitality-what-operators-need-to-know-in-2026)
- [Dines — pedidos para pubs y bares](https://dines.co.uk/pubs-and-bars)
- [Paytronix — principios de UX](https://www.paytronix.com/blog/ux-principles)
- [Flipdish — guía de apps de restaurante](https://www.flipdish.com/resources/blog/restaurant-mobile-app-guide)
- [Built In — lecciones de UX de la app de Starbucks](https://builtin.com/articles/starbucks-mobile-loyalty-rewards-order-payment)
- [Next.js — production checklist](https://nextjs.org/docs/app/guides/production-checklist)

## 4. Recomendaciones (no hechas: piden decisión o una etapa aprobada)

Producto, en orden de impacto (cada una necesita el visto bueno de Manu; AGENTS pide construir solo el MVP descrito):

1. **«Repetir ronda»** en Pedidos: llena el carrito con un pedido anterior; el servidor vuelve a cotizar precios y disponibilidad, así que no toca la regla de montos. Es la función de recompra más citada.
2. **Propina** en el checkout: Sunday y Toast la usan como argumento de venta. Necesita reglas con BAC y con el local.
3. **Estaciones** barra/cocina (PEN-043).
4. **Dividir la cuenta** entre amigos: encaja con lo social de `dev`, pero cambia el modelo de cobro.

Código:

1. **Lo social tiene su propio sistema visual** (`sx-btn`, `sx-card` en `social-ui.css`, 145 líneas, y 60+ botones crudos en `src/features/social-ui`). Es la duplicación más grande que queda. No se tocó en `main` porque lo social vive en `dev` y chocaría con los cambios de esa rama: conviene unificarlo con las primitivas **en `dev`**.
2. **`features/social/types.ts`** mezcla esquemas y etiquetas igual que los que se separaron; se arregla junto con el punto anterior.
3. **Archivos de más de 1000 líneas:** `staff/components/queue.tsx` y `admin/components/admin-panel.tsx`. Partirlos por sección facilita mantenerlos (no cambia el peso).
4. **`zod/mini`** en el cliente bajaría otros ~25 KB en checkout, pedidos y la cola. Cambia la sintaxis de todos los esquemas: mejor como etapa propia, con pruebas.

Seguridad (asesor de Supabase, sin cambios en esta sesión):

- `auth_leaked_password_protection` apagado: activarlo en *Authentication → Passwords* (ya está en PEN-048).
- `public.staff_password_login_enabled()` se puede ejecutar como `anon`: es a propósito (la pantalla de acceso del equipo lo consulta) y solo devuelve un booleano.
- 168 funciones `SECURITY DEFINER` ejecutables por `authenticated`: es el diseño de comandos por RPC, y cada una valida rol y local adentro. No es un hallazgo nuevo.
- Inicio de sesión anónimo encendido: es el modo invitado vigente.

## 5. Pendiente de una persona

- **Aplicar la 061 en `onza-dev`** antes de fusionar a `main` (la guía dice aplicar antes del merge). Es aditiva y reversible, pero cambia la base compartida: no se aplicó sin confirmación.
- Probar en un iPhone real que el scroll y los toques se sienten igual (PEN-002).
