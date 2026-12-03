// Configuración obligatoria para PUBLICAR un build (no para la CI, que compila con valores de prueba).
// Lo llama scripts/deploy/cf-build.mjs cuando ONZA_BUILD_TARGET=deploy. No imprime valores: solo qué regla falló.
import { publishableKeyProblems } from "./supabase-keys.mjs";

// Un proyecto Supabase alojado: https://<ref>.supabase.co, ref de 20 letras minúsculas.
const SUPABASE_URL = /^https:\/\/[a-z]{20}\.supabase\.co$/;
const COMMIT_SHA = /^[0-9a-f]{40}$/;

/** Problemas que impiden publicar. Vacía si el build puede subirse. */
export function deployBuildProblems(env) {
  const problems = [];
  const url = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  if (!url) problems.push("Falta NEXT_PUBLIC_SUPABASE_URL: sin ella la app muestra SUPABASE_NOT_CONFIGURED.");
  else if (!SUPABASE_URL.test(url))
    problems.push("NEXT_PUBLIC_SUPABASE_URL no es https://<ref>.supabase.co.");
  problems.push(...publishableKeyProblems(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY));
  if (!COMMIT_SHA.test(env.GITHUB_SHA ?? ""))
    problems.push("GITHUB_SHA no es un commit completo: /api/health quedaría con commit null.");
  return problems;
}
