import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { actor, command, createInput, database, ids } from "./helpers";
import { as, account, call, owner } from "./platform-helpers";

/** Finanzas del negocio y conciliación (migración 041): cierre por noche operativa y discrepancias entre pedidos y pagos. */
type Db = Awaited<ReturnType<typeof database>>;
type Report = {
  orders: number; delivered_orders: number; canceled_orders: number; captured_minor: number; refunded_minor: number; net_minor: number; commission_minor: number;
  discrepancies: number; issues: { kind: string; order_code: string }[]; by_day: unknown[]; by_venue: { venue_id: string }[]; products: { name: string; units: number }[]; role?: string;
};
const today = () => new Date(Date.now() - 6 * 3600 * 1000).toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" });
const range = { from: today(), to: today() };

async function order(db: Db, key: string, state: { status: string; pay: string; captured?: "total" | number; refunded?: number }) {
  await actor(db, ids.customer, `c-${key}`, false);
  const created = (await command(db, createInput(key))) as { id: string };
  await db.exec("reset role");
  const total = ((await db.query("select total_minor from public.orders where id=$1", [created.id])).rows[0] as { total_minor: number }).total_minor;
  const captured = state.captured === "total" ? total : (state.captured ?? 0);
  await db.query("update private.payments set status=$2,captured_minor=$3,refunded_minor=$4 where order_id=$1", [created.id, state.pay, captured, state.refunded ?? 0]);
  await db.query("update public.orders set status=$2 where id=$1", [created.id, state.status]);
  return { id: created.id, total };
}
const venueReport = async (db: Db, venue = ids.venue) => (await call(db, "venue_finance_report", venue, range.from, range.to)) as Report;

describe("conciliación del local", () => {
  it("un pedido entregado y cobrado cuadra: sin discrepancias", async () => {
    const db = await database();
    try {
      const o = await order(db, "cuadra", { status: "delivered", pay: "captured", captured: "total" });
      await actor(db, ids.admin, "a1", false);
      const r = await venueReport(db);
      expect(r).toMatchObject({ orders: 1, delivered_orders: 1, captured_minor: o.total, refunded_minor: 0, net_minor: o.total, discrepancies: 0 });
      expect(r.issues).toEqual([]);
      expect(r.by_day).toHaveLength(1);
      expect(r.products[0]).toMatchObject({ units: 2 });
    } finally { await db.close(); }
  });

  it("detecta entregado sin cobro, cobrado sin entrega, cobro por confirmar y monto distinto", async () => {
    const db = await database();
    try {
      await order(db, "d1", { status: "delivered", pay: "authorized" });
      await order(db, "d2", { status: "canceled", pay: "captured", captured: "total" });
      await order(db, "d3", { status: "ready", pay: "unknown" });
      await order(db, "d4", { status: "delivered", pay: "captured", captured: 100 });
      await order(db, "ok", { status: "delivered", pay: "captured", captured: "total" });
      await actor(db, ids.admin, "a2", false);
      const r = await venueReport(db);
      expect(r.issues.map((i) => i.kind).sort()).toEqual(["cobrado_sin_entrega", "cobro_por_confirmar", "entregado_sin_cobro", "monto_distinto"]);
      expect(r.discrepancies).toBe(4);
      expect(r.canceled_orders).toBe(1);
    } finally { await db.close(); }
  });

  it("un reembolso restado del neto no es una discrepancia", async () => {
    const db = await database();
    try {
      const o = await order(db, "reembolsado", { status: "delivered", pay: "refunded", captured: "total", refunded: 0 });
      await owner(db, "update private.payments set refunded_minor=captured_minor where order_id=$1", [o.id]);
      await actor(db, ids.admin, "a3", false);
      const r = await venueReport(db);
      expect(r).toMatchObject({ captured_minor: o.total, refunded_minor: o.total, net_minor: 0, discrepancies: 0 });
    } finally { await db.close(); }
  });

  it("los puntos canjeados explican la diferencia entre el total y lo cobrado", async () => {
    const db = await database();
    try {
      const o = await order(db, "canje", { status: "delivered", pay: "captured", captured: "total" });
      await owner(db, "update private.payments set captured_minor=captured_minor-5000 where order_id=$1", [o.id]);
      let r = (await (async () => { await actor(db, ids.admin, "a4", false); return venueReport(db); })());
      expect(r.issues.map((i) => i.kind)).toEqual(["monto_distinto"]);
      await owner(db, "insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points) values($1,$2,$3,'redeem',-50)", [ids.venue, ids.customer, o.id]);
      await actor(db, ids.admin, "a5", false);
      r = await venueReport(db);
      expect(r.issues).toEqual([]);
    } finally { await db.close(); }
  });

  it("solo el administrador del local concilia; empleado y cliente no", async () => {
    const db = await database();
    try {
      await actor(db, ids.staff, "s1", false);
      await expect(call(db, "venue_finance_report", ids.venue, range.from, range.to)).rejects.toThrow(/NOT_AUTHORIZED/);
      await actor(db, ids.customer, "c1", false);
      await expect(call(db, "venue_finance_report", ids.venue, range.from, range.to)).rejects.toThrow(/NOT_AUTHORIZED/);
      await actor(db, ids.admin, "a6", false);
      await expect(call(db, "venue_finance_report", ids.patio, range.from, range.to)).rejects.toThrow(/NOT_AUTHORIZED/);
      for (const [f, t] of [["2026-02-01", "2026-01-01"], ["2024-01-01", "2026-01-01"]]) await expect(call(db, "venue_finance_report", ids.venue, f, t)).rejects.toThrow(/INVALID_INPUT/);
    } finally { await db.close(); }
  });
});

describe("finanzas de la empresa", () => {
  async function setup(db: Db) {
    const orgA = randomUUID(), orgB = randomUUID();
    await owner(db, `insert into public.organizations(id,name,slug,plan) values('${orgA}','Empresa A','a-${orgA.slice(0, 6)}','standard'),('${orgB}','Empresa B','b-${orgB.slice(0, 6)}','free')`);
    await owner(db, `update public.venues set organization_id='${orgA}' where id in ('${ids.venue}','${ids.patio}')`);
    const [ownerA, cashier, manager, ownerB] = [await account(db, "dueno-a@n.test"), await account(db, "caja@n.test"), await account(db, "gerente@n.test"), await account(db, "dueno-b@n.test")];
    await owner(db, `insert into public.org_memberships(organization_id,user_id,role,venue_ids) values('${orgA}','${ownerA}','owner',null),('${orgA}','${cashier}','cashier',array['${ids.venue}']::uuid[]),
      ('${orgA}','${manager}','venue_manager',array['${ids.venue}']::uuid[]),('${orgB}','${ownerB}','owner',null)`);
    return { orgA, orgB, ownerA, cashier, manager, ownerB };
  }
  const report = async (db: Db, organizationId: string, extra: Record<string, unknown> = {}) => (await call(db, "org_finance_report", { organizationId, from: range.from, to: range.to, ...extra })) as Report;

  it("el propietario ve todos sus locales con comisión; el gerente solo el suyo; la caja y otra empresa no", async () => {
    const db = await database();
    try {
      const s = await setup(db);
      await order(db, "emp1", { status: "delivered", pay: "captured", captured: "total" });
      await as(db, s.ownerA, "dueno-a@n.test");
      const r = await report(db, s.orgA);
      expect(r).toMatchObject({ orders: 1, discrepancies: 0, role: "owner" });
      expect(r.by_venue).toHaveLength(1);
      expect(r.commission_minor).toBeGreaterThan(0);
      await as(db, s.manager, "gerente@n.test");
      expect((await report(db, s.orgA)).role).toBe("venue_manager");
      await expect(report(db, s.orgA, { venueId: ids.patio })).rejects.toThrow(/NOT_FOUND/);
      await as(db, s.cashier, "caja@n.test");
      await expect(report(db, s.orgA)).rejects.toThrow(/NOT_FOUND/);
      await as(db, s.ownerB, "dueno-b@n.test");
      await expect(report(db, s.orgA)).rejects.toThrow(/NOT_FOUND/);
      await expect(report(db, s.orgB)).rejects.toThrow(/NOT_FOUND/);
    } finally { await db.close(); }
  });

  it("valida fechas y filtros", async () => {
    const db = await database();
    try {
      const s = await setup(db);
      await as(db, s.ownerA, "dueno-a@n.test");
      await expect(report(db, s.orgA, { from: "2024-01-01" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(report(db, s.orgA, { from: "no-es-fecha" })).rejects.toThrow(/INVALID_INPUT/);
      await expect(report(db, s.orgA, { venueId: "x" })).rejects.toThrow(/INVALID_INPUT/);
    } finally { await db.close(); }
  });
});
