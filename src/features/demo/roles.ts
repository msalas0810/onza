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
 * El acceso demo existe SOLO con `ONZA_ENV=sandbox`, escrito exacto. Una variable vacía, ausente o distinta (`dev`, `preview`,
 * `production`, `local`, `Sandbox`…) lo deja apagado, aunque alguien active `DEMO_LOGIN_ENABLED` por error. Para probarlo en una
 * máquina local hay que declarar `ONZA_ENV=sandbox` expresamente, junto con un proyecto de Supabase de demo.
 */
export const DEMO_ENV = "sandbox";

export function demoLoginAllowed(env: Record<string, string | undefined> = process.env) {
  return (
    env.DEMO_MODE === "true" &&
    env.DEMO_LOGIN_ENABLED === "true" &&
    env.ONZA_ENV === DEMO_ENV
  );
}

/** Correo y contraseña en los portales reales: el formulario del cliente solo existe en el sandbox o si se pide expresamente. */
export function customerEmailLoginAllowed(env: Record<string, string | undefined> = process.env) {
  return demoLoginAllowed(env) || env.CUSTOMER_EMAIL_LOGIN === "true";
}

export const isDemoRole = (value: unknown): value is DemoRole =>
  DEMO_ROLES.some((entry) => entry.role === value);
