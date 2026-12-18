import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "../db/helpers";
import { owner } from "../db/platform-helpers";

// Revisión defensiva 2026-12-17 · «el evento de pago llega dos veces» y «el pedido se entrega dos veces».
// Aquí se prueba en secuencia (PGlite, una sola conexión); la versión con conexiones simultáneas reales está en
// scripts/security/review-concurrency.mjs. Datos ficticios; pagos mock.
type Db = Awaited<ReturnType<typeof database>>;
const staff = (db: Db) => actor(db, ids.staff, "staff-a", false);
const admin = (db: Db) => actor(db, ids.admin, "admin-a", false);
const customer = (db: Db) => actor(db, ids.customer, "cust-dev", false);
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const one = { items: [{ productId: ids.product, quantity: 1, expectedProductVersion: 1 }] };

async function world() {
  const db = await database();
  await owner(db, `insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at) values('${ids.customer}','Cliente Ficticio','clienteficticio','+506','+50688887777','1990-01-01','demo-v1','demo-v1',now())`);
  await admin(db);
  await db.query("select public.loyalty_program_save($1::jsonb)", [JSON.stringify({ venueId: ids.venue, enabled: true, basePercent: 10, pointsValidDays: 180 })]);
  return db;
}
async function ready(db: Db, key: string) {
  await customer(db);
  const o = (await command(db, createInput(key, one))) as { id: string };
  await staff(db); await command(db, { action: "accept", orderId: o.id, expectedVersion: 1, idempotencyKey: "a" + key });
  await staff(db); await command(db, { action: "ready", orderId: o.id, expectedVersion: 2, idempotencyKey: "r" + key });
  await staff(db); await command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash(key) });
  const claimId = (await owner<{ id: string }>(db, "select id from private.pickup_claims where order_id=$1", [o.id]))[0].id;
  return { id: o.id, claimId };
}
const n = async (db: Db, sql: string, id: string) => (await owner<{ n: number }>(db, sql, [id]))[0].n;
const counts = async (db: Db, id: string) => ({
  capture: await n(db, "select count(*)::int n from private.payment_operations o join private.payments p on p.id=o.payment_id where p.order_id=$1 and o.type='capture'", id),
  refund: await n(db, "select count(*)::int n from private.payment_operations o join private.payments p on p.id=o.payment_id where p.order_id=$1 and o.type='refund'", id),
  delivered: await n(db, "select count(*)::int n from public.order_events where order_id=$1 and type='delivered'", id),
  earn: await n(db, "select coalesce(sum(points),0)::int n from private.loyalty_ledger where order_id=$1 and kind='earn'", id),
  reversal: await n(db, "select coalesce(sum(points),0)::int n from private.loyalty_ledger where order_id=$1 and kind='reversal'", id),
  coinEarn: await n(db, "select count(*)::int n from private.coin_ledger where source_id=$1 and kind='earn'", id),
  coinRevoke: await n(db, "select count(*)::int n from private.coin_ledger where source_id=$1 and kind='revoke'", id),
});

describe("el mismo evento de pago llega más de una vez", () => {
  it("captura repetida (también con otro resultado): una operación, un monto, puntos una sola vez", async () => {
    const db = await world();
    try {
      const o = await ready(db, "k1");
      for (const scenario of ["approved", "approved", "declined"]) {
        await staff(db);
        expect((await command(db, { action: "capture", orderId: o.id, claimId: o.claimId, scenario })).payment_state).toBe("captured");
      }
      expect(await counts(db, o.id)).toMatchObject({ capture: 1, earn: 450, reversal: 0 });
      expect((await owner<{ c: number }>(db, "select captured_minor c from private.payments where order_id=$1", [o.id]))[0].c).toBe(450000);
    } finally { await db.close(); }
  }, 60000);

  it("tiempo de espera tras un cobro exitoso: no se cobra a ciegas; reconciliar dos veces deja un solo cobro", async () => {
    const db = await world();
    try {
      const o = await ready(db, "k2");
      await staff(db);
      expect((await command(db, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "timeout_after_success" })).payment_state).toBe("unknown");
      await staff(db);
      await expect(command(db, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "approved" })).rejects.toThrow("PAYMENT_UNCONFIRMED");
      await staff(db);
      await expect(command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })).rejects.toThrow("PAYMENT_UNCONFIRMED");
      for (let i = 0; i < 2; i++) { await staff(db); expect((await command(db, { action: "reconcile", orderId: o.id, claimId: o.claimId })).payment_state).toBe("captured"); }
      expect(await counts(db, o.id)).toMatchObject({ capture: 1, earn: 450 });
    } finally { await db.close(); }
  }, 60000);

  it("reembolso repetido: una sola devolución y una sola reversa de puntos, monedas y XP; un empleado no puede devolver", async () => {
    const db = await world();
    try {
      const o = await ready(db, "k3");
      await staff(db); await command(db, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "approved" });
      await staff(db); await command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true });
      for (let i = 0; i < 3; i++) { await admin(db); expect((await command(db, { action: "refund", orderId: o.id, reason: "devolución de prueba" })).payment_state).toBe("refunded"); }
      await staff(db);
      await expect(command(db, { action: "refund", orderId: o.id, reason: "devolución de prueba" })).rejects.toThrow("NOT_AUTHORIZED");
      expect(await counts(db, o.id)).toMatchObject({ refund: 1, earn: 450, reversal: -450, coinEarn: 1, coinRevoke: 1 });
    } finally { await db.close(); }
  }, 60000);

  it("la autorización llega dos veces o se reenvía el pedido: un solo pedido, un solo cobro autorizado", async () => {
    const db = await world();
    try {
      await customer(db);
      const input = createInput("k4", { scenario: "requires_action", ...one });
      const a = (await command(db, input)) as { id: string; payment_state: string };
      expect(a.payment_state).toBe("authorizing");
      await customer(db); expect((await command(db, { action: "authorize_action", orderId: a.id })).status).toBe("queued");
      await customer(db); await expect(command(db, { action: "authorize_action", orderId: a.id })).rejects.toThrow("INVALID_TRANSITION");
      await customer(db); expect((await command(db, input) as { id: string }).id).toBe(a.id);
      expect((await owner<{ n: number }>(db, "select count(*)::int n from public.orders"))[0].n).toBe(1);
      expect((await owner<{ n: number }>(db, "select count(*)::int n from private.payment_operations where type='authorize'"))[0].n).toBe(1);
      // La misma clave con OTRO contenido no se acepta como repetición.
      await customer(db);
      await expect(command(db, { ...input, items: [{ productId: ids.product, quantity: 3, expectedProductVersion: 1 }] })).rejects.toThrow(/IDEMPOTENCY_CONFLICT|INVALID_INPUT/);
    } finally { await db.close(); }
  }, 60000);
});

describe("el pedido se entrega dos veces", () => {
  it("repetir «entregar» es inofensivo; otra persona del equipo no puede; el código ya no sirve; no se puede cancelar", async () => {
    const db = await world();
    try {
      const o = await ready(db, "k5");
      await staff(db); await command(db, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "approved" });
      await staff(db); expect((await command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })).status).toBe("delivered");
      await staff(db); expect((await command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })).status).toBe("delivered");
      await admin(db); await expect(command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })).rejects.toThrow("CLAIM_OWNED_ELSEWHERE");
      await admin(db); await expect(command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash("k5") })).rejects.toThrow("ALREADY_DELIVERED");
      await staff(db); await expect(command(db, { action: "cancel", orderId: o.id, expectedVersion: 99, idempotencyKey: "cx", reason: "prueba" })).rejects.toThrow();
      expect(await counts(db, o.id)).toMatchObject({ delivered: 1, capture: 1, earn: 450, coinEarn: 1 });
    } finally { await db.close(); }
  }, 60000);

  it("sin el pago confirmado y sin entrega física marcada no se entrega", async () => {
    const db = await world();
    try {
      const o = await ready(db, "k6");
      await staff(db); await expect(command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: true })).rejects.toThrow("PAYMENT_UNCONFIRMED");
      await staff(db); await command(db, { action: "capture", orderId: o.id, claimId: o.claimId, scenario: "approved" });
      await staff(db); await expect(command(db, { action: "complete", orderId: o.id, claimId: o.claimId, physicalHandoff: false })).rejects.toThrow("PHYSICAL_HANDOFF_REQUIRED");
    } finally { await db.close(); }
  }, 60000);
});

describe("evento de pago de monedas (la única entrada de «proveedor» que existe hoy, solo servidor)", () => {
  async function purchase(db: Db, key: string) {
    const pkg = (await owner<{ id: string }>(db, "insert into public.coin_packages(code,name,coins,bonus_coins,price_minor,enabled) values('paquete_demo','Paquete demo',100,10,100000,true) on conflict(code) do update set enabled=true returning id"))[0];
    return (await owner<{ id: string }>(db, "insert into private.coin_purchases(user_id,package_id,package_code,coins,price_minor,idempotency_key) values($1,$2,'paquete_demo',110,100000,$3) returning id", [ids.customer, pkg.id, key]))[0].id;
  }
  const balance = async (db: Db) => (await owner<{ b: number }>(db, "select coalesce((select balance from private.coin_balances where user_id=$1),0)::int b", [ids.customer]))[0].b;
  const rpc = async (db: Db, fn: string, ...args: unknown[]) => (await db.query<{ r: Record<string, unknown> }>(`select public.${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) r`, args)).rows[0].r;

  it("el mismo evento ×2 y un evento distinto para la misma compra acreditan una sola vez; reembolsar ×2 revierte una sola vez", async () => {
    const db = await world();
    try {
      const id = await purchase(db, "compra-0001");
      await owner(db, "reset role");
      expect(await rpc(db, "coins_purchase_settle", id, "mockpay", "evt-A")).toMatchObject({ status: "paid", replayed: false });
      expect(await rpc(db, "coins_purchase_settle", id, "mockpay", "evt-A")).toMatchObject({ status: "paid", replayed: true });
      expect(await rpc(db, "coins_purchase_settle", id, "mockpay", "evt-B")).toMatchObject({ status: "paid", replayed: true });
      expect(await balance(db)).toBe(110);
      expect((await owner<{ r: string }>(db, "select provider_ref r from private.coin_purchases where id=$1", [id]))[0].r).toBe("evt-A");
      expect(await rpc(db, "coins_purchase_refund", id)).toMatchObject({ status: "refunded", replayed: false });
      expect(await rpc(db, "coins_purchase_refund", id)).toMatchObject({ status: "refunded", replayed: true });
      expect(await balance(db)).toBe(0);
    } finally { await db.close(); }
  }, 60000);

  it("un cliente no puede confirmar su propio pago: settle y refund no son ejecutables por authenticated", async () => {
    const db = await world();
    try {
      const id = await purchase(db, "compra-0002");
      await customer(db);
      await expect(db.query("select public.coins_purchase_settle($1,'mockpay','evt-X')", [id])).rejects.toThrow(/permission denied/i);
      await customer(db);
      await expect(db.query("select public.coins_purchase_refund($1)", [id])).rejects.toThrow(/permission denied/i);
    } finally { await db.close(); }
  }, 60000);
});
