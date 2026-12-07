import { describe, it, expect } from "vitest";
import { decideAccess, safeNext, accountsRequired } from "@/lib/access-policy";
const none = { kind: "none", onboarded: false } as const;
const guest = { kind: "guest", onboarded: false } as const;
const fresh = { kind: "customer", onboarded: false } as const;
const customer = { kind: "customer", onboarded: true } as const;
const staff = { kind: "staff", onboarded: false } as const;
describe("política de acceso", () => {
  it("sin sesión (o invitado) todo el área cliente pide acceso y conserva el destino del QR", () => {
    for (const p of [
      "/",
      "/v/sala-norte",
      "/cart",
      "/checkout",
      "/orders",
      "/cuenta",
      "/amigos",
      "/actividad",
      "/juego",
      "/tienda",
      "/avatar",
      "/ranking",
      "/bares",
      "/historias",
    ])
      expect(decideAccess(p, none)).toBe(
        `/acceso?next=${encodeURIComponent(p)}`,
      );
    expect(decideAccess("/v/sala-norte", guest)).toContain("/acceso?next=");
  });
  it("el QR de una mesa conserva su lugar al pasar por el acceso y por el perfil", () => {
    const spot = "?spot=50000000-0000-4000-8000-000000000003";
    expect(decideAccess("/v/picnic", none, spot)).toBe(
      `/acceso?next=${encodeURIComponent(`/v/picnic${spot}`)}`,
    );
    expect(decideAccess("/v/picnic", fresh, spot)).toBe(
      `/onboarding?next=${encodeURIComponent(`/v/picnic${spot}`)}`,
    );
    // El destino sigue siendo una ruta relativa del mismo sitio.
    expect(safeNext(`/v/picnic${spot}`)).toBe(`/v/picnic${spot}`);
    expect(safeNext(`//evil.test${spot}`)).toBe("/");
  });
  it("cliente sin onboarding va a completar su perfil conservando destino", () => {
    expect(decideAccess("/v/patio", fresh)).toBe(
      "/onboarding?next=%2Fv%2Fpatio",
    );
    expect(decideAccess("/onboarding", fresh)).toBeNull();
    expect(decideAccess("/onboarding", customer)).toBe("/");
  });
  it("con sesión vigente se entra directo y el acceso redirige", () => {
    expect(decideAccess("/v/patio", customer)).toBeNull();
    expect(decideAccess("/acceso", customer)).toBe("/");
  });
  it("cuenta laboral nunca compra y no se cierra sola: ofrece continuar o cambiar", () => {
    for (const p of ["/", "/v/x", "/checkout", "/acceso", "/onboarding"])
      expect(decideAccess(p, staff)).toBe("/sesion-activa?want=cliente");
    expect(decideAccess("/staff/abc", staff)).toBeNull();
    expect(decideAccess("/admin/abc", staff)).toBeNull();
    expect(decideAccess("/equipo/acceso", staff)).toBeNull();
  });
  it("cuenta personal no entra al portal laboral y tampoco se cierra sola", () => {
    expect(decideAccess("/staff/abc", customer)).toBe(
      "/sesion-activa?want=equipo",
    );
    expect(decideAccess("/admin/abc", customer)).toBe(
      "/sesion-activa?want=equipo",
    );
    expect(decideAccess("/equipo/acceso", customer)).toBe(
      "/sesion-activa?want=equipo",
    );
    expect(decideAccess("/staff/abc", none)).toBe(
      "/equipo/acceso?next=%2Fstaff%2Fabc",
    );
  });
  it("/login histórico y rutas públicas", () => {
    expect(decideAccess("/login", none)).toBe("/equipo/acceso");
    expect(decideAccess("/acceso", none)).toBeNull();
    expect(decideAccess("/policies", none)).toBeNull();
    expect(decideAccess("/sesion-activa", none)).toBe("/acceso");
  });
  it("safeNext solo acepta rutas relativas del sitio", () => {
    expect(safeNext("/v/sala")).toBe("/v/sala");
    for (const bad of [
      "//evil.com",
      "https://evil.com",
      "/\\evil",
      "javascript:1",
      null,
      undefined,
      "",
    ])
      expect(safeNext(bad as string | null)).toBe("/");
  });
  it("sin la bandera el demo conserva el flujo invitado", () => {
    expect(accountsRequired({})).toBe(false);
    expect(accountsRequired({ ACCOUNTS_REQUIRED: "true" })).toBe(true);
  });
  it("una cuenta del equipo con contraseña temporal pendiente solo puede cambiarla", () => {
    const pending = {
      kind: "staff",
      onboarded: false,
      mustChangePassword: true,
    } as const;
    for (const p of ["/staff/x", "/admin/x", "/onza", "/equipo/locales"])
      expect(decideAccess(p, pending)).toBe("/equipo/clave");
    expect(decideAccess("/equipo/clave", pending)).toBeNull();
    expect(decideAccess("/staff/x", staff)).toBeNull();
    expect(decideAccess("/equipo/locales", staff)).toBeNull();
  });
  it("el cambio de clave y los locales del equipo no están abiertos a clientes ni a quien no inició sesión", () => {
    expect(decideAccess("/equipo/clave", customer)).toBe(
      "/sesion-activa?want=equipo",
    );
    expect(decideAccess("/equipo/locales", none)).toBe(
      `/equipo/acceso?next=${encodeURIComponent("/equipo/locales")}`,
    );
  });
  it("el panel de plataforma y el de empresa deciden su acceso en el servidor; /admin/<uuid> sigue siendo del equipo del local", () => {
    for (const p of ["/admin", "/admin/acceso", "/admin/empresas", "/admin/empresas/30000000-0000-4000-8000-000000000001", "/admin/nueva-empresa", "/admin/pedidos", "/admin/negocios", "/admin/economia", "/admin/avatares", "/admin/moderacion", "/admin/pedidos/30000000-0000-4000-8000-000000000001", "/admin/clientes/30000000-0000-4000-8000-000000000001", "/admin/historial", "/admin/historial/42", "/panel", "/panel/acceso", "/panel/personal", "/panel/invitacion/abc_DEF-123"])
      for (const account of [none, guest, fresh])
        expect(decideAccess(p, account), p).toBeNull();
    const local = "/admin/20000000-0000-4000-8000-000000000001";
    expect(decideAccess(local, none)).toBe(`/equipo/acceso?next=${encodeURIComponent(local)}`);
    expect(decideAccess(local, fresh)).toBe("/sesion-activa?want=equipo");
  });
});

describe("política de acceso con invitados (GUEST_ORDERS=true)", () => {
  const commerce = ["/", "/v/sala-norte", "/v/sala-norte/p/30000000-0000-4000-8000-000000000001", "/cart", "/checkout", "/orders", "/orders/30000000-0000-4000-8000-000000000001"];
  const identified = ["/cuenta", "/amigos", "/bares", "/actividad", "/juego", "/tienda", "/avatar", "/ranking", "/historias"];
  const social = identified.filter((p) => p !== "/cuenta");

  it("sin ninguna sesión sigue pasando por la pantalla de acceso, que ofrece Google o invitado", () => {
    for (const p of [...commerce, ...identified]) expect(decideAccess(p, none, "", true), p).toBe(`/acceso?next=${encodeURIComponent(p)}`);
  });

  it("el invitado explora, arma el carrito, pide y sigue sus pedidos", () => {
    for (const p of commerce) expect(decideAccess(p, guest, "", true), p).toBeNull();
    expect(decideAccess("/acceso", guest, "", true)).toBeNull();
  });

  it("el invitado nunca entra a premios, juego, amigos, tienda ni cuenta: se le pide Google", () => {
    for (const p of identified) expect(decideAccess(p, guest, "", true), p).toBe(`/acceso?next=${encodeURIComponent(p)}&cuenta=1`);
  });

  it("el invitado jamás pasa a las áreas del equipo, del negocio o de plataforma por esta política", () => {
    for (const p of ["/staff/20000000-0000-4000-8000-000000000001", "/equipo/locales"]) expect(decideAccess(p, guest, "", true), p).toContain("/equipo/acceso");
    expect(decideAccess("/onboarding", guest, "", true)).toBe("/acceso?next=%2Fonboarding");
  });

  it("una cuenta sin perfil retoma el alta antes de seguir (también con invitados); solo su cuenta queda abierta", () => {
    expect(decideAccess("/cuenta", fresh, "", true)).toBeNull();
    for (const p of [...commerce, ...social]) expect(decideAccess(p, fresh, "", true), p).toBe(`/onboarding?next=${encodeURIComponent(p)}`);
    expect(decideAccess("/acceso", fresh, "", true)).toBe("/onboarding?next=%2F");
  });

  it("el alta pendiente conserva el destino al pasar por el acceso", () => {
    expect(decideAccess("/acceso", fresh, "?next=%2Fv%2Fpicnic%3Fspot%3D7", true)).toBe(`/onboarding?next=${encodeURIComponent("/v/picnic?spot=7")}`);
    expect(decideAccess("/onboarding", none, "?next=%2Fv%2Fpicnic")).toBe(`/acceso?next=${encodeURIComponent("/onboarding?next=%2Fv%2Fpicnic")}`);
  });

  it("al iniciar sesión vuelve exactamente a la sección de origen, solo dentro del sitio", () => {
    expect(decideAccess("/acceso", fresh, "?next=%2Forders%2Fabc", true)).toBe("/onboarding?next=%2Forders%2Fabc");
    expect(decideAccess("/acceso", customer, "?next=%2Fv%2Fpatio%3Fspot%3D1", true)).toBe("/v/patio?spot=1");
    expect(decideAccess("/acceso", customer, "?next=%2F%2Fevil.test", true)).toBe("/");
    expect(decideAccess("/onboarding", customer, "?next=%2Famigos", true)).toBe("/amigos");
  });

  it("una cuenta con perfil usa todo y el personal sigue sin entrar al área de consumo", () => {
    for (const p of [...commerce, ...identified]) expect(decideAccess(p, customer, "", true), p).toBeNull();
    for (const p of [...commerce, ...identified]) expect(decideAccess(p, staff, "", true), p).toBe("/sesion-activa?want=cliente");
  });

  it("sin el indicador la política estricta no cambia: el invitado no pasa", () => {
    for (const p of commerce) expect(decideAccess(p, guest), p).toBe(`/acceso?next=${encodeURIComponent(p)}`);
  });
});
