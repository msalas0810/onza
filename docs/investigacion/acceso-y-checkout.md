# Acceso, alta y compra como invitado: investigación breve (2026-12-06)

Búsqueda acotada para decidir cómo entra una persona a Onza desde el QR de la mesa. No es un estudio con usuarios: son fuentes
públicas (investigación de usabilidad y páginas de proveedores de pedido en mesa). Las cifras de proveedores son autodeclaradas.

## Lo que dicen las fuentes

1. **Obligar a crear cuenta hace perder pedidos.** Baymard: el 19 % de las personas encuestadas en EE. UU. abandonó una compra en
   los últimos tres meses porque no quería crear una cuenta. Su informe de 2017, encargado por Amazon Pay, habla del 37 % y de
   10–30 % más de conversión sin cuenta obligatoria (tomar con cautela). Además, el 62 % de los sitios no muestra la compra como
   invitado como la opción más visible.
   - https://baymard.com/blog/reduce-cart-abandonment
   - https://baymard.com/research-articles/make-guest-checkout-prominent
   - https://pay.amazon.com/blog/the-baymard-report-series-how-forcing-sign-ups-drives-down-sales
2. **La cuenta se ofrece después del valor, con beneficios concretos.** Baymard recomienda ofrecer la cuenta en la confirmación
   del pedido y no antes, y advierte que «beneficios» vagos casi no sirven: hay que decir cuáles.
   - https://baymard.com/blog/delayed-account-creation
   - https://baymard.com/blog/order-confirmation-page
3. **El pedido en mesa de la competencia es web, sin app ni cuenta.** QikServe (The Access Group), SumUp, Tableside Order & Pay de
   DoorDash (ex Bbot) y Storekit anuncian «sin descargar nada, sin cuenta»; Toast Mobile Order & Pay funciona desde el navegador
   del teléfono.
   - https://www.theaccessgroup.com/en-gb/hospitality/software/digital-ordering/qr-code-ordering-system/
   - https://www.sumup.com/en-ie/order-and-pay/
   - https://merchants.doordash.com/en-us/products/tableside-order-and-pay
   - https://storekit.com/our-products/pay-at-table
   - https://support.toasttab.com/en/article/Mobile-Order-and-Pay-Overview?lang=en_US
4. **Contraseñas en el teléfono: dejar verlas.** La guía de formularios de inicio de sesión de web.dev pide un botón para mostrar
   la contraseña, `autocomplete="current-password"` / `"new-password"` y formularios separados para entrar y para crear cuenta.
   Fuentes secundarias citan a Nielsen Norman Group en la misma línea: enmascarar no agrega seguridad y produce fallos de ingreso.
   - https://web.dev/articles/sign-in-form-best-practices
   - https://web.dev/learn/forms/identity
   - https://cxl.com/blog/password-ux/

## Cambios concretos en Onza

| # | Cambio | Por qué (fuente) | Dónde |
|---|---|---|---|
| 1 | El invitado sigue disponible desde el QR, como acción **secundaria** visible debajo de las opciones con cuenta, con su consecuencia escrita («Pedís y retirás igual. Sin puntos…») | 1, 3: forzar cuenta pierde pedidos y la competencia no la pide | `/acceso`, `guest-entry.tsx` |
| 2 | **«Crear cuenta» y «Entrar» separados.** Una contraseña equivocada ya no crea una cuenta nueva por error | 4 | `auth-form.tsx` |
| 3 | La cuenta se ofrece **con su beneficio** («acumulás puntos y ves tus pedidos en cualquier teléfono») y otra vez **después de pedir** (`JoinRewards` en el pedido, ahora directo a «Crear cuenta»). Los pedidos del invitado pasan a la cuenta | 2 | `/acceso`, `join-rewards.tsx`, `claim_guest_orders` |
| 4 | Entrar con **correo o @usuario**, contraseña con **mostrar/ocultar** (44 × 44 px) y el mismo error genérico para usuario inexistente o contraseña errónea | 4 + regla de no revelar qué cuentas existen | `/api/auth/password`, migración 060 |
| 5 | **Alta en tres pasos** cortos (nombre y apellido → @usuario con disponibilidad en vivo → fecha de nacimiento y condiciones), sin teléfono obligatorio y retomable. Al terminar vuelve al QR de la mesa | 2: pedir solo lo necesario y no bloquear el valor | `/onboarding` |

## Lo que no se hizo y por qué

- **Pago con tarjeta o Apple Pay en la web:** las referencias cobran en la mesa, pero Onza no tiene procesador. Falta el acuerdo con
  BAC: ver `docs/pagos-bac.md`, «Para cobrar de verdad hace falta». Mientras tanto la pantalla dice «Demostración: Onza no cobra nada».
- **Apple:** el botón queda visible como «Próximamente» hasta configurar el proveedor.
