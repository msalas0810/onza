import { publishableKeyProblems } from "./supabase-keys.mjs";

// Reglas puras del despliegue de la demo estable (las usan scripts/deploy/assert-demo.mjs y tests/scripts/demo-deploy.test.ts).
// Objetivo: que este camino solo publique `main`, solo en el Worker de la demo, solo contra onza-dev y con pagos simulados.

/** ÚNICA rama que publica la demo. Coincide con `on.push.branches` y con el `if` del job `deploy` de deploy-demo.yml. */
export const DEMO_BRANCH = "main";
export const isDemoBranch = (branch) => branch === DEMO_BRANCH;
/** Proyecto Supabase de la demo (el mismo que fijan scripts/db/configure-hosted.mjs y configure-workers-secrets.mjs). */
export const ONZA_DEV_SUPABASE_URL = "https://ukdjuubekpanizcmppod.supabase.co";
/** Único entorno de Wrangler que despliega este camino y su Worker (nombre histórico: guarda los secretos de la app). */
export const DEMO_WRANGLER_ENV = "demo";
export const DEMO_WORKER = "onza-branch-preview";
export const DEMO_URL = `https://${DEMO_WORKER}.onza.workers.dev`;

/** Devuelve la lista de problemas; vacía si el despliegue puede seguir. */
export function demoProblems({ ref, supabaseUrl, publishableKey }) {
  const problems = [];
  const branch = (ref ?? "").replace(/^refs\/heads\//, "");
  if (!ref?.startsWith("refs/heads/") || !isDemoBranch(branch))
    problems.push(`La rama "${branch || ref || "(vacía)"}" no puede publicar la demo. Permitida: ${DEMO_BRANCH}.`);
  if (supabaseUrl !== ONZA_DEV_SUPABASE_URL)
    problems.push("NEXT_PUBLIC_SUPABASE_URL no apunta a onza-dev: la demo solo puede usar esa base.");
  problems.push(...publishableKeyProblems(publishableKey));
  return problems;
}

/** Quita los comentarios de línea de un JSONC (los de wrangler.jsonc empiezan la línea; no toca "https://" dentro de cadenas). */
export function parseJsonc(text) {
  return JSON.parse(
    text
      .split("\n")
      .filter((line) => !line.trim().startsWith("//"))
      .join("\n"),
  );
}

/** Problemas del entorno `demo` de un wrangler*.jsonc: Worker propio, pagos simulados, sin acceso de un clic ni social. */
export function demoConfigProblems(config) {
  const env = config?.env?.[DEMO_WRANGLER_ENV];
  if (!env) return [`El archivo de Wrangler no define el entorno ${DEMO_WRANGLER_ENV}.`];
  const problems = [];
  if (env.name !== DEMO_WORKER) problems.push(`El entorno ${DEMO_WRANGLER_ENV} publicaría "${env.name}" en vez de ${DEMO_WORKER}.`);
  if ((env.services ?? []).some((s) => s.service !== DEMO_WORKER)) problems.push("WORKER_SELF_REFERENCE apunta a otro Worker.");
  const vars = env.vars ?? {};
  if (vars.REAL_PAYMENTS_ENABLED !== "false" || vars.PAYMENT_PROVIDER !== "mock")
    problems.push("La demo tiene que usar pagos simulados (PAYMENT_PROVIDER=mock, REAL_PAYMENTS_ENABLED=false).");
  if (vars.DEMO_LOGIN_ENABLED === "true") problems.push("DEMO_LOGIN_ENABLED es solo del demo local.");
  if (vars.ONZA_SOCIAL === "true") problems.push("La demo publica `main`: lo social se prueba en `dev`.");
  if (vars.ONZA_REWARDS_PILOT === "true") problems.push("El piloto de recompensas es un prototipo local: no se publica en la demo.");
  return problems;
}
