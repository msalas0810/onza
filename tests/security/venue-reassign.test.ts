import { describe, it, expect } from "vitest";
import { actor, database, ids } from "../db/helpers";
import { asOperator, call, owner } from "../db/platform-helpers";

// Revisión defensiva 2026-12-17 · mover un local de empresa no deja acceso a la empresa anterior.
type Db = Awaited<ReturnType<typeof database>>;
const has = async (db: Db, user: string) => (await owner<{ n: number }>(db, "select count(*)::int n from public.memberships where user_id=$1 and venue_id=$2", [user, ids.venue]))[0].n;

async function world() {
  const db = await database();
  await owner(db, "insert into public.organizations(name,slug) values('Empresa X','empresa-x'),('Empresa Y','empresa-y')");
  const [x, y] = (await owner<{ id: string }>(db, "select id from public.organizations order by slug")).map((r) => r.id);
  await owner(db, "delete from public.memberships where venue_id=$1", [ids.venue]);
  await owner(db, "update public.venues set organization_id=$1 where id=$2", [x, ids.venue]);
  await owner(db, "insert into public.org_memberships(organization_id,user_id,role,venue_ids) values($1,$2,'cashier',$3),($1,$4,'venue_manager',$3)", [x, ids.staff, [ids.venue], ids.admin]);
  await owner(db, "select private.sync_org_members($1)", [x]);
  return { db, x, y };
}

describe("reasignar un local a otra empresa", () => {
  it("el personal de la empresa anterior pierde el acceso al local y el cambio queda en la auditoría", async () => {
    const { db, y } = await world();
    try {
      expect(await has(db, ids.staff)).toBe(1);
      expect(await has(db, ids.admin)).toBe(1);
      await asOperator(db);
      await call(db, "platform_venue_assign_org", { venueId: ids.venue, organizationId: y });
      expect(await has(db, ids.staff)).toBe(0);
      expect(await has(db, ids.admin)).toBe(0);
      await actor(db, ids.staff, "staff-a", false);
      await expect(db.query("select public.order_list($1::uuid)", [ids.venue])).rejects.toThrow("NOT_AUTHORIZED");
      const [log] = await owner<{ meta: { access_removed: number } }>(db, "select details as meta from public.platform_audit where action='venue.assign_org' order by at desc limit 1");
      expect(log.meta.access_removed).toBe(2);
    } finally { await db.close(); }
  }, 60000);

  it("quien también pertenece a la empresa nueva conserva su acceso; el operador y la empresa nueva lo reciben", async () => {
    const { db, y } = await world();
    try {
      await owner(db, "insert into public.org_memberships(organization_id,user_id,role,venue_ids) values($1,$2,'staff',null) on conflict do nothing", [y, ids.staff]).catch(() => undefined);
      await owner(db, "delete from public.org_memberships where organization_id=$1 and user_id=$2", [y, ids.staff]);
      await owner(db, "insert into public.org_memberships(organization_id,user_id,role,venue_ids) values($1,$2,'owner',null)", [y, ids.admin]);
      await asOperator(db);
      await call(db, "platform_venue_assign_org", { venueId: ids.venue, organizationId: y });
      expect(await has(db, ids.staff)).toBe(0);
      expect(await has(db, ids.admin)).toBe(1);
    } finally { await db.close(); }
  }, 60000);

  it("un local sin empresa que se adopta no pierde a su equipo", async () => {
    const db = await database();
    try {
      await owner(db, "insert into public.organizations(name,slug) values('Empresa Y','empresa-y')");
      const y = (await owner<{ id: string }>(db, "select id from public.organizations"))[0].id;
      await asOperator(db);
      await call(db, "platform_venue_assign_org", { venueId: ids.venue, organizationId: y });
      expect(await has(db, ids.staff)).toBe(1);
      expect(await has(db, ids.admin)).toBe(1);
    } finally { await db.close(); }
  }, 60000);
});
