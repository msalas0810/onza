# Onza · Revisión defensiva y correcciones (diciembre 2026)

17 de diciembre de 2026 · rama `claude/vigilant-archimedes-p5dana`.

**Alcance.** Revisión de código y comportamiento con **datos ficticios, pagos mock y solo en local** (PGlite en proceso y un Postgres 16 real y desechable). No se tocó producción ni la base alojada `onza-dev`. Este documento es público: no incluye identificadores reales ni detalles explotables. Los detalles sensibles (condiciones exactas, orden de remediación, notas operativas) están en una entrega privada que **no** vive en el repositorio.

Continúa la auditoría de noviembre (`docs/seguridad/auditoria.md`); no la reemplaza.

## 1 · Los cinco escenarios pedidos

| Escenario | Resultado | Prueba |
|---|---|---|
| **Desactivar un bar** (suspendido por el operador, archivado, organización suspendida o cerrada) | **Defecto encontrado y corregido (F1).** Crear pedidos ya estaba bloqueado, pero los pedidos en cola podían **aceptarse** (a mano o por aceptación automática) en un bar desactivado. Ahora se rechazan con el motivo (`VENUE_SUSPENDED`, `ORGANIZATION_SUSPENDED`, `VENUE_UNAVAILABLE`). Lo que ya estaba en curso (listo, entregar, cobrar, cancelar, reembolsar) se puede terminar a propósito. Pausa y cierre normal no cambian. El catálogo público no lista el bar. | `tests/security/venue-deactivation.test.ts` (6) |
| **Revocar a un empleado** | **Correcto.** El acceso cae de inmediato en todas las funciones; un permiso huérfano solo se recupera con una transferencia de un administrador con comprobación física; no se puede dejar a un local sin administrador ni auto-revocarse. | `tests/security/staff-revocation.test.ts` (4) |
| **Recibir dos veces un evento de pago** | **Correcto.** Captura, reembolso y liquidación de monedas son idempotentes, en secuencia y con concurrencia real (8 llamadas simultáneas): un solo cobro, un solo asiento de puntos. Un tiempo de espera tras una captura exitosa se resuelve consultando, sin cobrar de nuevo. | `tests/security/payment-and-delivery-idempotency.test.ts` (8) y `scripts/security/review-concurrency.mjs` |
| **Entregar dos veces un pedido** | **Correcto.** Una sola entrega, un solo cambio de estado, un solo premio de monedas/XP, con dos sesiones simultáneas (9 intentos). | mismos |
| **Restaurar pedidos y archivos desde un respaldo** | **Funciona en el simulacro** (26 comprobaciones): borrado de 3 pedidos y de una carpeta de archivos, restauración parcial desde una base lateral (61 filas en 20 tablas dependientes), restauración total en una base nueva con comparación de privilegios efectivos, y restauración de archivos con manifiesto sha256 y detección de huérfanos en ambos sentidos. Procedimiento en `docs/operacion/restauracion.md`. **No** se probó contra respaldos reales de Supabase. | `scripts/security/restore-drill.mjs` |

## 2 · Correcciones

Migración **072** (`supabase/migrations/202612170072_venue_work_guard_and_reassign.sql`, con `supabase/rollbacks/…down.sql`). Se usó el número 072 porque la 066–071 están reservadas para el PR #56 (POS).

- **F1 · Bar desactivado seguía aceptando pedidos en cola.** `private.venue_block_reason` devuelve el motivo y un envoltorio de `accept_order` lo comprueba antes de delegar (cubre la aceptación manual y la automática).
- **F2 · Reasignar un bar a otra organización dejaba al equipo anterior con acceso heredado.** Ahora se eliminan las membresías heredadas de quienes pertenecían a la organización anterior y la auditoría registra cuántas (`access_removed`).

Sin la 072 en la lista de migraciones, 6 de las 9 pruebas de F1/F2 fallan; con ella, las 9 pasan.

## 3 · Revisión por área

- **Permisos por local.** RLS en todas las tablas públicas; `authenticated` no escribe directo; ninguna función `SECURITY DEFINER` sin `search_path` fijo; las funciones privadas no son ejecutables por `PUBLIC`. En las llamadas entre locales, 19 de 20 quedan cerradas y la restante devuelve falso sin filtrar datos.
- **Sesiones.** La pertenencia de equipo exige sesión Google registrada y sin cambio de contraseña pendiente. Hay una ventana conocida de revocación del JWT (ver §5).
- **Datos sensibles y logs.** Los registros y los caminos de inicio de sesión por contraseña y Google están redactados y no permiten enumerar usuarios. Sin PAN/CVV. El escaneo de secretos del repositorio queda en verde.
- **Límites de acceso.** Ver §5 para los que faltan.

## 4 · Resultados de las pruebas

| Comando | Resultado |
|---|---|
| `npx vitest run` (antes de los cambios) | 126 archivos / 784 pruebas, todas pasan |
| `npx vitest run tests/security` (nuevas) | 5 archivos nuevos, todas pasan |
| `ONZA_PG_BIN=/usr/lib/postgresql/16/bin node scripts/security/review-concurrency.mjs` | 14/14 |
| `ONZA_PG_BIN=/usr/lib/postgresql/16/bin node scripts/security/restore-drill.mjs` | 26/26 |
| `npx tsc --noEmit`, `npx eslint` sobre lo nuevo, `node scripts/audit/scan-secrets.mjs` | sin errores |

Suite completa final: 131 archivos / 810 pruebas, todas pasan (entrada D-2026-12-17-09 de `DIARIO.md`).

**Cómo correr los scripts reales.** Necesitan un Postgres local. Con el de sistema: `ONZA_PG_BIN=/usr/lib/postgresql/16/bin node scripts/security/<script>.mjs` (en `scripts/audit/pg.mjs` se añadió ese modo porque `embedded-postgres` no corre como root).

## 5 · Riesgos pendientes (resumen público)

| ID propuesto | Riesgo | Estado |
|---|---|---|
| R-1 | Ventana de revocación del JWT (hasta ~1 h) porque la comprobación de Google no mira las sesiones de Auth | No se cambió: no se puede validar sin Supabase real |
| R-2 | La conciliación de pagos confía en la bandera y el motivo que da un administrador | Pendiente |
| R-3 | El borrado total de pedidos no tiene papelera y rompe la garantía de solo-añadir del libro de puntos | Pendiente (producto) |
| R-4 | En la compra de monedas, un segundo identificador de proveedor distinto se ignora en silencio y un éxito tardío tras un fallo no deja rastro | Pendiente |
| R-5 | Sin límite por IP en el inicio con Google ni en su ruta de nonce (PEN-039); sin límite en el código de tester del sandbox | Pendiente |
| R-6 | `anon` puede leer columnas internas de locales (hoy nulas en las filas visibles) | Pendiente |
| R-7 | Latencia de revocación en Realtime sin probar | Sin verificar |
| R-8 | Los archivos de Storage no están en el respaldo de la base; el procedimiento propuesto no se probó contra Supabase | Pendiente (PEN-034) |
| R-9 | Sin corrección manual en el libro de puntos ni puntos para ventas de caja sin pedido | Pendiente (producto) |
| — | Pruebas en iPhone y Android reales | PEN-002, sin cambios |

## 6 · Contrato para el otro frente

`docs/contratos/movimientos-de-puntos.md` describe los tres libros (fidelidad, monedas, XP), sus claves de idempotencia, las siete invariantes (I1–I7, con el SQL de comprobación) y qué no debe hacerse. Lo ejercitan `tests/security/points-ledger-contract.test.ts` (5 pruebas).

## 7 · Qué no se verificó

Respaldos reales de Supabase, Realtime, el sitio alojado, iPhone/Android, pagos reales (siguen deshabilitados) y carga a escala de producción.
