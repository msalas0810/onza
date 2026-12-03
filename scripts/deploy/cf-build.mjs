// Build para Cloudflare Workers. Usar SIEMPRE este script (npm run cf:build), nunca `opennextjs-cloudflare build` solo:
// 1) compila con OpenNext; 2) saca del bundle las variables que no son NEXT_PUBLIC_*; 3) falla si queda algún secreto;
// 4) mide el Worker comprimido y falla si pasa el tope del plan Free; 5) con ONZA_BUILD_TARGET=deploy exige la configuración pública.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  gzipKib,
  leakedSecretKeys,
  publicOnlyNextEnv,
  secretEntries,
} from "../lib/worker-env.mjs";
import { secretShapedSupabaseKey, secretsInText } from "../lib/supabase-keys.mjs";
import { deployBuildProblems } from "../lib/build-config.mjs";

const FREE_PLAN_KIB = 3 * 1024;
const OUT = ".open-next";

// Ante cualquier error antes de terminar la revisión, no queda en disco un bundle que alguien pueda desplegar.
let checked = false;
process.on("exit", () => {
  if (!checked) rmSync(OUT, { recursive: true, force: true });
});

// Una variable NEXT_PUBLIC_* se compila dentro del JavaScript público. Si la clave «publicable» es en realidad un secreto,
// se corta antes de compilar (y sin imprimir el valor). Vale para TODO build, se publique o no.
const publishableShape = secretShapedSupabaseKey(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
if (publishableShape) {
  console.error(
    `✗ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contiene un ${publishableShape}: iría al JavaScript público. Revocalo y cargá la clave publicable (sb_publishable_…).`,
  );
  process.exit(1);
}

// Además, un build que se va a PUBLICAR no sale sin configuración obligatoria: sin Supabase la app muestra SUPABASE_NOT_CONFIGURED.
if (process.env.ONZA_BUILD_TARGET === "deploy") {
  const problems = deployBuildProblems(process.env);
  if (problems.length) {
    for (const problem of problems) console.error(`✗ ${problem}`);
    process.exit(1);
  }
  console.log("✓ Configuración obligatoria del despliegue presente (Supabase y commit).");
}

execFileSync("npx", ["--no-install", "opennextjs-cloudflare", "build"], {
  stdio: "inherit",
});

const envFile = join(OUT, "cloudflare", "next-env.mjs");
writeFileSync(envFile, publicOnlyNextEnv(readFileSync(envFile, "utf8")));

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.isFile() ? [path] : [];
  });

// De la terminal (CI) solo los secretos de la app: hay tokens ajenos que no viajan en el bundle.
const fromShell = secretEntries(
  Object.entries(process.env)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n"),
).filter(({ key }) => /^(SUPABASE|PICKUP|DEMO|CLOUDFLARE)_/.test(key));
const secrets = [
  ...readdirSync(".")
    .filter(
      (name) => /^(\.env|\.dev\.vars)/.test(name) && name !== ".env.example",
    )
    .flatMap((name) => secretEntries(readFileSync(name, "utf8"))),
  ...fromShell,
];

const leaks = [];
for (const path of walk(OUT)) {
  if (/(^|\/)(\.env|\.dev\.vars)[^/]*$/.test(path)) {
    rmSync(path);
    continue;
  }
  const content = readFileSync(path, "utf8");
  const keys = [...leakedSecretKeys(content, secrets), ...secretsInText(content)];
  if (keys.length) leaks.push(`${path}: ${[...new Set(keys)].join(", ")}`);
}
if (leaks.length) {
  console.error(
    `✗ Hay secretos dentro del bundle (se borró ${OUT}; no se imprimen los valores):\n${leaks.join("\n")}`,
  );
  process.exit(1);
}
if (!existsSync(join(OUT, "worker.js")))
  throw new Error("Falta .open-next/worker.js");
checked = true;
console.log(`✓ Bundle sin secretos (${secrets.length} valores buscados)`);

const size = gzipKib(
  execFileSync(
    "npx",
    ["--no-install", "wrangler", "deploy", "--dry-run", "--env", "preview"],
    { encoding: "utf8" },
  ),
);
console.log(
  `Worker comprimido: ${size} KiB de ${FREE_PLAN_KIB} KiB (plan Free)`,
);
if (size > FREE_PLAN_KIB) {
  console.error(
    "✗ El Worker no entra en el plan Free. No subir de plan sin aprobación del dueño.",
  );
  process.exit(1);
}
