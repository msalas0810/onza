import { describe, expect, it } from "vitest";
import { availableDemoRoles, demoCredentials, demoEnabled } from "@/features/demo/server/demo-accounts";
import { staffPasswordLogin } from "@/lib/auth/password-login";

const env = {
  DEMO_MODE: "true",
  DEMO_LOGIN_ENABLED: "true",
  DEMO_CUSTOMER_EMAIL: "cliente@onza.test",
  DEMO_CUSTOMER_PASSWORD: "x",
  DEMO_ADMIN_EMAIL: "dueno@onza.test",
  DEMO_ADMIN_PASSWORD: "y",
};

describe("cuentas demo", () => {
  it("se muestran solo con DEMO_MODE y DEMO_LOGIN_ENABLED", () => {
    expect(demoEnabled({ DEMO_MODE: "true" })).toBe(false);
    expect(demoEnabled(env)).toBe(true);
    expect(availableDemoRoles({ ...env, DEMO_LOGIN_ENABLED: "false" })).toEqual([]);
  });
  it("solo ofrece los roles con credenciales cargadas; dueño acepta DEMO_ADMIN_* como alternativa", () => {
    expect(availableDemoRoles(env)).toEqual(["customer", "owner"]);
    expect(demoCredentials("owner", env)).toEqual({ email: "dueno@onza.test", password: "y" });
    expect(demoCredentials("operator", env)).toBeNull();
  });
  it("el formulario de contraseña del equipo depende de STAFF_PASSWORD_LOGIN", () => {
    expect(staffPasswordLogin({})).toBe(false);
    expect(staffPasswordLogin({ STAFF_PASSWORD_LOGIN: "true" })).toBe(true);
  });
});
