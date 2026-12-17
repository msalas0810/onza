import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseJsonc, productionConfigProblems, productionVarProblems } from "../../scripts/lib/launch-gate.mjs";
import { launchProblems } from "../../src/lib/launch-profile";

const ok = { ONZA_ENV: "production", DEMO_MODE: "false", PAYMENT_PROVIDER: "mock", REAL_PAYMENTS_ENABLED: "false", ACCOUNTS_REQUIRED: "true" };

describe("puerta del perfil comercial", () => {
  it("wrangler.jsonc: production no lleva modo demo ni simuladores", () => {
    const config = parseJsonc(readFileSync("wrangler.jsonc", "utf8"));
    expect(productionConfigProblems(config)).toEqual([]);
  });

  it("la demo estable no cambió: sigue con DEMO_MODE=true", () => {
    const config = parseJsonc(readFileSync("wrangler.jsonc", "utf8"));
    expect(config.env.demo.vars.DEMO_MODE).toBe("true");
    expect(config.env.demo.vars.PAYMENT_PROVIDER).toBe("mock");
  });

  it.each([
    [{ DEMO_MODE: "true" }, /DEMO_MODE/],
    [{ DEMO_LOGIN_ENABLED: "true" }, /DEMO_LOGIN_ENABLED/],
    [{ ENABLE_PAYMENT_SCENARIOS: "true" }, /ENABLE_PAYMENT_SCENARIOS/],
    [{ ENABLE_DESIGN_SYSTEM: "true" }, /ENABLE_DESIGN_SYSTEM/],
    [{ REAL_PAYMENTS_ENABLED: "true" }, /REAL_PAYMENTS_ENABLED/],
    [{ PAYMENT_PROVIDER: "bac" }, /PAYMENT_PROVIDER/],
    [{ ONZA_SOCIAL: "true" }, /ONZA_SOCIAL/],
  ])("rechaza %j", (patch, message) => {
    const problems = productionVarProblems({ ...ok, ...patch });
    expect(problems.join("\n")).toMatch(message);
  });

  it("coincide con las reglas del servidor (src/lib/launch-profile.ts) en los mismos casos", () => {
    const cases: Record<string, string>[] = [
      ok,
      { ...ok, DEMO_MODE: "true" },
      { ...ok, DEMO_LOGIN_ENABLED: "true" },
      { ...ok, ENABLE_PAYMENT_SCENARIOS: "true" },
      { ...ok, ENABLE_DESIGN_SYSTEM: "true" },
      { ...ok, REAL_PAYMENTS_ENABLED: "true" },
      { ...ok, PAYMENT_PROVIDER: "bac" },
    ];
    for (const env of cases) expect(productionVarProblems(env).length > 0, JSON.stringify(env)).toBe(launchProblems(env).length > 0);
  });
});
