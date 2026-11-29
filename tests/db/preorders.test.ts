import { describe, it, expect } from "vitest";
import { actor, command, createInput, database, ids } from "./helpers";

/** Pedidos anticipados (migración 043): ventana por local, entrada diferida a la cola, aceptación automática y cupo. */
type Db = Awaited<ReturnType<typeof database>>;
const owner = async (db: Db, sql: string, params: unknown[] = []) => {
  await db.exec("reset role");
  return (await db.query(sql, params)).rows as Record<string, number | string | boolean | null>[];
};
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
async function setup(enabled = true) {
  const db = await database();
  await owner(db, `update public.venues set preorder_enabled=${enabled},preorder_lead_minutes=15,preorder_max_hours=24 where id='${ids.venue}'`);
  return db;
}
const place = async (db: Db, key: string, scheduledFor?: string | null) => {
  await actor(db, ids.customer, `p-${key}`, false);
  return command(db, createInput(key, scheduledFor === undefined ? {} : { scheduledFor }));
};
const rejects = async (p: Promise<unknown>, code: string) => {
  await expect(p.then((r) => { if (r && typeof r === "object" && "error" in r) throw new Error(String((r as { error: string }).error)); return r; })).rejects.toThrow(code);
};

describe("pedidos anticipados", () => {
  it("un local sin la opción rechaza la hora programada y uno sin hora sigue igual", async () => {
    const db = await setup(false);
    try {
      await rejects(place(db, "a", inMinutes(90)), "PREORDER_UNAVAILABLE");
      const o = (await place(db, "b")) as { id: string; scheduled_for: string | null };
      expect(o.scheduled_for).toBeNull();
    } finally { await db.close(); }
  });

  it("valida la ventana: ni antes de la anticipación ni después del máximo", async () => {
    const db = await setup();
    try {
      await rejects(place(db, "c", inMinutes(5)), "SCHEDULE_INVALID");
      await rejects(place(db, "d", inMinutes(25 * 60)), "SCHEDULE_INVALID");
      await rejects(place(db, "e", "no-es-fecha"), "INVALID_INPUT");
    } finally { await db.close(); }
  });

  it("el pedido programado entra a la cola a la hora de retiro menos la anticipación", async () => {
    const db = await setup();
    try {
      const at = inMinutes(120);
      const o = (await place(db, "f", at)) as { id: string; status: string; scheduled_for: string };
      expect(o.status).toBe("queued");
      const [row] = await owner(db, "select scheduled_for,queued_at,deadline from public.orders where id=$1", [o.id]);
      const lead = Date.parse(String(row.scheduled_for)) - Date.parse(String(row.queued_at));
      expect(lead).toBe(15 * 60_000);
      expect(Date.parse(String(row.deadline)) - Date.parse(String(row.queued_at))).toBeGreaterThan(0);
      expect(Date.parse(String(row.queued_at))).toBeGreaterThan(Date.now() + 90 * 60_000);
    } finally { await db.close(); }
  });

  it("la aceptación automática y el cupo ignoran el pedido hasta que entra a la cola", async () => {
    const db = await setup();
    try {
      await owner(db, `update public.venues set auto_accept=true,auto_accept_max_preparing=5 where id='${ids.venue}'`);
      const o = (await place(db, "g", inMinutes(120))) as { id: string };
      expect((await owner(db, "select status from public.orders where id=$1", [o.id]))[0].status).toBe("queued");
      expect((await owner(db, "select private.active_order_count($1) as n", [ids.venue]))[0].n).toBe(0);
      await owner(db, "select private.auto_accept_venue($1)", [ids.venue]);
      expect((await owner(db, "select status from public.orders where id=$1", [o.id]))[0].status).toBe("queued");
      // Llega la hora: se simula adelantando su entrada a la cola.
      await owner(db, "update public.orders set queued_at=now()-interval '1 minute',deadline=now()+interval '4 minutes' where id=$1", [o.id]);
      expect((await owner(db, "select private.active_order_count($1) as n", [ids.venue]))[0].n).toBe(1);
      await owner(db, "select private.auto_accept_venue($1)", [ids.venue]);
      expect((await owner(db, "select status from public.orders where id=$1", [o.id]))[0].status).toBe("preparing");
    } finally { await db.close(); }
  });

  it("un reintento con la misma clave devuelve el mismo pedido", async () => {
    const db = await setup();
    try {
      const at = inMinutes(60);
      const a = (await place(db, "h", at)) as { id: string };
      const b = (await place(db, "h", at)) as { id: string };
      expect(b.id).toBe(a.id);
      expect((await owner(db, "select count(*)::int as n from public.orders"))[0].n).toBe(1);
    } finally { await db.close(); }
  });

  it("solo la administración del local cambia la configuración", async () => {
    const db = await setup(false);
    try {
      await actor(db, ids.customer, "cfg", false);
      await expect(db.query("select public.org_venue_preorder_save($1::jsonb)", [JSON.stringify({ venueId: ids.venue, enabled: true, leadMinutes: 10, maxHours: 12 })])).rejects.toThrow();
      expect((await owner(db, "select preorder_enabled from public.venues where id=$1", [ids.venue]))[0].preorder_enabled).toBe(false);
    } finally { await db.close(); }
  });
});
