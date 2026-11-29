/**
 * Los cuatro roles que se prueban con un clic en el entorno demo aislado (sandbox). Sin `server-only`: la lista la usa la interfaz
 * y la decisión de si el acceso demo puede existir la usan el servidor y las pruebas. Aquí no hay credenciales.
 */
export type DemoRole = "customer" | "bartender" | "admin" | "mega";

export const DEMO_ROLES: readonly { role: DemoRole; label: string; hint: string }[] = [
  { role: "customer", label: "Cliente", hint: "Pedir y retirar" },
  { role: "bartender", label: "Empleado", hint: "Cola de la barra" },
  { role: "admin", label: "Administrador de negocio", hint: "Panel de empresa y locales" },
  { role: "mega", label: "Mega Admin", hint: "Toda la plataforma" },
];

export const DEMO_ROLE_COOKIE = "onza-demo-role";

/**
 * Entornos donde el acceso demo puede existir: la máquina local y el sandbox. NUNCA los portales reales (`dev`), `preview` ni
 * `production`: aunque alguien active por error `DEMO_LOGIN_ENABLED` allí, el acceso demo sigue apagado.
 */
const DEMO_ENVS = new Set(["", "local", "sandbox"]);

export function demoLoginAllowed(env: Record<string, string | undefined> = process.env) {
  return (
    env.DEMO_MODE === "true" &&
    env.DEMO_LOGIN_ENABLED === "true" &&
    DEMO_ENVS.has((env.ONZA_ENV ?? "").trim())
  );
}

/** Correo y contraseña en los portales reales: el formulario del cliente solo existe en el sandbox o si se pide expresamente. */
export function customerEmailLoginAllowed(env: Record<string, string | undefined> = process.env) {
  return demoLoginAllowed(env) || env.CUSTOMER_EMAIL_LOGIN === "true";
}

export const isDemoRole = (value: unknown): value is DemoRole =>
  DEMO_ROLES.some((entry) => entry.role === value);
