import { describe, expect, it, vi } from "vitest";
import { parseIdentifier, passwordLogin, type PasswordLoginDeps } from "@/lib/auth/password-login";

function deps(over: Partial<PasswordLoginDeps> = {}) {
  const d = {
    guard: vi.fn(async () => "OK"),
    emailForUsername: vi.fn(async (u: string) => (u === "ana.rojas" ? "ana@correo.test" : null)),
    signIn: vi.fn(async (email: string, password: string) =>
      email === "ana@correo.test" && password === "correcta-123" ? { userId: "u1" } : ({ error: "invalid" } as const),
    ),
    ...over,
  };
  return d as typeof d & PasswordLoginDeps;
}

describe("identificador de ingreso", () => {
  it("distingue correo y @usuario y normaliza", () => {
    expect(parseIdentifier("  Ana@Correo.test ")).toEqual({ kind: "email", value: "ana@correo.test" });
    expect(parseIdentifier("@Ana.Rojas")).toEqual({ kind: "username", value: "ana.rojas" });
    expect(parseIdentifier("ana.rojas")).toEqual({ kind: "username", value: "ana.rojas" });
    for (const bad of ["", "ab", "con espacio", "a@b", 42, null, "x".repeat(21)]) expect(parseIdentifier(bad)).toBeNull();
  });
});

describe("ingreso con contraseña", () => {
  it("entra con @usuario resolviendo el correo en el servidor", async () => {
    const d = deps();
    expect(await passwordLogin({ identifier: "@ana.rojas", password: "correcta-123" }, d)).toEqual({ ok: true, userId: "u1" });
    expect(d.signIn).toHaveBeenCalledWith("ana@correo.test", "correcta-123");
  });

  it("entra con correo como siempre (cuentas existentes)", async () => {
    expect(await passwordLogin({ identifier: "ANA@correo.test", password: "correcta-123" }, deps())).toMatchObject({ ok: true });
  });

  it("usuario inexistente y contraseña errónea dan el mismo error y cuentan como fallo", async () => {
    const d = deps();
    const unknown = await passwordLogin({ identifier: "nadie", password: "correcta-123" }, d);
    const wrong = await passwordLogin({ identifier: "ana.rojas", password: "otra-clave-1" }, d);
    expect(unknown).toEqual({ ok: false, status: 401, code: "INVALID_CREDENTIALS" });
    expect(wrong).toEqual(unknown);
    expect(d.guard).toHaveBeenCalledWith("username:nadie", "fail");
    expect(d.guard).toHaveBeenCalledWith("username:ana.rojas", "fail");
    // Un @usuario inexistente nunca llega a Auth.
    expect(d.signIn).toHaveBeenCalledTimes(1);
  });

  it("frena antes de preguntar a Auth cuando hay demasiados intentos", async () => {
    const d = deps({ guard: vi.fn(async () => "TOO_MANY_ATTEMPTS") });
    expect(await passwordLogin({ identifier: "ana.rojas", password: "correcta-123" }, d)).toMatchObject({ status: 429, code: "TOO_MANY_ATTEMPTS" });
    expect(d.signIn).not.toHaveBeenCalled();
  });

  it("cuenta sin confirmar: con correo lo devuelve, con @usuario no revela el correo", async () => {
    const d = deps({ signIn: vi.fn(async () => ({ error: "unconfirmed" }) as const) });
    expect(await passwordLogin({ identifier: "ana@correo.test", password: "correcta-123" }, d)).toEqual({
      ok: false,
      status: 403,
      code: "EMAIL_NOT_CONFIRMED",
      email: "ana@correo.test",
    });
    expect(await passwordLogin({ identifier: "ana.rojas", password: "correcta-123" }, d)).toEqual({ ok: false, status: 403, code: "EMAIL_NOT_CONFIRMED" });
  });

  it("rechaza entradas inválidas sin tocar la base y separa la caída del servicio", async () => {
    const d = deps();
    expect(await passwordLogin({ identifier: "ana.rojas", password: "corta" }, d)).toMatchObject({ status: 422 });
    expect(await passwordLogin({ identifier: undefined, password: "correcta-123" }, d)).toMatchObject({ status: 422 });
    expect(d.guard).not.toHaveBeenCalled();
    const down = deps({ signIn: vi.fn(async () => ({ error: "unavailable" }) as const) });
    expect(await passwordLogin({ identifier: "ana.rojas", password: "correcta-123" }, down)).toMatchObject({ status: 503, code: "CONNECTION_ERROR" });
  });
});
