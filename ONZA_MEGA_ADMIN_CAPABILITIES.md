# Onza · Capacidades del Mega Admin (operador de plataforma)

Fecha: 2026-12-11.

## Identidad y acceso

- Un único operador por trigger (048): su correo está en `private.platform_operators`. Entra con Google; lo sensible exige TOTP (052, `platform_mfa_optional` retirado).
- Rutas `/admin/*` (empresas, establecimientos, pedidos, clientes, historial, auditoría, finanzas, economía, avatares, moderación, usuarios, seguridad). Responden 404 a cualquier otra cuenta (comprobado en vivo, PEN-052).
- **Nunca usa las credenciales del dueño.** Opera con su propia cuenta y cada cambio queda a su nombre.

## Qué puede hacer

| Área | Capacidad | Dónde | Evidencia |
|---|---|---|---|
| Empresas y locales | Crear, suspender, reactivar, asignar locales, invitar personal | `/admin/empresas`, `/admin/establecimientos`, RPC `platform_*` (50 funciones) | Pruebas `tests/db/platform-*.test.ts` |
| Panel de cualquier empresa | Entrar como `owner` de cualquier empresa | 065 (`org_role`, `org_venue_access`, `org_my`) | Recuperada de `onza-dev`; pruebas existentes de plataforma |
| Caja de cualquier local | Nivel 4: abrir turnos, cobrar, autorizar, configurar terminales, ajustes, catálogo de caja, insumos, conciliación, asistencia | `private.pos_level` → 4 para el operador | `tests/db/pos.test.ts` › «el Mega Admin opera la caja de cualquier local con su propia cuenta y queda auditado» |
| Pedidos digitales | Ver, intervenir y borrar pedidos de prueba con auditoría | `/admin/pedidos`, 063 `platform_order_delete` | Pruebas de plataforma |
| Auditoría | Leer `platform_audit` | `/admin/auditoria`, `/admin/historial` | — |

## Rastro de auditoría

- `private.operator_change_audit()` (065, corregido en 067) escribe en `platform_audit` cada `insert/update/delete` del operador en tablas del local, con antes y después.
- **067 redacta** las claves que coinciden con `token|secret|hash|pin|password` antes de guardar (antes se guardaba `token_hash` de invitaciones). Prueba: `platform-rpc.test.ts` comprueba que el JSON de auditoría no contiene «token».
- Las acciones de caja además pasan por `private.pos_audit` (actor, local, acción, detalle, quién autorizó).
- `cash_movements`, `pos_refunds`, `inventory_movements` y `pos_settlements` son append-only por trigger (`private.audit_append_only`), igual que la auditoría existente: ni el operador puede editarlos ni borrarlos por la API.

## Correcciones de registros financieros

Un cobro, una devolución o una liquidación confirmados **no se editan**. Se corrigen con:

- `tender_void` (anular un cobro mal registrado, con motivo y gerencia) o `refund` (devolución contra un cobro).
- `settlement_record` nueva: la conciliación toma la última declaración y cuenta las correcciones.
- `pos_time_adjust` para asistencia (motivo obligatorio, auditado).
- Inventario: movimientos compensatorios (`inventory_count`, `inventory_waste`), nunca edición de existencias.

## Lo que no puede

- Cobrar con tarjeta real: todas las pasarelas están bloqueadas (`registry.ts`).
- Ver PAN, CVV ni expiración: no se guardan en ninguna tabla; las referencias que parecen tarjeta se rechazan.
- Tener un segundo operador con alcance limitado: no implementado (PEN-062).
