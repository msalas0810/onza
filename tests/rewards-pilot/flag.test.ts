import { describe, expect, it } from "vitest";
import { isRewardsPilotPath, rewardsPilotEnabled } from "@/features/rewards-pilot/flag";
import { classifyRoute } from "@/lib/platform/route-inventory";

describe("el piloto está desactivado por defecto", () => {
  it("solo se enciende con ONZA_REWARDS_PILOT=true", () => {
    expect(rewardsPilotEnabled({})).toBe(false);
    expect(rewardsPilotEnabled({ ONZA_REWARDS_PILOT: "" })).toBe(false);
    expect(rewardsPilotEnabled({ ONZA_REWARDS_PILOT: "false" })).toBe(false);
    expect(rewardsPilotEnabled({ ONZA_REWARDS_PILOT: "1" })).toBe(false);
    expect(rewardsPilotEnabled({ ONZA_REWARDS_PILOT: "true" })).toBe(true);
  });

  it("cierra sus dos páginas y nada más", () => {
    for (const p of ["/recompensas", "/recompensas/dueno", "/recompensas/"]) expect(isRewardsPilotPath(p), p).toBe(true);
    for (const p of ["/", "/cuenta", "/api/rewards", "/api/loyalty", "/panel/ventas", "/recompensas/otra", "/recompensas-x"]) expect(isRewardsPilotPath(p), p).toBe(false);
  });

  it("está en el inventario de rutas como pública sin datos, para que el proxy la pueda cerrar con 404", () => {
    expect(classifyRoute("/recompensas")).toMatchObject({ cls: "public", gate: "none" });
    expect(classifyRoute("/recompensas/dueno")).toMatchObject({ cls: "public", gate: "none" });
    expect(classifyRoute("/recompensas/otra")).toBeNull();
  });

  it("el ejemplo de entorno y los archivos de Wrangler no lo encienden", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync(".env.example", "utf8")).toMatch(/^ONZA_REWARDS_PILOT=false$/m);
    for (const f of ["wrangler.jsonc", "wrangler.session.jsonc"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/ONZA_REWARDS_PILOT"\s*:\s*"true"/);
  });
});
