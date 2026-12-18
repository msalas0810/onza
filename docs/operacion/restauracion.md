# Onza · Restaurar pedidos y archivos desde una copia de seguridad

17 de diciembre de 2026 · D-2026-12-17-09. Procedimiento ensayado **en local** con datos ficticios (`scripts/security/restore-drill.mjs`, 26 comprobaciones). No se tocó producción ni `onza-dev`.

> **Lo que sí está probado y lo que no.** Probado: `pg_dump`/`pg_restore` reales (PostgreSQL 16 aislado) sobre el esquema completo de Onza, restauración selectiva de pedidos perdidos, restauración total, permisos intactos y archivos con verificación de hash. **No probado:** el mecanismo de copias de la plataforma Supabase (qué plan hay, cuántos días retiene, si hay restauración a un punto en el tiempo). Sin esa confirmación no se puede prometer un tiempo de recuperación; ver «Antes del piloto» al final.

## 0. Qué cubre cada copia y qué no

| Qué | Dónde vive | ¿Lo trae la copia de la base? | Cómo se respalda |
|---|---|---|---|
| Pedidos, pagos mock, puntos, monedas, stock, equipo, permisos, RLS | Postgres (`public`, `private`) | Sí | Copia de la base |
| **Filas** de archivos (`storage.objects`) | Postgres (`storage`) | Sí | Copia de la base |
| **Los archivos mismos** (fotos de menú, portadas, avatares, historias) | Storage | **No** | Manifiesto con hash + copia aparte (sección 4) |
| Cuentas y sesiones de Auth (`auth.users`, `auth.sessions`) | Postgres (`auth`) | Depende de la copia; en Supabase las copias de la base incluyen `auth` | Confirmar en el panel |
| Código de retiro cifrado de cada pedido | `private.pickup_tokens` | Sí, **cifrado** | La clave `PICKUP_TOKEN_ENCRYPTION_KEY` **no** está en ninguna copia: guardarla aparte, en el gestor de secretos del equipo. Sin ella los tickets de retiro abiertos son ilegibles |
| Configuración de Auth (SMTP, redirecciones, proveedores) y secretos de los Workers | Panel de Supabase / Cloudflare | No | Documentar en el panel; no está en el repo |

**Regla de oro:** una base «restaurada» sin sus archivos **miente**: `storage.objects` apunta a archivos que no existen (el simulacro lo reproduce: 3 filas sin archivo). Restaurar la base y los archivos es un solo procedimiento.

## 1. Antes de tocar nada

1. **No restaurar encima de la base viva.** Siempre a una base lateral (proyecto nuevo, rama de base o `pg_restore` a otra base) y desde ahí copiar lo que falta.
2. **Detener las escrituras que empeoran el daño:** pausar los locales afectados (`paused`) o suspenderlos desde Mega Admin; avisar al equipo del local. Un pedido nuevo sobre una base incompleta puede repetir números o reservar stock de más.
3. **No volver a cobrar.** Todo pago `authorizing`, `unknown` o `capture_pending` se **consulta** con el proveedor (hoy: mock) y se reconcilia; nunca se repite un cobro a ciegas (regla de `AGENTS.md`).
4. Anotar la hora del último dato bueno y la hora del incidente: define qué pedidos hay que recuperar.

## 2. Caso A · pérdida parcial (se borraron pedidos de un local, p. ej. con «Eliminar pedido» de Mega Admin)

Es el caso más probable: `platform_order_delete` → `private.order_purge` borra el pedido y todo lo que cuelga de él (pagos, operaciones, código de retiro, eventos, puntos del pedido). **No hay papelera.** El respaldo es la única vía.

1. Restaurar la copia anterior al borrado en una **base lateral** (`pg_restore --no-owner -d <lateral> base.dump`).
2. Identificar los pedidos perdidos (los ids que están en la lateral y no en la viva).
3. Copiar **solo esos pedidos y sus dependientes**, en orden de claves foráneas, con `on conflict do nothing`, **dentro de una transacción** y con los disparadores de usuario apagados **solo en esas tablas** (`alter table … disable trigger user`):
   - sin esto, `order_items` volvería a descontar stock, y los cambios de estado de pago volverían a acumular/revertir puntos;
   - el libro de puntos además tiene un disparador de «solo se agrega» (`loyalty_ledger_append_only`) que se apaga y se vuelve a encender en la misma transacción, igual que hace `order_purge`.
   El simulacro descubre las tablas dependientes consultando las claves foráneas hacia `public.orders` (20 tablas hoy), así no se olvida una tabla nueva.
4. Verificar (sección 5). Si algo no cuadra: `rollback`, no se arregla a mano.
5. Dejar constancia en `DIARIO.md` y en el historial del Mega Admin: qué pedidos, de qué copia, quién autorizó.

Resultado del simulacro: 3 pedidos purgados (con pagos, código de retiro, 450 puntos cada uno y sus eventos) y recuperados con 61 filas copiadas; pedidos, importes cobrados y devueltos, códigos de retiro (huella de los cifrados), puntos, eventos y stock coinciden con el origen; el código de un pedido ya entregado sigue sin servir (`ALREADY_DELIVERED`); los saldos de monedas siguen igual a la suma de su libro.

## 3. Caso B · pérdida total de la base

1. Crear un proyecto/base nuevos (misma región) y restaurar la copia completa. Con una copia lógica: `pg_restore --no-owner -d <nueva> base.dump`.
2. Aplicar las migraciones pendientes (`supabase db push --dry-run` debe listar solo lo posterior a la copia).
3. Reconfigurar Auth (SMTP, redirecciones, Google) y los secretos de los Workers apuntando a la base nueva.
4. Restaurar los archivos (sección 4) y reconciliar.
5. **Cambiar** las claves de servicio (`service_role`) del proyecto viejo si el incidente fue por una fuga; **no** rotar `PICKUP_TOKEN_ENCRYPTION_KEY` sin migrar los tickets (los deja ilegibles).
6. Barrer vencimientos (`select public.sweep_orders();`) para que los pedidos que vencieron durante la caída se anulen y liberen su reserva.

Resultado del simulacro: `pg_restore` completo deja pedidos, importes, puntos, monedas, stock, eventos, membresías y sesiones del equipo **iguales** al respaldo, y los **permisos efectivos** (quién puede ejecutar qué función y qué tabla, RLS y número de políticas) **idénticos**. Un invitado sigue sin poder leer `private.payments` y sigue viendo 0 pedidos ajenos.

> Una advertencia que el simulacro encontró: comparar el **texto** de las ACL (`relacl`) da una diferencia falsa, porque `pg_dump` convierte «solo el dueño» en «sin ACL». La verificación correcta compara permisos **efectivos** con `has_table_privilege`/`has_function_privilege` por rol (`anon`, `authenticated`, `service_role`). El simulacro lo hace así.

## 4. Archivos de Storage

Hoy no existe ningún respaldo de los archivos. Procedimiento propuesto (el mecanismo de lectura masiva depende de la plataforma y **no está probado contra Supabase**; la parte de manifiesto y verificación sí está probada en local):

1. **Respaldar:** listar `storage.objects` (bucket, nombre) y descargar cada archivo por la API S3 compatible o la API de Storage con una credencial de servicio **solo de lectura**. Guardar `manifiesto-archivos.json` con `bucket`, `name`, `bytes` y `sha256`, y los archivos comprimidos, **fuera** del proyecto de Supabase y de la cuenta de Cloudflare que sirven la app.
2. **Restaurar:** por cada entrada del manifiesto, si el archivo falta o su hash no coincide, copiarlo del respaldo **verificando el hash antes** (un respaldo corrupto se rechaza, no se copia).
3. **Reconciliar en los dos sentidos:** filas de `storage.objects` sin archivo, y archivos sin fila. Ambas listas deben quedar vacías. Además, `products.photo_path`, `venues.cover_url` y `logo_url` deben resolver.
4. Los buckets y sus políticas están en migraciones (`menu-photos`, `venue-images`, `avatars`, historias): no se recrean a mano.

Resultado del simulacro: perdida una carpeta de bucket, 3 filas apuntaban a archivos inexistentes; se restauraron las 3 con hash verificado, y quedó 0 filas sin archivo y 0 archivos sin fila.

## 5. Verificaciones tras restaurar (todas deben dar 0 o «igual»)

```sql
-- pedidos por estado e importes
select status, count(*), sum(total_minor) from public.orders group by 1 order by 1;
select sum(captured_minor) cobrado, sum(refunded_minor) devuelto from private.payments;
-- cada pedido tiene exactamente un pago y, si no es nuevo, un código de retiro
select o.id from public.orders o left join private.payments p on p.order_id=o.id where p.id is null;
-- puntos: invariantes del contrato (docs/contratos/movimientos-de-puntos.md, sección 4)
-- saldo de monedas = suma de su libro
select b.user_id from private.coin_balances b left join private.coin_ledger l on l.user_id=b.user_id
 group by b.user_id,b.balance having b.balance<>coalesce(sum(l.amount),0);
-- ningún evento sin pedido
select e.id from public.order_events e left join public.orders o on o.id=e.order_id where o.id is null;
```

Y, con una sesión de invitado y otra de cliente: no leen `private.*` ni pedidos ajenos; una barra solo ve su local (`order_list` con otro local → `NOT_AUTHORIZED`).

## 6. Qué no hacer

- No restaurar sobre la base viva ni «arreglar» filas a mano sin transacción.
- No dejar apagados los disparadores: se apagan **tabla por tabla, dentro de una transacción**, y se vuelven a encender antes de `commit`.
- No repetir un cobro para «cuadrar»: se consulta el estado al proveedor y se reconcilia.
- No ejecutar «Eliminar pedido» como parte de la limpieza posterior a un incidente.
- No pegar claves, ids de cuentas reales ni capturas de pedidos con datos personales en `DIARIO.md` ni en el repo (es público).

## 7. Ensayarlo

```bash
ONZA_PG_BIN=/usr/lib/postgresql/16/bin ONZA_AUDIT_TOOLS=/root/audit-tools node scripts/security/restore-drill.mjs
```

Necesita PostgreSQL (carpeta `bin` con `pg_dump` y `pg_restore`) y los módulos `pg` y, fuera de contenedores como root, `embedded-postgres` (ver el encabezado de `scripts/audit/pg.mjs`). Crea y borra todo en un directorio temporal. Los tiempos que imprime (1–2 s) son de una base de juguete: **no** sirven para estimar la recuperación real.

## 8. Antes del piloto (pendiente, de una persona con acceso al panel)

1. Confirmar en el panel de Supabase el plan, los días de retención y si hay restauración a un punto en el tiempo (PEN-034: hoy no la hay).
2. Hacer **una** restauración real de la última copia a un proyecto aislado y medir cuánto tarda con datos reales (el runbook ya lo pedía, `docs/operacion/runbook.md` §3).
3. Montar el respaldo de archivos de la sección 4 y probarlo una vez.
4. Guardar `PICKUP_TOKEN_ENCRYPTION_KEY` y las claves de servicio en un gestor de secretos con copia fuera de la cuenta de la app.
5. Definir quién autoriza una restauración y dónde queda registrada.
