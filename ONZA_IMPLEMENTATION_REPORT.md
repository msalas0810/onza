# Onza · Informe de implementación POS

Fecha: 2026-12-11 · Rama `claude/compassionate-feynman-rp7d7p` · Base `main` (`d57dcb9`) · Auditoría de partida: `e409801`.

## Resumen

Onza pasó de no tener venta presencial a tener una **caja completa en el navegador**, sobre los mismos motores de catálogo, stock, roles, auditoría y fecha de negocio que el pedido digital:

- turnos de caja con arqueo;
- cuentas por mesa o con nombre;
- pagos mixtos y parciales;
- propinas, servicio, descuentos, cortesías y anulaciones con autorización por PIN;
- devoluciones;
- modificadores y pantalla de cocina por estación;
- insumos, recetas y costeo;
- conciliación de cobros;
- asistencia y señales para revisar.

Todo queda auditado e idempotente, y se probó con pruebas de base de datos, unitarias, E2E contra el simulador local y capturas.

**No se aplicó a ningún entorno alojado.** Las migraciones 066–071 están pendientes en `onza-dev`: la API de gestión respondió 401 a esta sesión y la política del repo es aplicar antes de publicar. La caja **no reemplaza** a un POS fiscal: no hay factura electrónica ni modo sin conexión.

## Commits

| Commit | Contenido |
|---|---|
| `5dbfbb9` | Fase 0: migraciones recuperadas de `onza-dev` (058, 061, 063, 065), listas de migraciones y rollback de 063 |
| `1ccec28` | 067: la auditoría del operador ya no guarda `token_hash` ni otros secretos |
| `68abbab` | 066: núcleo de caja (28 RPC), terminal, cobro, autorizaciones, recibo, panel de caja, ruta `/api/pos/commands` |
| `a242056` | 068: modificadores, SKU/código de barras/CABYS, estaciones, pantalla de cocina |
| `6b48ba6` | 069: insumos, recetas, recepción con costo ponderado, merma, conteo, `/panel/insumos` |
| `9a679b9` | 070: conciliación de cobros; registro de pasarelas (BAC, Omvo Pay, PowerTranz) bloqueadas |
| `d9e938d` | 071: asistencia con jornada nocturna, correcciones con motivo, señales por persona |
| `6f6b69a` | Arreglos encontrados en el navegador: primera caja desde la terminal, la mesa se conserva al pagar, insignias de cocina. E2E y capturas |
| (este) | Documentación, checklist actualizada, diario |

## Fases del pedido y lo que se hizo

| Fase | Pedido | Resultado |
|---|---|---|
| 0 · Estabilización | Brecha `onza-dev`/diario, migraciones faltantes, pruebas | Reset de `onza-dev` confirmado como intencional (no se restauraron datos falsos). 4 migraciones recuperadas desde las sentencias registradas en `schema_migrations`. Suite completa en verde |
| 1 · Arquitectura y módulos | Consumer/Business/POS/Connect/Mega Admin; módulos por local | `venue_modules` por local; superficie POS en `/staff/[venueId]/{caja,kds}`; panel por grupos. Suscripción por módulo y Connect: no |
| 2 · Caja | Turnos, cuentas, pagos, propinas, descuentos, anulaciones, devoluciones, recibos | Hecho (066). Recibo digital imprimible, no fiscal |
| 3 · Mesas y cocina | Mesas, división, unión, transferencia, KDS, estaciones, modificadores | Hecho (066, 068). Plano de mesas existente reutilizado; sin reservas ni lista de espera |
| 4 · Catálogo | SKU, barras, impuestos, variantes, promociones | SKU/barras/CABYS, impuestos y servicio, modificadores. Happy hour, combos y precios por horario: no |
| 5 · Inventario | Recetas, mermas, físico vs teórico, costos | Hecho (069). Botellas abiertas, barril y balanzas: no |
| 6 · Pagos | BAC, Omvo Pay, PowerTranz, conciliación | Registro de cobros externos y conciliación (070). Pasarelas **bloqueadas** con sus bloqueadores; nada inventado |
| 7 · Facturación CR | Hacienda | Solo CABYS por producto. Emisión **bloqueada** (proveedor/certificado) |
| 8 · Compras y finanzas | Proveedores, órdenes, flujo | Recepción con costo y proveedor en texto. Órdenes de compra y flujo de caja de empresa: no |
| 9 · Personal y pérdidas | PIN, MFA, asistencia, alertas | PIN de autorización, asistencia, señales que no acusan (071). MFA del equipo sin cambios (Google; TOTP del operador ya existía) |
| 10 · CRM, eventos, Connect, offline, hardware | | Sin cambios funcionales. Hardware clasificado en teórico/simulado/verificado |
| 11 · IA | Último | No iniciado: sin datos suficientes, no se generan predicciones |

## Seguridad y dinero

- Precio, impuesto, servicio, totales, nivel y local se calculan o comprueban en la base. El navegador solo envía ids, cantidades y montos de cobro que la base valida contra el saldo.
- Cada comando de dinero lleva bloqueo de fila e idempotencia por clave (`private.pos_commands`), y queda en la auditoría con quién autorizó.
- Un invitado o un cliente autenticado tienen nivel 0. Las membresías de empresa exigen Google.
- Las referencias que parecen un número de tarjeta se rechazan (`CARD_DATA_FORBIDDEN`). No se guarda PAN, CVV ni expiración.
- `PAYMENT_PROVIDER=mock` y `REAL_PAYMENTS_ENABLED=false` sin cambios. Las tres pasarelas reales devuelven `PROVIDER_NOT_CONFIGURED`.
- `private.pos_level` revocado a `public`/`anon`. La auditoría del operador redacta secretos (067).
- Los PIN se guardan con sal y hash, rechazan secuencias triviales y se bloquean 15 minutos tras 5 errores.

## Defectos encontrados y corregidos durante la verificación

1. Tras crear la primera caja, la hoja de apertura no aparecía (la terminal salía de los datos iniciales, no del tablero actualizado).
2. Un administrador histórico, sin empresa, no podía crear la primera caja porque no entra al panel. Se agregó la creación desde la propia terminal, solo para gerencia.
3. Al pagar una mesa se perdía su `spot_id`, y con él el historial y la cocina. Ahora se conserva y la mesa queda libre.
4. La auditoría del operador (065, recuperada) guardaba `token_hash` de invitaciones (067).
5. Las insignias de la pantalla de cocina se desbordaban.

## Riesgos residuales

- Concurrencia real con varias conexiones sin probar: PGlite usa una sola conexión. El orden de bloqueo está documentado. Falta correrlo en CI con Docker.
- Sin modo sin conexión: una caída de red detiene la caja.
- La cocina consulta cada 5 s en lugar de usar Realtime. Es más simple y robusto ante cortes, pero cuesta más solicitudes.
- Los favoritos de caja son por dispositivo (localStorage).
- La pantalla de cocina muestra solo cuentas de caja. Los pedidos digitales siguen en `/staff/[venueId]`.
- Los modificadores existen solo en caja. El cliente todavía no los ve en su pedido digital.

## Documentos de esta entrega

`ONZA_POS_MASTER_CHECKLIST.csv` · `ONZA_POS_READINESS_REPORT.md` · `ONZA_ARCHITECTURE_FINAL.md` · `ONZA_TEST_RESULTS.md` · `ONZA_DEPLOYMENT_GUIDE.md` · `ONZA_INTEGRATIONS_DIRECTORY.md` · `ONZA_EXTERNAL_DEPENDENCIES.md` · `ONZA_HARDWARE_COMPATIBILITY.md` · `ONZA_OPERATING_COSTS.md` · `ONZA_USER_ROLES_MATRIX.md` · `ONZA_MEGA_ADMIN_CAPABILITIES.md` · `ONZA_API_DOCUMENTATION.md` · `DIARIO.md` (D-2026-12-11-01 a -03). Los documentos de auditoría (`ONZA_POS_AUDIT.md`, `ONZA_POS_GAP_ANALYSIS.md`, `ONZA_POS_ARCHITECTURE_CURRENT.md`, `ONZA_POS_ROADMAP.md`) se incorporan sin cambios como referencia del estado anterior.
