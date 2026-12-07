import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { actor, database, ids } from "./helpers";
import { account, owner } from "./platform-helpers";

type Db = Awaited<ReturnType<typeof database>>;
let db: Db;
beforeEach(async () => {
  db = await database();
});
afterEach(async () => db.close());

const profile = (extra: Record<string, unknown> = {}) => ({
  firstName: "Ana",
  lastName: "Rojas Mora",
  username: "ana.rojas",
  birthDate: "2000-03-05",
  termsVersion: "borrador-1",
  privacyVersion: "borrador-1",
  accepted: "true",
  ...extra,
});
const onboard = (input: object) => db.query("select public.complete_onboarding($1::jsonb) as r", [JSON.stringify(input)]);
const available = async (name: string) =>
  (await db.query<{ r: string }>("select public.username_available($1) as r", [name])).rows[0].r;
const emailFor = async (name: string) =>
  (await owner<{ r: string | null }>(db, "select public.login_email_for_username($1) as r", [name]))[0].r;
const guard = async (identifier: string, kind: string, ip = "i".repeat(32)) =>
  (await owner<{ r: string }>(db, "select public.password_login_guard($1,$2,$3) as r", [identifier, ip, kind]))[0].r;

describe("060 · alta con nombre y apellido, teléfono opcional", () => {
  it("guarda nombre, apellido y nombre completo; sin teléfono", async () => {
    await actor(db, ids.customer, "a", false);
    await onboard(profile());
    await db.exec("reset role");
    const row = (await db.query<Record<string, unknown>>("select * from public.profiles")).rows[0];
    expect(row).toMatchObject({ first_name: "Ana", last_name: "Rojas Mora", full_name: "Ana Rojas Mora", username: "ana.rojas", phone_e164: null });
  });

  it("sigue aceptando el formato anterior (fullName + teléfono)", async () => {
    await actor(db, ids.customer, "a", false);
    await onboard({ ...profile({ firstName: undefined, lastName: undefined }), fullName: "Luis Mora", phoneCountry: "+506", phone: "8888 1234" });
    await db.exec("reset role");
    expect((await db.query<Record<string, unknown>>("select full_name,phone_e164 from public.profiles")).rows[0]).toMatchObject({
      full_name: "Luis Mora",
      phone_e164: "+50688881234",
    });
  });

  it("rechaza nombre sin apellido, teléfono inválido, menores y términos sin aceptar", async () => {
    await actor(db, ids.customer, "a", false);
    await expect(onboard(profile({ lastName: "" }))).rejects.toThrow("INVALID_NAME");
    await expect(onboard(profile({ phoneCountry: "+506", phone: "12" }))).rejects.toThrow("INVALID_PHONE");
    const minor = new Date();
    minor.setFullYear(minor.getFullYear() - 17);
    await expect(onboard(profile({ birthDate: minor.toISOString().slice(0, 10) }))).rejects.toThrow("UNDERAGE");
    await expect(onboard(profile({ accepted: "false" }))).rejects.toThrow("TERMS_REQUIRED");
  });

  it("un @usuario repetido da USERNAME_TAKEN, sin importar mayúsculas", async () => {
    await actor(db, ids.customer, "a", false);
    await onboard(profile());
    await actor(db, ids.other, "b", false);
    await expect(onboard(profile({ username: "ANA.ROJAS" }))).rejects.toThrow("USERNAME_TAKEN");
  });
});

describe("060 · disponibilidad de @usuario", () => {
  it("responde disponible, tomado o inválido; el propio cuenta como disponible", async () => {
    await actor(db, ids.customer, "a", false);
    await onboard(profile());
    expect(await available("ana.rojas")).toBe("AVAILABLE");
    await actor(db, ids.other, "b", false);
    expect(await available("Ana.Rojas")).toBe("TAKEN");
    expect(await available("libre_1")).toBe("AVAILABLE");
    expect(await available("no válido")).toBe("INVALID");
  });

  it("no la pueden usar invitados y tiene límite", async () => {
    await actor(db, ids.other, "g", true);
    await expect(available("libre_1")).rejects.toThrow("SESSION_REQUIRED");
    await actor(db, ids.other, "b", false);
    for (let i = 0; i < 60; i++) await available(`libre_${i}`);
    expect(await available("libre_x")).toBe("RATE_LIMITED");
  });
});

describe("060 · ingreso con @usuario (solo servidor)", () => {
  it("resuelve el correo de una cuenta personal y nada para equipo, operador o inexistentes", async () => {
    const ana = await account(db, "ana@correo.test");
    await actor(db, ana, "a", false);
    await onboard(profile());
    expect(await emailFor("ANA.ROJAS")).toBe("ana@correo.test");
    expect(await emailFor("nadie")).toBeNull();
    // Una cuenta con perfil que después pasó a ser del equipo deja de resolverse.
    await owner(db, `insert into public.memberships(user_id,venue_id,role) values('${ana}','${ids.venue}','bartender')`);
    expect(await emailFor("ana.rojas")).toBeNull();
  });

  it("ni invitados ni clientes pueden llamar las funciones de servicio", async () => {
    await actor(db, ids.customer, "a", false);
    await expect(db.query("select public.login_email_for_username('x')")).rejects.toThrow(/permission denied/);
    await expect(db.query("select public.password_login_guard($1,$2,'check')", ["x".repeat(32), "y".repeat(32)])).rejects.toThrow(/permission denied/);
  });

  it("frena con 8 fallos del mismo identificador o 30 de la misma IP en 15 minutos", async () => {
    const id = "h".repeat(32);
    expect(await guard(id, "check")).toBe("OK");
    for (let i = 0; i < 8; i++) await guard(id, "fail");
    expect(await guard(id, "check")).toBe("TOO_MANY_ATTEMPTS");
    expect(await guard("k".repeat(32), "check", "j".repeat(32))).toBe("OK");
    for (let i = 0; i < 30; i++) await guard(`${i}`.padStart(32, "z"), "fail", "j".repeat(32));
    expect(await guard("otro".padEnd(32, "o"), "check", "j".repeat(32))).toBe("TOO_MANY_ATTEMPTS");
    await owner(db, "update private.login_attempts set created_at=created_at-interval '16 minutes'");
    expect(await guard(id, "check")).toBe("OK");
    expect(await guard("corto", "check")).toBe("INVALID_INPUT");
  });
});
