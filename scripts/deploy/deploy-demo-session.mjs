// Publica `main` en la demo desde una sesión de Claude Code (respaldo de deploy-demo.yml). Uso: npm run cf:deploy:demo:session
// 1) exige estar en origin/main con wrangler.*.jsonc correctos; 2) compila con la configuración pública de config/demo.public.json y el
// commit actual; 3) sube los assets a KV (la subida nativa falla detrás del proxy); 4) despliega con wrangler.session.jsonc.
// Las credenciales de Cloudflare las pone el proxy de la sesión o CLOUDFLARE_API_TOKEN/CLOUDFLARE_ACCOUNT_ID; nunca se imprimen.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { publicEnvProblems, PUBLIC_ENV_FILE } from "./load-public-env.mjs";

const config = JSON.parse(readFileSync(PUBLIC_ENV_FILE, "utf8"));
const problems = publicEnvProblems(config);
if (problems.length) {
  for (const problem of problems) console.error(`✗ ${problem}`);
  process.exit(1);
}
const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: config.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  GITHUB_SHA: sha,
  ONZA_BUILD_TARGET: "deploy",
  VERIFY_SUPABASE_KEY: "1",
  NODE_USE_ENV_PROXY: "1",
};
// Detrás del proxy de la sesión, wrangler no arranca sin un token en el entorno: va uno de relleno y el proxy pone el real.
if (process.env.HTTPS_PROXY && !env.CLOUDFLARE_API_TOKEN) env.CLOUDFLARE_API_TOKEN = "lo-reemplaza-el-proxy";
const run = (cmd, args, extra = {}) => execFileSync(cmd, args, { stdio: "inherit", env: { ...env, ...extra } });

run("node", ["scripts/deploy/assert-demo.mjs"]);
run("node", ["scripts/deploy/cf-build.mjs"]);
const kv = JSON.parse(
  readFileSync("wrangler.session.jsonc", "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n"),
).env.demo.kv_namespaces[0].id;
if (!env.CLOUDFLARE_ACCOUNT_ID) {
  // En un proceso hijo: el fetch de Node solo usa el proxy si NODE_USE_ENV_PROXY estaba puesto al arrancar.
  const lookup = `fetch("https://api.cloudflare.com/client/v4/accounts",{headers:process.env.CLOUDFLARE_API_TOKEN?{Authorization:"Bearer "+process.env.CLOUDFLARE_API_TOKEN}:{}}).then(r=>r.json()).then(j=>console.log(JSON.stringify((j.result??[]).map(a=>a.id))))`;
  const accounts = JSON.parse(execFileSync("node", ["-e", lookup], { encoding: "utf8", env }).trim().split("\n").at(-1));
  if (accounts.length !== 1) throw new Error("No se pudo deducir la cuenta de Cloudflare: definí CLOUDFLARE_ACCOUNT_ID.");
  env.CLOUDFLARE_ACCOUNT_ID = accounts[0];
}
run("node", ["scripts/deploy/upload-assets-kv.mjs"], { CF_KV_NAMESPACE_ID: kv });
run("npx", ["--no-install", "wrangler", "deploy", "-c", "wrangler.session.jsonc", "--env", "demo"]);
console.log(`✓ Publicado ${sha.slice(0, 7)}. Comprobá: curl -s https://onza-branch-preview.onza.workers.dev/api/health`);
