// Lo corre deploy-demo.yml (y cf:deploy:demo:session) justo antes de publicar. Frena si la rama, la base o el Worker no son los
// de la demo. No imprime valores de variables: solo qué regla falló.
// En la sesión (sin GITHUB_REF) toma la rama de git y exige que coincida con origin/main.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { demoConfigProblems, demoProblems, parseJsonc } from "../lib/demo-deploy.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
let ref = process.env.GITHUB_REF;
if (!ref) {
  ref = `refs/heads/${git("rev-parse", "--abbrev-ref", "HEAD")}`;
  if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main")) {
    console.error("✗ HEAD no es origin/main: la demo solo publica lo que ya está en main (hacé git fetch y git checkout main).");
    process.exit(1);
  }
}
const configs = ["wrangler.jsonc", "wrangler.session.jsonc"].map((f) => parseJsonc(readFileSync(f, "utf8")));
const problems = [
  ...demoProblems({
    ref,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  }),
  ...configs.flatMap(demoConfigProblems),
];
if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  process.exit(1);
}
// La clave tiene que ser aceptada por el proyecto: una clave inválida compila una web rota.
if (process.env.VERIFY_SUPABASE_KEY === "1") {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "" },
  }).catch(() => null);
  if (!response?.ok) {
    console.error(`✗ Supabase rechazó la clave publicable (HTTP ${response?.status ?? "sin respuesta"}). No se publica una web que no puede abrir sesión.`);
    process.exit(1);
  }
  console.log("✓ Supabase acepta la clave publicable.");
}
console.log("✓ Rama main, base onza-dev y Worker de la demo confirmados.");
