import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { codeMatches, issuePass, passIsValid, testerCode, TESTER_COOKIE } from "@/features/demo/server/tester-pass";

const signIn = vi.fn(async () => ({ error: null }));
vi.mock("@/lib/supabase/server", () => ({
  serverDb: async () => ({ auth: { signInWithPassword: signIn }, from: () => ({ select: async () => ({ data: [] }) }) }),
}));

const CODE = "codigo-de-tester-0123456789";
const ORIGIN = "https://onza-sandbox.test";
const post = (body: unknown, cookie?: string) =>
  new Request(`${ORIGIN}/api/demo-session`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

beforeEach(() => {
  signIn.mockClear();
  vi.stubEnv("ONZA_ENV", "sandbox");
  vi.stubEnv("DEMO_MODE", "true");
  vi.stubEnv("DEMO_LOGIN_ENABLED", "true");
  vi.stubEnv("APP_ORIGIN", ORIGIN);
  for (const role of ["CUSTOMER", "BARTENDER", "ADMIN", "MEGA"]) {
    vi.stubEnv(`DEMO_${role}_EMAIL`, `${role.toLowerCase()}@demo.test`);
    vi.stubEnv(`DEMO_${role}_PASSWORD`, "x".repeat(20));
  }
  vi.stubEnv("SANDBOX_ACCESS_CODE", CODE);
});
afterEach(() => vi.unstubAllEnvs());

describe("código y cookie de tester", () => {
  it("el código exige 16 caracteres como mínimo; sin él no hay puerta", () => {
    expect(testerCode({ SANDBOX_ACCESS_CODE: "corto" })).toBeNull();
    expect(testerCode({})).toBeNull();
    expect(testerCode({ SANDBOX_ACCESS_CODE: `  ${CODE} ` })).toBe(CODE);
  });

  it("compara en tiempo constante y rechaza vacíos, tipos raros y textos largos", async () => {
    expect(await codeMatches(CODE, CODE)).toBe(true);
    for (const bad of ["", " ", CODE + "x", CODE.slice(1), undefined, null, 123, "a".repeat(500)]) expect(await codeMatches(bad, CODE), String(bad)).toBe(false);
  });

  it("la cookie vale solo firmada con ese código, sin alterar y sin vencer", async () => {
    const now = Date.now();
    const pass = await issuePass(CODE, now);
    expect(await passIsValid(pass, CODE, now)).toBe(true);
    expect(await passIsValid(pass, "otro-codigo-de-tester-9876", now)).toBe(false);
    const [exp, sig] = pass.split(".");
    expect(await passIsValid(`${Number(exp) + 1}.${sig}`, CODE, now)).toBe(false);
    expect(await passIsValid(`${exp}.${sig}x`, CODE, now)).toBe(false);
    expect(await passIsValid(`${exp}.${sig}.extra`, CODE, now)).toBe(false);
    expect(await passIsValid(pass, CODE, now + 13 * 3600 * 1000)).toBe(false);
    for (const junk of [undefined, "", "abc", ".", "1.", "x.y"]) expect(await passIsValid(junk, CODE, now), String(junk)).toBe(false);
  });
});

describe("POST /api/demo-session: puerta de testers", () => {
  it("sin código configurado el sandbox no abre ni una cuenta", async () => {
    vi.stubEnv("SANDBOX_ACCESS_CODE", "");
    const { POST } = await import("@/app/api/demo-session/route");
    const res = await POST(post({ role: "mega" }));
    expect(res.status).toBe(503);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("sin código ni cookie: 401 y no se inicia ninguna sesión (ningún rol, tampoco Mega Admin)", async () => {
    const { POST } = await import("@/app/api/demo-session/route");
    for (const role of ["customer", "bartender", "admin", "mega"]) {
      const res = await POST(post({ role }));
      expect(res.status, role).toBe(401);
      expect((await res.json()).error).toBe("TESTER_CODE_REQUIRED");
    }
    const wrong = await POST(post({ role: "mega", code: "codigo-incorrecto-0000000" }));
    expect(wrong.status).toBe(401);
    expect((await wrong.json()).error).toBe("TESTER_CODE_INVALID");
    expect(signIn).not.toHaveBeenCalled();
  });

  it("con el código correcto entra y deja una cookie httpOnly; con esa cookie se cambia de rol sin repetirlo", async () => {
    const { POST } = await import("@/app/api/demo-session/route");
    const ok = await POST(post({ role: "admin", code: CODE }));
    expect(ok.status).toBe(200);
    const setCookie = ok.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(new RegExp(`${TESTER_COOKIE}=`));
    expect(setCookie.toLowerCase()).toMatch(/httponly/);
    expect(setCookie.toLowerCase()).toMatch(/secure/);
    const pass = /onza-sandbox-pass=([^;]+)/.exec(setCookie)![1];
    const again = await POST(post({ role: "mega" }, `${TESTER_COOKIE}=${pass}`));
    expect(again.status).toBe(200);
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it("una cookie falsificada o de otro código no vale", async () => {
    const { POST } = await import("@/app/api/demo-session/route");
    const forged = `${Math.floor(Date.now() / 1000) + 3600}.${"A".repeat(43)}`;
    expect((await POST(post({ role: "mega" }, `${TESTER_COOKIE}=${forged}`))).status).toBe(401);
    const other = await issuePass("otro-codigo-de-tester-9876");
    expect((await POST(post({ role: "mega" }, `${TESTER_COOKIE}=${other}`))).status).toBe(401);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("fuera del sandbox responde 404 aunque el código sea correcto", async () => {
    vi.stubEnv("ONZA_ENV", "dev");
    const { POST } = await import("@/app/api/demo-session/route");
    expect((await POST(post({ role: "mega", code: CODE }))).status).toBe(404);
    expect(signIn).not.toHaveBeenCalled();
  });
});
