import { describe, expect, it } from "vitest";
import { launchProblems, launchProfile } from "../../src/lib/launch-profile";
import { demoPayments, paymentNotice, paymentNoticeShort } from "../../src/lib/payment-mode";

const demo = { ONZA_ENV: "preview", DEMO_MODE: "true", PAYMENT_PROVIDER: "mock", REAL_PAYMENTS_ENABLED: "false" };
const commercial = { ONZA_ENV: "production", DEMO_MODE: "false", PAYMENT_PROVIDER: "mock", REAL_PAYMENTS_ENABLED: "false" };

describe("perfil de lanzamiento", () => {
  it("la demo estable es demo y el perfil comercial es commercial", () => {
    expect(launchProfile(demo)).toBe("demo");
    expect(launchProfile(commercial)).toBe("commercial");
    expect(launchProblems(commercial)).toEqual([]);
  });

  it("producción con DEMO_MODE=true es inválida", () => {
    expect(launchProfile({ ...commercial, DEMO_MODE: "true" })).toBe("invalid");
  });

  it.each(["DEMO_LOGIN_ENABLED", "ENABLE_PAYMENT_SCENARIOS", "ENABLE_DESIGN_SYSTEM"])("%s encendido invalida producción", (flag) => {
    expect(launchProfile({ ...commercial, [flag]: "true" })).toBe("invalid");
  });

  it("pagos reales habilitados invalidan producción: no existe proveedor real", () => {
    expect(launchProfile({ ...commercial, REAL_PAYMENTS_ENABLED: "true" })).toBe("invalid");
    expect(launchProfile({ ...commercial, PAYMENT_PROVIDER: "bac" })).toBe("invalid");
  });

  it("sin ONZA_ENV nada se vuelve comercial por accidente", () => {
    expect(launchProfile({})).toBe("demo");
    expect(launchProfile({ DEMO_MODE: "false" })).toBe("demo");
  });
});

describe("aviso de cobro simulado", () => {
  it("en la demo dice Demostración", () => {
    expect(paymentNotice(demo)).toMatch(/^Demostración: Onza no cobra nada/);
    expect(paymentNoticeShort(demo)).toBe("Demostración: Onza no cobra nada.");
  });

  it("en el perfil comercial el cobro simulado sigue identificado como simulado", () => {
    expect(demoPayments(commercial)).toBe(true);
    expect(paymentNotice(commercial)).toMatch(/^Cobro simulado: Onza no cobra en línea/);
    expect(paymentNoticeShort(commercial)).toMatch(/^Cobro simulado/);
    expect(paymentNotice(commercial)).toMatch(/no pedimos tarjeta/);
  });

  it("nunca pide tarjeta ni promete un cobro", () => {
    for (const env of [demo, commercial]) expect(paymentNotice(env)).not.toMatch(/pagaste|cobramos|tarjeta de crédito/i);
  });
});

import { checkoutOpen } from "../../src/lib/launch-profile";

describe("checkout", () => {
  it("abierto solo en la demo", () => {
    expect(checkoutOpen(demo)).toBe(true);
  });
  it("cerrado en el perfil comercial y en uno inválido, aun con pagos 'reales' declarados", () => {
    expect(checkoutOpen(commercial)).toBe(false);
    expect(checkoutOpen({ ...commercial, DEMO_MODE: "true" })).toBe(false);
    expect(checkoutOpen({ ...commercial, REAL_PAYMENTS_ENABLED: "true", PAYMENT_PROVIDER: "bac" })).toBe(false);
  });
});
