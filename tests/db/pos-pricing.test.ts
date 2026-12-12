import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { call, owner } from "./platform-helpers";

/** Onza POS · precios por regla (migración 072): happy hour, horario, evento, cantidad y promoción, con el precio fijado por la base. */
type Db = Awaited<ReturnType<typeof database>>;
type Quote = { listMinor: number; unitMinor: number; rule: { id: string; name: string; kind: string } | null };
type Line = { id: string; productId: string; unitPriceMinor: number; grossMinor: number; quantity: number };
type Check = { id: string; totalMinor: number; lines: Line[] };

const PALOMA = ids.product; // 450000
const NEGRONI = "30000000-0000-4000-8000-000000000002"; // 550000
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);
// 2026-12-11 es viernes y 2026-12-12 sábado, hora de Costa Rica (UTC−6).
const at = (local: string) => `${local}-06:00`;
const quote = (db: Db, productId: string, quantity = 1, when?: string) => call<Quote>(db, "pos_price_quote", { productId, quantity, at: when });
const rule = (db: Db, extra: Record<string, unknown>) => call<{ id: string }>(db, "pos_price_rule_save", { venueId: ids.venue, name: "Regla", kind: "promo", effect: "percent", value: 1000, ...extra });

describe("POS · reglas de precio", () => {
  it("sin reglas el precio es el de lista y la cuenta se comporta como antes", async () => {
    const db = await database();
    try {
      await asBartender(db);
      expect(await quote(db, PALOMA)).toEqual({ listMinor: 450000, unitMinor: 450000, rule: null, productId: PALOMA });
      const c = await call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      const added = await call<Check>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 2, expectedPriceMinor: 450000 }], idempotencyKey: key("add") });
      expect(added.lines[0]).toMatchObject({ unitPriceMinor: 450000, grossMinor: 900000 });
      expect((await db.query("select list_price_minor,price_rule from public.pos_check_lines")).rows[0]).toEqual({ list_price_minor: 450000, price_rule: null });
    } finally { await db.close(); }
  });

  it("happy hour de viernes 17:00–19:00: aplica dentro, no fuera ni otro día", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      await rule(db, { name: "Happy hour", kind: "happy_hour", days: [5], startsAt: "17:00", endsAt: "19:00", effect: "percent", value: 2500, productIds: [PALOMA] });
      await asBartender(db);
      expect(await quote(db, PALOMA, 1, at("2026-12-11T18:00:00"))).toMatchObject({ unitMinor: 337500, rule: { name: "Happy hour", kind: "happy_hour" } });
      expect((await quote(db, PALOMA, 1, at("2026-12-11T19:00:00"))).rule).toBeNull();
      expect((await quote(db, PALOMA, 1, at("2026-12-11T16:59:00"))).rule).toBeNull();
      expect((await quote(db, PALOMA, 1, at("2026-12-12T18:00:00"))).rule).toBeNull(); // sábado
      expect((await quote(db, NEGRONI, 1, at("2026-12-11T18:00:00"))).rule).toBeNull(); // otro producto
    } finally { await db.close(); }
  });

  it("la ventana que cruza la medianoche cuenta como del día en que empezó", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      await rule(db, { name: "Noche de viernes", kind: "schedule", days: [5], startsAt: "22:00", endsAt: "02:00", effect: "fixed_price", value: 300000, productIds: [PALOMA] });
      await asBartender(db);
      expect((await quote(db, PALOMA, 1, at("2026-12-11T23:30:00")))).toMatchObject({ unitMinor: 300000 });
      expect((await quote(db, PALOMA, 1, at("2026-12-12T01:00:00")))).toMatchObject({ unitMinor: 300000 }); // sábado 01:00 = noche del viernes
      expect((await quote(db, PALOMA, 1, at("2026-12-11T01:00:00"))).rule).toBeNull(); // viernes 01:00 = noche del jueves
      expect((await quote(db, PALOMA, 1, at("2026-12-12T23:30:00"))).rule).toBeNull(); // sábado 23:30
      expect((await quote(db, PALOMA, 1, at("2026-12-12T02:00:00"))).rule).toBeNull(); // el fin es exclusivo
    } finally { await db.close(); }
  });

  it("evento por fechas, descuento por cantidad y gana el mejor precio para el cliente", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      await rule(db, { name: "Noche de partido", kind: "event", validFrom: "2026-12-12", validTo: "2026-12-12", effect: "amount_off", value: 50000 });
      await rule(db, { name: "Pague 3 y ahorre", kind: "quantity", minQty: 3, effect: "percent", value: 1500, productIds: [PALOMA] });
      await asBartender(db);
      // Sábado: 450000−50000=400000. Con 3 unidades el 15 % da 382500, que es mejor.
      expect(await quote(db, PALOMA, 1, at("2026-12-12T20:00:00"))).toMatchObject({ unitMinor: 400000, rule: { name: "Noche de partido" } });
      expect(await quote(db, PALOMA, 3, at("2026-12-12T20:00:00"))).toMatchObject({ unitMinor: 382500, rule: { name: "Pague 3 y ahorre" } });
      expect((await quote(db, PALOMA, 2, at("2026-12-11T20:00:00"))).rule).toBeNull(); // viernes: ni evento ni cantidad
      expect(await quote(db, PALOMA, 3, at("2026-12-11T20:00:00"))).toMatchObject({ unitMinor: 382500 });
    } finally { await db.close(); }
  });

  it("nunca sube el precio ni baja de cero; una regla inactiva o archivada no cuenta", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      const sube = await rule(db, { name: "Precio fijo alto", effect: "fixed_price", value: 900000, productIds: [PALOMA] });
      await rule(db, { name: "Gratis", effect: "amount_off", value: 99999999, productIds: [NEGRONI] });
      await asBartender(db);
      expect((await quote(db, PALOMA)).rule).toBeNull();
      expect(await quote(db, NEGRONI)).toMatchObject({ unitMinor: 0 });
      await asAdmin(db);
      const off = await rule(db, { name: "Apagada", active: false, effect: "percent", value: 5000, productIds: [PALOMA] });
      expect((await quote(db, PALOMA)).rule).toBeNull();
      // Archivar y restaurar (deshacer).
      const live = await rule(db, { name: "Vigente", effect: "percent", value: 1000, productIds: [PALOMA] });
      expect(await quote(db, PALOMA)).toMatchObject({ unitMinor: 405000 });
      await call(db, "pos_price_rule_archive", { ruleId: live.id });
      expect((await quote(db, PALOMA)).rule).toBeNull();
      await call(db, "pos_price_rule_archive", { ruleId: live.id, archived: false });
      expect(await quote(db, PALOMA)).toMatchObject({ unitMinor: 405000 });
      expect(sube.id && off.id).toBeTruthy();
    } finally { await db.close(); }
  });

  it("la línea guarda precio de lista, precio efectivo y la foto de la regla; el precio lo fija la base", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      const r = await rule(db, { name: "Dos por uno", kind: "quantity", minQty: 2, effect: "percent", value: 5000, productIds: [PALOMA] });
      await asBartender(db);
      const c = await call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      const add = (qty: number, expected?: number) => call<Check>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: qty, ...(expected === undefined ? {} : { expectedPriceMinor: expected }) }], idempotencyKey: key("add") });
      const one = await add(1, 450000);
      expect(one.lines[0]).toMatchObject({ unitPriceMinor: 450000, grossMinor: 450000 });
      const two = await add(2, 450000); // la pantalla vieja mostraba el precio de lista: se acepta
      const l2 = two.lines.find((l) => l.quantity === 2)!;
      expect(l2).toMatchObject({ unitPriceMinor: 225000, grossMinor: 450000 });
      await expect(add(2, 123)).rejects.toThrow(/PRICE_CHANGED/); // un precio viejo cualquiera no
      const row = (await db.query("select unit_price_minor,list_price_minor,price_rule from public.pos_check_lines where id=$1", [l2.id])).rows[0] as { unit_price_minor: number; list_price_minor: number; price_rule: { id: string; name: string } };
      expect(row).toMatchObject({ unit_price_minor: 225000, list_price_minor: 450000 });
      expect(row.price_rule).toMatchObject({ id: r.id, name: "Dos por uno" });
      // Editar o archivar la regla después no cambia la línea vendida.
      await asAdmin(db);
      await call(db, "pos_price_rule_archive", { ruleId: r.id });
      await asBartender(db);
      expect((await call<Check>(db, "pos_check_get", { checkId: c.id })).lines.find((l) => l.id === l2.id)).toMatchObject({ unitPriceMinor: 225000 });
    } finally { await db.close(); }
  });

  it("solo gerencia administra reglas; productos ajenos y datos inválidos se rechazan; otro local no ve nada", async () => {
    const db = await database();
    try {
      await asBartender(db);
      await expect(rule(db, {})).rejects.toThrow(/NOT_AUTHORIZED/);
      await asAdmin(db);
      await expect(rule(db, { productIds: ["30000000-0000-4000-8000-000000000007"] })).rejects.toThrow(/NOT_FOUND/); // producto del Patio
      await expect(rule(db, { effect: "percent", value: 10001 })).rejects.toThrow(/INVALID_INPUT/);
      await expect(rule(db, { startsAt: "17:00" })).rejects.toThrow(/INVALID_INPUT/); // falta el fin
      await expect(rule(db, { startsAt: "17:00", endsAt: "17:00" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(rule(db, { validFrom: "2026-12-12", validTo: "2026-12-01" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(rule(db, { days: [7] })).rejects.toThrow(/INVALID_INPUT/);
      await expect(rule(db, { kind: "otro" })).rejects.toThrow(/INVALID_INPUT/);
      const ok = await rule(db, { name: "Original", value: 500 });
      // Editar conserva la misma regla.
      const edited = await call<{ id: string; name: string }>(db, "pos_price_rule_save", { venueId: ids.venue, ruleId: ok.id, name: "Editada", kind: "promo", effect: "percent", value: 700 });
      expect(edited).toMatchObject({ id: ok.id, name: "Editada" });
      expect((await db.query("select count(*)::int n from public.price_rules")).rows[0]).toEqual({ n: 1 });
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "pos_price_rules_list", { venueId: ids.venue })).rejects.toThrow(/NOT_FOUND/);
      expect((await db.query("select count(*)::int n from public.price_rules")).rows[0]).toEqual({ n: 0 }); // RLS
      await asAdmin(db);
      await expect(call(db, "pos_price_rule_archive", { ruleId: ok.id })).resolves.toBeTruthy();
      // Auditoría de cada cambio.
      const [audit] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action like 'pos.price_rule%'");
      expect(audit.n).toBeGreaterThanOrEqual(3);
    } finally { await db.close(); }
  });
});
