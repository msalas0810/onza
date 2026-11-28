import { describe, it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { database, ids } from "./helpers";
import { OPERATOR_EMAIL, asOperator, as, account, owner } from "./platform-helpers";

/**
 * Migraciones 036–037: el operador, las membresías de empresa y el personal de local solo entran con una «sesión de Google»,
 * es decir, una sesión que el backend registró (private.google_sessions) tras verificar el ID token de Google.
 * Una sesión de contraseña, de enlace por correo o de otro método NO está registrada: se deniega aunque la cuenta, el correo
 * verificado y el segundo factor sean correctos.
 */
const raw = async (db: Awaited<ReturnType<typeof database>>, claims: Record<string, unknown>) => {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify(claims)]);
  await db.exec("set role authenticated");
};
const rows = async (db: Awaited<ReturnType<typeof database>>, sql: string) => (await db.query(sql)).rows;

describe("acceso solo con Google (036–037)", () => {
  it("el operador con sesión de Google entra", async () => {
    const db = await database();
    try {
      await asOperator(db);
      expect(await owner(db, "select private.is_platform_operator() as ok")).toEqual([{ ok: true }]);
    } finally {
      await db.close();
    }
  });

  it("el operador con contraseña (sesión no registrada) es denegado: NOT_FOUND", async () => {
    const db = await database();
    try {
      const id = await account(db, OPERATOR_EMAIL);
      await as(db, id, OPERATOR_EMAIL, { aal: "aal2", mfaMinutesAgo: 2, provider: "email" });
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("el claim app_metadata.provider = google NO basta: sin sesión registrada se deniega", async () => {
    const db = await database();
    try {
      const uid = await account(db, OPERATOR_EMAIL);
      await raw(db, { sub: uid, email: OPERATOR_EMAIL, role: "authenticated", session_id: "sesion-sin-registro", aal: "aal2",
        app_metadata: { provider: "google" },
        amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }, { method: "totp", timestamp: Math.floor(Date.now() / 1000) - 30 }] });
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("una sesión registrada para OTRO usuario no sirve (el session_id va atado al usuario)", async () => {
    const db = await database();
    try {
      const op = await account(db, OPERATOR_EMAIL);
      const other = await account(db, "otro@gmail.com");
      await db.exec("reset role");
      await db.query("insert into private.google_sessions(session_id,user_id) values('sesion-de-otro',$1)", [other]);
      await raw(db, { sub: op, email: OPERATOR_EMAIL, role: "authenticated", session_id: "sesion-de-otro", aal: "aal2",
        amr: [{ method: "totp", timestamp: Math.floor(Date.now() / 1000) - 30 }] });
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("solo el servidor registra sesiones: ninguna sesión de la aplicación puede ejecutar el registro", async () => {
    const db = await database();
    try {
      const uid = await account(db, "intruso@gmail.com");
      await as(db, uid, "intruso@gmail.com", { provider: "email" });
      await expect(db.query(`select public.register_google_session('autoregistro-1234',$1,'x')`, [uid])).rejects.toThrow(/permission denied/);
      await expect(db.query("insert into private.google_sessions(session_id,user_id) values('autoregistro-1234',$1)", [uid])).rejects.toThrow(/permission denied/);
      await expect(db.query("select * from private.google_sessions")).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });

  it("register_google_session (servidor) valida entradas y es idempotente", async () => {
    const db = await database();
    try {
      const uid = await account(db, "nuevo@gmail.com");
      await owner(db, "select public.register_google_session('sesion-valida-1',$1,'sub-123')", [uid]);
      await owner(db, "select public.register_google_session('sesion-valida-1',$1,'sub-123')", [uid]);
      expect(await owner(db, "select count(*)::int as n from private.google_sessions where session_id='sesion-valida-1'")).toEqual([{ n: 1 }]);
      await expect(owner(db, "select public.register_google_session('corta',$1,'x')", [uid])).rejects.toThrow(/INVALID_INPUT/);
    } finally {
      await db.close();
    }
  });

  it("una membresía de empresa con contraseña no ve su empresa; con Google sí", async () => {
    const db = await database();
    try {
      const orgId = randomUUID();
      const uid = await account(db, "dueno@negocio.test");
      await owner(db, `insert into public.organizations(id,name,slug) values('${orgId}','Negocio X','negocio-x')`);
      await owner(db, `insert into public.org_memberships(organization_id,user_id,role) values('${orgId}','${uid}','owner')`);
      await as(db, uid, "dueno@negocio.test", { provider: "email" });
      expect(await rows(db, `select count(*)::int as n from public.organizations where id='${orgId}'`)).toEqual([{ n: 0 }]);
      await as(db, uid, "dueno@negocio.test", { provider: "google" });
      expect(await rows(db, `select count(*)::int as n from public.organizations where id='${orgId}'`)).toEqual([{ n: 1 }]);
    } finally {
      await db.close();
    }
  });

  it("aislamiento: con Google, una empresa NO ve la de otra", async () => {
    const db = await database();
    try {
      const orgA = randomUUID();
      const orgB = randomUUID();
      const a = await account(db, "dueno-a@negocio.test");
      const b = await account(db, "dueno-b@negocio.test");
      await owner(db, `insert into public.organizations(id,name,slug) values('${orgA}','Negocio A','negocio-a'),('${orgB}','Negocio B','negocio-b')`);
      await owner(db, `insert into public.org_memberships(organization_id,user_id,role) values('${orgA}','${a}','owner'),('${orgB}','${b}','owner')`);
      await as(db, a, "dueno-a@negocio.test");
      expect(await rows(db, "select slug from public.organizations order by slug")).toEqual([{ slug: "negocio-a" }]);
      await as(db, b, "dueno-b@negocio.test");
      expect(await rows(db, "select slug from public.organizations order by slug")).toEqual([{ slug: "negocio-b" }]);
    } finally {
      await db.close();
    }
  });

  it("personal de local heredado: con contraseña no opera; con sesión de Google sí", async () => {
    const db = await database();
    try {
      await db.exec("reset role");
      await raw(db, { sub: ids.staff, role: "authenticated", is_anonymous: false, session_id: "staff-sin-registro", amr: [{ method: "password", timestamp: 1 }] });
      expect(await rows(db, `select private.is_staff('${ids.venue}') as ok`)).toEqual([{ ok: false }]);
      await db.exec("reset role");
      await db.query("insert into private.google_sessions(session_id,user_id) values('staff-registrado',$1)", [ids.staff]);
      await raw(db, { sub: ids.staff, role: "authenticated", is_anonymous: false, session_id: "staff-registrado", amr: [{ method: "otp", timestamp: 1 }] });
      expect(await rows(db, `select private.is_staff('${ids.venue}') as ok`)).toEqual([{ ok: true }]);
    } finally {
      await db.close();
    }
  });

  it("business_login_allowed: solo miembros de empresa o de local, o con invitación pendiente", async () => {
    const db = await database();
    try {
      const orgId = randomUUID();
      const member = await account(db, "miembro@negocio.test");
      await account(db, "intruso@gmail.com");
      await owner(db, `insert into public.organizations(id,name,slug) values('${orgId}','Negocio Y','negocio-y')`);
      await owner(db, `insert into public.org_memberships(organization_id,user_id,role) values('${orgId}','${member}','owner')`);
      await owner(db, `insert into public.org_invitations(organization_id,email,role,token_hash) values('${orgId}','invitada@negocio.test','admin','${"a".repeat(64)}')`);
      await owner(db, `insert into public.org_invitations(organization_id,email,role,token_hash,expires_at) values('${orgId}','vencida@negocio.test','admin','${"b".repeat(64)}',now()-interval '1 day')`);
      await owner(db, `insert into public.org_invitations(organization_id,email,role,token_hash,revoked_at) values('${orgId}','revocada@negocio.test','admin','${"c".repeat(64)}',now())`);
      const allowed = async (email: string) =>
        ((await owner(db, "select public.business_login_allowed($1) as ok", [email])) as { ok: boolean }[])[0].ok;
      expect(await allowed("miembro@negocio.test")).toBe(true);
      expect(await allowed("MIEMBRO@negocio.test")).toBe(true);
      expect(await allowed("invitada@negocio.test")).toBe(true);
      expect(await allowed("intruso@gmail.com")).toBe(false);
      expect(await allowed("vencida@negocio.test")).toBe(false);
      expect(await allowed("revocada@negocio.test")).toBe(false);
      expect(await allowed("nadie@gmail.com")).toBe(false);
      await as(db, member, "miembro@negocio.test");
      await expect(db.query("select public.business_login_allowed('miembro@negocio.test')")).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });

  it("auth_user_id_by_email es solo de servidor", async () => {
    const db = await database();
    try {
      const uid = await account(db, "buscar@gmail.com");
      expect(await owner(db, "select public.auth_user_id_by_email('BUSCAR@gmail.com') as id")).toEqual([{ id: uid }]);
      await as(db, uid, "buscar@gmail.com");
      await expect(db.query("select public.auth_user_id_by_email('buscar@gmail.com')")).rejects.toThrow(/permission denied/);
    } finally {
      await db.close();
    }
  });

  it("los RPC de datos de la empresa (resumen, clientes, personal, panel) también exigen sesión de Google", async () => {
    const db = await database();
    try {
      const orgId = randomUUID();
      const uid = await account(db, "dueno-rpc@negocio.test");
      await owner(db, `insert into public.organizations(id,name,slug) values('${orgId}','Negocio RPC','negocio-rpc')`);
      await owner(db, `insert into public.org_memberships(organization_id,user_id,role) values('${orgId}','${uid}','owner')`);
      const input = JSON.stringify({ organizationId: orgId, venueId: "", days: 7 });
      // Con contraseña (sesión no registrada): el panel no lista la empresa y los RPC de datos responden NOT_FOUND.
      await as(db, uid, "dueno-rpc@negocio.test", { provider: "email" });
      expect((await db.query("select public.org_my() as m")).rows).toEqual([{ m: [] }]);
      await expect(db.query("select public.org_summary($1::jsonb)", [input])).rejects.toThrow(/NOT_FOUND/);
      await expect(db.query("select public.org_customers($1::jsonb)", [input])).rejects.toThrow(/NOT_FOUND/);
      await expect(db.query("select public.org_staff_list($1)", [orgId])).rejects.toThrow(/NOT_FOUND/);
      // Con Google: todo funciona para su propia empresa.
      await as(db, uid, "dueno-rpc@negocio.test", { provider: "google" });
      const mine = (await db.query("select public.org_my() as m")).rows[0] as { m: { organization_id: string }[] };
      expect(mine.m.map((o) => o.organization_id)).toEqual([orgId]);
      await expect(db.query("select public.org_summary($1::jsonb)", [input])).resolves.toBeTruthy();
      await expect(db.query("select public.org_staff_list($1)", [orgId])).resolves.toBeTruthy();
    } finally {
      await db.close();
    }
  });
});
