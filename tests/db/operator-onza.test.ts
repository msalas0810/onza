import { describe, it, expect } from "vitest";
import { database } from "./helpers";
import { OPERATOR_EMAIL, asOperator, as, account } from "./platform-helpers";

/** Migración 044: el operador único entra a /onza (economía, catálogo, moderación); una sesión de contraseña o un tercero, no. */
describe("operador en /onza (044)", () => {
  it("el operador con sesión de Google pasa por has_platform_access", async () => {
    const db = await database();
    try {
      await asOperator(db);
      expect((await db.query("select public.has_platform_access() as ok")).rows).toEqual([{ ok: true }]);
    } finally { await db.close(); }
  });
  it("el operador con sesión de contraseña y un tercero con Google no pasan", async () => {
    const db = await database();
    try {
      const op = await account(db, OPERATOR_EMAIL);
      await as(db, op, OPERATOR_EMAIL, { aal: "aal2", mfaMinutesAgo: 2, provider: "email" });
      expect((await db.query("select public.has_platform_access() as ok")).rows).toEqual([{ ok: false }]);
      const other = await account(db, "otro@gmail.com");
      await as(db, other, "otro@gmail.com");
      expect((await db.query("select public.has_platform_access() as ok")).rows).toEqual([{ ok: false }]);
    } finally { await db.close(); }
  });
});
