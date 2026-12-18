import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "../db/helpers";
import { account, as, call, owner } from "../db/platform-helpers";

// Revisión defensiva 2026-12-17 · escenario «revocar un empleado». Datos ficticios, pagos mock, base aislada (PGlite).
type Db = Awaited<ReturnType<typeof database>>;
const staff = (db: Db) => actor(db, ids.staff, "staff-a", false);
const admin = (db: Db) => actor(db, ids.admin, "admin-a", false);
const hash = createHash("sha256").update("oR").digest("hex");

/** Pedido listo y cobrado, con el retiro reclamado por el empleado `staff`. */
async function world() {
  const db = await database();
  await actor(db);
  const o = (await command(db, createInput("oR", { items: [{ productId: ids.product, quantity: 1, expectedProductVersion: 1 }] }))) as { id: string };
  await staff(db); await command(db, { action: "accept", orderId: o.id, expectedVersion: 1, idempotencyKey: "a" });
  await staff(db); await command(db, { action: "ready", orderId: o.id, expectedVersion: 2, idempotencyKey: "r" });
  await staff(db); await command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash });
  const claimId = (await owner<{ id: string }>(db, "select id from private.pickup_claims where order_id=$1", [o.id]))[0].id;
  await staff(db); await command(db, { action: "capture", orderId: o.id, claimId, scenario: "approved" });
  return { db, o, claimId };
}

describe("revocar a un empleado", () => {
  it("con la misma sesión y el mismo token, cada llamada del local se rechaza al instante", async () => {
    const { db, o, claimId } = await world();
    try {
      await admin(db);
      await call(db, "team_revoke", ids.venue, ids.staff);
      const denied: [string, () => Promise<unknown>][] = [
        ["cola de pedidos", () => call(db, "order_list", ids.venue)],
        ["ver un pedido", () => command(db, { action: "get", orderId: o.id })],
        ["entregar con su retiro", () => command(db, { action: "complete", orderId: o.id, claimId, physicalHandoff: true })],
        ["resumen del día", () => call(db, "venue_summary", ids.venue, "2026-12-17")],
        ["exportar pedidos", () => call(db, "venue_orders_export", ids.venue, "2026-12-01", "2026-12-31")],
        ["pausar el local", () => command(db, { action: "venue_update", venueId: ids.venue, paused: true })],
        ["ver el equipo", () => call(db, "list_venue_team", ids.venue)],
        ["resumen de puntos", () => call(db, "loyalty_summary", ids.venue)],
        ["inventario", () => call(db, "stock_overview", ids.venue)],
      ];
      for (const [label, fn] of denied) {
        await staff(db);
        await expect(fn(), label).rejects.toThrow(/NOT_AUTHORIZED|NOT_FOUND|INVALID_PICKUP/);
      }
      await staff(db);
      await expect(command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash })).rejects.toThrow("INVALID_PICKUP");
    } finally { await db.close(); }
  }, 60000);

  it("el retiro a medias queda con dueño revocado; solo un administrador lo recupera, con revisión física", async () => {
    const { db, o, claimId } = await world();
    try {
      await admin(db);
      await call(db, "team_revoke", ids.venue, ids.staff);
      // Otra persona no puede completar con el retiro ajeno.
      await admin(db);
      await expect(command(db, { action: "complete", orderId: o.id, claimId, physicalHandoff: true })).rejects.toThrow("CLAIM_OWNED_ELSEWHERE");
      // Validar de nuevo no le quita el retiro al revocado si ya hay un cobro (evita entregar dos veces tras capturar).
      await admin(db);
      await command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash });
      await owner(db, "update private.pickup_claims set claimed_at=now()-interval '3 minutes' where order_id=$1", [o.id]);
      await admin(db);
      await command(db, { action: "resolve", venueId: ids.venue, tokenHash: hash });
      expect((await owner<{ owner_user_id: string }>(db, "select owner_user_id from private.pickup_claims where order_id=$1", [o.id]))[0].owner_user_id).toBe(ids.staff);
      // El camino es la transferencia: exige administrador, motivo y comprobación física de que NO se entregó.
      await staff(db);
      await expect(command(db, { action: "transfer", orderId: o.id, physicalCheck: "not_delivered", reason: "empleado revocado" })).rejects.toThrow();
      await admin(db);
      await expect(command(db, { action: "transfer", orderId: o.id, physicalCheck: "delivered", reason: "empleado revocado" })).rejects.toThrow("SUPERVISOR_REVIEW_REQUIRED");
      await admin(db);
      await command(db, { action: "transfer", orderId: o.id, physicalCheck: "not_delivered", reason: "empleado revocado" });
      await admin(db);
      expect((await command(db, { action: "complete", orderId: o.id, claimId, physicalHandoff: true })).status).toBe("delivered");
      const [ev] = await owner<{ n: number }>(db, "select count(*)::int n from public.order_events where order_id=$1 and type='claim_transferred'", [o.id]);
      expect(ev.n).toBe(1);
    } finally { await db.close(); }
  }, 60000);

  it("revocar por la empresa (org_member_remove) corta el acceso de local igual que revocar por el local", async () => {
    const db = await database();
    try {
      await owner(db, "insert into public.organizations(name,slug) values('Empresa ficticia','empresa-ficticia')");
      const org = (await owner<{ id: string }>(db, "select id from public.organizations"))[0].id;
      await owner(db, "delete from public.memberships where venue_id=$1", [ids.venue]);
      await owner(db, "update public.venues set organization_id=$1 where id=$2", [org, ids.venue]);
      const boss = await account(db, "dueno.ficticio@example.test", true, "10000000-0000-4000-8000-0000000000b1");
      await owner(db, "insert into public.org_memberships(organization_id,user_id,role,venue_ids) values($1,$2,'owner',null),($1,$3,'cashier',$4)", [org, boss, ids.staff, [ids.venue]]);
      await owner(db, "select private.sync_org_members($1)", [org]);
      await staff(db);
      expect((await db.query("select public.order_list($1::uuid) r", [ids.venue])).rows.length).toBe(1);
      await as(db, boss, "dueno.ficticio@example.test");
      await call(db, "org_member_remove", { organizationId: org, userId: ids.staff });
      await staff(db);
      await expect(db.query("select public.order_list($1::uuid)", [ids.venue])).rejects.toThrow("NOT_AUTHORIZED");
    } finally { await db.close(); }
  }, 60000);

  it("no se puede revocar al último administrador ni a uno mismo", async () => {
    const db = await database();
    try {
      await admin(db);
      await expect(call(db, "team_revoke", ids.venue, ids.admin)).rejects.toThrow("SELF_CHANGE");
      await owner(db, "insert into auth.users(id) values('10000000-0000-4000-8000-0000000000b2') on conflict do nothing");
      await owner(db, "insert into public.memberships(user_id,venue_id,role) values('10000000-0000-4000-8000-0000000000b2',$1,'admin')", [ids.venue]);
      await actor(db, "10000000-0000-4000-8000-0000000000b2", "admin-b", false);
      await call(db, "team_revoke", ids.venue, ids.admin);
      await actor(db, "10000000-0000-4000-8000-0000000000b2", "admin-b", false);
      await expect(call(db, "team_revoke", ids.venue, "10000000-0000-4000-8000-0000000000b2")).rejects.toThrow("SELF_CHANGE");
    } finally { await db.close(); }
  }, 60000);
});
