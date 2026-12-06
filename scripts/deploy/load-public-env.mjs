// Carga la configuración PÚBLICA de la demo (URL de onza-dev y su clave publicable, config/demo.public.json) en el entorno de los
// pasos siguientes de GitHub Actions (vía $GITHUB_ENV). Con --print-env la imprime como líneas KEY=valor para un shell local.
//
// Por qué no vienen de variables del repositorio: GitHub imprime el valor de `vars.*` en la cabecera de cada paso, y el registro de
// este repositorio es público. El 2026-12-01 una variable con un token personal `sbp_…` quedó impresa en un log y compilada en la web
// (PEN-051). Un archivo versionado de solo valores públicos no depende de lo que alguien cargue en Settings, y esta guarda rechaza
// cualquier cosa que no sea la URL de onza-dev y una clave con forma de publicable. No imprime nunca el valor de la clave.
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ONZA_DEV_SUPABASE_URL } from "../lib/demo-deploy.mjs";
import { publishableKeyProblems } from "../lib/supabase-keys.mjs";

export const PUBLIC_ENV_FILE = "config/demo.public.json";

/** Problemas de la configuración pública (sin valores). Vacía si se puede usar. */
export function publicEnvProblems(config) {
  const problems = [];
  if (config?.NEXT_PUBLIC_SUPABASE_URL !== ONZA_DEV_SUPABASE_URL)
    problems.push("NEXT_PUBLIC_SUPABASE_URL no es la de onza-dev.");
  problems.push(...publishableKeyProblems(config?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY));
  const extra = Object.keys(config ?? {}).filter((k) => !k.startsWith("_") && !["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"].includes(k));
  if (extra.length) problems.push(`Variables no permitidas en la configuración pública: ${extra.join(", ")}.`);
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = JSON.parse(readFileSync(PUBLIC_ENV_FILE, "utf8"));
  const problems = publicEnvProblems(config);
  if (problems.length) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    process.exit(1);
  }
  const lines = `NEXT_PUBLIC_SUPABASE_URL=${config.NEXT_PUBLIC_SUPABASE_URL}\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY}\n`;
  if (process.argv.includes("--print-env")) {
    process.stdout.write(lines);
    process.exit(0);
  }
  const target = process.env.GITHUB_ENV;
  if (!target) {
    console.error("✗ GITHUB_ENV no está definido: este script solo se usa dentro de GitHub Actions.");
    process.exit(1);
  }
  appendFileSync(target, lines);
  console.log("✓ Configuración pública de la demo cargada (URL de onza-dev y clave publicable).");
}
