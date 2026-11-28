import { describe, it, expect } from "vitest";
import { database } from "./helpers";
import { OPERATOR_EMAIL, asOperator, as, account, owner } from "./platform-helpers";
import { randomUUID } from "node:crypto";

/**
 * Migración 036: el operador y las membresías de empresa solo entran con Google (app_metadata.provider = 'google').
 * Una sesión con contraseña o con correo es denegada aunque el correo esté verificado y el segundo factor sea válido.
 */
describe("acceso solo con Google (036)", () => {
  it("el operador entra con Google", async () => {
    const db = await database();
    try {
      await asOperator(db);
      expect(await owner(db, "select private.is_platform_operator() as ok")).toEqual([{ ok: true }]);
    } finally {
      await db.close();
    }
  });

  it("el operador con contraseña (provider email) es denegado: NOT_FOUND en el panel", async () => {
    const db = await database();
    try {
      const id = await account(db, OPERATOR_EMAIL);
      await as(db, id, OPERATOR_EMAIL, { aal: "aal2", mfaMinutesAgo: 2, provider: "email" });
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("el operador con un proveedor distinto de Google es denegado", async () => {
    const db = await database();
    try {
      const id = await account(db, OPERATOR_EMAIL);
      await as(db, id, OPERATOR_EMAIL, { aal: "aal2", mfaMinutesAgo: 2, provider: "apple" });
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);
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
      // Se mide lo que ve la sesión por RLS (organizations_read), no la función interna (sin permiso de ejecución).
      const visible = (await db.query(`select count(*)::int as n from public.organizations where id='${orgId}'`)).rows;
      expect(visible).toEqual([{ n: 0 }]);
      await as(db, uid, "dueno@negocio.test", { provider: "google" });
      expect((await db.query(`select count(*)::int as n from public.organizations where id='${orgId}'`)).rows).toEqual([{ n: 1 }]);
    } finally {
      await db.close();
    }
  });

  it("el proveedor no se puede falsear desde user_metadata", async () => {
    const db = await database();
    try {
      const uid = await account(db, "truco@negocio.test");
      await db.exec("reset role");
      // Un token con provider=email y user_metadata que dice google: solo cuenta app_metadata.
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [
        JSON.stringify({ sub: uid, email: "truco@negocio.test", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: { provider: "google" } }),
      ]);
      expect((await db.query("select private.auth_is_google() as g")).rows).toEqual([{ g: false }]);
    } finally {
      await db.close();
    }
  });
});
