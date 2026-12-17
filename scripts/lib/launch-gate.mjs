// Reglas puras del perfil comercial («production» de wrangler.jsonc). Las usan scripts/verify/launch-readiness.mjs y
// tests/scripts/launch-gate.test.ts. Reflejan src/lib/launch-profile.ts (una prueba compara ambas con los mismos casos).
// Un entorno `production` jamás puede llevar modo demo, simuladores ni un proveedor de pagos que no existe.
import { parseJsonc } from "./demo-deploy.mjs";

export const SIMULATOR_FLAGS = ["DEMO_LOGIN_ENABLED", "ENABLE_PAYMENT_SCENARIOS", "ENABLE_DESIGN_SYSTEM"];

/** Problemas de un conjunto de variables que dicen ser de producción. Vacío = coherente con el perfil comercial. */
export function productionVarProblems(vars = {}) {
  const problems = [];
  if (vars.ONZA_ENV !== "production") problems.push(`ONZA_ENV debe ser "production" (es ${JSON.stringify(vars.ONZA_ENV ?? null)}).`);
  if (vars.DEMO_MODE === "true") problems.push("DEMO_MODE=true: producción no puede llevar el modo demo.");
  for (const flag of SIMULATOR_FLAGS) if (vars[flag] === "true") problems.push(`${flag}=true: un simulador no puede estar encendido.`);
  if (vars.PAYMENT_PROVIDER !== "mock") problems.push("PAYMENT_PROVIDER distinto de mock: no existe proveedor real implementado.");
  if (vars.REAL_PAYMENTS_ENABLED !== "false") problems.push("REAL_PAYMENTS_ENABLED debe ser false hasta tener acuerdo, manual y sandbox del adquirente.");
  if (vars.ONZA_SOCIAL === "true") problems.push("ONZA_SOCIAL=true: lo social vive en dev.");
  return problems;
}

/** Problemas del entorno `production` de un wrangler*.jsonc (ya parseado). */
export function productionConfigProblems(config) {
  const env = config?.env?.production;
  if (!env) return ["El archivo de Wrangler no define el entorno production."];
  const problems = [];
  if (env.name !== "onza") problems.push(`production publicaría "${env.name}" en vez de onza.`);
  if ((env.services ?? []).some((s) => s.service !== "onza")) problems.push("WORKER_SELF_REFERENCE de production apunta a otro Worker.");
  problems.push(...productionVarProblems(env.vars ?? {}));
  return problems;
}

export { parseJsonc };
