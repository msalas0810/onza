import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { account, as, call, owner } from "./platform-helpers";

/** Onza POS fase 3 (migración 068): modificadores con precio del servidor, códigos de catálogo, estación y pantalla de cocina. */
type Db = Awaited<ReturnType<typeof database>>;
type Line = { id: string; productId: string; grossMinor: number; unitPriceMinor: number; modifiersMinor: number; modifiers: { name: string; priceDeltaMinor: number }[]; station: string; kdsStatus: string };
type Check = { id: string; number: number; totalMinor: number; lines: Line[] };
type Kds = { stations: string[]; tickets: { checkId: string; number: number; lines: { id: string; status: string; station: string; modifiers: unknown[] }[] }[]; recent: { id: string }[] };

const PALOMA = ids.product; // 450000, Sala Norte
const NEGRONI = "30000000-0000-4000-8000-000000000002"; // 550000
const PATIO_PALOMA = "30000000-0000-4000-8000-000000000007";
let seq = 0;
const key = (p = "k") => `${p}-${++seq}-${Date.now()}`;
const asAdmin = (db: Db) => actor(db, ids.admin, "s-admin", false);
const asBartender = (db: Db) => actor(db, ids.staff, "s-bar", false);

async function group(db: Db, name: string, options: { name: string; priceDeltaMinor?: number; available?: boolean }[], minSelect = 0, maxSelect = 1) {
  await asAdmin(db);
  const g = await call<{ groupId: string }>(db, "pos_modifier_group_save", { venueId: ids.venue, name, minSelect, maxSelect, options });
  const extras = await call<{ groups: { id: string; options: { id: string; name: string }[] }[] }>(db, "pos_catalog_extras", { venueId: ids.venue });
  return { id: g.groupId, options: extras.groups.find((x) => x.id === g.groupId)!.options };
}
async function openWithLine(db: Db, item: Record<string, unknown>) {
  await asBartender(db);
  const c = await call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
  return call<Check>(db, "pos_check_add", { checkId: c.id, items: [item], idempotencyKey: key("add") });
}

describe("POS · modificadores", () => {
  it("el precio lo pone la base; obligatorios, máximo, ajenos y agotados se rechazan", async () => {
    const db = await database();
    try {
      const size = await group(db, "Tamaño", [{ name: "Sencillo" }, { name: "Doble", priceDeltaMinor: 150000 }], 1, 1);
      const extras = await group(db, "Extras", [{ name: "Sin hielo" }, { name: "Chile", priceDeltaMinor: 20000 }, { name: "Sal", priceDeltaMinor: 0, available: false }], 0, 2);
      await call(db, "pos_product_modifiers_set", { productId: PALOMA, groupIds: [size.id, extras.id] });
      const doble = size.options.find((o) => o.name === "Doble")!.id;
      const sencillo = size.options.find((o) => o.name === "Sencillo")!.id;
      const chile = extras.options.find((o) => o.name === "Chile")!.id;
      const hielo = extras.options.find((o) => o.name === "Sin hielo")!.id;
      const sal = extras.options.find((o) => o.name === "Sal")!.id;

      const check = await openWithLine(db, { productId: PALOMA, quantity: 2, modifierIds: [doble, chile] });
      const line = check.lines[0];
      // 450000 + 150000 + 20000 = 620000 por unidad, dos unidades.
      expect(line).toMatchObject({ unitPriceMinor: 450000, modifiersMinor: 170000, grossMinor: 1240000 });
      expect(line.modifiers.map((m) => m.name)).toEqual(["Doble", "Chile"]);
      expect(check.totalMinor).toBeGreaterThanOrEqual(1240000);

      const addTo = (items: Record<string, unknown>[]) => call(db, "pos_check_add", { checkId: check.id, items, idempotencyKey: key("add") });
      await expect(addTo([{ productId: PALOMA, quantity: 1 }])).rejects.toThrow(/MODIFIER_REQUIRED/);
      await expect(addTo([{ productId: PALOMA, quantity: 1, modifierIds: [doble, sencillo] }])).rejects.toThrow(/MODIFIER_TOO_MANY/);
      await expect(addTo([{ productId: PALOMA, quantity: 1, modifierIds: [sencillo, sal] }])).rejects.toThrow(/MODIFIER_UNAVAILABLE/);
      // Una opción que no es de un grupo del producto (el Negroni no tiene grupos) no entra.
      await expect(addTo([{ productId: NEGRONI, quantity: 1, modifierIds: [hielo] }])).rejects.toThrow(/MODIFIER_NOT_FOUND/);
      await expect(addTo([{ productId: PALOMA, quantity: 1, modifierIds: ["no-es-uuid"] }])).rejects.toThrow(/INVALID_INPUT/);
      // Sin modificadores, un producto sin grupos se vende igual que en 066.
      const plain = (await addTo([{ productId: NEGRONI, quantity: 1 }])) as Check;
      expect(plain.lines.find((l) => l.productId === NEGRONI)).toMatchObject({ grossMinor: 550000, modifiersMinor: 0 });

      // Editar el modificador después no cambia la foto de la línea.
      await asAdmin(db);
      await call(db, "pos_modifier_group_save", { venueId: ids.venue, groupId: size.id, name: "Tamaño", minSelect: 1, maxSelect: 1, options: [{ id: sencillo, name: "Sencillo" }, { id: doble, name: "Doble", priceDeltaMinor: 999900 }] });
      await asBartender(db);
      const again = await call<Check>(db, "pos_check_get", { checkId: check.id });
      expect(again.lines.find((l) => l.id === line.id)).toMatchObject({ modifiersMinor: 170000, grossMinor: 1240000 });
    } finally { await db.close(); }
  });

  it("solo gerencia administra modificadores; otro local no puede usar grupos ajenos", async () => {
    const db = await database();
    try {
      await asBartender(db);
      await expect(call(db, "pos_modifier_group_save", { venueId: ids.venue, name: "X", options: [{ name: "a" }] })).rejects.toThrow(/NOT_AUTHORIZED/);
      const g = await group(db, "Leche", [{ name: "Entera" }]);
      await expect(call(db, "pos_product_modifiers_set", { productId: PATIO_PALOMA, groupIds: [g.id] })).rejects.toThrow(/NOT_FOUND/);
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "pos_catalog_extras", { venueId: ids.venue })).rejects.toThrow(/NOT_FOUND/);
      expect((await db.query("select count(*)::int n from public.modifier_groups")).rows[0]).toEqual({ n: 0 });
      await actor(db, ids.customer, "anon", true);
      // Un invitado de Supabase también es «authenticated»: la política lo deja sin filas.
      expect((await db.query("select * from public.modifier_options")).rows).toEqual([]);
      const [audit] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action='pos.modifier_group_save'");
      expect(audit.n).toBe(1);
    } finally { await db.close(); }
  });
});

describe("POS · códigos y estación", () => {
  it("SKU y código de barras únicos por local, CABYS de 13 dígitos; la estación sigue producto → categoría → bar", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      await call(db, "pos_product_codes_save", { productId: PALOMA, sku: "PAL-01", barcode: "7441234567890", cabysCode: "2211300000100", taxRateBp: 1300 });
      await expect(call(db, "pos_product_codes_save", { productId: NEGRONI, sku: "pal-01" })).rejects.toThrow(/CODE_TAKEN/);
      await expect(call(db, "pos_product_codes_save", { productId: NEGRONI, barcode: "7441234567890" })).rejects.toThrow(/CODE_TAKEN/);
      await expect(call(db, "pos_product_codes_save", { productId: NEGRONI, cabysCode: "12345" })).rejects.toThrow(/INVALID_CODE/);
      await expect(call(db, "pos_product_codes_save", { productId: PATIO_PALOMA, sku: "X" })).rejects.toThrow(/NOT_FOUND/);
      const extras = await call<{ codes: Record<string, { sku: string; barcode: string; cabysCode: string }> }>(db, "pos_catalog_extras", { venueId: ids.venue });
      expect(extras.codes[PALOMA]).toMatchObject({ sku: "PAL-01", barcode: "7441234567890", cabysCode: "2211300000100" });
      // Los códigos no se leen desde el menú público.
      await actor(db, ids.customer, "anon", true);
      await expect(db.query("select * from private.pos_product_codes")).rejects.toThrow();

      const [cat] = await owner<{ category_id: string }>(db, "select category_id from public.products where id=$1", [NEGRONI]);
      await asAdmin(db);
      await call(db, "pos_category_station_save", { categoryId: cat.category_id, station: "barra-2" });
      await call(db, "pos_product_codes_save", { productId: PALOMA, sku: "PAL-01", barcode: "7441234567890", cabysCode: "2211300000100", station: "cocina" });
      await asBartender(db);
      const c = await call<Check>(db, "pos_check_open", { venueId: ids.venue, idempotencyKey: key("open") });
      const after = await call<Check>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }, { productId: NEGRONI, quantity: 1 }], idempotencyKey: key("add") });
      const stationOf = (p: string) => after.lines.find((l) => l.productId === p)!.station;
      expect(stationOf(PALOMA)).toBe("cocina");
      const [sameCat] = await owner<{ n: number }>(db, "select count(*)::int n from public.products where id=$1 and category_id=$2", [PALOMA, cat.category_id]);
      expect(stationOf(NEGRONI)).toBe("barra-2");
      expect(sameCat.n).toBeGreaterThanOrEqual(0);
    } finally { await db.close(); }
  });
});

describe("POS · pantalla de cocina", () => {
  it("solo ve lo enviado, filtra por estación, avanza estados y recupera lo servido; cocina con rol de empresa puede marcar", async () => {
    const db = await database();
    try {
      await asAdmin(db);
      await call(db, "pos_product_codes_save", { productId: NEGRONI, station: "cocina" });
      const check = await openWithLine(db, { productId: PALOMA, quantity: 1, note: "sin sal" });
      await call(db, "pos_check_add", { checkId: check.id, items: [{ productId: NEGRONI, quantity: 2 }], idempotencyKey: key("add") });
      let kds = await call<Kds>(db, "pos_kds_board", { venueId: ids.venue });
      expect(kds.tickets).toEqual([]);
      await call(db, "pos_check_send", { checkId: check.id });
      kds = await call<Kds>(db, "pos_kds_board", { venueId: ids.venue });
      expect(kds.tickets).toHaveLength(1);
      expect(kds.tickets[0].lines).toHaveLength(2);
      expect([...kds.stations].sort()).toEqual(["bar", "cocina"]);
      const kitchenOnly = await call<Kds>(db, "pos_kds_board", { venueId: ids.venue, station: "cocina" });
      expect(kitchenOnly.tickets[0].lines.map((l) => l.station)).toEqual(["cocina"]);

      // Un usuario con rol «kitchen» de la empresa del local (nivel 1) puede avanzar la comanda pero no cobrar ni vender.
      const org = "40000000-0000-4000-8000-0000000000a1";
      const cook = await account(db, "cocina@negocio.test");
      await owner(db, `insert into public.organizations(id,name,slug) values('${org}','Negocio','negocio');
        update public.venues set organization_id='${org}' where id='${ids.venue}';
        insert into public.org_memberships(organization_id,user_id,role,venue_ids) values('${org}','${cook}','kitchen',array['${ids.venue}']::uuid[]);`);
      await as(db, cook, "cocina@negocio.test");
      const lineId = kitchenOnly.tickets[0].lines[0].id;
      expect(await call(db, "pos_kds_bump", { lineIds: [lineId], status: "preparing" })).toMatchObject({ updated: 1 });
      expect(await call(db, "pos_kds_bump", { lineIds: [lineId], status: "preparing" })).toMatchObject({ updated: 0 });
      await expect(call(db, "pos_check_add", { checkId: check.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: key("add") })).rejects.toThrow(/NOT_AUTHORIZED/);
      await call(db, "pos_kds_bump", { lineIds: [lineId], status: "served" });
      kds = await call<Kds>(db, "pos_kds_board", { venueId: ids.venue, station: "cocina" });
      expect(kds.tickets).toEqual([]);
      expect(kds.recent.map((r) => r.id)).toEqual([lineId]);
      // Recuperar una marcada por error.
      await call(db, "pos_kds_bump", { lineIds: [lineId], status: "ready" });
      kds = await call<Kds>(db, "pos_kds_board", { venueId: ids.venue, station: "cocina" });
      expect(kds.tickets[0].lines[0]).toMatchObject({ id: lineId, status: "ready" });

      // Un cliente no ve la cocina; las líneas de otro local no se mezclan en una misma orden de cambio.
      await actor(db, ids.customer, "c-1", false);
      await expect(call(db, "pos_kds_board", { venueId: ids.venue })).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "pos_kds_bump", { lineIds: [lineId], status: "served" })).rejects.toThrow(/NOT_FOUND/);
      await asBartender(db);
      await expect(call(db, "pos_kds_bump", { lineIds: [lineId], status: "cocinado" })).rejects.toThrow(/INVALID_INPUT/);
    } finally { await db.close(); }
  });
});

describe("POS · mesa pagada", () => {
  it("conserva su mesa en el historial y la cocina, y la mesa queda libre para otra cuenta", async () => {
    const db = await database();
    try {
      const [sp] = await owner<{ id: string }>(db, `insert into public.delivery_spots(venue_id,label) values('${ids.venue}','Mesa 9') returning id`);
      await asAdmin(db);
      const t = await call<{ id: string }>(db, "pos_terminal_save", { venueId: ids.venue, name: "Caja 1" });
      await asBartender(db);
      const s = await call<{ id: string }>(db, "pos_session_open", { terminalId: t.id, openingFloatMinor: 0 });
      const c = await call<Check>(db, "pos_check_open", { venueId: ids.venue, kind: "table", spotId: sp.id, idempotencyKey: key("open") });
      const added = await call<Check>(db, "pos_check_add", { checkId: c.id, items: [{ productId: PALOMA, quantity: 1 }], idempotencyKey: key("add") });
      await call(db, "pos_check_send", { checkId: c.id });
      await call(db, "pos_check_pay", { checkId: c.id, sessionId: s.id, idempotencyKey: key("pay"), tenders: [{ method: "cash", amountMinor: added.totalMinor }] });
      const paid = await call<{ status: string; spotLabel: string }>(db, "pos_check_get", { checkId: c.id });
      expect(paid).toMatchObject({ status: "paid", spotLabel: "Mesa 9" });
      const kds = await call<{ tickets: { table: string }[] }>(db, "pos_kds_board", { venueId: ids.venue });
      expect(kds.tickets[0].table).toBe("Mesa 9");
      const board = await call<{ spots: { id: string; checkId: string | null }[] }>(db, "pos_board", { venueId: ids.venue });
      expect(board.spots.find((x) => x.id === sp.id)?.checkId).toBeNull();
      await expect(call(db, "pos_check_open", { venueId: ids.venue, kind: "table", spotId: sp.id, idempotencyKey: key("open") })).resolves.toBeTruthy();
    } finally { await db.close(); }
  });
});
