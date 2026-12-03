import { describe, expect, it } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/** Migración 057: la barra marca agotado o disponible, y nada más. */
type Db = Awaited<ReturnType<typeof database>>;
const set = (db: Db, input: Record<string, unknown>) =>
  db.query<{ r: { available: boolean; version: number; price_minor: number } }>("select public.bar_availability($1::jsonb) as r", [JSON.stringify(input)]);
const input = (available: boolean) => ({ venueId: ids.venue, productId: ids.product, available });
const staff = (db: Db) => actor(db, ids.staff, "bar-1", false);

describe("agotar desde la barra", () => {
  it("un empleado agota y devuelve un producto sin tocar precio ni versión, y queda quién lo hizo", async () => {
    const db = await database();
    try {
      await staff(db);
      const before = (await db.query<{ price_minor: number; version: number }>("select price_minor,version from public.products where id=$1", [ids.product])).rows[0];
      expect((await set(db, input(false))).rows[0].r).toMatchObject({ available: false, ...before });
      // Un pedido con el producto agotado ya no entra.
      await actor(db, ids.customer, "c-1", false);
      await expect(command(db, createInput("agotado"))).rejects.toThrow(/OUT_OF_STOCK/);
      await staff(db);
      expect((await set(db, input(true))).rows[0].r.available).toBe(true);
      await db.exec("reset role");
      const history = await db.query<{ actor_id: string; changed: string[] }>("select actor_id,changed from private.admin_versions where entity='public.products' and entity_id=$1 order by id", [ids.product]);
      expect(history.rows.slice(-2).map((r) => [r.actor_id, r.changed])).toEqual([
        [ids.staff, ["available"]],
        [ids.staff, ["available"]],
      ]);
    } finally {
      await db.close();
    }
  });

  it("rechaza a clientes, personal de otro local y entradas inválidas", async () => {
    const db = await database();
    try {
      await actor(db, ids.customer, "c-2", false);
      await expect(set(db, input(false))).rejects.toThrow(/NOT_AUTHORIZED/);
      await actor(db, ids.customer, "guest", true);
      await expect(set(db, input(false))).rejects.toThrow(/NOT_AUTHORIZED/);
      await staff(db);
      // Local ajeno, producto de otro local presentado como propio, y valor que no es booleano.
      await expect(set(db, { ...input(false), venueId: ids.patio })).rejects.toThrow(/NOT_AUTHORIZED/);
      await db.exec("reset role");
      const foreign = (await db.query<{ id: string }>("select id from public.products where venue_id=$1 limit 1", [ids.patio])).rows[0].id;
      await staff(db);
      await expect(set(db, { ...input(false), productId: foreign })).rejects.toThrow(/RESOURCE_NOT_FOUND/);
      await expect(set(db, { ...input(false), available: "false" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(set(db, {})).rejects.toThrow(/NOT_AUTHORIZED/);
    } finally {
      await db.close();
    }
  });

  it("no existe para quien no inició sesión", async () => {
    const db = await database();
    try {
      await db.exec("set role anon");
      await expect(set(db, input(false))).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });
});
