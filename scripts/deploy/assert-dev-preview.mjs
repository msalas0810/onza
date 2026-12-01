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
console.log("✓ Rama de desarrollo, base onza-dev y Worker onza-branch-preview confirmados.");
