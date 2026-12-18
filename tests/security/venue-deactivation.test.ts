import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "../db/helpers";
import { asOperator, call, owner } from "../db/platform-helpers";

// Revisión defensiva 2026-12-17 · escenario «desactivar un bar». Datos ficticios, pagos mock, base aislada (PGlite).
type Db = Awaited<ReturnType<typeof database>>;
const staff = (db: Db) => actor(db, ids.staff, "staff-a", false);
const version = async (db: Db, id: unknown) => (await owner<{ version: number }>(db, "select version from public.orders where id=$1", [id]))[0].version;
const tokenHash = (key: string) => createHash("sha256").update(key).digest("hex");
const one = { items: [{ productId: ids.product, quantity: 1, expectedProductVersion: 1 }] };

/** A en cola, B preparando, C lista y cobrada con retiro reclamado, D en cola. */
async function world() {
  const db = await database();
  const o: Record<string, { id: string }> = {};
  for (const k of ["A", "B", "C", "D"]) { await actor(db); o[k] = (await command(db, createInput("o" + k, one))) as { id: string }; }
  for (const k of ["B", "C"]) { await staff(db); await command(db, { action: "accept", orderId: o[k].id, expectedVersion: await version(db, o[k].id), idempotencyKey: "acc" + k }); }
  await staff(db); await command(db, { action: "ready", orderId: o.C.id, expectedVersion: await version(db, o.C.id), idempotencyKey: "rdyC" });
  await staff(db); await command(db, { action: "resolve", venueId: ids.venue, tokenHash: tokenHash("oC") });
  const claimId = (await owner<{ id: string }>(db, "select id from private.pickup_claims where order_id=$1", [o.C.id]))[0].id;
  await staff(db); await command(db, { action: "capture", orderId: o.C.id, claimId, scenario: "approved" });
  await owner(db, "insert into public.organizations(name,slug) values('Empresa ficticia','empresa-ficticia')");
  await owner(db, "update public.venues set organization_id=(select id from public.organizations where slug='empresa-ficticia') where id=$1", [ids.venue]);
  return { db, o, claimId };
}
const orgId = async (db: Db) => (await owner<{ id: string }>(db, "select id from public.organizations where slug='empresa-ficticia'"))[0].id;

const modes: { name: string; apply: (db: Db) => Promise<void>; revert: (db: Db) => Promise<void>; newOrder: string; accept: string }[] = [
  { name: "suspendido por el operador", newOrder: "VENUE_SUSPENDED", accept: "VENUE_SUSPENDED",
    apply: async (db) => { await asOperator(db); await call(db, "platform_venue_set_status", { id: ids.venue, action: "suspend", reason: "prueba defensiva" }); },
    revert: async (db) => { await asOperator(db); await call(db, "platform_venue_set_status", { id: ids.venue, action: "unsuspend" }); } },
  { name: "archivado", newOrder: "VENUE_UNAVAILABLE", accept: "VENUE_UNAVAILABLE",
    apply: async (db) => { await asOperator(db); await call(db, "platform_venue_set_status", { id: ids.venue, action: "archive" }); },
    revert: async (db) => { await asOperator(db); await call(db, "platform_venue_set_status", { id: ids.venue, action: "unarchive" }); await call(db, "platform_venue_set_status", { id: ids.venue, action: "publish" }); } },
  { name: "empresa suspendida", newOrder: "ORGANIZATION_SUSPENDED", accept: "ORGANIZATION_SUSPENDED",
    apply: async (db) => { const id = await orgId(db); await asOperator(db); await call(db, "platform_org_set_status", { id, status: "suspended", reason: "prueba defensiva" }); },
    revert: async (db) => { const id = await orgId(db); await asOperator(db); await call(db, "platform_org_set_status", { id, status: "active" }); } },
  { name: "empresa cerrada", newOrder: "ORGANIZATION_SUSPENDED", accept: "ORGANIZATION_SUSPENDED",
    apply: async (db) => { const id = await orgId(db); await asOperator(db); await call(db, "platform_org_set_status", { id, status: "closed", reason: "prueba defensiva" }); },
    revert: async (db) => { const id = await orgId(db); await asOperator(db); await call(db, "platform_org_set_status", { id, status: "active" }); } },
];

describe("desactivar un bar", () => {
  for (const mode of modes) {
    it(`${mode.name}: no recibe ni acepta trabajo nuevo, pero lo ya aceptado se puede terminar`, async () => {
      const { db, o, claimId } = await world();
      try {
        await mode.apply(db);
        // 1. Pedido nuevo: rechazado.
        await actor(db);
        await expect(command(db, createInput("nuevo", one))).rejects.toThrow(mode.newOrder);
        // 2. Un pedido que seguía en cola ya NO lo acepta la barra (antes de la 072 sí lo aceptaba).
        await staff(db);
        await expect(command(db, { action: "accept", orderId: o.A.id, expectedVersion: await version(db, o.A.id), idempotencyKey: "accA" })).rejects.toThrow(mode.accept);
        expect((await owner<{ status: string }>(db, "select status from public.orders where id=$1", [o.A.id]))[0].status).toBe("queued");
        // 3. Tampoco la aceptación automática (la que corre sin persona y sin tráfico).
        await owner(db, "update public.venues set auto_accept=true where id=$1", [ids.venue]);
        await owner(db, "reset role");
        const accepted = (await db.query<{ n: number }>("select public.auto_accept_tick() n")).rows[0].n;
        expect(accepted).toBe(0);
        expect((await owner<{ status: string }>(db, "select status from public.orders where id=$1", [o.D.id]))[0].status).toBe("queued");
        // 4. Lo que ya estaba aceptado se termina: preparar → listo, entregar lo cobrado, devolver.
        await staff(db);
        expect((await command(db, { action: "ready", orderId: o.B.id, expectedVersion: await version(db, o.B.id), idempotencyKey: "rdyB" })).status).toBe("ready");
        await staff(db);
        expect((await command(db, { action: "complete", orderId: o.C.id, claimId, physicalHandoff: true })).status).toBe("delivered");
        await actor(db, ids.admin, "admin-a", false);
        expect((await command(db, { action: "refund", orderId: o.C.id, reason: "devolución de prueba" })).payment_state).toBe("refunded");
        // 5. La persona que ya pidió puede cancelar su pedido en cola y se le anula la autorización.
        await actor(db);
        const canceled = await command(db, { action: "cancel", orderId: o.A.id, expectedVersion: await version(db, o.A.id), idempotencyKey: "canA", reason: "cambié de idea" });
        expect(canceled.status).toBe("canceled");
        expect(canceled.payment_state).toBe("voided");
        // 6. Reactivar devuelve el servicio: con la aceptación automática encendida, el pedido D entra solo en el siguiente
        //    movimiento (la pasada automática corre con cualquier comando), sin intervención de la barra.
        await mode.revert(db);
        await staff(db);
        expect((await command(db, { action: "get", orderId: o.D.id })).status).toBe("preparing");
        const [ev] = await owner<{ automatic: string }>(db, "select metadata->>'automatic' as automatic from public.order_events where order_id=$1 and type='accept'", [o.D.id]);
        expect(ev.automatic).toBe("true");
      } finally { await db.close(); }
    }, 60000);
  }

  it("pausa y cierre del propio local siguen como antes: sin pedidos nuevos, la cola actual se puede aceptar", async () => {
    const { db, o } = await world();
    try {
      await owner(db, "update public.venues set paused=true where id=$1", [ids.venue]);
      await actor(db);
      await expect(command(db, createInput("nuevo", one))).rejects.toThrow("VENUE_PAUSED");
      await staff(db);
      expect((await command(db, { action: "accept", orderId: o.A.id, expectedVersion: await version(db, o.A.id), idempotencyKey: "accA" })).status).toBe("preparing");
    } finally { await db.close(); }
  }, 60000);

  it("el catálogo público deja de mostrar el local suspendido o archivado y el equipo sigue viendo su cola", async () => {
    const { db } = await world();
    try {
      await modes[0].apply(db);
      await db.exec("reset role; set role anon; select set_config('request.jwt.claims','',false)");
      expect((await db.query<{ n: number }>("select count(*)::int n from public.venues where id=$1", [ids.venue])).rows[0].n).toBe(0);
      await staff(db);
      const list = (await db.query("select public.order_list($1::uuid) r", [ids.venue])).rows[0] as { r: unknown };
      expect(list.r).toBeTruthy();
    } finally { await db.close(); }
  }, 60000);
});
