import { describe, expect, it } from "vitest";
import { isSocialPath, socialEnabled } from "../../src/lib/social-flag";

describe("lo social queda aparte del servicio de barra", () => {
  it("apagado salvo que el despliegue lo pida", () => {
    expect(socialEnabled({})).toBe(false);
    expect(socialEnabled({ ONZA_SOCIAL: "1" })).toBe(false);
    expect(socialEnabled({ ONZA_SOCIAL: "true" })).toBe(true);
  });

  it("cierra páginas y APIs sociales", () => {
    for (const path of ["/amigos", "/actividad", "/juego", "/tienda", "/avatar", "/ranking", "/bares", "/historias", "/api/social", "/api/game", "/api/game/coins"])
      expect(isSocialPath(path), path).toBe(true);
  });

  it("no toca el pedido, los puntos del local, la entrega en la mesa ni el equipo", () => {
    for (const path of ["/", "/v/picnic", "/v/amigos", "/cart", "/checkout", "/orders/1", "/cuenta", "/staff/1", "/admin/1", "/admin/avatares", "/api/rewards", "/api/loyalty", "/api/delivery", "/api/commands", "/barra"])
      expect(isSocialPath(path), path).toBe(false);
  });
});
