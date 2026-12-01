import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/**
 * 051: el invitado compra y no acumula ni canjea puntos; toda cuenta registrada acumula, con o sin perfil. Una compra hecha como
 * invitado no premia ni siquiera después de trasladarse a una cuenta (049). La marca la fija el servidor.
 */
type Db = Awaited<ReturnType<typeof database>>;
const guest = "10000000-0000-4000-8000-0000000000a1";
const fresh = "10000000-0000-4000-8000-0000000000a2"; // cuenta registrada sin perfil
const owner = async (db: Db, sql: string, params: unknown[] = []) => {
  await db.exec("reset role");
  return (await db.query(sql, params)).rows as Record<string, unknown>[];
};
const rejects = (p: Promise<unknown>, code: string) => expect(p).rejects.toThrow(code);
const rpc = async (db: Db, sql: string, params: unknown[] = []) => ((await db.query(sql, params)).rows[0] as { r: unknown }).r;
const deliver = async (db: Db, orderId: string) => {
  await owner(db, "update private.payments set status='captured',captured_minor=(select total_minor from public.orders where id=$1) where order_id=$1", [orderId]);
  await owner(db, "update public.orders set status='delivered' where id=$1", [orderId]);
};
const points = async (db: Db, who: string) =>
  (await owner(db, "select coalesce(sum(points),0)::int n from private.loyalty_ledger where customer_id=$1", [who]))[0].n as number;
const place = async (db: Db, who: string, key: string, anonymous: boolean) => {
  await actor(db, who, `s-${key}`, anonymous);
  return (await command(db, createInput(key))) as { id: string };
};

let db: Db;
beforeEach(async () => {
  db = await database();
  await owner(db, "alter table auth.users add column if not exists is_anonymous boolean not null default false");
  await owner(db, `insert into auth.users(id,is_anonymous) values('${guest}',true),('${fresh}',false)`);
  await owner(db, `insert into public.loyalty_programs(venue_id,enabled,base_percent,points_valid_days,redeem_enabled,redeem_max_percent) values('${ids.venue}',true,10,180,true,50)`);
});
afterEach(async () => {
  await db.close();
});

describe("compra como invitado (051)", () => {
  it("el servidor marca el pedido del invitado y no el de una cuenta registrada", async () => {
    const g = await place(db, guest, "g1", true);
    const f = await place(db, fresh, "f1", false);
    const rows = await owner(db, "select id,guest from public.orders where id in ($1,$2)", [g.id, f.id]);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.guest]))).toEqual({ [g.id]: true, [f.id]: false });
  });

  it("el invitado no puede quitarse la marca: la tabla no admite escrituras de la aplicación", async () => {
    const g = await place(db, guest, "g2", true);
    await actor(db, guest, "s-g2", true);
    await rejects(db.query("update public.orders set guest=false where id=$1", [g.id]), "permission denied");
  });

  it("el mismo intento repetido no duplica el pedido y el personal sigue sin comprar", async () => {
    const a = await place(db, guest, "dup", true);
    const b = await place(db, guest, "dup", true);
    expect(b.id).toBe(a.id);
    expect((await owner(db, "select count(*)::int n from public.orders where customer_id=$1", [guest]))[0].n).toBe(1);
    await actor(db, ids.staff, "s-staff", false);
    await rejects(command(db, createInput("staff")), "STAFF_CANNOT_ORDER");
  });
});

describe("puntos solo con cuenta registrada (051)", () => {
  it("un pedido invitado cobrado no acumula; uno de cuenta registrada sin perfil sí", async () => {
    const g = await place(db, guest, "g3", true);
    await deliver(db, g.id);
    expect(await points(db, guest)).toBe(0);
    const f = await place(db, fresh, "f3", false);
    await deliver(db, f.id);
    expect(await points(db, fresh)).toBeGreaterThan(0);
  });

  it("el invitado no canjea; la cuenta registrada sin perfil consulta su saldo", async () => {
    await actor(db, guest, "g4", true);
    await rejects(rpc(db, "select public.loyalty_redeem_preview($1,$2) r", [ids.venue, 100000]), "ACCOUNT_REQUIRED");
    await actor(db, fresh, "f4", false);
    expect(await rpc(db, "select public.loyalty_redeem_preview($1,$2) r", [ids.venue, 100000])).toMatchObject({ enabled: true });
  });

  it("una compra de invitado trasladada a una cuenta (049) no da puntos, monedas ni XP", async () => {
    await owner(db, `insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at)
      values('${fresh}','Ana Rojas','anar','+506','+50688880000','1990-01-01','demo-v1','demo-v1',now())`);
    const g = await place(db, guest, "g5", true);
    expect((await owner(db, "select public.claim_guest_orders($1,$2) n", [guest, fresh]))[0].n).toBe(1);
    await deliver(db, g.id);
    expect(await points(db, fresh)).toBe(0);
    expect((await owner(db, "select count(*)::int n from private.order_rewards where order_id=$1", [g.id]))[0].n).toBe(0);
    // Y la siguiente compra, ya con cuenta, sí acumula.
    const f = await place(db, fresh, "f5", false);
    await deliver(db, f.id);
    expect(await points(db, fresh)).toBeGreaterThan(0);
  });

  it("la función interna de canje no la llama nadie desde la aplicación", async () => {
    await actor(db, fresh, "f6", false);
    await rejects(db.query("select private.loyalty_user()"), "permission denied");
  });
});
