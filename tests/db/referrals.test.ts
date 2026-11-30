import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/** Referidos (migración 042): un código por cliente, un solo uso por cliente nuevo, premio en el primer pedido entregado que alcance el mínimo. */
type Db = Awaited<ReturnType<typeof database>>;
const owner = async (db: Db, sql: string, params: unknown[] = []) => {
  await db.exec("reset role");
  return (await db.query(sql, params)).rows as Record<string, number | string | null>[];
};
async function setup() {
  const db = await database();
  await owner(db, `insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at)
    values('${ids.customer}','Sofía Vargas','sofiav','+506','+50688887777','1990-01-01','demo-v1','demo-v1',now()),('${ids.other}','Luis Mora','luism','+506','+50688886666','1990-01-01','demo-v1','demo-v1',now())`);
  return db;
}
const my = async (db: Db, who: string) => { await actor(db, who, `m-${who.slice(-2)}`, false); return (await db.query("select public.referral_my() as r", [])).rows[0] as { r: { code: string; invited: number; rewarded: number; coins_earned: number; applied: { status: string; by: string } | null } }; };
const apply = async (db: Db, who: string, code: string) => { await actor(db, who, `a-${who.slice(-2)}`, false); return db.query("select public.referral_apply($1)", [code]); };
const deliver = async (db: Db, who: string, key: string, totalMinor?: number) => {
  await actor(db, who, `o-${key}`, false);
  const o = (await command(db, createInput(key))) as { id: string };
  if (totalMinor !== undefined) await owner(db, "update public.orders set total_minor=$2 where id=$1", [o.id, totalMinor]);
  await owner(db, "update private.payments set status='captured',captured_minor=(select total_minor from public.orders where id=$1) where order_id=$1", [o.id]);
  await owner(db, "update public.orders set status='delivered' where id=$1", [o.id]);
  return o.id;
};
// Solo las monedas del programa de referidos (los pedidos entregados también dan monedas por su cuenta).
const coins = async (db: Db, who: string) => ((await owner(db, "select coalesce(sum(amount),0)::int as n from private.coin_ledger where user_id=$1 and source_type='referral'", [who]))[0].n as number);

describe("referidos", () => {
  it("cada cliente tiene un código estable de 8 caracteres y el personal no", async () => {
    const db = await setup();
    try {
      const a = await my(db, ids.customer);
      const b = await my(db, ids.customer);
      expect(a.r.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
      expect(b.r.code).toBe(a.r.code);
      expect((await my(db, ids.other)).r.code).not.toBe(a.r.code);
      await actor(db, ids.staff, "st", false);
      await expect(db.query("select public.referral_my()")).rejects.toThrow(/STAFF_NOT_PLAYER/);
      await actor(db, ids.customer, "anon", true);
      await expect(db.query("select public.referral_my()")).rejects.toThrow(/ACCOUNT_REQUIRED/);
    } finally { await db.close(); }
  });

  it("valida el código, no permite el propio ni repetir, y solo clientes nuevos", async () => {
    const db = await setup();
    try {
      const code = (await my(db, ids.customer)).r.code;
      await expect(apply(db, ids.other, "corto")).rejects.toThrow(/INVALID_CODE/);
      await expect(apply(db, ids.other, "ZZZZZZZZ")).rejects.toThrow(/INVALID_CODE/);
      await expect(apply(db, ids.customer, code)).rejects.toThrow(/REFERRAL_SELF/);
      await apply(db, ids.other, code.toLowerCase());
      await expect(apply(db, ids.other, code)).rejects.toThrow(/ALREADY_REFERRED/);
      expect((await my(db, ids.other)).r.applied).toMatchObject({ status: "pending", by: "@sofiav" });
      // Quien ya recibió un pedido no es cliente nuevo.
      const db2 = await setup();
      try {
        const c2 = (await my(db2, ids.customer)).r.code;
        await deliver(db2, ids.other, "previo", 100);
        await expect(apply(db2, ids.other, c2)).rejects.toThrow(/NOT_NEW_CUSTOMER/);
      } finally { await db2.close(); }
    } finally { await db.close(); }
  });

  it("el primer pedido entregado que alcanza el mínimo premia a los dos, una sola vez", async () => {
    const db = await setup();
    try {
      const code = (await my(db, ids.customer)).r.code;
      await apply(db, ids.other, code);
      await deliver(db, ids.other, "chico", 100000); // por debajo del mínimo: sigue pendiente
      expect(await coins(db, ids.customer)).toBe(0);
      expect((await owner(db, "select status from private.referrals"))[0].status).toBe("pending");
      await deliver(db, ids.other, "grande", 500000);
      expect(await coins(db, ids.customer)).toBe(100);
      expect(await coins(db, ids.other)).toBe(50);
      expect((await owner(db, "select status,referrer_coins,referred_coins from private.referrals"))[0]).toMatchObject({ status: "rewarded", referrer_coins: 100, referred_coins: 50 });
      await deliver(db, ids.other, "otro", 500000);
      expect(await coins(db, ids.customer)).toBe(100);
      const me = await my(db, ids.customer);
      expect(me.r).toMatchObject({ invited: 1, rewarded: 1, coins_earned: 100 });
    } finally { await db.close(); }
  });

  it("el tope mensual del que invita anula los premios de más", async () => {
    const db = await setup();
    try {
      await owner(db, "update public.economy_settings set referral_monthly_cap=0");
      const code = (await my(db, ids.customer)).r.code;
      await apply(db, ids.other, code);
      await deliver(db, ids.other, "tope", 500000);
      expect(await coins(db, ids.customer)).toBe(0);
      expect((await owner(db, "select status,note from private.referrals"))[0]).toMatchObject({ status: "void" });
    } finally { await db.close(); }
  });

  it("un reembolso del pedido que dio el premio lo revierte", async () => {
    const db = await setup();
    try {
      const code = (await my(db, ids.customer)).r.code;
      await apply(db, ids.other, code);
      const order = await deliver(db, ids.other, "reembolso", 500000);
      expect(await coins(db, ids.customer)).toBe(100);
      await owner(db, "update private.payments set status='refunded',refunded_minor=captured_minor where order_id=$1", [order]);
      expect(await coins(db, ids.customer)).toBe(0);
      expect(await coins(db, ids.other)).toBe(0);
      expect((await owner(db, "select status from private.referrals"))[0].status).toBe("void");
    } finally { await db.close(); }
  });

  it("solo la administración global ajusta el premio y valida los valores", async () => {
    const db = await setup();
    try {
      await actor(db, ids.admin, "adm", false);
      await expect(db.query("select public.economy_referral_settings_save($1::jsonb)", [JSON.stringify({ referrerCoins: 10, referredCoins: 5, minOrderMinor: 1000, monthlyCap: 3 })])).rejects.toThrow(/NOT_AUTHORIZED/);
      await owner(db, "insert into auth.users(id,email,email_confirmed_at) values($1,'admin.choliempresas@gmail.com',now()) on conflict(id) do update set email=excluded.email, email_confirmed_at=now()", [ids.admin]);
      await actor(db, ids.admin, "adm2", false);
      await db.query("select public.economy_referral_settings_save($1::jsonb)", [JSON.stringify({ referrerCoins: 10, referredCoins: 5, minOrderMinor: 1000, monthlyCap: 3 })]);
      expect((await owner(db, "select referral_referrer_coins as a,referral_monthly_cap as c from public.economy_settings"))[0]).toEqual({ a: 10, c: 3 });
      for (const bad of [{ referrerCoins: -1 }, { monthlyCap: 5000 }, { minOrderMinor: "x" }]) {
        await actor(db, ids.admin, "adm3", false);
        await expect(db.query("select public.economy_referral_settings_save($1::jsonb)", [JSON.stringify({ referrerCoins: 10, referredCoins: 5, minOrderMinor: 1000, monthlyCap: 3, ...bad })])).rejects.toThrow(/INVALID_INPUT/);
      }
    } finally { await db.close(); }
  });
});
