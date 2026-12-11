# Administrar negocio desde el Mega Admin

**Qué es.** Desde *Empresas y locales* el superadministrador pulsa **Administrar negocio** y entra a las **mismas vistas del propietario** (`/panel` para la empresa, `/admin/<local>` para la operación del local). No hay una segunda implementación: la base de datos le da al operador alcance de propietario y las pantallas son las mismas.

**Identidad.** Nunca se usa la cuenta del propietario ni sus credenciales. La sesión es la del operador (Google + segundo factor); la base lo reconoce con `private.is_platform_operator()`.

## Cómo está resuelto

| Capa | Mecanismo |
| --- | --- |
| Local (`/admin/<local>`, `/barra`, RLS de menú, plano, entrega, fidelización, equipo) | `private.is_staff` ya incluía al operador (`is_onza`). Sin cambios. |
| Empresa (`/panel`, `org_*`) | Migración **064**: `org_role` devuelve `owner`, `org_scope` devuelve toda la empresa, `org_venue_access` permite el local y `org_my` lista todas las empresas con `operator: true`. Solo si `is_platform_operator()`. |
| Alta de personal (`team_attach`) | Migración **065**: reconoce al operador por su cuenta registrada. |
| Interfaz | Botón **Administrar negocio** (`manage-business.ts`), franja «Modo administrativo» con **Volver al Mega Admin** en `/panel` y en el portal del local, selector de empresa/local del propio panel. |
| Bitácora | Cada acción del operador queda con quién, qué negocio, cuándo y antes/después: `private.admin_versions` (venues, categorías, productos, fidelización, economía, facturación), `platform_audit` por las RPC `org_*`/`platform_*` y por el disparador `operator_change_audit` (membresías, puntos de entrega, planos, ajustes sociales, stock). |
| Sincronización | Misma fuente de datos: no se copia nada. Propietario, consumidor, menú público y mapa leen las mismas tablas. |

**No se amplía ningún permiso** de propietarios, empleados ni otros roles: todas las ramas nuevas exigen `is_platform_operator()`.

## Paridad y cómo mantenerla

`src/features/platform/owner-parity.ts` clasifica cada RPC del panel del propietario. `tests/platform/owner-parity.test.ts` falla si alguien agrega una RPC al panel del propietario sin clasificarla (y si queda una entrada obsoleta). Al agregar una capacidad nueva al propietario: protegerla con `org_*` o `is_staff` (ambos ya incluyen al operador), registrarla ahí y listo.

## Límites conocidos

- Datos financieros históricos (pagos, reembolsos): no se editan; se corrigen con cancelación/reembolso desde el local. El borrado total de pedidos (063) rechaza cobros reales.
- Las acciones sensibles de la plataforma siguen pidiendo segundo factor reciente (15 min); las del panel del propietario usan la sesión normal.
- Locales sin empresa: «Administrar negocio» abre `/admin/<local>` (no existe panel de empresa).
- No se probó en navegador con una sesión real de operador (Google + TOTP no se pueden simular en CI); la autorización se probó en PGlite y contra `onza-dev` con claims simulados dentro de transacciones revertidas.
