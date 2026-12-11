# Onza · Matriz de roles y permisos

Fecha: 2026-12-11. Fuente: `private.pos_role_level` y `private.pos_level` (066), `private.org_role` / `org_venue_access` (047, 065), `src/lib/platform/route-inventory.ts` y `src/features/platform/components/panel-shell.tsx`.

## Tipos de cuenta (blueprint §0)

| Cuenta | Quién | Compra | Opera un local |
|---|---|---|---|
| Personal (cliente) | Cualquier persona | Sí | **Nunca**, aunque esté autenticada |
| Invitado Supabase (anónimo) | Sesión invitada actual | Sí (mientras `GUEST_ORDERS=true`) | **Nunca** (`pos_level`=0) |
| Laboral | Persona invitada por una empresa o local | **Nunca** | Según su rol |
| Operador de plataforma (Mega Admin) | Un correo en `private.platform_operators` | No | Cualquier local, con su propia cuenta y TOTP para lo sensible |

## Roles y nivel de caja

| Rol | Origen | Nivel | Resumen |
|---|---|---|---|
| `owner` | Empresa | 4 | Todo en sus locales |
| `admin` | Empresa o membresía histórica de local | 4 | Todo en sus locales |
| `venue_manager` | Empresa (alcance por locales) | 4 | Gerencia del local |
| `ops_manager` | Empresa | 4 | Gerencia operativa |
| `onza` (histórico) / operador | Plataforma | 4 | Todo, auditado |
| `cashier` | Empresa | 3 | Caja: turnos, cobros, gaveta |
| `bartender` | Membresía histórica | 3 | Barra y caja |
| `staff` | Empresa | 2 | Vender: cuentas, mesas, enviar a cocina, cobrar |
| `kitchen` | Empresa | 1 | Pantalla de cocina y marcar estados |
| `analyst` | Empresa | 1 | Lectura de informes, costos y conciliación |

Las membresías de empresa cuentan solo con sesión de Google; las históricas de local, con la sesión del equipo. Local o empresa suspendidos: solo lectura.

## Acciones de caja

✔ permitido · 🔐 permitido con autorización de gerencia (sesión de nivel 4 o PIN de una persona de nivel 4) · ✖ no

| Acción | Cliente / invitado | Cocina | Analista | Staff | Cajero / bartender | Gerencia |
|---|---|---|---|---|---|---|
| Ver tablero de cuentas | ✖ | ✖ | ✖ | ✔ | ✔ | ✔ |
| Pantalla de cocina (ver y marcar) | ✖ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Marcar entrada / salida propia | ✖ | ✔ | ✔ | ✔ | ✔ | ✔ |
| Abrir cuenta, agregar, enviar, mover líneas, unir | ✖ | ✖ | ✖ | ✔ | ✔ | ✔ |
| Cobrar una cuenta | ✖ | ✖ | ✖ | ✔ (con turno abierto) | ✔ | ✔ |
| Anular línea no enviada | ✖ | ✖ | ✖ | ✔ | ✔ | ✔ |
| Anular línea enviada / cuenta con enviados | ✖ | ✖ | ✖ | 🔐 | 🔐 | ✔ |
| Cortesía | ✖ | ✖ | ✖ | 🔐 | 🔐 | ✔ |
| Descuento hasta el tope configurado | ✖ | ✖ | ✖ | ✔ | ✔ | ✔ |
| Descuento sobre el tope / quitar servicio | ✖ | ✖ | ✖ | 🔐 | 🔐 | ✔ |
| Abrir y cerrar turno de caja | ✖ | ✖ | ✖ | ✖ | ✔ | ✔ |
| Retiro de efectivo sobre el tope | ✖ | ✖ | ✖ | ✖ | 🔐 | ✔ |
| Cierre con diferencia sobre la tolerancia | ✖ | ✖ | ✖ | ✖ | 🔐 + nota | ✔ + nota |
| Anular un cobro / devolución | ✖ | ✖ | ✖ | ✖ | 🔐 | ✔ |
| Registrar merma de insumo | ✖ | ✖ | ✖ | ✖ | ✔ | ✔ |
| Ver costos, márgenes, conciliación, asistencia, señales | ✖ | ✖ | ✔ (lectura) | ✖ | ✖ | ✔ |
| Terminales, ajustes, módulos, modificadores, códigos, estaciones | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ |
| Insumos, recetas, recepción, conteo | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ |
| Declarar liquidaciones / corregir asistencia | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ |
| Auditoría de caja | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ |

Comprobado en `tests/db/pos.test.ts` (permisos, Mega Admin, PIN, topes), `pos-kitchen.test.ts` (cocina con rol de empresa), `inventory-recipes.test.ts` (bartender sin costos), `pos-reconciliation.test.ts`, `staff-time.test.ts`.

## Panel del negocio (`/panel`)

Grupos de navegación (`panel-shell.tsx`): **General** (Resumen) · **Operación** (Caja y turnos, Horarios y servicio) · **Productos** (Menú, Inventario, Insumos y recetas) · **Finanzas** (Ventas y finanzas) · **Crecimiento** (Clientes) · **Administración** (Personal). Cada entrada se muestra según el rol de empresa (`can` en `panel-shell.tsx`); la base vuelve a comprobarlo. Una persona con solo membresía histórica de local (sin empresa) no entra al panel: usa `/staff/[venueId]` y crea la primera caja desde la terminal.
