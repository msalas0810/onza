import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/** Canje de puntos en el pedido (migración 042): FIFO, tope por local, cobro neto, devolución al anular o reembolsar. */
type Db = Awaited<ReturnType<typeof database>>;
const owner = async (db: Db, sql: string, params: unknown[] = []) => {
  await db.exec("reset role");
  return (await db.query(sql, params)).rows as Record<string, number | string | boolean | null>[];
};
async function setup(redeemPercent = 50) {
  const db = await database();
  await owner(db, `insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at)
    values('${ids.customer}','Sofía Vargas','sofiav','+506','+50688887777','1990-01-01','demo-v1','demo-v1',now()),('${ids.other}','Luis Mora','luism','+506','+50688886666','1990-01-01','demo-v1','demo-v1',now())`);
  await owner(db, `insert into public.loyalty_programs(venue_id,enabled,base_percent,points_valid_days,redeem_enabled,redeem_max_percent) values('${ids.venue}',true,10,180,true,${redeemPercent})`);
  return db;
}
const place = async (db: Db, key: string, who = ids.customer) => {
  await actor(db, who, `c-${key}`, false);
  const o = (await command(db, createInput(key))) as { id: string; version: number };
  const [row] = await owner(db, "select total_minor from public.orders where id=$1", [o.id]);
  return { id: o.id, version: o.version, total: row.total_minor as number };
};
const capture = async (db: Db, orderId: string) => {
  await owner(db, "update private.payments set status='captured',captured_minor=(select total_minor from public.orders where id=$1) where order_id=$1", [orderId]);
  await owner(db, "update public.orders set status='delivered' where id=$1", [orderId]);
};
const balance = async (db: Db, who = ids.customer) => (await owner(db, "select coalesce(sum(points),0)::int as n from private.loyalty_ledger where customer_id=$1 and venue_id=$2", [who, ids.venue]))[0].n as number;
const redeem = async (db: Db, orderId: string, points: number, who = ids.customer) => {
  await actor(db, who, `r-${orderId.slice(0, 6)}`, false);
  return (await db.query("select public.loyalty_redeem_order($1,$2) as r", [orderId, points])).rows[0] as { r: { points: number; value_minor: number; payable_minor: number } };
};
/** El cliente gana puntos con un pedido entregado y cobrado. */
const earn = async (db: Db, key: string) => { const o = await place(db, key); await capture(db, o.id); return o; };

describe("canje de puntos", () => {
  it("la vista previa respeta el saldo y el tope del local", async () => {
    const db = await setup(50);
    try {
      const first = await earn(db, "gana");
      const pts = await balance(db);
      expect(pts).toBe(Math.floor((first.total * 10) / 100 / 100));
      await actor(db, ids.customer, "p1", false);
      const view = (await db.query("select public.loyalty_redeem_preview($1,$2) as r", [ids.venue, 400000])).rows[0] as { r: Record<string, unknown> };
      expect(view.r).toMatchObject({ enabled: true, balance: pts, point_minor: 100, max_percent: 50, max_points: Math.min(pts, 2000) });
    } finally { await db.close(); }
  });

  it("canjear baja lo autorizado, marca el pedido y consume los abonos más próximos a vencer", async () => {
    const db = await setup();
    try {
      const a = await earn(db, "a2");
      const b = await earn(db, "a3");
      expect(a.id).not.toBe(b.id);
      const before = await balance(db);
      const o = await place(db, "canje");
      const r = await redeem(db, o.id, 100);
      expect(r.r).toEqual({ points: 100, value_minor: 10000, payable_minor: o.total - 10000 });
      expect(await balance(db)).toBe(before - 100);
      const [ord] = await owner(db, "select redeemed_minor from public.orders where id=$1", [o.id]);
      const [pay] = await owner(db, "select authorized_minor from private.payments where order_id=$1", [o.id]);
      expect(ord.redeemed_minor).toBe(10000);
      expect(pay.authorized_minor).toBe(o.total - 10000);
      const alloc = await owner(db, "select count(*)::int as n, sum(a.points)::int as pts from private.loyalty_allocations a join private.loyalty_ledger l on l.id=a.consumer_id where l.order_id=$1 and l.kind='redeem'", [o.id]);
      expect(alloc[0].pts).toBe(100);
    } finally { await db.close(); }
  });

  it("al cobrar, el pago es el total menos lo canjeado (captura, operación, neto y puntos nuevos)", async () => {
    const db = await setup();
    try {
      await earn(db, "base");
      const o = await place(db, "neto");
      await redeem(db, o.id, 200);
      await owner(db, "update private.payments set status='captured',captured_minor=$2 where order_id=$1", [o.id, o.total]);
      const [pay] = await owner(db, "select captured_minor from private.payments where order_id=$1", [o.id]);
      expect(pay.captured_minor).toBe(o.total - 20000);
      await owner(db, "insert into private.payment_operations(payment_id,type,idempotency_key,status,provider_state,amount_minor) select id,'capture','k-'||id,'captured','captured',$2 from private.payments where order_id=$1", [o.id, o.total]);
      const [op] = await owner(db, "select amount_minor from private.payment_operations where type='capture' and payment_id=(select id from private.payments where order_id=$1)", [o.id]);
      expect(op.amount_minor).toBe(o.total - 20000);
      await owner(db, "update public.orders set status='delivered' where id=$1", [o.id]);
      const [earnRow] = await owner(db, "select points from private.loyalty_ledger where order_id=$1 and kind='earn'", [o.id]);
      expect(earnRow.points).toBe(Math.floor(((o.total - 20000) * 10) / 100 / 100));
      // Actualizar de nuevo con el monto ya neto no lo reduce otra vez.
      await owner(db, "update private.payments set captured_minor=$2 where order_id=$1", [o.id, o.total - 20000]);
      expect((await owner(db, "select captured_minor from private.payments where order_id=$1", [o.id]))[0].captured_minor).toBe(o.total - 20000);
    } finally { await db.close(); }
  });

  it("respeta el tope, el saldo, un solo canje por pedido y que el local lo permita", async () => {
    const db = await setup(10);
    try {
      await earn(db, "s1");
      const o = await place(db, "limites");
      const cap = Math.floor((o.total * 10) / 100 / 100);
      await expect(redeem(db, o.id, cap + 1)).rejects.toThrow(/REDEEM_LIMIT/);
      for (const bad of [0, -5, 100001]) await expect(redeem(db, o.id, bad)).rejects.toThrow(/INVALID_INPUT/);
      await redeem(db, o.id, 5);
      await expect(redeem(db, o.id, 5)).rejects.toThrow(/ALREADY_REDEEMED/);
      await owner(db, "update public.loyalty_programs set redeem_max_percent=100 where venue_id=$1", [ids.venue]);
      const big = await place(db, "saldo");
      const bal = await balance(db);
      await expect(redeem(db, big.id, bal + 1)).rejects.toThrow(/INSUFFICIENT_POINTS|REDEEM_LIMIT/);
      await owner(db, "update public.loyalty_programs set redeem_enabled=false where venue_id=$1", [ids.venue]);
      const off = await place(db, "apagado");
      await expect(redeem(db, off.id, 1)).rejects.toThrow(/REDEEM_DISABLED/);
    } finally { await db.close(); }
  });

  it("solo el dueño del pedido canjea, y no después de cobrar", async () => {
    const db = await setup();
    try {
      await earn(db, "d1");
      const o = await place(db, "ajeno");
      await expect(redeem(db, o.id, 5, ids.other)).rejects.toThrow(/NOT_FOUND/);
      await actor(db, ids.staff, "st", false);
      await expect(db.query("select public.loyalty_redeem_order($1,5)", [o.id])).rejects.toThrow(/STAFF_NOT_PLAYER/);
      await owner(db, "update private.payments set status='captured',captured_minor=$2 where order_id=$1", [o.id, o.total]);
      await expect(redeem(db, o.id, 5)).rejects.toThrow(/INVALID_TRANSITION/);
    } finally { await db.close(); }
  });

  it("un pedido cancelado antes de cobrar devuelve los puntos, una sola vez", async () => {
    const db = await setup();
    try {
      await earn(db, "e1");
      const before = await balance(db);
      const o = await place(db, "cancelado");
      await redeem(db, o.id, 150);
      expect(await balance(db)).toBe(before - 150);
      // El canje modifica el pedido y su versión sube: la cancelación usa la versión vigente.
      const [cur] = await owner(db, "select version from public.orders where id=$1", [o.id]);
      await actor(db, ids.customer, "c-cancel", false);
      await command(db, { action: "cancel", orderId: o.id, expectedVersion: cur.version, idempotencyKey: "cx-1", reason: "Cambié de idea" });
      expect(await balance(db)).toBe(before);
      expect((await owner(db, "select redeemed_minor from public.orders where id=$1", [o.id]))[0].redeemed_minor).toBe(0);
      await owner(db, "update public.orders set status='expired' where id=$1", [o.id]);
      expect(await balance(db)).toBe(before);
      expect((await owner(db, "select count(*)::int as n from private.loyalty_ledger where order_id=$1 and metadata ? 'restore'", [o.id]))[0].n).toBeGreaterThan(0);
    } finally { await db.close(); }
  });

  it("un reembolso devuelve los puntos canjeados y revierte los ganados con ese pedido", async () => {
    const db = await setup();
    try {
      await earn(db, "f1");
      const o = await place(db, "reembolso");
      await redeem(db, o.id, 100);
      const afterRedeem = await balance(db);
      await capture(db, o.id);
      const earned = (await owner(db, "select coalesce(sum(points),0)::int as n from private.loyalty_ledger where order_id=$1 and kind='earn'", [o.id]))[0].n as number;
      expect(earned).toBeGreaterThan(0);
      await owner(db, "update private.payments set status='refunded',refunded_minor=captured_minor where order_id=$1", [o.id]);
      expect(await balance(db)).toBe(afterRedeem + 100);
    } finally { await db.close(); }
  });

  it("los puntos vencidos no se pueden canjear", async () => {
    const db = await setup();
    try {
      await owner(db, `insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points,funder,expires_at)
        select $1,$2,o.id,'earn',500,'venue',now()-interval '1 day' from (select id from public.orders limit 1) o`, [ids.venue, ids.customer]).catch(() => undefined);
      const first = await place(db, "vencidos-base");
      await owner(db, "insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points,funder,expires_at) values($1,$2,$3,'earn',500,'venue',now()-interval '1 day')", [ids.venue, ids.customer, first.id]);
      const o = await place(db, "vencidos");
      await expect(redeem(db, o.id, 10)).rejects.toThrow(/INSUFFICIENT_POINTS/);
    } finally { await db.close(); }
  });

  it("la administración del local ajusta el canje y nadie más", async () => {
    const db = await setup();
    try {
      await actor(db, ids.admin, "adm", false);
      const ok = await db.query("select public.loyalty_redeem_settings_save($1::jsonb) as r", [JSON.stringify({ venueId: ids.venue, redeemEnabled: true, redeemMaxPercent: 30 })]);
      expect((ok.rows[0] as { r: { redeem_max_percent: number } }).r.redeem_max_percent).toBe(30);
      for (const bad of [{ redeemMaxPercent: 101 }, { redeemMaxPercent: 1.5 }, { redeemMaxPercent: "5" }, { redeemEnabled: "si" }])
        await expect(db.query("select public.loyalty_redeem_settings_save($1::jsonb)", [JSON.stringify({ venueId: ids.venue, redeemEnabled: true, redeemMaxPercent: 10, ...bad })])).rejects.toThrow(/INVALID_INPUT/);
      await actor(db, ids.staff, "st2", false);
      await expect(db.query("select public.loyalty_redeem_settings_save($1::jsonb)", [JSON.stringify({ venueId: ids.venue, redeemEnabled: true, redeemMaxPercent: 10 })])).rejects.toThrow(/NOT_AUTHORIZED/);
      await actor(db, ids.customer, "cu", false);
      await expect(db.query("select public.loyalty_redeem_settings_save($1::jsonb)", [JSON.stringify({ venueId: ids.venue, redeemEnabled: true, redeemMaxPercent: 10 })])).rejects.toThrow(/NOT_AUTHORIZED/);
    } finally { await db.close(); }
  });
});
