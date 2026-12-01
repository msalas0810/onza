import { describe, it, expect } from "vitest";
import { actor, database, ids } from "./helpers";
import { OPERATOR_EMAIL, account, as, call, owner } from "./platform-helpers";

/**
 * Migración 052 (auditoría de seguridad del 2026-11-30).
 * 1) El segundo factor del Mega Admin ya no es opcional, y con un factor verificado la contraseña sola no basta.
 * 2) El catálogo de un local no publicado (borrador, archivado, suspendido) no es público.
 */
type Db = Awaited<ReturnType<typeof database>>;
const PICNIC = "20000000-0000-4000-8000-000000000004";
const OPERATOR_ID = "10000000-0000-4000-8000-0000000000f1";
const setConfig = (db: Db, set: string) => owner(db, `update private.configuration set ${set} where id`);

/** Como en Supabase: auth.mfa_factors existe. Las bases de prueba no la traen. */
async function withFactors(db: Db) {
  await owner(db, "create table if not exists auth.mfa_factors(id uuid primary key default gen_random_uuid(), user_id uuid not null, factor_type text not null, status text not null)");
}
async function demoPasswordOperator(db: Db) {
  await setConfig(db, "demo_enabled=true, staff_password_login=true");
  return account(db, OPERATOR_EMAIL, true, OPERATOR_ID);
}
const password = { provider: "email" } as const;
const passwordMfa = { provider: "email", aal: "aal2", mfaMinutesAgo: 2 } as const;

describe("052 · segundo factor del Mega Admin", () => {
  it("platform_mfa_optional queda apagado y retirado: no se puede volver a encender", async () => {
    const db = await database();
    try {
      expect(await owner(db, "select platform_mfa_optional m from private.configuration")).toEqual([{ m: false }]);
      await setConfig(db, "demo_enabled=true");
      await expect(setConfig(db, "platform_mfa_optional=true")).rejects.toThrow(/MFA_OPTIONAL_RETIRED/);
    } finally {
      await db.close();
    }
  });

  it("sin factor verificado: la contraseña de demo abre la lectura del panel, pero lo sensible exige TOTP reciente", async () => {
    const db = await database();
    try {
      await withFactors(db);
      const id = await demoPasswordOperator(db);
      await owner(db, "insert into auth.mfa_factors(user_id,factor_type,status) values($1,'totp','unverified')", [id]);
      await as(db, id, OPERATOR_EMAIL, password);
      expect(await call(db, "platform_access", false)).toMatchObject({ ok: true });
      await expect(call(db, "platform_access", true)).rejects.toThrow(/REAUTH_REQUIRED/);
      await as(db, id, OPERATOR_EMAIL, passwordMfa);
      expect(await call(db, "platform_access", true)).toMatchObject({ ok: true, mfa_recent: true });
    } finally {
      await db.close();
    }
  });

  it("con un factor verificado, una sesión de contraseña sin aal2 deja de ser operador", async () => {
    const db = await database();
    try {
      await withFactors(db);
      const id = await demoPasswordOperator(db);
      await owner(db, "insert into auth.mfa_factors(user_id,factor_type,status) values($1,'totp','verified')", [id]);
      await as(db, id, OPERATOR_EMAIL, password);
      await expect(call(db, "platform_access", false)).rejects.toThrow(/NOT_FOUND/);
      await as(db, id, OPERATOR_EMAIL, passwordMfa);
      expect(await call(db, "platform_access", true)).toMatchObject({ ok: true });
    } finally {
      await db.close();
    }
  });

  it("la sesión de Google no cambia: entra al panel con aal1 y lo sensible sigue pidiendo TOTP", async () => {
    const db = await database();
    try {
      await withFactors(db);
      const id = await account(db, OPERATOR_EMAIL, true, OPERATOR_ID);
      await owner(db, "insert into auth.mfa_factors(user_id,factor_type,status) values($1,'totp','verified')", [id]);
      await as(db, id, OPERATOR_EMAIL);
      expect(await call(db, "platform_access", false)).toMatchObject({ ok: true });
      await expect(call(db, "platform_access", true)).rejects.toThrow(/REAUTH_REQUIRED/);
    } finally {
      await db.close();
    }
  });

  it("otra cuenta con contraseña y aal2 sigue sin ser operador", async () => {
    const db = await database();
    try {
      await setConfig(db, "demo_enabled=true, staff_password_login=true");
      const stranger = await account(db, "otra@ejemplo.com");
      await as(db, stranger, "otra@ejemplo.com", passwordMfa);
      await expect(call(db, "platform_access", false)).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });
});

describe("052 · catálogo de locales no publicados", () => {
  const counts = async (db: Db, venue: string) =>
    (
      await db.query<{ p: number; c: number; m: number; d: number }>(
        `select (select count(*) from public.products where venue_id=$1)::int p,
                (select count(*) from public.categories where venue_id=$1)::int c,
                (select count(*) from public.venue_maps where venue_id=$1)::int m,
                (select count(*) from public.delivery_spots where venue_id=$1)::int d`,
        [venue],
      )
    ).rows[0];
  const asAnon = async (db: Db) => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims','',false)");
    await db.exec("set role anon");
  };

  it("publicado: el público ve productos, categorías y puntos; en borrador no ve nada, su personal sí", async () => {
    const db = await database();
    try {
      await owner(db, "update public.venue_maps set status='published' where venue_id=$1", [PICNIC]);
      await asAnon(db);
      const visible = await counts(db, PICNIC);
      expect(visible.p).toBeGreaterThan(0);
      expect(visible.c).toBeGreaterThan(0);
      expect(visible.d).toBeGreaterThan(0);

      for (const status of ["draft", "archived"]) {
        await owner(db, `update public.venues set publication_status='${status}', suspended_at=null where id=$1`, [PICNIC]);
        await asAnon(db);
        expect(await counts(db, PICNIC)).toEqual({ p: 0, c: 0, m: 0, d: 0 });
        await actor(db, ids.customer, "cli-052", true);
        expect(await counts(db, PICNIC)).toEqual({ p: 0, c: 0, m: 0, d: 0 });
      }
      await owner(db, "update public.venues set publication_status='published', suspended_at=now() where id=$1", [PICNIC]);
      await asAnon(db);
      expect(await counts(db, PICNIC)).toEqual({ p: 0, c: 0, m: 0, d: 0 });

      // Su personal (empleado del local) sigue viendo el catálogo para prepararlo.
      await owner(db, "insert into public.memberships(user_id,venue_id,role) values($1,$2,'bartender') on conflict do nothing", [ids.staff, PICNIC]);
      await actor(db, ids.staff, "bar-052", false);
      const staff = await counts(db, PICNIC);
      expect(staff.p).toBe(visible.p);
      expect(staff.c).toBe(visible.c);
    } finally {
      await db.close();
    }
  });

  it("un local publicado de otro negocio no se ve afectado", async () => {
    const db = await database();
    try {
      await asAnon(db);
      const before = await counts(db, ids.venue);
      await owner(db, "update public.venues set publication_status='draft' where id=$1", [PICNIC]);
      await asAnon(db);
      expect(await counts(db, ids.venue)).toEqual(before);
    } finally {
      await db.close();
    }
  });
});
