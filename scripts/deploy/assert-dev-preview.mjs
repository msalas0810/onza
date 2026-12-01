// Lo corre deploy-dev-preview.yml justo antes de desplegar. Frena si la rama o la base no son las de desarrollo.
// No imprime valores de variables: solo qué regla falló.
import { readFileSync } from "node:fs";
import { branchPreviewConfigProblems, devPreviewProblems, parseJsonc } from "../lib/dev-preview.mjs";

const problems = [
  ...devPreviewProblems({
    ref: process.env.GITHUB_REF,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  }),
  ...branchPreviewConfigProblems(parseJsonc(readFileSync("wrangler.jsonc", "utf8"))),
];
if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  process.exit(1);
}
// En Actions (VERIFY_SUPABASE_KEY=1): la clave tiene que ser aceptada por el proyecto. Una clave inválida compila una web rota.
if (process.env.VERIFY_SUPABASE_KEY === "1") {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" },
  }).catch(() => null);
  if (!response?.ok) {
    console.error(`✗ Supabase rechazó la clave publicable de la variable (HTTP ${response?.status ?? "sin respuesta"}). No se publica una web que no puede abrir sesión.`);
    process.exit(1);
  }
  console.log("✓ Supabase acepta la clave publicable.");
}
console.log("✓ Rama de desarrollo, base onza-dev y Worker onza-branch-preview confirmados.");
