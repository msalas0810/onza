import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/** Inventario (migración 039): stock privado, descuento al pedir, sin sobreventa, devolución al anular, solo el administrador ajusta. */
type Db = Awaited<ReturnType<typeof database>>;
const asAdmin = (db: Db) => actor(db, ids.admin, "admin-stock", false);
const owner = async (db: Db, sql: string, params: unknown[] = []) => {
  await db.exec("reset role");
  return (await db.query(sql, params)).rows as Record<string, unknown>[];
};
const stock = async (db: Db) => (await owner(db, "select qty,auto_off from private.product_stock where product_id=$1", [ids.product]))[0];
const available = async (db: Db) => ((await owner(db, "select available from public.products where id=$1", [ids.product]))[0] as { available: boolean }).available;
const setStock = async (db: Db, qty: number | null, extra: Record<string, unknown> = {}) => {
  await asAdmin(db);
  return (await db.query("select public.stock_set($1::jsonb) as r", [JSON.stringify({ productId: ids.product, stockQty: qty, ...extra })])).rows[0] as { r: unknown };
};
const order = async (db: Db, key: string, quantity: number) => {
  await actor(db, ids.customer, `c-${key}`, false);
  await db.exec("select 1");
  return command(db, createInput(key, { items: [{ productId: ids.product, quantity, expectedProductVersion: 1 }] }));
};

describe("inventario", () => {
  it("un producto sin control de stock es ilimitado, como antes", async () => {
    const db = await database();
    try {
      await order(db, "ilimitado", 2);
      expect(await stock(db)).toBeUndefined();
    } finally { await db.close(); }
  });

  it("el pedido descuenta el stock y deja el movimiento", async () => {
    const db = await database();
    try {
      await setStock(db, 10);
      await order(db, "descuenta", 3);
      expect((await stock(db)).qty).toBe(7);
      const m = await owner(db, "select kind,qty_delta,qty_after from private.stock_movements where product_id=$1 order by created_at", [ids.product]);
      expect(m).toEqual([{ kind: "initial", qty_delta: 10, qty_after: 10 }, { kind: "sale", qty_delta: -3, qty_after: 7 }]);
    } finally { await db.close(); }
  });

  it("no se vende más de lo que hay: el pedido completo se rechaza y el stock no cambia", async () => {
    const db = await database();
    try {
      await setStock(db, 2);
      await actor(db, ids.customer, "c-sobreventa", false);
      await expect(command(db, createInput("sobreventa", { items: [{ productId: ids.product, quantity: 3, expectedProductVersion: 1 }] }))).rejects.toThrow(/OUT_OF_STOCK/);
      expect((await stock(db)).qty).toBe(2);
      expect((await owner(db, "select count(*)::int as n from public.orders"))[0]).toEqual({ n: 0 });
    } finally { await db.close(); }
  });

  it("la última unidad se vende una sola vez y el producto se apaga solo", async () => {
    const db = await database();
    try {
      await setStock(db, 2);
      await order(db, "ultima", 2);
      expect((await stock(db))).toMatchObject({ qty: 0, auto_off: true });
      expect(await available(db)).toBe(false);
      await actor(db, ids.other, "c-otra", false);
      const again = await command(db, createInput("otra-compra", { items: [{ productId: ids.product, quantity: 1, expectedProductVersion: 1 }] })).catch((e: Error) => ({ error: e.message }));
      expect(JSON.stringify(again)).toMatch(/OUT_OF_STOCK/);
    } finally { await db.close(); }
  });

  it("reponer devuelve el producto a la venta solo si lo apagó el sistema", async () => {
    const db = await database();
    try {
      await setStock(db, 2);
      await order(db, "agota", 2);
      expect(await available(db)).toBe(false);
      await asAdmin(db);
      await db.query("select public.stock_adjust($1::jsonb)", [JSON.stringify({ productId: ids.product, delta: 5, reason: "Llegó pedido" })]);
      expect(await available(db)).toBe(true);
      expect((await stock(db))).toMatchObject({ qty: 5, auto_off: false });
      // Un producto apagado a mano NO se enciende al reponer.
      await owner(db, "update public.products set available=false where id=$1", [ids.product]);
      await asAdmin(db);
      await db.query("select public.stock_adjust($1::jsonb)", [JSON.stringify({ productId: ids.product, delta: 1 })]);
      expect(await available(db)).toBe(false);
    } finally { await db.close(); }
  });

  it("un pedido cancelado antes de prepararse devuelve sus unidades una sola vez", async () => {
    const db = await database();
    try {
      await setStock(db, 5);
      const created = (await order(db, "cancela", 4)) as { id: string; version: number };
      expect((await stock(db)).qty).toBe(1);
      await actor(db, ids.customer, "c-cancela", false);
      await command(db, { action: "cancel", orderId: created.id, expectedVersion: created.version, idempotencyKey: "cancel-1", reason: "Me equivoqué de pedido" });
      expect((await stock(db)).qty).toBe(5);
      const restocks = await owner(db, "select count(*)::int as n from private.stock_movements where order_id=$1 and kind='restock'", [created.id]);
      expect(restocks[0]).toEqual({ n: 1 });
      // Una segunda actualización de estado no devuelve de nuevo.
      await owner(db, "update public.orders set status='expired' where id=$1", [created.id]);
      expect((await stock(db)).qty).toBe(5);
    } finally { await db.close(); }
  });

  it("solo el administrador del local ajusta el stock; el empleado lo ve; el cliente no", async () => {
    const db = await database();
    try {
      await setStock(db, 8);
      await actor(db, ids.staff, "staff-stock", false);
      await expect(db.query("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: ids.product, stockQty: 99 })])).rejects.toThrow(/NOT_AUTHORIZED/);
      const view = (await db.query("select public.stock_overview($1) as v", [ids.venue])).rows[0] as { v: { products: { id: string; qty: number }[] } };
      expect(view.v.products.find((p) => p.id === ids.product)?.qty).toBe(8);
      await actor(db, ids.customer, "c-ve", false);
      await expect(db.query("select public.stock_overview($1)", [ids.venue])).rejects.toThrow(/NOT_AUTHORIZED/);
      await expect(db.query("select * from private.product_stock")).rejects.toThrow(/permission denied/);
      expect((await db.query("select public.stock_overview($1) as v", [ids.patio]).catch(() => null))).toBeNull();
    } finally { await db.close(); }
  });

  it("valida las entradas y quitar el control vuelve al producto ilimitado", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      for (const bad of [{ stockQty: -1 }, { stockQty: 1.5 }, { stockQty: "10" }, { stockQty: 1_000_000 }])
        await expect(db.query("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: ids.product, ...bad })])).rejects.toThrow(/INVALID_INPUT/);
      await expect(db.query("select public.stock_adjust($1::jsonb)", [JSON.stringify({ productId: ids.product, delta: 5 })])).rejects.toThrow(/NOT_TRACKED/);
      await setStock(db, 0);
      expect(await available(db)).toBe(false);
      await setStock(db, null);
      expect(await stock(db)).toBeUndefined();
      expect(await available(db)).toBe(true);
    } finally { await db.close(); }
  });

  it("el libro de movimientos es de solo inserción", async () => {
    const db = await database();
    try {
      await setStock(db, 3);
      await expect(owner(db, "update private.stock_movements set qty_after=1")).rejects.toThrow(/APPEND_ONLY/);
      await expect(owner(db, "delete from private.stock_movements")).rejects.toThrow(/APPEND_ONLY/);
    } finally { await db.close(); }
  });
});
