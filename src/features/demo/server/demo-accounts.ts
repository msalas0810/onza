import "server-only";
import { DEMO_ROLES, demoLoginAllowed, type DemoRole } from "../roles";

/** Cuentas demo: solo servidor; las credenciales nunca llegan al navegador.
 * Cualquiera que vea el botón entra sin contraseña (también como administrador y como Mega Admin), así que solo puede existir
 * en el sandbox o en una máquina local, con datos ficticios y su propia base: ver `demoLoginAllowed` en ../roles.
 */
export type { DemoRole };

export function demoEnabled() {
  return demoLoginAllowed();
}

const PREFIX: Record<DemoRole, string> = {
  customer: "DEMO_CUSTOMER",
  bartender: "DEMO_BARTENDER",
  admin: "DEMO_ADMIN",
  mega: "DEMO_MEGA",
};

export function demoCredentials(
  role: DemoRole,
): { email: string; password: string } | null {
  const email = process.env[`${PREFIX[role]}_EMAIL`];
  const password = process.env[`${PREFIX[role]}_PASSWORD`];
  return email && password ? { email, password } : null;
}

/** Roles con cuenta cargada en este entorno: la interfaz no ofrece botones que solo pueden fallar. */
export function configuredDemoRoles(): DemoRole[] {
  return DEMO_ROLES.map((entry) => entry.role).filter((role) => demoCredentials(role));
}
