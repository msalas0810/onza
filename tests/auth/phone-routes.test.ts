import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const guardCalls: string[] = [];
let guardVerdict = "OK";
const signInWithOtp = vi.fn(async () => ({ error: null as null | { message: string; status?: number; code?: string } }));
const verifyOtp = vi.fn(async () => ({ data: { user: { id: "10000000-0000-4000-8000-0000000000dd" } as { id: string } | null }, error: null as null | { message: string } }));
const claim = vi.fn(async () => 1);
const jar = new Map<string, string>();

vi.mock("@/lib/supabase/admin", () => ({
  adminDb: () => ({ rpc: async (_: string, args: { p_kind: string }) => { guardCalls.push(args.p_kind); return { data: args.p_kind === "verify_fail" ? "OK" : guardVerdict, error: null }; } }),
}));
vi.mock("@/lib/supabase/request-user", () => ({
  requestUser: async () => ({ db: { auth: { signInWithOtp, verifyOtp } }, user: { id: "20000000-0000-4000-8000-0000000000ee", is_anonymous: true }, error: null }),
}));
vi.mock("@/lib/auth/guest-claim-server", () => ({ claimWithGuestTicket: claim }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: (n: string, v: string) => jar.set(n, v), get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), delete: () => undefined }) }));

const ORIGIN = "https://onza-clientes.test";
const post = (path: string, body: unknown) => new Request(`${ORIGIN}${path}`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, "cf-connecting-ip": "203.0.113.7" }, body: JSON.stringify(body) });

beforeEach(() => {
  guardCalls.length = 0; guardVerdict = "OK"; jar.clear();
  signInWithOtp.mockClear(); verifyOtp.mockClear(); claim.mockClear();
  vi.stubEnv("PHONE_LOGIN", "true"); vi.stubEnv("ONZA_PORTAL", "clientes"); vi.stubEnv("APP_ORIGIN", ORIGIN); vi.stubEnv("PICKUP_TOKEN_ENCRYPTION_KEY", "secreto-de-prueba");
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/auth/phone/send", () => {
  it("no existe sin proveedor configurado ni en los portales de negocios o plataforma", async () => {
    const { POST } = await import("@/app/api/auth/phone/send/route");
    vi.stubEnv("PHONE_LOGIN", "");
    expect((await POST(post("/api/auth/phone/send", { phone: "88887777" }))).status).toBe(404);
    vi.stubEnv("PHONE_LOGIN", "true"); vi.stubEnv("ONZA_PORTAL", "negocios");
    expect((await POST(post("/api/auth/phone/send", { phone: "88887777" }))).status).toBe(404);
    vi.stubEnv("ONZA_PORTAL", "admin");
    expect((await POST(post("/api/auth/phone/send", { phone: "88887777" }))).status).toBe(404);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("valida el número y el origen antes de gastar un SMS", async () => {
    const { POST } = await import("@/app/api/auth/phone/send/route");
    expect((await POST(post("/api/auth/phone/send", { phone: "2222 3333" }))).status).toBe(422);
    const foreign = new Request(`${ORIGIN}/api/auth/phone/send`, { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
    expect((await POST(foreign)).status).toBe(403);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("respeta los límites de la base y no llama al proveedor si se superan", async () => {
    const { POST } = await import("@/app/api/auth/phone/send/route");
    guardVerdict = "RESEND_TOO_SOON";
    const res = await POST(post("/api/auth/phone/send", { phone: "8888 7777" }));
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe("RESEND_TOO_SOON");
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("envía el código al número +506 normalizado y firma el comprobante del invitado", async () => {
    const { POST } = await import("@/app/api/auth/phone/send/route");
    const res = await POST(post("/api/auth/phone/send", { country: "+506", phone: "8888-7777" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, phone: "+506 8888-7777", resendIn: 60 });
    expect(signInWithOtp).toHaveBeenCalledWith({ phone: "+50688887777", options: { channel: "sms" } });
    expect(jar.has("onza-guest-ticket")).toBe(true);
  });

  it("si el proveedor no está habilitado responde 503 claro, sin detalles técnicos", async () => {
    const { POST } = await import("@/app/api/auth/phone/send/route");
    signInWithOtp.mockResolvedValueOnce({ error: { message: "Unsupported phone provider", code: "phone_provider_disabled" } });
    const res = await POST(post("/api/auth/phone/send", { phone: "88887777" }));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe("PHONE_UNAVAILABLE");
  });
});

describe("POST /api/auth/phone/verify", () => {
  it("un código incorrecto cuenta como intento fallido; con demasiados intentos ni siquiera se verifica", async () => {
    const { POST } = await import("@/app/api/auth/phone/verify/route");
    verifyOtp.mockResolvedValueOnce({ data: { user: null }, error: { message: "Token has expired or is invalid" } });
    const bad = await POST(post("/api/auth/phone/verify", { phone: "88887777", code: "123456" }));
    expect(bad.status).toBe(401);
    expect(guardCalls).toEqual(["verify_check", "verify_fail"]);
    guardVerdict = "TOO_MANY_ATTEMPTS"; verifyOtp.mockClear();
    expect((await POST(post("/api/auth/phone/verify", { phone: "88887777", code: "123456" }))).status).toBe(429);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("un código mal formado no llega al proveedor", async () => {
    const { POST } = await import("@/app/api/auth/phone/verify/route");
    expect((await POST(post("/api/auth/phone/verify", { phone: "88887777", code: "12ab" }))).status).toBe(422);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("con el código correcto crea la sesión, traslada los pedidos del invitado y vuelve a la sección original", async () => {
    const { POST } = await import("@/app/api/auth/phone/verify/route");
    const ok = await POST(post("/api/auth/phone/verify", { phone: "88887777", code: "654321", next: "/amigos" }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, redirect: "/amigos" });
    expect(verifyOtp).toHaveBeenCalledWith({ phone: "+50688887777", token: "654321", type: "sms" });
    expect(claim).toHaveBeenCalledWith("10000000-0000-4000-8000-0000000000dd");
    const evil = await POST(post("/api/auth/phone/verify", { phone: "88887777", code: "654321", next: "//evil.example" }));
    expect((await evil.json()).redirect).toBe("/");
  });
});
