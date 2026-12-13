import { expect, test } from "vitest";
import { database } from "./helpers";
import { owner } from "./platform-helpers";

/** Guarda de regresión: toda llave foránea de las tablas de caja, inventario, fiscal y precios tiene un índice que empieza por su primera columna. */
const CAJA = /^(modifier_options|pos_|price_rules|product_modifier_groups|private\.(cash_|fiscal_|inventory_movements|pos_|recipes|time_entries))/;

test("las llaves foráneas de la caja tienen índice (075)", async () => {
  const db = await database();
  const rows = await owner<{ t: string; con: string }>(db, `
    select c.conrelid::regclass::text t, c.conname con
    from pg_constraint c
    where c.contype='f' and c.connamespace in ('public'::regnamespace,'private'::regnamespace)
      and not exists (select 1 from pg_index i where i.indrelid=c.conrelid and (i.indkey::int2[])[0]=c.conkey[1])`);
  expect(rows.filter((r) => CAJA.test(r.t))).toEqual([]);
});
