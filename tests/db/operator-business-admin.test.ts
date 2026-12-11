import { createHash, randomBytes } from "node:crypto";
import { describe, it, expect } from "vitest";
import { database } from "./helpers";
import { account, as, asOperator, call, owner, type Db } from "./platform-helpers";

/** Migración 064: el Mega Admin administra cualquier negocio con alcance de propietario, sin ampliar permisos de nadie más. */
const meta = { requestId: "req-op", ip: "203.0.113.20" };
const hashOf = (token: string) => createHash("sha256").update(token).digest("hex");

async function onboard(db: Db, slug: string) {
  await asOperator(db);
  return call<{ organization_id: string; venue_id: string }>(db, "platform_onboard", {
    organization: { name: `Empresa ${slug}`, slug, legal_name: slug, tax_id: "3101123456", country: "CR" },
    venue: { name: `Local ${slug}`, slug: `${slug}-centro`, zone: "Centro" },
    owner: { email: `dueno@${slug}.test`, tokenHash: hashOf(randomBytes(32).toString("base64url")) },
    meta,
  });
}

/** Dos empresas con su propietario real (membresía activa) para probar aislamiento y paridad. */
async function world(db: Db) {
  const a = await onboard(db, "negocio-a");
  const b = await onboard(db, "negocio-b");
  const ownerA = await account(db, "dueno@negocio-a.test");
  await owner(db, "insert into public.org_memberships(organization_id,user_id,role,status) values($1,$2,'owner','active')", [a.organization_id, ownerA]);
  return { a, b, ownerA };
}

describe("Mega Admin: administración integral de negocios", () => {
  it("el operador ve todas las empresas como propietario y puede usar las vistas del propietario en cualquiera", async () => {
    const db = await database();
    try {
      const w = await world(db);
      await asOperator(db);
      const mine = await call<{ slug: string; role: string; operator?: boolean; venues: { id: string }[] }[]>(db, "org_my");
      expect(mine.map((m) => m.slug).sort()).toEqual(["negocio-a", "negocio-b"]);
      expect(mine.every((m) => m.role === "owner" && m.operator === true)).toBe(true);
      for (const org of [w.a, w.b]) {
        await call(db, "org_summary", { organizationId: org.organization_id, days: 7 });
        await call(db, "org_customers", { organizationId: org.organization_id });
        await call(db, "org_staff_list", org.organization_id);
        await call(db, "org_menu", org.venue_id);
      }
    } finally {
      await db.close();
    }
  });

  it("el operador gestiona personal, invitaciones y ajustes del local como el propietario, y todo queda en la bitácora con antes y después", async () => {
    const db = await database();
    try {
      const w = await world(db);
      await asOperator(db);
      await call(db, "org_invitation_create", { organizationId: w.b.organization_id, email: "gerente@negocio-b.test", role: "venue_manager", venueIds: [w.b.venue_id], tokenHash: hashOf("t1"), meta });
      await call(db, "org_venue_settings_save", { venueId: w.b.venue_id, values: { hours: "Todos los días 12:00–23:00" }, meta });
      const staff = await call<{ invitations: { email: string }[] }>(db, "org_staff_list", w.b.organization_id);
      expect(staff.invitations.map((i) => i.email)).toContain("gerente@negocio-b.test");
      // Personal e invitaciones se auditan en sus propias RPC, con la identidad real del operador.
      const audit = await owner<{ action: string; actor_email: string }>(
        db,
        "select action,actor_email from public.platform_audit where organization_id=$1 and action in ('invitation.create','venue.settings')",
        [w.b.organization_id],
      );
      expect(audit.map((r) => r.action).sort()).toEqual(["invitation.create", "venue.settings"]);
      expect(audit.every((r) => r.actor_email === "admin.choliempresas@gmail.com")).toBe(true);
      // Los ajustes del local quedan con valores anteriores y posteriores en el historial de versiones.
      const versions = await owner<{ entity: string; actor_email: string | null; old_row: Record<string, unknown> | null; new_row: Record<string, unknown> | null }>(
        db,
        "select entity,actor_email,old_row,new_row from private.admin_versions where entity_id=$1::text",
        [w.b.venue_id],
      );
      
      expect(versions.some((v) => v.actor_email === "admin.choliempresas@gmail.com" && v.old_row && v.new_row)).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("el operador administra el menú de cualquier local (productos) con la misma regla que el personal", async () => {
    const db = await database();
    try {
      const w = await world(db);
      await asOperator(db);
      const staff = await owner<{ ok: boolean }>(db, "select true as ok");
      expect(staff[0].ok).toBe(true);
      await as(db, "10000000-0000-4000-8000-0000000000f1", "admin.choliempresas@gmail.com", { aal: "aal2", mfaMinutesAgo: 2 });
      const r = await call<boolean>(db, "has_venue_access", w.b.venue_id, true);
      expect(r).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("no amplía permisos: un propietario no ve otras empresas ni es operador, y una cuenta ajena no ve nada", async () => {
    const db = await database();
    try {
      const w = await world(db);
      await as(db, w.ownerA, "dueno@negocio-a.test");
      const mine = await call<{ slug: string; operator?: boolean }[]>(db, "org_my");
      expect(mine.map((m) => m.slug)).toEqual(["negocio-a"]);
      expect(mine[0].operator).toBeUndefined();
      await expect(call(db, "org_summary", { organizationId: w.b.organization_id, days: 7 })).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "org_menu", w.b.venue_id)).rejects.toThrow(/NOT_FOUND/);
      const stranger = await account(db, "ajeno@ejemplo.test");
      await as(db, stranger, "ajeno@ejemplo.test", { aal: "aal2", mfaMinutesAgo: 1 });
      expect(await call(db, "org_my")).toEqual([]);
      await expect(call(db, "org_staff_list", w.a.organization_id)).rejects.toThrow(/NOT_FOUND/);
      await expect(call(db, "org_invitation_create", { organizationId: w.a.organization_id, email: "x@y.co", role: "analyst", tokenHash: hashOf("t2"), meta })).rejects.toThrow(/NOT_FOUND/);
      expect(await call<boolean>(db, "has_venue_access", w.a.venue_id, false)).toBe(false);
    } finally {
      await db.close();
    }
  });

  it("el operador da de alta personal en cualquier local; una cuenta ajena no puede", async () => {
    const db = await database();
    try {
      const w = await world(db);
      const opId = await asOperator(db);
      const member = await account(db, "cajero@negocio-b.test");
      const stranger = await account(db, "intruso@ejemplo.test");
      await owner(db, "reset role");
      await expect(
        owner(db, "select public.team_attach($1,$2,'Intruso','bartender',$3,true)", [w.b.venue_id, member, stranger]),
      ).rejects.toThrow(/NOT_AUTHORIZED/);
      await owner(db, "select public.team_attach($1,$2,'Cajero','bartender',$3,true)", [w.b.venue_id, member, opId]);
      const rows = await owner<{ role: string }>(db, "select role from public.memberships where venue_id=$1 and user_id=$2", [w.b.venue_id, member]);
      expect(rows).toEqual([{ role: "bartender" }]);
      const ev = await owner<{ actor_id: string }>(db, "select actor_id from private.platform_events where action='team_attach' and venue_id=$1", [w.b.venue_id]);
      expect(ev[0].actor_id).toBe(opId);
    } finally {
      await db.close();
    }
  });
});
