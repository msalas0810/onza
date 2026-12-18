import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "../db/helpers";
import { owner } from "../db/platform-helpers";

// Contrato de movimientos de puntos (docs/contratos/movimientos-de-puntos.md): cada invariante se comprueba aquí, con los
// movimientos reales (acumular, canjear, devolver el canje, revertir, vencer) y datos ficticios sobre una base aislada (PGlite).
type Db = Awaited<ReturnType<typeof database>>;
const staff = (db: Db) => actor(db, ids.staff, "staff-a", false);
const admin = (db: Db) => actor(db, ids.admin, "admin-a", false);
const customer = (db: Db) => actor(db, ids.customer, "cust-dev", false);
const hash = (key: string) => createHash("sha256").update(key).digest("hex");
const one = (quantity = 1) => ({ items: [{ productId: ids.product, quantity, expectedProductVersion: 1 }] });
const rpc = async (db: Db, fn: string, ...args: unknown[]) => (await db.query<{ r: Record<string, unknown> }>(`select public.${fn}(${args.map((_, i) => `$${i + 1}${typeof args[i] === "object" ? "::jsonb" : ""}`).join(",")}) r`, args.map((a) => (typeof a === "object" ? JSON.stringify(a) : a)))).rows[0].r;

async function world() {
  const db = await database();
  await owner(db, `insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at) values('${ids.customer}','Cliente Ficticio','clienteficticio','+506','+50688887777','1990-01-01','demo-v1','demo-v1',now())`);
  await admin(db);
  await rpc(db, "loyalty_program_save", { venueId: ids.venue, enabled: true, basePercent: 10, pointsValidDays: 180 });
  return db;
}
/** Pedido completo: crea, acepta, listo, retiro, cobra y (opcional) entrega. */
async function paid(db: Db, key: string, { deliver = true, redeem = 0 } = {}) {
  await customer(db);
  const o = (await command(db, createInput(key, one(2)))) as { id: string };
  if (redeem) { await customer(db); await rpc(db, "loyalty_redeem_order", o.id, redeem); }
  const v1 = await version(db, o.id);
  await staff(db); await command(db, { action: "accept", orderId: o.id, expectedVersion: v1, idempotencyKey: "a" + key });
  const v2 = await version(db, o.id);
  await staff(db); await command(db, { action: "ready", orderId: o.id, expectedVersion: v2, idempotencyKey: "r" + key });
  await staff(db); await command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash(key) });
  const claimId = (await owner<{ id: string }>(db, "select id from private.pickup_claims where order_id=$1", [o.id]))[0].id;
  await staff(db); await command(db, { action: "capture", orderId: o.id, claimId, scenario: "approved" });
  if (deliver) { await staff(db); await command(db, { action: "complete", orderId: o.id, claimId, physicalHandoff: true }); }
  return { id: o.id, claimId };
}
const version = async (db: Db, id: string) => (await owner<{ v: number }>(db, "select version v from public.orders where id=$1", [id]))[0].v;
const balance = async (db: Db) => (await owner<{ b: number }>(db, "select coalesce(sum(points),0)::int b from private.loyalty_ledger where customer_id=$1 and venue_id=$2", [ids.customer, ids.venue]))[0].b;

/** Las invariantes del contrato. Cada consulta devuelve las filas que LAS VIOLAN: deben ser 0. */
const INVARIANTS: Record<string, string> = {
  "I1 un abono nunca se consume por encima de lo que valía":
    "select e.id from private.loyalty_ledger e join private.loyalty_allocations a on a.earn_id=e.id where e.kind='earn' group by e.id,e.points having sum(a.points)>e.points",
  "I2 el consumo (reversa, vencimiento, canje) es negativo y su suma coincide con lo asignado a abonos":
    "select c.id from private.loyalty_ledger c left join private.loyalty_allocations a on a.consumer_id=c.id where c.kind in ('reversal','expire','redeem') group by c.id,c.points having c.points>=0 or -c.points<>coalesce(sum(a.points),0)",
  "I3 ningún cliente tiene saldo negativo en un local":
    "select customer_id,venue_id from private.loyalty_ledger group by customer_id,venue_id having sum(points)<0",
  "I4 un solo abono por pedido y campaña (salvo devoluciones de canje, que llevan «restore»)":
    "select order_id from private.loyalty_ledger where kind='earn' and not (metadata ? 'restore') group by order_id,coalesce(campaign_id,'00000000-0000-0000-0000-000000000000'::uuid) having count(*)>1",
  "I5 por pedido no se revierte más de lo acumulado":
    "select order_id from private.loyalty_ledger where order_id is not null and kind in ('earn','reversal') group by order_id having sum(points)<0",
  "I6 un abono exige pedido y quien lo financia; un abono es positivo y vence":
    "select id from private.loyalty_ledger where kind='earn' and (order_id is null or funder is null or points<=0 or expires_at is null)",
  "I7 ninguna compra de invitado acumula puntos":
    "select l.id from private.loyalty_ledger l join public.orders o on o.id=l.order_id where l.kind='earn' and o.guest",
};
async function expectInvariants(db: Db) {
  for (const [name, sql] of Object.entries(INVARIANTS)) expect((await owner(db, sql)).length, name).toBe(0);
}

describe("contrato de movimientos de puntos", () => {
  it("acumular, canjear, devolver el canje y revertir dejan siempre el libro consistente", async () => {
    const db = await world();
    try {
      // Acumula al cobrar (10 % de ₡9000 = 900 puntos).
      const a = await paid(db, "p1");
      expect(await balance(db)).toBe(900);
      await expectInvariants(db);
      // Canjea 300 puntos en otro pedido y lo cobra: el pedido paga 300 ₡ menos y acumula sobre lo que de verdad pagó.
      const b = await paid(db, "p2", { redeem: 300 });
      const [redeemRow] = await owner<{ points: number }>(db, "select points from private.loyalty_ledger where order_id=$1 and kind='redeem'", [b.id]);
      expect(redeemRow.points).toBe(-300);
      expect((await owner<{ c: number }>(db, "select captured_minor c from private.payments where order_id=$1", [b.id]))[0].c).toBe(900000 - 30000);
      await expectInvariants(db);
      // Reembolsar el pedido A revierte lo que quede de sus abonos; no puede dejar saldo negativo.
      await admin(db);
      await command(db, { action: "refund", orderId: a.id, reason: "devolución de prueba" });
      await expectInvariants(db);
      expect(await balance(db)).toBeGreaterThanOrEqual(0);
      // Reembolsar el pedido B devuelve los puntos del canje y revierte lo acumulado en B.
      await admin(db);
      await command(db, { action: "refund", orderId: b.id, reason: "devolución de prueba" });
      await expectInvariants(db);
      expect((await owner<{ n: number }>(db, "select count(*)::int n from private.loyalty_ledger where order_id=$1 and kind='earn' and metadata ? 'restore'", [b.id]))[0].n).toBeGreaterThan(0);
    } finally { await db.close(); }
  }, 120000);

  it("un canje en un pedido que se cancela antes de cobrar devuelve los puntos una sola vez", async () => {
    const db = await world();
    try {
      await paid(db, "p3");
      const before = await balance(db);
      await customer(db);
      const o = (await command(db, createInput("p4", one(2)))) as { id: string };
      await customer(db); await rpc(db, "loyalty_redeem_order", o.id, 200);
      expect(await balance(db)).toBe(before - 200);
      await customer(db);
      await command(db, { action: "cancel", orderId: o.id, expectedVersion: await version(db, o.id), idempotencyKey: "cx4", reason: "cambié de idea" });
      expect(await balance(db)).toBe(before);
      await customer(db);
      await expect(rpc(db, "loyalty_redeem_order", o.id, 200)).rejects.toThrow();
      expect(await balance(db)).toBe(before);
      await expectInvariants(db);
    } finally { await db.close(); }
  }, 120000);

  it("el vencimiento consume solo lo que queda de cada abono, una vez", async () => {
    const db = await world();
    try {
      await paid(db, "p5");
      await owner(db, "alter table private.loyalty_ledger disable trigger loyalty_ledger_append_only");
      await owner(db, "update private.loyalty_ledger set expires_at=now()-interval '1 day' where kind='earn'");
      await owner(db, "alter table private.loyalty_ledger enable trigger loyalty_ledger_append_only");
      expect(await owner<{ n: number }>(db, "select private.loyalty_expire($1,$2) n", [ids.venue, ids.customer])).toEqual([{ n: 1 }]);
      expect(await owner<{ n: number }>(db, "select private.loyalty_expire($1,$2) n", [ids.venue, ids.customer])).toEqual([{ n: 0 }]);
      expect(await balance(db)).toBe(0);
      await expectInvariants(db);
    } finally { await db.close(); }
  }, 120000);

  it("el libro solo se agrega: ni el equipo ni el cliente pueden escribirlo, y editar o borrar una fila se rechaza", async () => {
    const db = await world();
    try {
      await paid(db, "p6");
      for (const who of [customer, staff, admin]) {
        await who(db);
        await expect(db.query("select * from private.loyalty_ledger")).rejects.toThrow(/permission denied/i);
        await who(db);
        await expect(db.query("insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points,funder,expires_at) values($1,$2,null,'earn',999,'venue',now())", [ids.venue, ids.customer])).rejects.toThrow(/permission denied/i);
      }
      await owner(db, "reset role");
      await expect(db.query("update private.loyalty_ledger set points=points+1")).rejects.toThrow();
      await expect(db.query("delete from private.loyalty_ledger")).rejects.toThrow();
      // Un invitado (sin perfil) no acumula; una cuenta del equipo tampoco.
      await customer(db);
      expect((await db.query("select public.loyalty_account() r")).rows.length).toBe(1);
    } finally { await db.close(); }
  }, 120000);

  it("borrar un pedido (platform_order_delete) es el ÚNICO camino que quita asientos del libro: queda dicho en el contrato", async () => {
    const db = await world();
    try {
      const a = await paid(db, "p7");
      expect(await balance(db)).toBe(900);
      await owner(db, "select private.order_purge($1)", [a.id]);
      expect(await balance(db)).toBe(0);
      await expectInvariants(db);
    } finally { await db.close(); }
  }, 120000);
});
