import { describe, expect, it } from "vitest";
import { ROUTE_RULES, isRouteInventoried } from "@/lib/platform/route-inventory";
import { currentPortal, portalOf, portalServes, PORTALS } from "@/lib/portal";

const UUID = "11111111-2222-3333-4444-555555555555";
const sample = (path: string) => path.replace("<uuid>", UUID);

describe("portales", () => {
  it("lee ONZA_PORTAL y rechaza valores desconocidos", () => {
    expect(currentPortal({ ONZA_PORTAL: "admin" })).toBe("admin");
    expect(currentPortal({ ONZA_PORTAL: "otro" })).toBeNull();
    expect(currentPortal({})).toBeNull();
  });

  it.each([
    ["/admin", "admin"], ["/admin/empresas", "admin"], ["/admin/acceso", "admin"], ["/admin/auditoria", "admin"],
    ["/api/platform-admin/data", "admin"], ["/api/platform-admin/drafts", "admin"], ["/admin/pedidos", "admin"], ["/admin/negocios", "admin"], ["/admin/economia", "admin"], ["/admin/avatares", "admin"], ["/admin/moderacion", "admin"], ["/admin/historial/12", "admin"], ["/admin/clientes", "admin"], ["/onza", "admin"], ["/api/onza", "admin"],
    ["/panel", "negocios"], ["/panel/personal", "negocios"], ["/panel/invitacion/abcdefghijklmnopqrstu", "negocios"],
    ["/api/panel/commands", "negocios"], [`/admin/<uuid>`, "negocios"], [`/staff/<uuid>`, "negocios"],
    ["/equipo/acceso", "negocios"], ["/api/team", "negocios"], ["/api/loyalty", "negocios"],
    ["/", "clientes"], ["/cart", "clientes"], ["/checkout", "clientes"], ["/orders", "clientes"], ["/tienda", "clientes"],
    ["/juego", "clientes"], ["/acceso", "clientes"], ["/v/bar-demo", "clientes"], ["/api/social", "clientes"],
    ["/api/health", "shared"], ["/_next/static/x.js", "shared"], ["/auth/callback", "shared"], ["/api/commands", "shared"], ["/api/delivery", "shared"], ["/api/orders", "shared"], ["/api/catalog", "shared"], ["/api/delivery", "shared"], ["/api/orders", "shared"], ["/api/catalog", "shared"],
  ])("%s -> %s", (path, owner) => {
    expect(portalOf(sample(path))).toBe(owner);
  });

  it("cada portal sirve lo suyo y nada de los otros", () => {
    for (const path of ["/admin/empresas", "/api/platform-admin/commands"]) {
      expect(portalServes("admin", path)).toBe(true);
      expect(portalServes("clientes", path)).toBe(false);
      expect(portalServes("negocios", path)).toBe(false);
    }
    for (const path of ["/panel/menu", "/api/panel/data", "/equipo/clave"]) {
      expect(portalServes("negocios", path)).toBe(true);
      expect(portalServes("clientes", path)).toBe(false);
      expect(portalServes("admin", path)).toBe(false);
    }
    for (const path of ["/cart", "/checkout", "/tienda", "/juego", "/v/x"]) {
      expect(portalServes("clientes", path)).toBe(true);
      expect(portalServes("admin", path)).toBe(false);
      expect(portalServes("negocios", path)).toBe(false);
    }
    expect(portalServes(null, "/admin/empresas")).toBe(true);
    // Acceso heredado /onza: su inicio de sesión también existe en admin, pero no el resto del equipo.
    expect(portalServes("admin", "/equipo/acceso")).toBe(true);
    expect(portalServes("admin", "/equipo/locales")).toBe(false);
    expect(portalServes("clientes", "/equipo/acceso")).toBe(false);
  });

  it("el panel de plataforma y el de empresa jamás los sirve el portal de clientes", () => {
    for (const rule of ROUTE_RULES) {
      const probe = [`/admin`, `/admin/empresas`, `/onza`, `/api/onza`, `/api/platform-admin/data`, `/panel`, `/api/panel/data`].find((p) => rule.pattern.test(p));
      if (probe && (rule.cls === "platform" || rule.cls === "company")) expect(portalServes("clientes", probe)).toBe(false);
    }
  });

  it("toda ruta inventariada tiene un portal dueño o es compartida", () => {
    for (const path of ["/", "/panel", "/admin", "/v/x", "/cart", "/api/health"]) {
      expect(isRouteInventoried(path)).toBe(true);
      expect(PORTALS.includes(portalOf(path) as never) || portalOf(path) === "shared").toBe(true);
    }
  });
});
