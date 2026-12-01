# Mega Admin 2.0 — auditoría, arquitectura y hoja de ruta

> Estado al 2026-12-01 (D-2026-12-01-01). Este documento separa **lo que existe y funciona** de **lo que falta**. Una fila con «Falta» no tiene pantalla ni botón en el panel: no se muestran módulos decorativos.
>
> El diseño de acceso (operador único por correo, segundo factor para acciones, 404 para cualquier otra cuenta, auditoría) sigue siendo el de `docs/negocio/mega-admin.md`.

## 1. Auditoría: qué existía antes de esta etapa

| Módulo pedido | Antes de 2.0 | Dónde |
| --- | --- | --- |
| 1. Dashboard | Resumen de 30 días: empresas, locales, pedidos, gráfico por día y por empresa | `/admin`, RPC `platform_overview` |
| 2. Empresas y sucursales | Lista con filtros, ficha, edición, estados (suspender, cerrar), borrado protegido, alta guiada de 4 pasos (empresa → local → propietario → confirmación) con QR e invitación, invitaciones por rol y local, facturación por empresa | `/admin/empresas`, `/admin/establecimientos`, `/admin/nueva-empresa`, migraciones 034–035 y 040 |
| 3. Catálogo | Menú del local **en solo lectura** para la plataforma (lo edita el dueño en `/panel`); inventario anti-sobreventa; catálogo de avatares con importación CSV | `platform_venue_menu`, `/admin/avatares` (antes `/onza/catalogo`), migración 039 |
| 4. Pedidos | Solo el panel de cada local; la plataforma veía «pedidos recientes» en la ficha de empresa | — |
| 5. Finanzas | KPIs del periodo, planes y comisiones editables, facturas internas (generar, emitir, cobrar, anular), transacciones globales, conciliación por local | `/admin/finanzas`, migraciones 040–041 |
| 6. Clientes | Lista de consumidores (correo, usuario) dentro de «Usuarios»; suspender y borrar cuentas | `/admin/usuarios`, acción `user` |
| 7. Puntos y cashback | Reglas por local, campañas con presupuesto, libro de puntos de solo inserción, canje en el checkout, referidos | migraciones 028 y 042, panel del local, `/admin/economia` |
| 8. Gamificación | XP, niveles, insignias, monedas, campañas de juego, ranking de amigos, moderación de historias | migraciones 029–031, `/admin/economia`, `/admin/moderacion` (antes `/onza/*`, que ahora redirige) |
| 9. Marketing | Campañas de puntos y de juego (multiplicadores). Sin envío (push/correo) ni cupones | ídem; PEN-043 |
| 10. Analytics | Resumen global y por empresa; informes financieros por local | `platform_overview`, `org_finance_report` |
| 11. Soporte | No existía | — |
| 12. Sistema | Usuarios (miembros, consumidores, operadores), auditoría de solo inserción, segundo factor | `/admin/usuarios`, `/admin/auditoria`, `/admin/seguridad` |
| 13. Historial y recuperación | Solo la auditoría (qué acción, quién, cuándo; sin valores para restaurar) | `platform_audit` |
| Navegación | Barra lateral plana de 9 enlaces, sin búsqueda, sin migas, sin deshacer | `platform-shell.tsx` |

## 2. Arquitectura definitiva

```
┌ Barra lateral permanente (módulos agrupados; en móvil, botón «Menú») ─┐
│ ┌ Encabezado global (fijo) ─────────────────────────────────────────┐ │
│ │ ← →  [ Buscar en toda la plataforma… Ctrl+K ]   ↶ ↷               │ │
│ │ Mega Admin › Grupo › Sección › Registro          (migas)          │ │
│ └───────────────────────────────────────────────────────────────────┘ │
│   Espacio de trabajo: página del servidor + islas interactivas         │
└────────────────────────────────────────────────────────────────────────┘
```

- **Páginas orquestan, la base decide.** Cada página es un componente de servidor que pasa por `requirePlatformPage` y llama a una RPC `platform_*` con la sesión del operador. Las RPC comprueban al operador (`private.require_platform`), validan y auditan. La interfaz nunca envía totales, roles ni estados en los que confiar.
- **Enlaces directos a todo.** Cada subsección es una URL (`/admin/pedidos/<id>`, `/admin/historial/<versión>`, `?tab=papelera`), y los filtros de las tablas viven en la URL (`?p_q=…&p_f_status=…`). Atrás/adelante del navegador funcionan; los botones del encabezado son atajos al historial del navegador.
- **Componentes reutilizables** (`src/features/platform/components/`):
  - `PlatformShell` + `AdminNav` + `AdminHeader`: marco único. El mapa de módulos está en `src/features/platform/nav.ts`; solo lista pantallas que existen.
  - `DataTable`: búsqueda, filtros por columna, orden, paginación y exportación CSV (con protección contra fórmulas) de lo que se ve. Columnas declarativas y serializables (texto, número, dinero, fecha, insignia, enlace).
  - `VersionCompare`: comparador antes / después / actual con restauración total o por campo.
  - `useDraft`: autoguardado de formularios en el servidor.
  - `undo-stack.ts`: pila de deshacer/rehacer por pestaña.
- **API.** Lecturas `GET /api/platform-admin/data` (sin segundo factor), acciones `POST /api/platform-admin/commands` (con segundo factor reciente), borradores `GET|PUT|DELETE /api/platform-admin/drafts` (sin segundo factor: no cambian la plataforma). Las tres rutas están en el inventario de rutas, en la política de acceso y en el mapa de portales.

## 3. Historial, deshacer/rehacer, papelera y borradores (migración 045)

| Pieza | Cómo funciona |
| --- | --- |
| **Versiones** | Un trigger `zz_track_version` en cada tabla de la lista cerrada `private.admin_tracked` guarda en `private.admin_versions` (solo inserción) la fila antes y después, los campos cambiados, quién, el motivo y si viene de una restauración. Un `update` sin cambios reales no se registra. Si el registro fallara, el trigger avisa y **no frena** la operación del negocio. |
| **Qué se versiona** | Configuración: empresas, locales, categorías, productos, programa/reglas/campañas de puntos, parámetros y campañas de juego, niveles, insignias, planes y facturación por empresa. |
| **Qué NO se versiona** | Pedidos, pagos, comisiones, libros de puntos y monedas (ya son de solo inserción y se corrigen con ajustes, nunca restaurando) y perfiles de clientes (un borrado de datos debe borrar de verdad). |
| **Restaurar** | `platform_version_restore`: operador + segundo factor + motivo (≥ 5 caracteres). `side=before` vuelve a los valores anteriores (deshacer); `side=after` los vuelve a aplicar (rehacer); `fields` restaura solo algunos campos. Si un campo cambió después, responde `VERSION_CONFLICT` con el detalle y no toca nada; con `force` aplica. Cada restauración es una versión nueva (se puede deshacer) y queda en la auditoría (`history.restore`). |
| **Límites deliberados** | Columnas de identidad y sellos (`id`, `created_at`, `version`…) nunca se restauran; los productos suben de `version` al restaurar (los carritos abiertos lo detectan). Campos de estado (estado de empresa, publicación y suspensión de local, empresa dueña) solo cambian con su acción dedicada. Puntos, juego, planes y facturación tienen historial **de solo lectura**: sus RPC validan reglas (presupuesto ya emitido, alcance de reglas, comisiones) que una restauración genérica se saltaría. Deshacer un **alta** no se hace por el historial: se archiva o elimina desde su módulo. |
| **Papelera** | Todo lo eliminado de esas tablas queda con su contenido completo (`platform_trash_list`). «Recuperar» recrea la fila; si el nombre/enlace ya se usa, responde `SLUG_TAKEN`; si falta el padre (p. ej. la empresa), `PARENT_MISSING`. |
| **Deshacer/rehacer en el encabezado** | Tras cada acción, la API devuelve las versiones reversibles que dejó (solo del operador, posteriores a una marca tomada antes de ejecutar). El cliente las apila por pestaña; ↶ restaura `before`, ↷ restaura `after`, siempre por el servidor. Si hay conflicto, lo explica en pantalla con un enlace al comparador. |
| **Borradores** | `private.admin_drafts` por cuenta (≤ 64 KB). El alta de empresa se guarda sola 1,5 s después de cada cambio, ofrece «Continuar el borrador» al volver y lo descarta al crear. Lista en Historial › Borradores. |

## 4. Lo implementado en esta etapa (2.0, primera entrega)

- Marco nuevo: barra lateral agrupada (General, Negocios, Operación, Dinero y fidelización, Sistema), encabezado con atrás/adelante, **búsqueda global** (empresas, locales, pedidos por código, productos y cuentas, más las secciones del panel; Ctrl/⌘+K, flechas y Enter), migas y deshacer/rehacer.
- **Pedidos** (nuevo): vista global con periodo, código, empresa/local/cliente, canal (mesa, retiro, anticipado), estado, pago y **origen** (simulado / real / sin pago); ficha con artículos (precio cobrado), línea de tiempo, pago, operaciones del proveedor y comisión.
- **Clientes** (nuevo): lista y ficha (cuenta, perfil con teléfono enmascarado, compras, locales, XP, monedas, membresías y pedidos del último año).
- **Historial y papelera** (nuevo): línea de tiempo filtrable y exportable, comparador con restauración por campo, papelera y borradores.
- **Finanzas**: cada KPI enlaza con su desglose; empresas y días enlazan con sus transacciones; cada transacción enlaza con su **pedido de origen**; aviso fijo que separa operaciones reales, simuladas y por conciliar; filtro por empresa.
- Empresas, establecimientos y transacciones con `DataTable` (buscar, filtrar, ordenar, exportar). Fichas de empresa y local con accesos a sus pedidos, transacciones e historial.
- Alta de empresa con **autoguardado** de borradores.

## 5. Hoja de ruta (lo que falta, en orden)

Cada etapa: migración aditiva con reversión y prueba, pantalla, `npm run check`, entrada en el diario.

| Etapa | Módulos | Trabajo | Notas |
| --- | --- | --- | --- |
| A | Empresas y sucursales | Duplicar local (menú y configuración, sin pedidos), horarios estructurados, ubicación con pin, contratos/adjuntos, impuestos por país, servicios habilitados y configuración de QR desde la ficha; asignar un local existente a una empresa (`platform_venue_assign_org`, PEN-029) | La edición de menú desde la plataforma exige decidir si se extiende `is_staff` (plan maestro, etapa 7) |
| B | Catálogo | Edición de productos, variantes y complementos (hoy no existen en el esquema), fotos, cambios masivos con vista previa e importación CSV de menú | Variantes/complementos cambian `onza_command` y los precios en el servidor: requiere etapa aprobada |
| C | Finanzas | Liquidaciones a negocios, cuentas por cobrar/pagar, contracargos, impuestos y exportaciones contables; ajustes con aprobación (nunca editar transacciones) | Reembolso parcial y facturación electrónica dependen del proveedor y de Hacienda (PEN-042) |
| D | Puntos y cashback | Vista global del libro con desglose a la transacción, simulador de reglas, costo de fidelización por negocio y financiador, reversos con aprobación | Canje y vencimientos ya están en la base (042) |
| E | Gamificación | Misiones y retos, eventos, validaciones antifraude y moderación unificada en `/admin` (mover `/onza/*`, PEN-028) | XP separado de puntos monetarios: ya es así en el esquema |
| F | Marketing | Cupones, segmentación, calendario y resultados; canal de envío (push/correo) | PEN-043 |
| G | Analytics | Embudos, retención, frecuencia, ticket promedio por empresa/local/periodo y exportación | Requiere eventos de embudo que hoy no se registran |
| H | Soporte | Tickets y reclamos ligados a pedidos, con estados y seguimiento | Tablas nuevas |
| I | Sistema | Usuarios internos con roles (hoy hay un operador único por diseño), estado de servicios, parámetros comerciales globales | Más de un operador cambia el modelo de seguridad: decisión de Manu |

## 6. Verificación

- `tests/db/admin-history.test.ts`: matriz de acceso, versiones, deshacer parcial, rehacer, conflictos y `force`, segundo factor, campos congelados, tablas de solo lectura, papelera, cambio de precio hecho por el local, borradores, búsqueda, pedidos globales, transacciones con pedido de origen y ficha de cliente.
- `tests/db/platform-rollback.test.ts`: la 045 baja y vuelve a subir, dos veces sin error.
- Inventario de rutas, política de acceso y portales: las rutas nuevas son del operador.
- Pendiente: probar las pantallas en un navegador real contra `onza-dev` (la 045 **no está aplicada** en ninguna base remota).

## Organización del panel (2026-12-01)

Todo vive dentro del panel: menú lateral y encabezado siempre visibles; el logotipo vuelve al Panel; migas clicables y «← Volver».

- **Menú:** Inicio (Panel) · Negocios (Empresas y locales) · Operación (Pedidos, Clientes) · Dinero (Finanzas) · Fidelización y juego (Economía y campañas, Catálogo de avatares, Moderación de historias) · Sistema (Usuarios y permisos, Historial y papelera, Auditoría, Seguridad).
- **Empresas y locales** (`/admin/negocios?tab=locales|empresas|papelera`): crear, duplicar (migración 054), administrar y «Eliminar». Eliminar archiva el local o cierra la empresa; una barra persistente ofrece Deshacer y Ver papelera.
- **Papelera única:** Restaurar o «Borrar para siempre» (hay que escribir el enlace). Lo borrado queda en «Eliminados definitivamente» y se puede restaurar. Pedidos, pagos, comisiones y puntos no se borran ni se restauran: se corrigen con ajustes.
- **Detalle del local:** pestañas Resumen, Personal, Menú, QR e Historial. El personal se agrega por correo con invitación (sin UUID).
- **Rutas antiguas:** `/onza*`, `/admin/empresas`, `/admin/establecimientos` y `/admin/nuevo-establecimiento` redirigen a las nuevas.
