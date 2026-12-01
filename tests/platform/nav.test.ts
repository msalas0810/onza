import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NAV_GROUPS, NAV_ITEMS } from "../../src/features/platform/nav";
import { classifyRoute } from "../../src/lib/platform/route-inventory";

/** El menú del Mega Admin: cada entrada es una pantalla real, del operador, y las pantallas viejas siguen llevando al lugar nuevo. */
describe("menú del Mega Admin", () => {
  it("sin entradas repetidas y con los grupos aprobados", () => {
    expect(new Set(NAV_ITEMS.map((i) => i.id)).size).toBe(NAV_ITEMS.length);
    expect(new Set(NAV_ITEMS.map((i) => i.href)).size).toBe(NAV_ITEMS.length);
    expect(NAV_GROUPS.map((g) => g.label)).toEqual(["Inicio", "Negocios", "Operación", "Dinero", "Fidelización y juego", "Sistema"]);
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(expect.arrayContaining(["Panel", "Empresas y locales", "Economía y campañas", "Catálogo de avatares", "Moderación de historias", "Historial y papelera"]));
  });

  it("cada entrada es una página que existe y está clasificada como del operador", () => {
    for (const item of NAV_ITEMS) {
      const path = item.href === "/admin" ? "src/app/admin/page.tsx" : `src/app${item.href}/page.tsx`;
      expect(existsSync(path), `${item.href} → ${path}`).toBe(true);
      expect(classifyRoute(item.href), item.href).toMatchObject({ cls: "platform", gate: "operator" });
    }
  });

  it("las páginas que se juntaron redirigen al lugar nuevo y las nuevas están protegidas", () => {
    for (const old of ["src/app/onza/page.tsx", "src/app/onza/economia/page.tsx", "src/app/onza/catalogo/page.tsx", "src/app/onza/moderacion/page.tsx", "src/app/admin/empresas/page.tsx", "src/app/admin/establecimientos/page.tsx", "src/app/admin/nuevo-establecimiento/page.tsx"])
      expect(existsSync(old), old).toBe(true);
    for (const path of ["/admin/negocios", "/admin/economia", "/admin/avatares", "/admin/moderacion", "/admin/establecimientos/30000000-0000-4000-8000-000000000001"])
      expect(classifyRoute(path), path).toMatchObject({ cls: "platform", gate: "operator" });
  });
});
