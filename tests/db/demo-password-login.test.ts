import { describe, it, expect } from "vitest";
import { database, ids } from "./helpers";
import { OPERATOR_EMAIL, account, as } from "./platform-helpers";

/**
 * Migración 045: con `staff_password_login` encendido (solo si `demo_enabled`), una sesión de contraseña abre las mismas
 * puertas laborales que una sesión de Google. `platform_mfa_optional` evita el segundo factor del operador en la demo.
 * Con los flags apagados (por defecto) todo sigue igual que en 037.
 */
type Db = Awaited<ReturnType<typeof database>>;
const passwordSession = async (db: Db, sub: string, email?: string) => {
  await db.exec("reset role");
  const claims: Record<string, unknown> = {
    sub,
    role: "authenticated",
    is_anonymous: false,
    session_id: `pw-${sub.slice(0, 8)}`,
    aal: "aal1",
    app_metadata: { provider: "email" },
    amr: [{ method: "password", timestamp: Math.floor(Date.now() / 1000) }],
  };
  if (email) claims.email = email;
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify(claims)]);
  await db.exec("set role authenticated");
};
const flags = async (db: Db, password: boolean, mfaOptional = false) => {
  await db.exec("reset role");
  await db.query("update private.configuration set staff_password_login=$1, platform_mfa_optional=$2 where id", [password, mfaOptional]);
};
const isStaff = async (db: Db) =>
  (await db.query<{ ok: boolean }>(`select private.is_staff('${ids.venue}') as ok`)).rows[0].ok;

describe("acceso con contraseña para la demo (045)", () => {
  it("flags apagados por defecto: el personal con contraseña no opera", async () => {
    const db = await database();
    try {
      await passwordSession(db, ids.staff);
      expect(await isStaff(db)).toBe(false);
      expect((await db.query<{ on: boolean }>("select public.staff_password_login_enabled() as on")).rows[0].on).toBe(false);
    } finally {
      await db.close();
    }
  });

  it("flag encendido: el personal con contraseña opera su local, y un cliente sigue sin acceso laboral (R1)", async () => {
    const db = await database();
    try {
      await flags(db, true);
      await passwordSession(db, ids.staff);
      expect(await isStaff(db)).toBe(true);
      await passwordSession(db, ids.customer);
      expect(await isStaff(db)).toBe(false);
      expect((await db.query<{ on: boolean }>("select public.staff_password_login_enabled() as on")).rows[0].on).toBe(true);
    } finally {
      await db.close();
    }
  });

  it("operador con contraseña: entra con el flag; las acciones sensibles exigen TOTP salvo con platform_mfa_optional", async () => {
    const db = await database();
    try {
      const op = await account(db, OPERATOR_EMAIL);
      await passwordSession(db, op, OPERATOR_EMAIL);
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);

      await flags(db, true);
      await passwordSession(db, op, OPERATOR_EMAIL);
      await expect(db.query("select public.platform_access(false)")).resolves.toBeTruthy();
      await expect(db.query("select public.platform_access(true)")).rejects.toThrow(/REAUTH_REQUIRED/);

      await flags(db, true, true);
      await passwordSession(db, op, OPERATOR_EMAIL);
      await expect(db.query("select public.platform_access(true)")).resolves.toBeTruthy();
    } finally {
      await db.close();
    }
  });

  it("otra cuenta con contraseña no se vuelve operador aunque el flag esté encendido", async () => {
    const db = await database();
    try {
      await flags(db, true, true);
      const other = await account(db, "alguien@correo.test");
      await passwordSession(db, other, "alguien@correo.test");
      await expect(db.query("select public.platform_access(false)")).rejects.toThrow(/NOT_FOUND/);
    } finally {
      await db.close();
    }
  });

  it("sin demo_enabled no se pueden encender los flags, ni apagar la demo con un flag encendido", async () => {
    const db = await database();
    try {
      await db.exec("reset role");
      await db.exec("update private.configuration set demo_enabled=false where id");
      await expect(db.exec("update private.configuration set staff_password_login=true where id")).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
      await expect(db.exec("update private.configuration set platform_mfa_optional=true where id")).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
      await db.exec("update private.configuration set demo_enabled=true, staff_password_login=true where id");
      await expect(db.exec("update private.configuration set demo_enabled=false where id")).rejects.toThrow(/DEMO_FLAGS_REQUIRE_DEMO/);
    } finally {
      await db.close();
    }
  });

  it("la sesión de Google registrada sigue funcionando con el flag apagado", async () => {
    const db = await database();
    try {
      const op = await account(db, OPERATOR_EMAIL);
      await as(db, op, OPERATOR_EMAIL, { aal: "aal2", mfaMinutesAgo: 2 });
      await expect(db.query("select public.platform_access(true)")).resolves.toBeTruthy();
    } finally {
      await db.close();
    }
  });
});
