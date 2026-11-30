import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { database, ids } from "./helpers";
import { OPERATOR_EMAIL, account, as, asOperator, owner } from "./platform-helpers";

/**
 * Modelo de acceso (auditoría 2026-11-29). Cada persona obtiene SOLO lo que su identidad verificada autoriza, y lo decide la base:
 *  - empleado: su local y las funciones de empleado; nada de administración ni de otros locales;
 *  - administrador de local / de empresa: solo lo suyo, nunca el local o la empresa de otro negocio;
 *  - la membresía heredada con rol `onza` ya no da funciones de plataforma: solo el operador único (048).
 * Todas las sesiones de estas pruebas son de Google (registradas) para aislar el permiso del método de acceso.
 */
type Db = Awaited<ReturnType<typeof database>>;
let db: Db;
const orgA = randomUUID();
const orgB = randomUUID();
const hash = "0".repeat(64);
let patioProduct = "";
let ownerA = "";
let ownerB = "";

async function fails(sql: string, params: unknown[], pattern: RegExp) {
  await expect(db.query(sql, params)).rejects.toThrow(pattern);
}
const rpc = (name: string, ...args: unknown[]) =>
  db.query(`select public.${name}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args.map((a) => (a !== null && typeof a === "object" ? JSON.stringify(a) : a)));

beforeAll(async () => {
  db = await database();
  await db.exec("reset role");
  patioProduct = (await db.query<{ id: string }>(`select id from public.products where venue_id='${ids.patio}' limit 1`)).rows[0].id;
  ownerA = await account(db, "dueno-a@negocio.test");
  ownerB = await account(db, "dueno-b@negocio.test");
  await db.exec(`
    insert into public.organizations(id,name,slug) values('${orgA}','Negocio A','negocio-a'),('${orgB}','Negocio B','negocio-b');
    update public.venues set organization_id='${orgA}' where id='${ids.venue}';
    update public.venues set organization_id='${orgB}' where id='${ids.patio}';
    insert into public.org_memberships(organization_id,user_id,role) values('${orgA}','${ownerA}','owner'),('${orgB}','${ownerB}','owner');`);
});
afterAll(async () => db.close());

describe("empleado (rol bartender de un local)", () => {
  it("no entra a otro local ni a las funciones de administración del suyo", async () => {
    await as(db, ids.staff, "empleado@negocio.test");
    expect((await rpc("has_venue_access", ids.venue, false)).rows[0]).toEqual({ r: true });
    expect((await rpc("has_venue_access", ids.venue, true)).rows[0]).toEqual({ r: false });
    expect((await rpc("has_venue_access", ids.patio, false)).rows[0]).toEqual({ r: false });
    await fails("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: ids.product, stockQty: 5 })], /NOT_AUTHORIZED/);
    await fails("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: patioProduct, stockQty: 5 })], /NOT_AUTHORIZED/);
    await fails("select public.team_set_role($1,$2,'admin')", [ids.venue, ids.staff], /NOT_AUTHORIZED/);
    await fails("select public.list_venue_team($1)", [ids.venue], /NOT_AUTHORIZED/);
    await fails("select public.venue_finance_report($1,'2026-01-01','2026-01-31')", [ids.venue], /NOT_AUTHORIZED/);
    await fails("select public.stock_overview($1)", [ids.patio], /NOT_AUTHORIZED/);
  });

  it("tampoco obtiene plataforma ni empresa", async () => {
    await as(db, ids.staff, "empleado@negocio.test");
    expect((await rpc("has_platform_access")).rows[0]).toEqual({ r: false });
    await fails("select public.platform_overview('{}'::jsonb)", [], /NOT_FOUND/);
    await fails("select public.org_summary($1::jsonb)", [JSON.stringify({ organizationId: orgA })], /NOT_FOUND/);
    await fails("select public.economy_admin_overview()", [], /NOT_AUTHORIZED/);
  });
});

describe("administrador de local (rol admin)", () => {
  it("gestiona su local y nada de otro negocio", async () => {
    await as(db, ids.admin, "admin-local@negocio.test");
    expect((await rpc("has_venue_access", ids.venue, true)).rows[0]).toEqual({ r: true });
    expect((await rpc("has_venue_access", ids.patio, true)).rows[0]).toEqual({ r: false });
    await rpc("stock_set", { productId: ids.product, stockQty: 5 });
    await fails("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: patioProduct, stockQty: 5 })], /NOT_AUTHORIZED/);
    await fails("select public.venue_finance_report($1,'2026-01-01','2026-01-31')", [ids.patio], /NOT_AUTHORIZED/);
    await fails("select public.list_venue_team($1)", [ids.patio], /NOT_AUTHORIZED/);
    await fails("select public.team_revoke($1,$2)", [ids.patio, ids.staff], /NOT_AUTHORIZED/);
    await fails("select public.platform_overview('{}'::jsonb)", [], /NOT_FOUND/);
  });
});

describe("administrador de empresa (rol owner): aislamiento entre negocios", () => {
  it("opera su empresa", async () => {
    await as(db, ownerA, "dueno-a@negocio.test");
    expect((await rpc("org_summary", { organizationId: orgA })).rows).toHaveLength(1);
    expect((await rpc("org_staff_list", orgA)).rows).toHaveLength(1);
  });

  it("no ve ni modifica la otra empresa por ninguna función de empresa", async () => {
    await as(db, ownerA, "dueno-a@negocio.test");
    const other = { organizationId: orgB };
    await fails("select public.org_summary($1::jsonb)", [JSON.stringify(other)], /NOT_FOUND/);
    await fails("select public.org_customers($1::jsonb)", [JSON.stringify(other)], /NOT_FOUND/);
    await fails("select public.org_finance_report($1::jsonb)", [JSON.stringify(other)], /NOT_FOUND/);
    await fails("select public.org_staff_list($1)", [orgB], /NOT_FOUND/);
    await fails("select public.org_billing_get($1)", [orgB], /NOT_FOUND/);
    await fails("select public.org_menu($1)", [ids.patio], /NOT_FOUND/);
    await fails("select public.org_invitation_create($1::jsonb)", [JSON.stringify({ ...other, email: "intruso@x.test", role: "admin", tokenHash: hash })], /NOT_FOUND/);
    await fails("select public.org_member_set($1::jsonb)", [JSON.stringify({ ...other, userId: ownerB, role: "staff", venueIds: [ids.patio] })], /NOT_FOUND/);
    await fails("select public.org_member_remove($1::jsonb)", [JSON.stringify({ ...other, userId: ownerB })], /NOT_FOUND/);
    await fails("select public.org_venue_settings_save($1::jsonb)", [JSON.stringify({ venueId: ids.patio, values: { hours: "24h" } })], /NOT_FOUND/);
    await fails("select public.org_venue_preorder_save($1::jsonb)", [JSON.stringify({ venueId: ids.patio, enabled: true, leadMinutes: 10, maxHours: 24 })], /NOT_FOUND/);
  });

  it("no usa las funciones de venta de otro local ni lee las filas de la otra empresa", async () => {
    await as(db, ownerA, "dueno-a@negocio.test");
    await fails("select public.stock_set($1::jsonb)", [JSON.stringify({ productId: patioProduct, stockQty: 1 })], /NOT_AUTHORIZED/);
    expect((await db.query("select slug from public.organizations order by slug")).rows).toEqual([{ slug: "negocio-a" }]);
    expect((await db.query("select user_id from public.org_memberships where organization_id=$1", [orgB])).rows).toEqual([]);
    expect((await rpc("org_my")).rows[0]).toMatchObject({ r: [{ organization_id: orgA }] });
  });

  it("ninguna función de plataforma responde a un dueño de empresa", async () => {
    await as(db, ownerA, "dueno-a@negocio.test");
    for (const [fn, arg] of [
      ["platform_overview", {}],
      ["platform_orgs_list", {}],
      ["platform_org_get", orgB],
      ["platform_venue_set_status", { id: ids.venue, action: "suspend", reason: "intento ajeno" }],
      ["platform_org_set_status", { id: orgB, status: "suspended", reason: "intento ajeno" }],
      ["platform_users_list", {}],
      ["platform_audit_list", {}],
    ] as const)
      await expect(rpc(fn, arg), fn).rejects.toThrow(/NOT_FOUND/);
  });
});

describe("la membresía heredada con rol `onza` ya no es Mega Admin (048)", () => {
  it("con sesión de Google y la membresía, sin ser el operador, no obtiene nada de plataforma", async () => {
    const intruder = await account(db, "falso-onza@negocio.test");
    await owner(db, `insert into public.memberships(user_id,venue_id,role) values('${intruder}','${ids.venue}','onza')`);
    await as(db, intruder, "falso-onza@negocio.test", { aal: "aal2", mfaMinutesAgo: 1 });
    expect((await owner(db, "select private.is_onza() as ok"))[0]).toEqual({ ok: false });
    expect((await rpc("has_platform_access")).rows[0]).toEqual({ r: false });
    await fails("select public.platform_overview('{}'::jsonb)", [], /NOT_FOUND/);
    await fails("select public.economy_admin_overview()", [], /NOT_AUTHORIZED/);
    await fails("select public.platform_command($1::jsonb)", [JSON.stringify({ action: "venue_create", name: "Nuevo", slug: "nuevo-falso", zone: "" })], /NOT_AUTHORIZED/);
  });

  it("el operador sí sigue entrando (control)", async () => {
    await asOperator(db);
    expect((await owner(db, "select private.is_onza() as ok"))[0]).toEqual({ ok: true });
    expect(OPERATOR_EMAIL).toBe("admin.choliempresas@gmail.com");
  });
});

describe("cliente con cuenta de Google", () => {
  it("compra como cliente y no pasa por ninguna puerta del equipo, del negocio o de la plataforma", async () => {
    await as(db, ids.customer, "cliente@gmail.test");
    expect((await rpc("has_venue_access", ids.venue, false)).rows[0]).toEqual({ r: false });
    expect((await rpc("has_platform_access")).rows[0]).toEqual({ r: false });
    expect((await rpc("org_my")).rows[0]).toEqual({ r: [] });
    await fails("select public.org_summary($1::jsonb)", [JSON.stringify({ organizationId: orgA })], /NOT_FOUND/);
    await fails("select public.platform_overview('{}'::jsonb)", [], /NOT_FOUND/);
    await fails("select public.stock_overview($1)", [ids.venue], /NOT_AUTHORIZED/);
    await fails("select public.list_venue_team($1)", [ids.venue], /NOT_AUTHORIZED/);
    expect((await db.query("select count(*)::int n from public.org_memberships")).rows[0]).toEqual({ n: 0 });
  });
});
