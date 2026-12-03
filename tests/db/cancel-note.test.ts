import { describe, expect, it } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/** Migración 059: quien pidió lee el motivo con el que el local canceló, y nadie más que quien puede leer el pedido. */
type Db = Awaited<ReturnType<typeof database>>;
const note = async (db: Db, order: string) => (await db.query<{ r: string | null }>("select public.order_cancel_note($1) as r", [order])).rows[0].r;
const customer = (db: Db) => actor(db, ids.customer, "c-note", false);
const staff = (db: Db) => actor(db, ids.staff, "bar-note", false);

describe("motivo de cancelación", () => {
  it("el rechazo de la barra llega a quien pidió, no a otra persona ni a otro local", async () => {
    const db = await database();
    try {
      await customer(db);
      const order = await command(db, createInput("motivo"));
      expect(await note(db, String(order.id))).toBeNull();
      await staff(db);
      await command(db, { action: "cancel", orderId: order.id, expectedVersion: order.version, reason: "Sin stock: se acabó el ron", idempotencyKey: "rechazo" });
      expect(await note(db, String(order.id))).toBe("Sin stock: se acabó el ron");
      await customer(db);
      expect(await note(db, String(order.id))).toBe("Sin stock: se acabó el ron");
      await actor(db, ids.other, "c-ajeno", false);
      expect(await note(db, String(order.id))).toBeNull();
      await db.exec("reset role; set role anon");
      await expect(note(db, String(order.id))).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });

  it("una cancelación propia no se presenta como motivo del local", async () => {
    const db = await database();
    try {
      await customer(db);
      const order = await command(db, createInput("propia"));
      await command(db, { action: "cancel", orderId: order.id, expectedVersion: order.version, reason: "Me tengo que ir", idempotencyKey: "propia-cancel" });
      expect(await note(db, String(order.id))).toBeNull();
    } finally {
      await db.close();
    }
  });
});
