// Lo corre deploy-dev-preview.yml justo antes de desplegar. Frena si la rama o la base no son las de desarrollo.
// No imprime valores de variables: solo qué regla falló.
import { devPreviewProblems } from "../lib/dev-preview.mjs";

const problems = devPreviewProblems({
  ref: process.env.GITHUB_REF,
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
});
if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  process.exit(1);
}
console.log("✓ Rama de desarrollo y base onza-dev confirmadas.");
