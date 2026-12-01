import { describe, it, expect } from "vitest";
import { database, ids } from "./helpers";
import { OPERATOR_EMAIL, account, as, asOperator, call, owner } from "./platform-helpers";

/**
 * Migraciones 045–046. 045: dos flags de demo (contraseña para el equipo y segundo factor opcional) que nacen apagados y solo se
 * pueden encender con `demo_enabled`. 046: actividad de la demo (solo servidor u operador) y asignación de un local a una empresa.
 * Estas pruebas fijan que un proyecto real (flags apagados) sigue exigiendo Google y TOTP.
 */
const setConfig = (db: Awaited<ReturnType<typeof database>>, set: string) =>
  owner(db, `update private.configuration set ${set} where id`);
const asServer = async (db: Awaited<ReturnType<typeof database>>) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ role: "service_role" })]);
};

describe("045: flags de demo", () => {
  it("nacen apagados y la guarda impide encenderlos sin demo_enabled (y apagar demo con un flag encendido)", async () => {
    const db = await database();
    try {
      expect(await owner(db, "select staff_password_login s, platform_mfa_optional m from private.configuration")).toEqual([
        { s: false, m: false },
      ]);
      await setConfig(db, "demo_enabled=false");
      await expect(setConfig(db, "staff_password_login=true")).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
      await expect(setConfig(db, "platform_mfa_optional=true")).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
      await setConfig(db, "demo_enabled=true");
      await setConfig(db, "staff_password_login=true");
      await expect(setConfig(db, "demo_enabled=false")).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
    } finally {
      await db.close();
    }
  });

  it("la app puede preguntar si hay contraseña de equipo, y solo responde un booleano", async () => {
    const db = await database();
    try {
      const ask = async () => {
        await db.exec("reset role");
        await db.exec("set role anon");
        return (await db.query<{ e: boolean }>("select public.staff_password_login_enabled() as e")).rows[0].e;
      };
      expect(await ask()).toBe(false);
      await setConfig(db, "demo_enabled=true, staff_password_login=true");
      expect(await ask()).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("con los flags apagados, una sesión de contraseña no entra; con la contraseña de demo entra al panel, y lo sensible siempre pide segundo factor (052)", async () => {
    const db = await database();
    try {
      const id = await account(db, OPERATOR_EMAIL);
      await as(db, id, OPERATOR_EMAIL, { provider: "email" });
      await expect(call(db, "platform_access", false)).rejects.toThrow(/NOT_FOUND/);

      await setConfig(db, "demo_enabled=true, staff_password_login=true");
      await as(db, id, OPERATOR_EMAIL, { provider: "email" });
      expect(await call(db, "platform_access", false)).toMatchObject({ ok: true });
      // La contraseña abre la puerta, pero una acción sensible sigue pidiendo segundo factor mientras ese flag esté apagado.
      await expect(call(db, "platform_access", true)).rejects.toThrow(/REAUTH_REQUIRED/);

      // 052: el segundo factor ya no es opcional. El flag no se puede encender y la acción sensible sigue pidiendo TOTP.
      await expect(setConfig(db, "platform_mfa_optional=true")).rejects.toThrow(/MFA_OPTIONAL_RETIRED/);
      await as(db, id, OPERATOR_EMAIL, { provider: "email" });
      await expect(call(db, "platform_access", true)).rejects.toThrow(/REAUTH_REQUIRED/);

      // Al apagar los flags todo vuelve a como estaba: Google y TOTP.
      await setConfig(db, "platform_mfa_optional=false, staff_password_login=false");
      await as(db, id, OPERATOR_EMAIL, { provider: "email" });
      await expect(call(db, "platform_access", false)).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("R1 se mantiene: con contraseña encendida, una cuenta que no es el operador sigue sin entrar", async () => {
    const db = await database();
    try {
      await setConfig(db, "demo_enabled=true, staff_password_login=true");
      const stranger = await account(db, "cliente@ejemplo.com");
      await as(db, stranger, "cliente@ejemplo.com", { provider: "email" });
      await expect(call(db, "platform_access", false)).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });
});

describe("046: actividad de la demo y local → empresa", () => {
  it("demo_crowd_set solo lo ejecuta el servidor; una sesión de la aplicación no puede", async () => {
    const db = await database();
    try {
      await setConfig(db, "demo_enabled=true");
      await as(db, ids.customer, "cliente@ejemplo.com");
      await expect(db.query("select public.demo_crowd_set('[]'::jsonb)")).rejects.toThrow(/permission denied/i);
    } finally {
      await db.close();
    }
  });

  it("el servidor define quién está en qué local y renueva sus check-ins por 3 horas; sin demo_enabled no hace nada", async () => {
    const db = await database();
    try {
      await owner(db, "insert into auth.users(id,email,email_confirmed_at) values($1,'demo-uno@ejemplo.com',now()) on conflict do nothing", [ids.customer]);
      await setConfig(db, "demo_enabled=false");
      await asServer(db);
      await expect(db.query("select public.demo_refresh_activity()")).rejects.toThrow(/DEMO_NOT_ENABLED/);

      await setConfig(db, "demo_enabled=true");
      await asServer(db);
      const set = await db.query<{ r: { people: number } }>(
        "select public.demo_crowd_set($1::jsonb) as r",
        [JSON.stringify([{ userId: ids.customer, venueId: ids.venue, share: true }])],
      );
      expect(set.rows[0].r.people).toBe(1);
      const refreshed = await db.query<{ r: { people: number } }>("select public.demo_refresh_activity() as r");
      expect(refreshed.rows[0].r.people).toBe(1);
      const rows = await owner<{ share_with_friends: boolean; hours: number }>(
        db,
        "select share_with_friends, round(extract(epoch from (expires_at-now()))/3600)::int as hours from public.venue_checkins where user_id=$1 and ended_at is null",
        [ids.customer],
      );
      expect(rows).toEqual([{ share_with_friends: true, hours: 3 }]);
      // Renovar no duplica: el check-in anterior se cierra y queda uno solo vigente.
      await asServer(db);
      await db.query("select public.demo_refresh_activity()");
      expect(await owner(db, "select count(*)::int as n from public.venue_checkins where user_id=$1 and ended_at is null", [ids.customer])).toEqual([{ n: 1 }]);
    } finally {
      await db.close();
    }
  });

  it("un cliente cualquiera no puede renovar la actividad: NOT_FOUND", async () => {
    const db = await database();
    try {
      await setConfig(db, "demo_enabled=true");
      await as(db, ids.customer, "cliente@ejemplo.com");
      await expect(db.query("select public.demo_refresh_activity()")).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("el operador asigna un local a una empresa activa; otra cuenta recibe NOT_FOUND y una empresa cerrada se rechaza", async () => {
    const db = await database();
    try {
      const [org] = await owner<{ id: string }>(db, "insert into public.organizations(name,slug) values('Empresa de prueba','empresa-prueba') returning id");
      const [closed] = await owner<{ id: string }>(db, "insert into public.organizations(name,slug,status) values('Empresa cerrada','empresa-cerrada','closed') returning id");

      await as(db, ids.customer, "cliente@ejemplo.com");
      await expect(call(db, "platform_venue_assign_org", { venueId: ids.venue, organizationId: org.id })).rejects.toThrow(/NOT_FOUND/);

      await asOperator(db);
      await expect(call(db, "platform_venue_assign_org", { venueId: ids.venue, organizationId: closed.id })).rejects.toThrow(/ORGANIZATION_NOT_ACTIVE/);
      expect(await call(db, "platform_venue_assign_org", { venueId: ids.venue, organizationId: org.id })).toMatchObject({
        venue_id: ids.venue,
        organization_id: org.id,
        previous: null,
      });
      expect(await owner(db, "select organization_id from public.venues where id=$1", [ids.venue])).toEqual([{ organization_id: org.id }]);
    } finally {
      await db.close();
    }
  });

  it("platform_venue_update acepta latitud y longitud juntas, y rechaza una sola", async () => {
    const db = await database();
    try {
      await asOperator(db);
      await expect(call(db, "platform_venue_update", { id: ids.venue, values: { latitude: 9.93 } })).rejects.toThrow(/INVALID_INPUT/);
      expect(await call(db, "platform_venue_update", { id: ids.venue, values: { latitude: 9.93, longitude: -84.08 } })).toMatchObject({ updated: true });
      expect(await owner(db, "select latitude, longitude from public.venues where id=$1", [ids.venue])).toEqual([{ latitude: 9.93, longitude: -84.08 }]);
    } finally {
      await db.close();
    }
  });
});
