import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { call, owner } from "./platform-helpers";

/** Onza POS · plano de mesas (migración 074): posiciones, mesero asignado, ocupación real y consumo mínimo. */
type Db = Awaited<ReturnType<typeof database>>;
type Spot = { id: string; label: string; x: number; y: number; shape: string; seats: number; placed: boolean; serverId: string | null; serverName: string | null; minSpendMinor: number; occupied: boolean;
  check: { id: string; number: number; guests: number | null; totalMinor: number; subtotalMinor: number; shortfallMinor: number } | null };
type Floor = { canEdit: boolean; canAssign: boolean; areas: string[]; servers: { id: string; name: string }[]; spots: Spot[] };

const PALOMA = ids.product; // 450000
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);
const floor = (db: Db, venueId = ids.venue) => call<Floor>(db, "pos_floor_get", { venueId });
async function spots(db: Db, labels: string[], venue = ids.venue) {
  const out: string[] = [];
  for (const [i, l] of labels.entries()) out.push((await owner<{ id: string }>(db, `insert into public.delivery_spots(venue_id,label,area,position) values('${venue}','${l}','${i < 2 ? "Salón" : "Terraza"}',${i}) returning id`))[0].id);
  return out;
}

describe("POS · plano de mesas", () => {
  it("mesas sin posición salen sin ubicar; gerencia las ubica, les pone mesero y consumo mínimo; el cambio se puede editar y deshacer", async () => {
    const db = await database();
    try {
      const [m1, m2, m3] = await spots(db, ["Mesa 1", "Mesa 2", "Barra"]);
      await asAdmin(db);
      const f0 = await floor(db);
      expect(f0).toMatchObject({ canEdit: true, canAssign: true, areas: ["Salón", "Terraza"] });
      expect(f0.spots.map((s) => [s.label, s.placed])).toEqual([["Mesa 1", false], ["Mesa 2", false], ["Barra", false]]);
      expect(f0.servers.map((s) => s.id)).toContain(ids.staff);

      await call(db, "pos_floor_save", { venueId: ids.venue, spots: [
        { spotId: m1, x: 100, y: 120, w: 100, h: 100, shape: "round", seats: 4, serverId: ids.staff, minSpendMinor: 500000 },
        { spotId: m2, x: 300, y: 120, shape: "rect", w: 160, h: 90, seats: 6 },
      ] });
      const f1 = await floor(db);
      const s1 = f1.spots.find((s) => s.id === m1)!;
      expect(s1).toMatchObject({ x: 100, y: 120, shape: "round", seats: 4, placed: true, serverId: ids.staff, minSpendMinor: 500000 });
      expect(s1.serverName).toBeTruthy();
      expect(f1.spots.find((s) => s.id === m3)!.placed).toBe(false);
      // Editar: se mueve la mesa y se quita el mesero (deshacer lo anterior).
      await call(db, "pos_floor_save", { venueId: ids.venue, spots: [{ spotId: m1, x: 500, y: 500, w: 100, h: 100, shape: "square", seats: 2 }] });
      expect((await floor(db)).spots.find((s) => s.id === m1)).toMatchObject({ x: 500, y: 500, shape: "square", seats: 2, serverId: null, minSpendMinor: 0 });
    } finally { await db.close(); }
  });

  it("validaciones: fuera del lienzo, forma o mesero inválidos y mesas de otro local; solo gerencia guarda", async () => {
    const db = await database();
    try {
      const [m1] = await spots(db, ["Mesa 1"]);
      const [p1] = await spots(db, ["Patio 1"], ids.patio);
      await asBartender(db);
      await expect(call(db, "pos_floor_save", { venueId: ids.venue, spots: [{ spotId: m1, x: 1, y: 1 }] })).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      const save = (s: Record<string, unknown>) => call(db, "pos_floor_save", { venueId: ids.venue, spots: [{ spotId: m1, ...s }] });
      await expect(save({ x: 1001 })).rejects.toThrow(/INVALID_INPUT/);
      await expect(save({ w: 10 })).rejects.toThrow(/INVALID_INPUT/);
      await expect(save({ shape: "triangulo" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(save({ seats: 0 })).rejects.toThrow(/INVALID_INPUT/);
      await expect(save({ serverId: ids.customer })).rejects.toThrow(/INVALID_SERVER/); // un cliente no atiende mesas
      await expect(call(db, "pos_floor_save", { venueId: ids.venue, spots: [{ spotId: p1, x: 1, y: 1 }] })).rejects.toThrow(/NOT_FOUND/); // mesa del Patio
      await expect(call(db, "pos_floor_save", { venueId: ids.venue, spots: [] })).rejects.toThrow(/INVALID_INPUT/);
      // Todo o nada: una mesa mala en el lote no deja guardada a la buena.
      await expect(call(db, "pos_floor_save", { venueId: ids.venue, spots: [{ spotId: m1, x: 10, y: 10 }, { spotId: m1, x: 2000, y: 10 }] })).rejects.toThrow(/INVALID_INPUT/);
      expect((await floor(db)).spots[0].placed).toBe(false);
      await expect(floor(db, ids.patio)).rejects.toThrow(/NOT_FOUND/); // el administrador de Sala Norte no ve el plano del Patio
      await actor(db, ids.customer, "c-1", false);
      await expect(floor(db)).rejects.toThrow(/NOT_FOUND/);
      expect(await owner<{ n: number }>(db, "select count(*)::int n from private.pos_spot_plan")).toEqual([{ n: 0 }]);
    } finally { await db.close(); }
  });

  it("la ocupación sale de la cuenta abierta (no de una marca) y se libera sola al pagar; muestra el faltante del consumo mínimo", async () => {
    const db = await database();
    try {
      const [m1, m2] = await spots(db, ["Mesa 1", "Mesa 2"]);
      await asAdmin(db);
      await call(db, "pos_floor_save", { venueId: ids.venue, spots: [{ spotId: m1, x: 100, y: 100, minSpendMinor: 1000000 }, { spotId: m2, x: 300, y: 100 }] });
      const t = await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja 1" });
      await asBartender(db);
      const s = await call<{ id: string }>(db, "pos_session_open", { terminalId: t.id, openingFloatMinor: 0 });
      expect((await floor(db)).spots.every((x) => !x.occupied)).toBe(true);
      const c = await call<{ id: string; totalMinor: number }>(db, "pos_check_open", { venueId: ids.venue, kind: "table", spotId: m1, guests: 3, idempotencyKey: key("open") });
      const a = await call<{ id: string; totalMinor: number }>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: key("add") });
      const f = await floor(db);
      const mesa1 = f.spots.find((x) => x.id === m1)!;
      expect(mesa1).toMatchObject({ occupied: true, check: { guests: 3 } });
      expect(mesa1.check!.shortfallMinor).toBe(1000000 - mesa1.check!.subtotalMinor);
      expect(mesa1.check!.shortfallMinor).toBeGreaterThan(0);
      expect(f.spots.find((x) => x.id === m2)!.occupied).toBe(false);
      await call(db, "pos_check_pay", { checkId: c.id, sessionId: s.id, idempotencyKey: key("pay"), tenders: [{ method: "cash", amountMinor: a.totalMinor }] });
      expect((await floor(db)).spots.find((x) => x.id === m1)).toMatchObject({ occupied: false, check: null });
    } finally { await db.close(); }
  });

  it("caja reasigna el mesero (y lo quita); un bartender no; el mesero tiene que ser del equipo del local", async () => {
    const db = await database();
    try {
      const [m1] = await spots(db, ["Mesa 1"]);
      await asBartender(db);
      expect(await call(db, "pos_spot_assign", { spotId: m1, serverId: ids.staff })).toMatchObject({ serverId: ids.staff });
      expect((await floor(db)).spots[0]).toMatchObject({ serverId: ids.staff });
      expect((await floor(db))).toMatchObject({ canEdit: false, canAssign: true });
      await expect(call(db, "pos_spot_assign", { spotId: m1, serverId: ids.customer })).rejects.toThrow(/INVALID_SERVER/);
      await call(db, "pos_spot_assign", { spotId: m1, serverId: null });
      expect((await floor(db)).spots[0].serverId).toBeNull();
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "pos_spot_assign", { spotId: m1, serverId: null })).rejects.toThrow(/NOT_FOUND/);
    } finally { await db.close(); }
  });
});
