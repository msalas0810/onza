import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { actor, command, createInput, database, ids } from "./helpers";
import { as, account, owner } from "./platform-helpers";

/**
 * Invitado que se registra (049): sus pedidos pasan a la cuenta identificada. Solo el servidor puede pedirlo y la función
 * se niega a mover pedidos hacia el personal, hacia una empresa o entre dos cuentas identificadas.
 */
type Db = Awaited<ReturnType<typeof database>>;
let db: Db;
const guest = randomUUID();
let customer = "";
let orderId = "";

beforeAll(async () => {
  db = await database();
  await db.exec("reset role");
  await db.exec("alter table auth.users add column if not exists is_anonymous boolean not null default false");
  await db.exec(`insert into auth.users(id,is_anonymous) values('${guest}',true)`);
  customer = await account(db, "cliente-google@correo.test");
  await actor(db, guest, "guest-session", true);
  orderId = String((await command(db, createInput("guest-order"))).id);
});
afterAll(async () => db.close());

const claim = (from: string, to: string) => owner<{ n: number }>(db, "select public.claim_guest_orders($1,$2) as n", [from, to]);

describe("pedidos de invitado que pasan a una cuenta", () => {
  it("el invitado pidió sin cuenta y el pedido es suyo", async () => {
    await owner(db, "select 1");
    expect((await owner(db, "select customer_id from public.orders where id=$1", [orderId]))[0]).toEqual({ customer_id: guest });
  });

  it("nadie de la aplicación puede ejecutar el traslado (solo el servidor)", async () => {
    await as(db, customer, "cliente-google@correo.test");
    await expect(db.query("select public.claim_guest_orders($1,$2)", [guest, customer])).rejects.toThrow(/permission denied/);
    await actor(db, guest, "guest-session", true);
    await expect(db.query("select public.claim_guest_orders($1,$2)", [guest, customer])).rejects.toThrow(/permission denied/);
  });

  it("se niega a mover pedidos hacia el personal, una empresa, un invitado o desde una cuenta identificada", async () => {
    const staff = await account(db, "personal@correo.test");
    await owner(db, `insert into public.memberships(user_id,venue_id,role) values('${staff}','${ids.venue}','bartender')`);
    const member = await account(db, "miembro@correo.test");
    const org = randomUUID();
    await owner(db, `insert into public.organizations(id,name,slug) values('${org}','Empresa X','empresa-x')`);
    await owner(db, `insert into public.org_memberships(organization_id,user_id,role) values('${org}','${member}','owner')`);
    const otherGuest = randomUUID();
    await owner(db, `insert into auth.users(id,is_anonymous) values('${otherGuest}',true)`);
    await expect(claim(guest, staff)).rejects.toThrow(/NOT_AUTHORIZED/);
    await expect(claim(guest, member)).rejects.toThrow(/NOT_AUTHORIZED/);
    await expect(claim(guest, otherGuest)).rejects.toThrow(/NOT_AUTHORIZED/);
    await expect(claim(customer, member)).rejects.toThrow(/NOT_AUTHORIZED/);
    expect((await owner(db, "select customer_id from public.orders where id=$1", [orderId]))[0]).toEqual({ customer_id: guest });
  });

  it("traslada los pedidos, el cliente identificado los ve y el invitado ya no; repetirlo no hace nada", async () => {
    expect((await claim(guest, customer))[0]).toEqual({ n: 1 });
    expect((await owner(db, "select customer_id from public.orders where id=$1", [orderId]))[0]).toEqual({ customer_id: customer });
    await as(db, customer, "cliente-google@correo.test");
    expect((await db.query("select id from public.orders where id=$1", [orderId])).rows).toHaveLength(1);
    await actor(db, guest, "guest-session", true);
    expect((await db.query("select id from public.orders where id=$1", [orderId])).rows).toHaveLength(0);
    expect((await claim(guest, customer))[0]).toEqual({ n: 0 });
  });

  it("entradas vacías o iguales no mueven nada", async () => {
    expect((await owner<{ n: number }>(db, "select public.claim_guest_orders(null,$1) as n", [customer]))[0]).toEqual({ n: 0 });
    expect((await claim(customer, customer))[0]).toEqual({ n: 0 });
  });
});
