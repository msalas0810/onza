import { publishableKeyProblems } from "./supabase-keys.mjs";

// Reglas puras del despliegue de la vista previa de la rama de desarrollo (las usa scripts/deploy/assert-dev-preview.mjs).
// Objetivo: que este camino nunca pueda tocar production ni apuntar a una base que no sea onza-dev.

/**
 * ÚNICA rama que puede desplegar la vista previa. Antes era el prefijo `claude/**` (cualquier sesión de Claude Code publicaba con el
 * token de Cloudflare); ahora es una rama concreta. Otras ramas de trabajo se integran en esta para verse en la vista previa.
 * Tiene que coincidir con `on.push.branches` y con el `if` del job `deploy` de deploy-dev-preview.yml (lo comprueba una prueba),
 * y con la regla *Deployment branches* del environment `branch-preview`.
 */
export const DEV_PREVIEW_BRANCH = "claude/serene-bohr-guegup";
export const isDevPreviewBranch = (branch) => branch === DEV_PREVIEW_BRANCH;
/** Proyecto Supabase de desarrollo (el mismo que fijan scripts/db/configure-hosted.mjs y configure-workers-secrets.mjs). */
export const ONZA_DEV_SUPABASE_URL = "https://ukdjuubekpanizcmppod.supabase.co";
/** Único entorno de Wrangler que despliega este camino. */
export const DEV_PREVIEW_WRANGLER_ENV = "branch-preview";

/** Devuelve la lista de problemas; vacía si el despliegue puede seguir. */
export function devPreviewProblems({ ref, supabaseUrl, publishableKey }) {
  const problems = [];
  const branch = (ref ?? "").replace(/^refs\/heads\//, "");
  if (!ref?.startsWith("refs/heads/") || !isDevPreviewBranch(branch))
    problems.push(
      `La rama "${branch || ref || "(vacía)"}" no puede desplegar la vista previa de desarrollo. Permitida: ${DEV_PREVIEW_BRANCH}.`,
    );
  if (supabaseUrl !== ONZA_DEV_SUPABASE_URL)
    problems.push(
      "NEXT_PUBLIC_SUPABASE_URL no apunta a onza-dev: la vista previa solo puede usar la base de desarrollo.",
    );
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

/** Problemas del entorno branch-preview de wrangler.jsonc: nombre propio, pagos simulados y sin acceso demo de un clic. */
export function branchPreviewConfigProblems(config) {
  const env = config?.env?.[DEV_PREVIEW_WRANGLER_ENV];
  if (!env)
    return [`wrangler.jsonc no define el entorno ${DEV_PREVIEW_WRANGLER_ENV}.`];
  const problems = [];
  if (env.name !== "onza-branch-preview")
    problems.push(
      `El entorno ${DEV_PREVIEW_WRANGLER_ENV} publicaría "${env.name}" en vez de onza-branch-preview.`,
    );
  if ((env.services ?? []).some((s) => s.service !== "onza-branch-preview"))
    problems.push("WORKER_SELF_REFERENCE apunta a otro Worker.");
  const vars = env.vars ?? {};
  if (
    vars.REAL_PAYMENTS_ENABLED !== "false" ||
    vars.PAYMENT_PROVIDER !== "mock"
  )
    problems.push(
      "La vista previa tiene que usar pagos simulados (PAYMENT_PROVIDER=mock, REAL_PAYMENTS_ENABLED=false).",
    );
  if (vars.DEMO_LOGIN_ENABLED === "true")
    problems.push("DEMO_LOGIN_ENABLED es solo del sandbox.");
  return problems;
}
