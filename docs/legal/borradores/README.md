# Borradores legales de Onza

> **BORRADORES. No están revisados por un abogado y no están publicados.** Ninguno reemplaza lo que hoy muestra `/policies` ni cambia `TERMS_VERSION` o `PRIVACY_VERSION` (`src/lib/legal.ts`). Se publican solo después de que un abogado costarricense los revise y firme, con una versión nueva y la pantalla «Actualizamos las condiciones» (R5 del blueprint).

| Documento | Para quién | Estado |
| --- | --- | --- |
| [`terminos.md`](terminos.md) | Clientes | Borrador v0 |
| [`privacidad.md`](privacidad.md) | Clientes y equipos | Borrador v0 |
| [`reembolsos-y-cancelaciones.md`](reembolsos-y-cancelaciones.md) | Clientes (se enlaza desde el checkout) | Borrador v0 |
| [`puntos.md`](puntos.md) | Clientes | Borrador v0 |
| [`acuerdo-bares.md`](acuerdo-bares.md) | Cada bar, firmado | Borrador v0 |

## Convenciones
- `[CORCHETES]` son datos que faltan o decisiones por tomar. Nada está inventado como dato real: no hay razón social, cédula ni correos de Onza en el repo.
- `[DECISIÓN]` marca una elección comercial que no corresponde al abogado ni a la IA.
- `[ABOGADO]` marca un punto que **debe** resolver un abogado costarricense.
- `[SOLO CON PAGO EN LÍNEA]` marca un texto que se activa únicamente si algún día Onza cobra; **hoy no cobra** y el pago real está apagado (`REAL_PAYMENTS_ENABLED=false`).
- Los plazos (5 minutos para aceptar, 20 para retirar, cancelación solo antes de aceptar) son los del producto actual; si el producto cambia, cambia el texto.
- Escritos en voseo, como el resto de la interfaz (`AGENTS.md`: UI en español).

## Lo que estos textos dicen y el producto debe cumplir
1. Onza es una plataforma; **el bar vende y entrega**, con su patente.
2. **Onza no cobra** en el piloto; el pago es en el local.
3. La edad se declara y **se verifica en la entrega**; hoy el producto no registra esa verificación (`docs/expedientes/legal-cr.md` §3).
4. Los puntos no son dinero.
5. El borrado de cuenta es real, no una promesa.

Si el producto no cumple alguno de estos puntos el día de publicar, **no se publica el texto**: se cambia el producto o el texto.

## Relación con los expedientes
- `docs/expedientes/legal-cr.md`: obligaciones por actor y matriz de «antes / después / abogado».
- `docs/expedientes/bac.md`: dinero, contracargos, devoluciones.
