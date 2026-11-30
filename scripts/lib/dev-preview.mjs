// Reglas puras del despliegue de la vista previa de la rama de desarrollo (las usa scripts/deploy/assert-dev-preview.mjs).
// Objetivo: que este camino nunca pueda tocar production ni apuntar a una base que no sea onza-dev.

/** Ramas que pueden desplegar la vista previa. Tiene que coincidir con `on.push.branches` de deploy-dev-preview.yml. */
export const DEV_PREVIEW_BRANCHES = ["claude/serene-bohr-guegup"];
/** Proyecto Supabase de desarrollo (el mismo que fijan scripts/db/configure-hosted.mjs y configure-workers-secrets.mjs). */
export const ONZA_DEV_SUPABASE_URL = "https://ukdjuubekpanizcmppod.supabase.co";
/** Único entorno de Wrangler que despliega este camino. */
export const DEV_PREVIEW_WRANGLER_ENV = "branch-preview";

/** Devuelve la lista de problemas; vacía si el despliegue puede seguir. */
export function devPreviewProblems({ ref, supabaseUrl, publishableKey }) {
  const problems = [];
  const branch = (ref ?? "").replace(/^refs\/heads\//, "");
  if (!ref?.startsWith("refs/heads/") || !DEV_PREVIEW_BRANCHES.includes(branch))
    problems.push(
      `La rama "${branch || ref || "(vacía)"}" no puede desplegar la vista previa de desarrollo. Permitidas: ${DEV_PREVIEW_BRANCHES.join(", ")}.`,
    );
  if (supabaseUrl !== ONZA_DEV_SUPABASE_URL)
    problems.push(
      "NEXT_PUBLIC_SUPABASE_URL no apunta a onza-dev: la vista previa solo puede usar la base de desarrollo.",
    );
  if (!publishableKey)
    problems.push("Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  return problems;
}
