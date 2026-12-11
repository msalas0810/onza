# Onza · Guía de despliegue de la caja (066–071)

Fecha: 2026-12-11. El camino general sigue siendo `docs/operacion/publicar-main.md`; esta guía agrega lo específico de esta entrega. **Nada de esto está aplicado ni publicado todavía.**

## 0. Qué trae la rama

| Migración | Contenido | Rollback |
|---|---|---|
| 058, 061, 063, 065 | **Recuperadas** de `onza-dev` (ya aplicadas allí; el archivo reproduce lo registrado en `schema_migrations`). No se vuelven a aplicar | 063 tiene `supabase/rollbacks/…063….down.sql` |
| 066 `pos_core` | Caja: módulos, ajustes, terminales, PIN, turnos, gaveta, cuentas, líneas, cobros, devoluciones, idempotencia | `supabase/rollbacks/202612110066_pos_core.down.sql` |
| 067 `operator_audit_redact` | Redacta secretos en la auditoría del operador | `…067….down.sql` |
| 068 `pos_kitchen` | Modificadores, códigos (SKU, barras, CABYS), estaciones, cocina | `…068….down.sql` |
| 069 `inventory_recipes` | Insumos, recetas, recepción, merma, conteo, costo | `…069….down.sql` |
| 070 `pos_reconciliation` | Liquidaciones declaradas y conciliación | `…070….down.sql` |
| 071 `staff_time_and_signals` | Asistencia y señales por persona | `…071….down.sql` |

Todas son **aditivas** (R4): tablas y funciones nuevas. Lo único reemplazado conserva firma y conducta (`private.stock_on_item`, `stock_take`, `stock_give_back`, `operator_change_audit`, y `pos_check_add` dentro de la misma entrega). La restricción `stock_movements.kind` se ensancha. El código actual de `main` sigue funcionando con ellas aplicadas.

## 1. Antes de aplicar

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npx vitest run
```

```bash
npm run build
```

Opcional, contra el simulador local (base PGlite con todas las migraciones):

```bash
npm run demo:local
```

```bash
E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test pos --trace off
```

## 2. Aplicar en `onza-dev` (antes de publicar código)

1. Respaldo lógico de la base.
2. Confirmar que la última versión aplicada es la 065 (`select version, name from supabase_migrations.schema_migrations order by version desc limit 5`).
3. Aplicar **en orden** 066, 067, 068, 069, 070, 071 (`npx supabase db push --linked --dry-run` y luego sin `--dry-run`, o la herramienta `apply_migration` del conector de Supabase, una migración por llamada con su nombre).
4. Confirmar las seis versiones en `schema_migrations`.
5. Correr los avisos de seguridad y rendimiento (`get_advisors`) y revisar que no aparezcan tablas `public` sin RLS ni funciones con `search_path` mutable.
6. Regenerar tipos si cambia algo: `npm run db:types` (las entradas nuevas ya están en `src/lib/supabase/database.generated.ts`).

## 3. Habilitar la caja en un local

1. Desde `/panel/caja` (dueño o gerencia): activar el módulo `pos` y revisar ajustes (IVA 13 %, servicio 10 %, topes).
2. Crear una terminal de tipo caja (o desde la propia terminal: «Crear «Caja 1»», solo gerencia).
3. Cada gerente define su PIN (4–8 cifras, no triviales) para autorizar en terminales compartidos.
4. Para cocina: asignar estaciones por categoría y abrir `/staff/[venueId]/kds` en la pantalla de cocina.

## 4. Publicar y comprobar

Seguir los pasos 3–7 de `docs/operacion/publicar-main.md`. Además:

- `E2E_BASE_URL=<preview> npx playwright test pos --trace off` con una cuenta de gerencia de prueba (las credenciales van por entorno, nunca en el repo).
- `GET /api/health` debe seguir mostrando pagos mock.

## 5. Volver atrás

- Código: `npx wrangler rollback --env demo`.
- Base: las migraciones son aditivas y el código anterior funciona con ellas, así que normalmente **no** se revierten. Si hiciera falta, ejecutar los `*.down.sql` en orden inverso (071 → 066). Los rollbacks se probaron en PGlite (`tests/db/platform-rollback.test.ts`) y **borran los datos de caja**: respaldar antes.

## 6. Prohibido en producción

- `REAL_PAYMENTS_ENABLED=true` o un `PAYMENT_PROVIDER` distinto de `mock` sin contrato y certificación.
- Accesos de demo públicos, contraseña del equipo encendida o escenarios simulados (`allow_scenarios`).
- Prometer factura electrónica: el recibo de caja no es comprobante fiscal.
