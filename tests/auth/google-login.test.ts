import { describe, it, expect, vi } from "vitest";
import { completeGoogleLogin, type LoginDeps } from "@/lib/auth/google-login";
import type { GoogleIdentity } from "@/lib/auth/google-id-token";

const identity = (email: string): GoogleIdentity => ({ sub: "1", email, name: "N", picture: "" });
function deps(email: string, over: Partial<LoginDeps> = {}) {
  const d = {
    verify: vi.fn(async () => identity(email)),
    isOperatorEmail: vi.fn(async (e: string) => e === "admin.choliempresas@gmail.com"),
    isBusinessEmail: vi.fn(async (e: string) => e === "dueno@negocio.com"),
    ensureUser: vi.fn(async () => ({ id: "u1" })),
    mintSession: vi.fn(async () => undefined),
    audit: vi.fn(),
    ...over,
  };
  return d as typeof d & LoginDeps;
}
const run = (d: LoginDeps, scope: unknown, portal: "admin" | "negocios" | "clientes" | null, credential: unknown = "tok") =>
  completeGoogleLogin({ credential, scope, portal }, d);

describe("inicio de sesión con Google por portal", () => {
  it("admin: solo el operador entra", async () => {
    const d = deps("admin.choliempresas@gmail.com");
    expect(await run(d, "operator", "admin")).toMatchObject({ ok: true, scope: "operator" });
    expect(d.mintSession).toHaveBeenCalledOnce();
  });
  it("admin: cualquier otro correo recibe 403 y no se crea cuenta ni sesión", async () => {
    const d = deps("otra.persona@gmail.com");
    expect(await run(d, "operator", "admin")).toEqual({ ok: false, status: 403, code: "NOT_AUTHORIZED" });
    expect(d.ensureUser).not.toHaveBeenCalled();
    expect(d.mintSession).not.toHaveBeenCalled();
  });
  it("negocios: correo autorizado entra; uno ajeno recibe 403 sin crear cuenta", async () => {
    const ok = deps("dueno@negocio.com");
    expect(await run(ok, "company", "negocios")).toMatchObject({ ok: true });
    const no = deps("curioso@gmail.com");
    expect(await run(no, "company", "negocios")).toMatchObject({ ok: false, status: 403 });
    expect(no.ensureUser).not.toHaveBeenCalled();
    expect(no.mintSession).not.toHaveBeenCalled();
  });
  it("clientes: cualquier cuenta de Google verificada se registra y entra", async () => {
    const d = deps("cualquiera@gmail.com");
    expect(await run(d, "customer", "clientes")).toMatchObject({ ok: true, scope: "customer" });
    expect(d.ensureUser).toHaveBeenCalledOnce();
    expect(d.isOperatorEmail).not.toHaveBeenCalled();
  });
  it("la política es la del portal, no la que pida el navegador: pantalla de clientes contra el Worker de admin → 403", async () => {
    const d = deps("cualquiera@gmail.com");
    expect(await run(d, "customer", "admin")).toMatchObject({ ok: false, status: 403 });
    expect(await run(d, "operator", "clientes")).toMatchObject({ ok: false, status: 403 });
    expect(await run(d, "company", "admin")).toMatchObject({ ok: false, status: 403 });
    expect(d.verify).not.toHaveBeenCalled();
    expect(d.mintSession).not.toHaveBeenCalled();
  });
  it("sin portal fijo se aplica la política del scope pedido (el operador sigue siendo único)", async () => {
    expect(await run(deps("otra@gmail.com"), "operator", null)).toMatchObject({ ok: false, status: 403 });
    expect(await run(deps("admin.choliempresas@gmail.com"), "operator", null)).toMatchObject({ ok: true });
  });
  it("token inválido: 401 y ninguna otra operación", async () => {
    const d = deps("x@gmail.com", { verify: vi.fn(async () => { throw new Error("SIGNATURE"); }) });
    expect(await run(d, "customer", "clientes")).toEqual({ ok: false, status: 401, code: "INVALID_TOKEN" });
    expect(d.ensureUser).not.toHaveBeenCalled();
    expect(d.audit).toHaveBeenCalledWith({ scope: "customer", outcome: "invalid" });
  });
  it("entradas inválidas: 400", async () => {
    expect(await run(deps("x@gmail.com"), "customer", "clientes", 123)).toMatchObject({ status: 400 });
    expect(await run(deps("x@gmail.com"), "superadmin", "clientes")).toMatchObject({ status: 400 });
  });
  it("si falla la emisión de la sesión: 500 y no hay éxito", async () => {
    const d = deps("cualquiera@gmail.com", { mintSession: vi.fn(async () => { throw new Error("boom"); }) });
    expect(await run(d, "customer", "clientes")).toMatchObject({ ok: false, status: 500 });
  });
  it("la auditoría recibe solo scope, resultado y correo (el sumidero de la ruta descarta el correo) y nunca el token", async () => {
    const d = deps("curioso@gmail.com");
    await run(d, "company", "negocios");
    const event = (d.audit as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(event).sort()).toEqual(["email", "outcome", "scope"]);
    expect(JSON.stringify(event)).not.toContain("tok");
  });
});
