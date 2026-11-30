import { describe, expect, it } from "vitest";
import config from "../../next.config";

// Regresión: con `no-referrer` el botón de Google no recibe el origen de la página y responde
// «The given origin is not allowed for the given client ID» aunque el origen esté registrado.
describe("Referrer-Policy", () => {
  it("permite que Google Sign-In conozca el origen sin filtrar rutas entre sitios", async () => {
    const rules = (await config.headers?.()) ?? [];
    const values = rules.flatMap((rule) => rule.headers).filter((h) => h.key === "Referrer-Policy").map((h) => h.value);
    expect(values.length).toBeGreaterThan(0);
    for (const value of values) expect(value).toBe("strict-origin-when-cross-origin");
  });
});
