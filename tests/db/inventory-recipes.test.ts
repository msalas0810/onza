import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";
import { call, owner } from "./platform-helpers";

/** Insumos, recetas y costeo (migración 069): un solo motor de descuento para la caja y el pedido digital. */
type Db = Awaited<ReturnType<typeof database>>;
type Item = { id: string; name: string; onHand: string | number; unitCost: string | number; valueMinor: number; low: boolean; negative: boolean };
type Overview = { items: Item[]; products: { id: string; costMinor: number; marginBp: number | null; netPriceMinor: number }[]; period: Record<string, { costMinor: number }>; movements: { kind: string; item: string }[] };

const PALOMA = ids.product; // 450000 IVA incluido → neto 398230
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);
const num = (x: string | number) => Number(x);

async function setupRecipe(db: Db) {
  await asAdmin(db);
  const tequila = await call<Item>(db, "inventory_item_save", { venueId: ids.venue, name: "Tequila blanco", unit: "ml", reorderLevel: 500 });
  const toronja = await call<Item>(db, "inventory_item_save", { venueId: ids.venue, name: "Soda de toronja", unit: "ml", reorderLevel: 0 });
  // 750 ml por ₡15 000 → 20 céntimos... (1 500 000 céntimos / 750 ml = 2000 céntimos por ml).
  await call(db, "inventory_receive", { itemId: tequila.id, quantity: 750, totalCostMinor: 1500000, supplier: "Distribuidora", idempotencyKey: key("rcv") });
  await call(db, "inventory_receive", { itemId: toronja.id, quantity: 1000, totalCostMinor: 100000, idempotencyKey: key("rcv") });
  await call(db, "recipe_set", { productId: PALOMA, components: [{ itemId: tequila.id, quantity: 60 }, { itemId: toronja.id, quantity: 120 }] });
  return { tequila: tequila.id, toronja: toronja.id };
}
const item = async (db: Db, id: string) => (await owner<{ on_hand: string; unit_cost: string }>(db, "select on_hand,unit_cost from private.inventory_items where id=$1", [id]))[0];

describe("insumos y recetas", () => {
  it("la caja descuenta la receta, la anulación la devuelve y el costo/margen se calcula en el servidor", async () => {
    const db = await database();
    try {
      const r = await setupRecipe(db);
      await asBartender(db);
      const c = await call<{ id: string; lines: { id: string }[] }>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      const after = await call<{ lines: { id: string }[] }>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 2 }], idempotencyKey: key("add") });
      expect(num((await item(db, r.tequila)).on_hand)).toBe(750 - 120);
      expect(num((await item(db, r.toronja)).on_hand)).toBe(1000 - 240);
      // Anular sin enviar devuelve los insumos.
      await asBartender(db);
      await call(db, "pos_line_void", { lineId: after.lines[0].id, reason: "Se equivocó de producto" });
      expect(num((await item(db, r.tequila)).on_hand)).toBe(750);

      await asAdmin(db);
      const o = await call<Overview>(db, "inventory_overview", { venueId: ids.venue });
      const p = o.products.find((x) => x.id === PALOMA)!;
      // 60 ml × 2000 + 120 ml × 100 = 132 000 céntimos (₡1 320). Neto 450000/1.13 = 398230.
      expect(p.costMinor).toBe(132000);
      expect(p.netPriceMinor).toBe(398230);
      expect(p.marginBp).toBe(Math.round(10000 * (1 - 132000 / (450000 / 1.13))));
      expect(o.items.find((i) => i.id === r.tequila)!.valueMinor).toBe(1500000);
    } finally { await db.close(); }
  });

  it("el pedido digital usa el mismo motor; anulado antes de preparar devuelve una sola vez", async () => {
    const db = await database();
    try {
      const r = await setupRecipe(db);
      await actor(db, ids.customer, "c-1", false);
      const order = await command(db, createInput("receta-app"));
      // createInput pide dos unidades: 2 × 60 ml.
      expect(num((await item(db, r.tequila)).on_hand)).toBe(750 - 120);
      const [{ id }] = await owner<{ id: string }>(db, "select id from public.orders order by created_at desc limit 1");
      expect(order).toBeTruthy();
      await owner(db, `update public.orders set status='canceled' where id='${id}'`);
      expect(num((await item(db, r.tequila)).on_hand)).toBe(750);
      // Un segundo cambio de estado no vuelve a devolver.
      await owner(db, `update public.orders set status='queued' where id='${id}'; update public.orders set status='expired' where id='${id}'`);
      expect(num((await item(db, r.tequila)).on_hand)).toBe(750);
    } finally { await db.close(); }
  });

  it("sin existencias de insumo no se bloquea la venta: queda en negativo y señalado", async () => {
    const db = await database();
    try {
      const r = await setupRecipe(db);
      await asAdmin(db);
      await call(db, "inventory_count", { venueId: ids.venue, counts: [{ itemId: r.tequila, counted: 30 }] });
      await asBartender(db);
      const c = await call<{ id: string }>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      await call(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: key("add") });
      await asAdmin(db);
      const o = await call<Overview>(db, "inventory_overview", { venueId: ids.venue });
      expect(o.items.find((i) => i.id === r.tequila)).toMatchObject({ negative: true, low: true });
      expect(num(o.items.find((i) => i.id === r.tequila)!.onHand)).toBe(-30);
    } finally { await db.close(); }
  });

  it("costo promedio ponderado, recepción idempotente, merma y conteo valorizados", async () => {
    const db = await database();
    try {
      const r = await setupRecipe(db);
      await asAdmin(db);
      const k = key("rcv");
      // Entran 750 ml más a ₡18 000: (750×2000 + 1 800 000) / 1500 = 2200 por ml.
      await call(db, "inventory_receive", { itemId: r.tequila, quantity: 750, totalCostMinor: 1800000, idempotencyKey: k });
      await call(db, "inventory_receive", { itemId: r.tequila, quantity: 750, totalCostMinor: 1800000, idempotencyKey: k });
      let t = await item(db, r.tequila);
      expect(num(t.on_hand)).toBe(1500);
      expect(num(t.unit_cost)).toBe(2200);
      await expect(call(db, "inventory_receive", { itemId: r.tequila, quantity: 1, totalCostMinor: 100, reference: "4111111111111111", idempotencyKey: key("rcv") })).rejects.toThrow(/CARD_DATA_FORBIDDEN/);

      await asBartender(db);
      await call(db, "inventory_waste", { itemId: r.tequila, quantity: 50, reason: "Botella rota" });
      await expect(call(db, "inventory_count", { venueId: ids.venue, counts: [{ itemId: r.tequila, counted: 1 }] })).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      const counted = await call<{ varianceMinor: number }>(db, "inventory_count", { venueId: ids.venue, counts: [{ itemId: r.tequila, counted: 1400 }] });
      // Esperado 1450, contado 1400: faltan 50 ml × 2200 = −110 000.
      expect(counted.varianceMinor).toBe(-110000);
      t = await item(db, r.tequila);
      expect(num(t.on_hand)).toBe(1400);
      const o = await call<Overview>(db, "inventory_overview", { venueId: ids.venue });
      expect(o.period.waste.costMinor).toBe(110000);
      expect(o.period.count.costMinor).toBe(110000);
      expect(o.movements.map((m) => m.kind)).toEqual(expect.arrayContaining(["waste", "count", "receive"]));
      // Append-only.
      await expect(owner(db, "update private.inventory_movements set qty_delta=0")).rejects.toThrow();
      const [audit] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action like 'inventory.%'");
      expect(audit.n).toBeGreaterThanOrEqual(6);
    } finally { await db.close(); }
  });

  it("aislamiento y permisos: otro local, cliente y bartender sin costos", async () => {
    const db = await database();
    try {
      const r = await setupRecipe(db);
      await asBartender(db);
      await expect(call(db, "inventory_overview", { venueId: ids.venue })).rejects.toThrow(/NOT_AUTHORIZED/);
      await expect(call(db, "recipe_set", { productId: PALOMA, components: [] })).rejects.toThrow(/NOT_AUTHORIZED/);
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "inventory_waste", { itemId: r.tequila, quantity: 1, reason: "x" })).rejects.toThrow(/NOT_FOUND/);
      await expect(db.query("select * from private.inventory_items")).rejects.toThrow();
      await asAdmin(db);
      await expect(call(db, "inventory_overview", { venueId: ids.patio })).rejects.toThrow(/NOT_FOUND/);
      const patioProduct = "30000000-0000-4000-8000-000000000007";
      await expect(call(db, "recipe_set", { productId: patioProduct, components: [{ itemId: r.tequila, quantity: 10 }] })).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "inventory_item_save", { venueId: ids.venue, name: "tequila BLANCO", unit: "ml" })).rejects.toThrow(/NAME_TAKEN/);
      await expect(call(db, "inventory_item_save", { venueId: ids.venue, itemId: r.tequila, name: "Tequila blanco", unit: "g" })).rejects.toThrow(/UNIT_LOCKED/);
    } finally { await db.close(); }
  });
});
