import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { actor, command, createInput, database, ids } from "./helpers";
import { as, account, asOperator, call, owner } from "./platform-helpers";

/** Rentabilidad (migración 040): planes, comisión por pago capturado, facturas e informes; la empresa solo lee su estado de cuenta. */
type Db = Awaited<ReturnType<typeof database>>;
const operator = (db: Db, mfa = true) => asOperator(db, mfa ? { aal: "aal2", mfaMinutesAgo: 2 } : {});

async function orgWithVenue(db: Db, plan = "standard") {
  const org = randomUUID();
  await owner(db, `insert into public.organizations(id,name,slug,plan) values('${org}','Empresa ${org.slice(0, 4)}','emp-${org.slice(0, 8)}','${plan}')`);
  await owner(db, `update public.venues set organization_id='${org}' where id='${ids.venue}'`);
  return org;
}
/** Un pedido real (total 2 × precio) con su pago marcado como capturado. */
async function capturedOrder(db: Db, key: string, refund?: number) {
  await actor(db, ids.customer, `c-${key}`, false);
  const created = (await command(db, createInput(key))) as { id: string };
  await db.exec("reset role");
  const [pay] = (await db.query("select id,authorized_minor from private.payments where order_id=$1", [created.id])).rows as { id: string; authorized_minor: number }[];
  const total = (await db.query("select total_minor from public.orders where id=$1", [created.id])).rows[0] as { total_minor: number };
  await db.query("update private.payments set status='captured',captured_minor=$2 where id=$1", [pay.id, total.total_minor]);
  if (refund !== undefined) await db.query("update private.payments set status='refunded',refunded_minor=$2 where id=$1", [pay.id, refund]);
  return { orderId: created.id, paymentId: pay.id, total: total.total_minor };
}
const commissions = async (db: Db) => (await owner(db, "select captured_minor,commission_bps,commission_minor,refunded_minor,refunded_commission_minor from private.payment_commissions order by captured_at")) as Record<string, number>[];

describe("comisiones", () => {
  it("al capturar se fija la comisión del plan; sin empresa no hay comisión", async () => {
    const db = await database();
    try {
      const a = await capturedOrder(db, "sin-empresa");
      expect(await commissions(db)).toEqual([]);
      await orgWithVenue(db, "standard");
      const b = await capturedOrder(db, "con-empresa");
      const [row] = await commissions(db);
      expect(row).toMatchObject({ captured_minor: b.total, commission_bps: 300, commission_minor: Math.round((b.total * 300) / 10000), refunded_minor: 0 });
      expect(a.total).toBeGreaterThan(0);
    } finally { await db.close(); }
  });

  it("la tarifa propia de la empresa reemplaza la del plan solo para pagos futuros", async () => {
    const db = await database();
    try {
      const org = await orgWithVenue(db, "standard");
      await capturedOrder(db, "antes");
      await operator(db);
      await call(db, "platform_org_billing_set", { organizationId: org, commissionBps: 500 });
      await capturedOrder(db, "despues");
      const rows = await commissions(db);
      expect(rows.map((r) => r.commission_bps)).toEqual([300, 500]);
      await operator(db);
      await call(db, "platform_org_billing_set", { organizationId: org, commissionBps: null });
      await capturedOrder(db, "vuelve-al-plan");
      expect((await commissions(db)).map((r) => r.commission_bps)).toEqual([300, 500, 300]);
    } finally { await db.close(); }
  });

  it("un reembolso ajusta la comisión en proporción (total y parcial)", async () => {
    const db = await database();
    try {
      await orgWithVenue(db, "premium"); // 1,5 %
      const full = await capturedOrder(db, "total", undefined);
      await owner(db, "update private.payments set status='refunded',refunded_minor=captured_minor where id=$1", [full.paymentId]);
      const partial = await capturedOrder(db, "parcial");
      await owner(db, "update private.payments set refunded_minor=$2 where id=$1", [partial.paymentId, Math.floor(partial.total / 2)]);
      const [a, b] = await commissions(db);
      expect(a.refunded_commission_minor).toBe(a.commission_minor);
      expect(b.refunded_commission_minor).toBe(Math.round((b.commission_minor * Math.floor(partial.total / 2)) / partial.total));
      expect(b.refunded_commission_minor).toBeLessThan(b.commission_minor);
    } finally { await db.close(); }
  });
});

describe("facturación", () => {
  const month = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Costa_Rica" }).slice(0, 7);

  it("genera la factura del mes (cuota + comisiones), es repetible y respeta los estados", async () => {
    const db = await database();
    try {
      const org = await orgWithVenue(db, "standard");
      const p = await capturedOrder(db, "factura");
      const expectedCommission = Math.round((p.total * 300) / 10000);
      await operator(db);
      const gen = (await call(db, "platform_invoices_generate", { period: month() })) as Record<string, number>;
      expect(gen.created).toBe(1);
      const list = (await call(db, "platform_invoices_list", { organizationId: org })) as { items: Record<string, unknown>[] };
      expect(list.items[0]).toMatchObject({ subscription_minor: 1500000, commission_minor: expectedCommission, total_minor: 1500000 + expectedCommission, status: "draft", orders_count: 1 });
      await operator(db);
      expect(((await call(db, "platform_invoices_generate", { period: month() })) as Record<string, number>)).toMatchObject({ created: 0, updated: 1 });
      const id = list.items[0].id as string;
      await operator(db);
      await call(db, "platform_invoice_set_status", { id, action: "issue" });
      await operator(db);
      expect(((await call(db, "platform_invoices_generate", { period: month() })) as Record<string, number>).kept).toBe(1);
      await operator(db);
      await expect(call(db, "platform_invoice_set_status", { id, action: "void" })).resolves.toBeTruthy();
      await operator(db);
      await expect(call(db, "platform_invoice_set_status", { id, action: "pay" })).rejects.toThrow(/INVALID_TRANSITION/);
    } finally { await db.close(); }
  });

  it("una factura pagada ya no se anula ni se regenera", async () => {
    const db = await database();
    try {
      const org = await orgWithVenue(db, "standard");
      await operator(db);
      await call(db, "platform_invoices_generate", { period: month() });
      const id = (((await call(db, "platform_invoices_list", { organizationId: org })) as { items: { id: string }[] }).items[0]).id;
      for (const action of ["issue", "pay"]) { await operator(db); await call(db, "platform_invoice_set_status", { id, action }); }
      await operator(db);
      await expect(call(db, "platform_invoice_set_status", { id, action: "void" })).rejects.toThrow(/INVALID_TRANSITION/);
      await operator(db);
      expect(((await call(db, "platform_invoices_generate", { period: month() })) as Record<string, number>).kept).toBe(1);
    } finally { await db.close(); }
  });

  it("una empresa en prueba no paga cuota mientras dure; una cancelada no se factura", async () => {
    const db = await database();
    try {
      const org = await orgWithVenue(db, "standard");
      await operator(db);
      await call(db, "platform_org_billing_set", { organizationId: org, status: "trial", trialEndsAt: new Date(Date.now() + 90 * 86400000).toISOString() });
      await operator(db);
      expect(((await call(db, "platform_invoices_generate", { period: month() })) as Record<string, number>)).toMatchObject({ created: 0, skipped: 1 });
      await operator(db);
      await call(db, "platform_org_billing_set", { organizationId: org, status: "canceled" });
      await operator(db);
      expect(((await call(db, "platform_invoices_generate", { period: month() })) as Record<string, number>)).toMatchObject({ created: 0 });
    } finally { await db.close(); }
  });

  it("no se factura un mes futuro y el periodo se valida", async () => {
    const db = await database();
    try {
      await operator(db);
      for (const period of ["2999-01", "2026-13", "2026-1", "hoy", ""]) { await operator(db); await expect(call(db, "platform_invoices_generate", { period })).rejects.toThrow(/INVALID_INPUT/); }
    } finally { await db.close(); }
  });

  it("el informe de plataforma suma ventas, comisión, cuota mensual recurrente y facturas", async () => {
    const db = await database();
    try {
      await orgWithVenue(db, "standard");
      const p = await capturedOrder(db, "informe");
      await operator(db);
      await call(db, "platform_invoices_generate", { period: month() });
      await operator(db);
      const r = (await call(db, "platform_billing_overview", {})) as Record<string, unknown> & { top_orgs: unknown[]; by_day: unknown[] };
      expect(r).toMatchObject({ sales_minor: p.total, refunded_minor: 0, commission_minor: Math.round((p.total * 300) / 10000), paid_orders: 1, mrr_minor: 1500000 });
      expect(r.top_orgs).toHaveLength(1);
      expect(r.by_day).toHaveLength(1);
      await operator(db, true);
      const tx = (await call(db, "platform_transactions_list", {})) as { total: number; items: { commission_minor: number; payment_status: string }[] };
      expect(tx.total).toBe(1);
      expect(tx.items[0]).toMatchObject({ payment_status: "captured", commission_minor: Math.round((p.total * 300) / 10000) });
    } finally { await db.close(); }
  });
});

describe("permisos de rentabilidad", () => {
  it("solo el operador con segundo factor administra tarifas y facturas; lectura sin segundo factor", async () => {
    const db = await database();
    try {
      const org = await orgWithVenue(db);
      const uid = await account(db, "alguien@gmail.com");
      await as(db, uid, "alguien@gmail.com");
      for (const fn of ["platform_plans_list", "platform_billing_overview"]) await expect(call(db, fn)).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "platform_org_billing_set", { organizationId: org, plan: "premium" })).rejects.toThrow(/NOT_FOUND/);
      await operator(db, false);
      await expect(call(db, "platform_plans_list")).resolves.toBeTruthy();
      await expect(call(db, "platform_plan_save", { code: "free", monthlyMinor: 100 })).rejects.toThrow(/REAUTH_REQUIRED/);
      await expect(call(db, "platform_org_billing_set", { organizationId: org, plan: "premium" })).rejects.toThrow(/REAUTH_REQUIRED/);
      await expect(call(db, "platform_invoices_generate", { period: "2026-01" })).rejects.toThrow(/REAUTH_REQUIRED/);
    } finally { await db.close(); }
  });

  it("valida tarifas y planes", async () => {
    const db = await database();
    try {
      const org = await orgWithVenue(db);
      for (const bad of [{ commissionBps: 3001 }, { commissionBps: -1 }, { subscriptionMinor: 200000000 }, { plan: "oro" }, { status: "raro" }]) {
        await operator(db);
        await expect(call(db, "platform_org_billing_set", { organizationId: org, ...bad })).rejects.toThrow(/INVALID_INPUT/);
      }
      await operator(db);
      await expect(call(db, "platform_plan_save", { code: "oro" })).rejects.toThrow(/NOT_FOUND/);
      await operator(db);
      await call(db, "platform_plan_save", { code: "standard", monthlyMinor: 2000000, commissionBps: 250 });
      await operator(db);
      const plans = (await call(db, "platform_plans_list")) as { code: string; monthly_minor: number; commission_bps: number }[];
      expect(plans.find((x) => x.code === "standard")).toMatchObject({ monthly_minor: 2000000, commission_bps: 250 });
    } finally { await db.close(); }
  });

  it("cada empresa lee solo su estado de cuenta, y solo propietario o administrador", async () => {
    const db = await database();
    try {
      const orgA = await orgWithVenue(db, "standard");
      const orgB = randomUUID();
      await owner(db, `insert into public.organizations(id,name,slug,plan) values('${orgB}','Otra','otra-${orgB.slice(0, 6)}','free')`);
      const ownerA = await account(db, "dueno-a@negocio.test");
      const cashierA = await account(db, "caja-a@negocio.test");
      const ownerB = await account(db, "dueno-b@negocio.test");
      await owner(db, `insert into public.org_memberships(organization_id,user_id,role,venue_ids) values('${orgA}','${ownerA}','owner',null),('${orgA}','${cashierA}','cashier',array['${ids.venue}']::uuid[]),('${orgB}','${ownerB}','owner',null)`);
      await as(db, ownerA, "dueno-a@negocio.test");
      expect(await call(db, "org_billing_get", orgA)).toMatchObject({ plan: "standard", commission_bps: 300, subscription_minor: 1500000 });
      await expect(call(db, "org_billing_get", orgB)).rejects.toThrow(/NOT_FOUND/);
      await as(db, cashierA, "caja-a@negocio.test");
      await expect(call(db, "org_billing_get", orgA)).rejects.toThrow(/NOT_FOUND/);
      await as(db, ownerB, "dueno-b@negocio.test");
      await expect(call(db, "org_billing_get", orgA)).rejects.toThrow(/NOT_FOUND/);
      // Nada de las tablas privadas es legible ni escribible por la aplicación.
      for (const t of ["plans", "org_billing", "payment_commissions", "invoices"]) await expect(db.query(`select * from private.${t}`)).rejects.toThrow(/permission denied/);
    } finally { await db.close(); }
  });

  it("una empresa nueva recibe su fila de facturación automáticamente", async () => {
    const db = await database();
    try {
      const org = randomUUID();
      await owner(db, `insert into public.organizations(id,name,slug) values('${org}','Nueva','nueva-${org.slice(0, 6)}')`);
      expect(await owner(db, "select status from private.org_billing where org_id=$1", [org])).toEqual([{ status: "active" }]);
    } finally { await db.close(); }
  });
});
