/**
 * Perfil de un despliegue: ¿es la demo (fixtures, simuladores, acceso de equipo con contraseña) o el perfil comercial?
 * Función pura, sin `server-only`: la usan el servidor, el endpoint de salud y las pruebas. Aquí no hay secretos.
 *
 *  - `demo`: DEMO_MODE=true. Permite menús de demostración, cuentas @onza.test y el cobro simulado con su aviso.
 *  - `commercial`: ONZA_ENV=production y DEMO_MODE distinto de true. Ninguna herramienta de demo puede estar encendida.
 *  - `invalid`: mezcla que no se debe publicar (p. ej. production con DEMO_MODE=true, o un simulador encendido en commercial).
 *
 * Ojo: que el perfil sea `commercial` NO habilita cobros ni pedidos. Hoy el servidor (`assertMockPayments`) y la base
 * (`private.configuration.demo_enabled`) exigen la demo para pedir; ver docs/operacion/lanzamiento-checklist.md, bloqueo B1.
 */
export type LaunchProfile = "demo" | "commercial" | "invalid";

export type LaunchEnv = Record<string, string | undefined>;

/** Variables que son herramientas de demo o simuladores: en `commercial` ninguna puede valer `true`. */
export const SIMULATOR_FLAGS = [
  "DEMO_LOGIN_ENABLED",
  "ENABLE_PAYMENT_SCENARIOS",
  "ENABLE_DESIGN_SYSTEM",
] as const;

export function launchProblems(env: LaunchEnv = process.env): string[] {
  const problems: string[] = [];
  const production = env.ONZA_ENV === "production";
  const demo = env.DEMO_MODE === "true";
  if (production && demo) problems.push("ONZA_ENV=production con DEMO_MODE=true: producción no puede llevar el modo demo.");
  if (production) {
    for (const flag of SIMULATOR_FLAGS)
      if (env[flag] === "true") problems.push(`${flag}=true: un simulador no puede estar encendido en producción.`);
    if (env.PAYMENT_PROVIDER !== "mock" && env.REAL_PAYMENTS_ENABLED !== "true")
      problems.push("PAYMENT_PROVIDER no es mock y los pagos reales no están habilitados: el proveedor real no existe.");
    if (env.REAL_PAYMENTS_ENABLED === "true")
      problems.push("REAL_PAYMENTS_ENABLED=true: no hay proveedor real implementado ni acuerdo con el adquirente (docs/pagos-bac.md).");
  }
  return problems;
}

export function launchProfile(env: LaunchEnv = process.env): LaunchProfile {
  if (launchProblems(env).length > 0) return "invalid";
  if (env.ONZA_ENV === "production") return "commercial";
  return "demo";
}

/**
 * ¿Está abierto el checkout? Solo en la demo (cobro simulado) o con un proveedor de pagos real habilitado. En el perfil comercial
 * está CERRADO mientras no exista el proveedor real (hoy nunca: falta el acuerdo con BAC, docs/pagos-bac.md). Un perfil inválido
 * también lo cierra. Es la decisión B1 «opción B»: no hay pedidos en producción con un cobro simulado.
 */
export function checkoutOpen(env: LaunchEnv = process.env): boolean {
  const profile = launchProfile(env);
  if (profile === "demo") return true;
  return false; // `commercial`: sin proveedor real implementado no se abre; `invalid`: nunca.
}
