import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { actor, command, createInput, ids } from "./helpers";
import { owner, paidOrder, rpc, setup, users } from "./economy-helpers";

type Db = Awaited<ReturnType<typeof setup>>;
type Totals = { total: number; order: number; manual: number; alcohol: number; zero: number; other: number; venues: string[] };
type Overview = { day: string; share: boolean; today: Totals; logs: { id: string; source: string; kind: string; qty: number; excluded: boolean; day: string }[] };
const overview = (db: Db, who: string = ids.customer) => rpc<Overview>(db, who, "drinks_overview");
async function befriend(db: Db, a: string = ids.customer, b: string = users.friend) {
  await db.exec("reset role");
  await db.exec(`insert into public.friendships(requester,addressee,status) values('${a}','${b}','accepted')`);
}
async function run(fn: (db: Db) => Promise<void>) {
  const db = await setup();
  try {
    await fn(db);
  } finally {
    await db.close();
  }
}

describe("contador de drinks: pedidos ONZA", () => {
  it("un pedido entregado suma sus bebidas con origen «order»; uno sin entregar no", async () =>
    run(async (db) => {
      await paidOrder(db, "dr-1");
      await actor(db, ids.customer, "device-dr-2", false);
      await command(db, createInput("dr-2"));
      const o = await overview(db);
      expect(o.today).toMatchObject({ total: 2, order: 2, manual: 0, alcohol: 2 });
      expect(o.logs.filter((l) => l.source === "order")).toHaveLength(1);
      expect(o.logs[0].kind).toBe("cocktail");
    }));

  it("«No lo tomé yo» saca el renglón del contador sin tocar el pedido, y se puede deshacer", async () =>
    run(async (db) => {
      const orderId = await paidOrder(db, "dr-3");
      const item = (await overview(db)).logs[0].id;
      await rpc(db, ids.customer, "drinks_exclude", item, true);
      expect((await overview(db)).today.total).toBe(0);
      const status = await owner<{ status: string }>(db, "select status from public.orders where id=$1", [orderId]);
      expect(status[0].status).toBe("delivered");
      await rpc(db, ids.customer, "drinks_exclude", item, false);
      expect((await overview(db)).today.total).toBe(2);
      await expect(rpc(db, users.friend, "drinks_exclude", item, true)).rejects.toThrow(/NOT_FOUND/);
    }));

  it("clasifica bebidas y deja fuera la comida", async () =>
    run(async (db) => {
      const kind = async (label: string, name: string) => (await owner<{ k: string | null }>(db, "select private.drink_kind_of($1,$2) as k", [label, name]))[0].k;
      expect(await kind("Cervezas", "IPA de la casa")).toBe("beer");
      expect(await kind("Cocteles", "Gin tonic")).toBe("cocktail");
      expect(await kind("Bebidas", "Limonada")).toBe("zero");
      expect(await kind("Comida", "Hamburguesa")).toBeNull();
      expect(await kind("Para compartir", "Nachos")).toBeNull();
      expect(await kind("Clásicos", "Negroni")).toBe("cocktail");
    }));
});

describe("contador de drinks: registros manuales", () => {
  it("suma al instante, sin XP, monedas ni movimientos", async () =>
    run(async (db) => {
      const before = await rpc<{ coins: number; xp: number }>(db, ids.customer, "economy_wallet");
      await rpc(db, ids.customer, "drinks_add", { kind: "beer", qty: 3, name: "Cerveza en la barra" });
      const o = await overview(db);
      expect(o.today).toMatchObject({ total: 3, manual: 3, order: 0 });
      const after = await rpc<{ coins: number; xp: number }>(db, ids.customer, "economy_wallet");
      expect([after.coins, after.xp]).toEqual([before.coins, before.xp]);
    }));

  it("valida cantidad, tipo y fecha (permite fechas pasadas, no futuras)", async () =>
    run(async (db) => {
      for (const bad of [{ kind: "beer", qty: 0 }, { kind: "beer", qty: 10000 }, { kind: "agua bendita", qty: 1 }, { kind: "beer", qty: 1, loggedAt: "2999-01-01T00:00:00Z" }, { kind: "beer", qty: "x" }])
        await expect(rpc(db, ids.customer, "drinks_add", bad)).rejects.toThrow(/INVALID_INPUT/);
      await rpc(db, ids.customer, "drinks_add", { kind: "wine", qty: 250, loggedAt: "2024-05-10T22:00:00-06:00" });
      const o = await overview(db);
      expect(o.today.total).toBe(0);
      const all = await owner<{ t: Totals }>(db, "select private.drink_totals($1) as t", [ids.customer]);
      expect(all[0].t.total).toBe(250);
    }));

  it("se edita y se borra solo lo propio", async () =>
    run(async (db) => {
      const { id } = await rpc<{ id: string }>(db, ids.customer, "drinks_add", { kind: "shot", qty: 1 });
      await rpc(db, ids.customer, "drinks_edit", id, { kind: "spirit", qty: 4 });
      expect((await overview(db)).today).toMatchObject({ total: 4 });
      await expect(rpc(db, users.friend, "drinks_edit", id, { kind: "beer", qty: 1 })).rejects.toThrow(/NOT_FOUND/);
      await expect(rpc(db, users.friend, "drinks_delete", id)).rejects.toThrow(/NOT_FOUND/);
      await rpc(db, ids.customer, "drinks_delete", id);
      expect((await overview(db)).today.total).toBe(0);
    }));

  it("el total de hoy solo lo ven amistades y solo si se activa", async () =>
    run(async (db) => {
      await befriend(db);
      await rpc(db, ids.customer, "drinks_add", { kind: "beer", qty: 2 });
      expect(await rpc(db, users.friend, "drinks_friends")).toEqual([]);
      await rpc(db, ids.customer, "drinks_share", true);
      expect(await rpc(db, users.friend, "drinks_friends")).toEqual([{ user_id: ids.customer, total: 2 }]);
      expect(await rpc(db, users.stranger, "drinks_friends")).toEqual([]);
    }));
});

describe("salidas", () => {
  it("solo con amistades; quienes están la ven, confirman y votan; los drinks se muestran solo si la persona comparte", async () =>
    run(async (db) => {
      await befriend(db);
      const input = { title: "Viernes", startsAt: new Date(Date.now() + 86400000).toISOString(), venueIds: [ids.venue, ids.patio], invitees: [users.friend] };
      await expect(rpc(db, ids.customer, "outing_create", { ...input, invitees: [users.stranger] })).rejects.toThrow(/NOT_FRIENDS/);
      await expect(rpc(db, ids.customer, "outing_create", { ...input, venueIds: [] })).rejects.toThrow(/INVALID_INPUT/);
      const { id } = await rpc<{ id: string }>(db, ids.customer, "outing_create", input);
      expect(await rpc(db, users.stranger, "outings_list")).toEqual([]);
      await rpc(db, users.friend, "outing_rsvp", id, "going");
      await rpc(db, users.friend, "outing_vote", id, ids.patio);
      await expect(rpc(db, users.stranger, "outing_vote", id, ids.patio)).rejects.toThrow(/NOT_FOUND/);
      await rpc(db, users.friend, "drinks_add", { kind: "beer", qty: 2, outingId: id });
      type Outing = { venues: { id: string; votes: number }[]; members: { user: { user_id: string }; status: string; drinks: number | null }[] };
      const [o] = await rpc<Outing[]>(db, ids.customer, "outings_list");
      expect(o.venues.find((v) => v.id === ids.patio)?.votes).toBe(1);
      expect(o.members.find((m) => m.user.user_id === users.friend)).toMatchObject({ status: "going", drinks: null });
      await rpc(db, users.friend, "drinks_share", true);
      const [o2] = await rpc<Outing[]>(db, ids.customer, "outings_list");
      expect(o2.members.find((m) => m.user.user_id === users.friend)?.drinks).toBe(2);
    }));
});

describe("reversión", () => {
  it("la migración 055 se revierte sin errores", async () =>
    run(async (db) => {
      await db.exec("reset role");
      await db.exec(readFileSync("supabase/rollbacks/202612020055_drinks_outings.down.sql", "utf8"));
      const left = await owner<{ n: number }>(db, "select count(*)::int as n from pg_proc where proname like 'drinks_%' or proname like 'outing%'");
      expect(left[0].n).toBe(0);
    }));
});
