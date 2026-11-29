import "server-only";

/**
 * Cuentas demo: solo servidor; las credenciales nunca llegan al navegador.
 * Cualquiera que vea los botones entra sin escribir contraseña (también como dueño o mega admin), así que tienen indicador
 * propio: DEMO_MODE por sí solo no alcanza. Solo para proyectos con datos ficticios y pagos simulados.
 */
export const DEMO_ROLES = ["customer", "bartender", "owner", "operator"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];

export function demoEnabled(env: Record<string, string | undefined> = process.env) {
  return env.DEMO_MODE === "true" && env.DEMO_LOGIN_ENABLED === "true";
}

const PREFIX: Record<DemoRole, string[]> = {
  customer: ["DEMO_CUSTOMER"],
  bartender: ["DEMO_BARTENDER"],
  owner: ["DEMO_OWNER", "DEMO_ADMIN"],
  operator: ["DEMO_OPERATOR"],
};

export function demoCredentials(role: DemoRole, env: Record<string, string | undefined> = process.env): { email: string; password: string } | null {
  for (const prefix of PREFIX[role]) {
    const email = env[`${prefix}_EMAIL`];
    const password = env[`${prefix}_PASSWORD`];
    if (email && password) return { email, password };
  }
  return null;
}

/** Roles con cuenta cargada en este entorno (los demás no se muestran). */
export const availableDemoRoles = (env: Record<string, string | undefined> = process.env) =>
  demoEnabled(env) ? DEMO_ROLES.filter((role) => demoCredentials(role, env) !== null) : [];
