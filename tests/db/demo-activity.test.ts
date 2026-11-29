import { createHash, randomBytes } from "node:crypto";
import { describe, it, expect } from "vitest";
import { database, ids } from "./helpers";
import { account, as, asOperator, call, owner, type Db } from "./platform-helpers";

/**
 * Migración 046: asignar un local existente a una empresa, coordenadas desde Mega admin y «Refrescar demo»
 * (check-ins de la multitud de la semilla para que el mapa de Actividad tenga calor en una reunión).
 */
const asService = async (db: Db) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ role: "service_role" })]);
};
const crowd = async (db: Db, n: number) => {
  const people: string[] = [];
  for (let i = 0; i < n; i++) people.push(await account(db, `multitud${i}@onza.test`));
  return people;
};
const activity = async (db: Db, user: string) => {
  await as(db, user, "ana@onza.test", { provider: "email" });
  const r = await db.query<{ a: Array<{ slug: string; level: number }> }>("select public.venue_activity() as a");
  return r.rows[0].a;
};
const onboard = async (db: Db) => {
  await asOperator(db);
  return call<{ organization_id: string }>(db, "platform_onboard", {
    organization: { name: "Grupo Demo", slug: "grupo-demo" },
    venue: { name: "Local nuevo", slug: "local-nuevo" },
    owner: { email: "dueno@onza.test", tokenHash: createHash("sha256").update(randomBytes(32)).digest("hex") },
    meta: {},
  });
};

describe("demo y mega admin (046)", () => {
  it("la semilla carga la multitud y «Refrescar demo» enciende el mapa con nivel, nunca con conteo", async () => {
    const db = await database();
    try {
      await owner(db, `update public.venues set latitude=9.935, longitude=-84.08, demo_listed=true, open_state='open' where id='${ids.venue}'`);
      const people = await crowd(db, 12);
      await asService(db);
      expect(await call(db, "demo_crowd_set", people.map((userId) => ({ userId, venueId: ids.venue })))).toEqual({ people: 12 });
      expect(await activity(db, ids.customer)).toEqual([]);

      await asService(db);
      const refreshed = await call<{ people: number }>(db, "demo_refresh_activity");
      expect(refreshed.people).toBe(12);
      const map = await activity(db, ids.customer);
      expect(map).toHaveLength(1);
      expect(map[0]).toMatchObject({ slug: "sala-norte", level: 2 });
      expect(JSON.stringify(map)).not.toMatch(/"people"|"count"/);

      // Refrescar dos veces no duplica personas activas.
      await asService(db);
      await call(db, "demo_refresh_activity");
      const [{ n }] = await owner<{ n: number }>(db, "select count(*)::int n from public.venue_checkins where ended_at is null and expires_at>now()");
      expect(n).toBe(12);
    } finally {
      await db.close();
    }
  });

  it("el operador puede refrescar; un cliente o el equipo reciben NOT_FOUND; sin demo no corre", async () => {
    const db = await database();
    try {
      await asOperator(db);
      await expect(call(db, "demo_refresh_activity")).resolves.toMatchObject({ people: 0 });
      await as(db, ids.customer, "cliente@onza.test", { provider: "email" });
      await expect(call(db, "demo_refresh_activity")).rejects.toThrow(/NOT_FOUND|permission denied/);
      await expect(call(db, "demo_crowd_set", [])).rejects.toThrow(/NOT_FOUND|permission denied/);
      await owner(db, "update private.configuration set demo_enabled=false where id");
      await asService(db);
      await expect(call(db, "demo_refresh_activity")).rejects.toThrow(/DEMO_NOT_ENABLED/);
    } finally {
      await db.close();
    }
  });

  it("asignar un local existente a una empresa (PEN-029) y fijar su pin desde Mega admin", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await call(db, "platform_venue_assign_org", { venueId: ids.patio, organizationId: o.organization_id, meta: {} });
      await call(db, "platform_venue_update", { id: ids.patio, values: { latitude: 9.93, longitude: -84.05 }, meta: {} });
      const [v] = await owner<{ organization_id: string; latitude: number; longitude: number }>(db, `select organization_id, latitude, longitude from public.venues where id='${ids.patio}'`);
      expect(v).toEqual({ organization_id: o.organization_id, latitude: 9.93, longitude: -84.05 });
      await asOperator(db);
      await expect(call(db, "platform_venue_update", { id: ids.patio, values: { latitude: 9.9 }, meta: {} })).rejects.toThrow(/INVALID_INPUT/);
      const [audit] = await owner<{ n: number }>(db, "select count(*)::int n from public.platform_audit where action='venue.assign_org'");
      expect(audit.n).toBe(1);
    } finally {
      await db.close();
    }
  });

  it("asignar a una empresa exige ser el operador", async () => {
    const db = await database();
    try {
      const o = await onboard(db);
      await as(db, ids.admin, "admin@onza.test", {});
      await expect(call(db, "platform_venue_assign_org", { venueId: ids.patio, organizationId: o.organization_id })).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });
});
