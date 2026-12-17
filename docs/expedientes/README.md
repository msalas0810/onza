# Expedientes revisables

Dos expedientes preparados el 2026-12-17 para que una persona los lea, los discuta y decida. **No son asesoría legal, no son comunicaciones con BAC y no cambian el producto.**

| Expediente | Para qué | Quién lo revisa |
| --- | --- | --- |
| [`bac.md`](bac.md) | Trazar el dinero de un pedido de ₡5.000, quién se afilia y cobra, qué API, y si la autorización y la captura separadas están documentadas | Manu (decisión de camino) · BAC (confirmaciones) |
| [`bac-mensaje-unico.md`](bac-mensaje-unico.md) | El mensaje único, **sin enviar**, con las 22 dudas que solo BAC puede contestar | Manu lo envía |
| [`legal-cr.md`](legal-cr.md) | Obligaciones por actor, qué se resuelve antes del piloto, qué puede esperar y qué valida un abogado | Manu · abogado costarricense · contador |
| [`../legal/borradores/`](../legal/borradores/README.md) | Borradores de términos, privacidad, acuerdo con bares, reembolsos y puntos | Abogado |

## Niveles de evidencia
- **Leído** (`[V]` en el expediente legal): contratos de BAC y estudio del BCCR, descargados y leídos completos el 2026-12-17. Las huellas SHA-256 están en `bac.md` §1.
- **Reportado** (`[S]`): resumen de una búsqueda web; el texto oficial de la ley no se leyó (los sitios legales no estaban habilitados en la red de la sesión).
- **Recuerdo del redactor** (`[A]`) y **decisión de producto** (`[P]`).

## Lo que cambió en el entorno para hacerlo
Se agregaron a la red permitida del entorno `Onza` los hosts `www.baccredomatic.com`, `baccredomatic.com`, `www2.baccredomatic.com` y `ayuda.baccredomatic.com`, con aprobación del usuario, **solo para leer documentos públicos**. No se leyó `ayuda.baccredomatic.com` (respondió 403).

## Lo que queda pendiente de terceros
1. **BAC:** contestar `bac-mensaje-unico.md`. Sin su respuesta no se elige entre camino A (afiliación por bar, bloqueada por 3.11) y camino B (Onza como Facilitador).
2. **Abogado costarricense:** las 10 preguntas de `legal-cr.md` §9.3 y la revisión de los cinco borradores.
3. **Contador:** IVA, servicio, factura electrónica de la comisión, tratamiento de puntos.
4. **Manu:** las decisiones marcadas `[DECISIÓN]` (política de pedido no retirado, comisión, camino de pago, si hay invitados en el piloto).
