import { describe, expect, it } from "vitest";
import {
  DEMO_ROLES,
  customerEmailLoginAllowed,
  demoLoginAllowed,
  isDemoRole,
} from "@/features/demo/roles";

const on = { DEMO_MODE: "true", DEMO_LOGIN_ENABLED: "true" };

describe("acceso demo: solo donde puede existir", () => {
  it("se permite únicamente con ONZA_ENV=sandbox", () => {
    expect(demoLoginAllowed({ ...on, ONZA_ENV: "sandbox" })).toBe(true);
  });

  it("nunca con la variable vacía o ausente, ni en los portales reales, aunque se active el indicador por error", () => {
    expect(demoLoginAllowed({ ...on })).toBe(false);
    expect(demoLoginAllowed({ ...on, ONZA_ENV: "" })).toBe(false);
    expect(demoLoginAllowed({ ...on, ONZA_ENV: " sandbox " })).toBe(false);
    for (const env of ["dev", "preview", "production", "staging", "local", "Sandbox", "otro"])
      expect(demoLoginAllowed({ ...on, ONZA_ENV: env }), env).toBe(false);
  });

  it("exige el modo demo y el indicador a la vez", () => {
    expect(demoLoginAllowed({ DEMO_MODE: "true", ONZA_ENV: "sandbox" })).toBe(false);
    expect(demoLoginAllowed({ DEMO_LOGIN_ENABLED: "true", ONZA_ENV: "sandbox" })).toBe(false);
    expect(demoLoginAllowed({ DEMO_MODE: "false", DEMO_LOGIN_ENABLED: "true", ONZA_ENV: "sandbox" })).toBe(false);
  });
});

describe("correo y contraseña del cliente", () => {
  it("apagado en los portales reales salvo petición expresa", () => {
    expect(customerEmailLoginAllowed({ ONZA_ENV: "dev" })).toBe(false);
    expect(customerEmailLoginAllowed({ ONZA_ENV: "dev", CUSTOMER_EMAIL_LOGIN: "true" })).toBe(true);
    expect(customerEmailLoginAllowed({ ...on, ONZA_ENV: "dev" })).toBe(false);
  });

  it("tampoco cambia en el sandbox: la pantalla pública es la definitiva", () => {
    expect(customerEmailLoginAllowed({ ...on, ONZA_ENV: "sandbox" })).toBe(false); // la pantalla pública no cambia en el sandbox
  });
});

describe("roles del entorno demo", () => {
  it("son exactamente los cuatro pedidos, con rótulos en español", () => {
    expect(DEMO_ROLES.map((entry) => entry.role)).toEqual(["customer", "bartender", "admin", "mega"]);
    expect(DEMO_ROLES.map((entry) => entry.label)).toEqual([
      "Cliente",
      "Empleado",
      "Administrador de negocio",
      "Mega Admin",
    ]);
  });

  it("reconoce solo roles válidos", () => {
    expect(isDemoRole("mega")).toBe(true);
    expect(isDemoRole("onza")).toBe(false);
    expect(isDemoRole(undefined)).toBe(false);
  });
});
