// Corre contra el simulador en memoria la noche cargada (o la prueba que se pase como primer argumento, por ejemplo la del mapa social). Arrancá antes `npm run demo:local -- --scenarios` (social: `-- --social`). No sirve contra bases alojadas: la prueba se niega si la base no es local.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { PUBLISHABLE_KEY, SERVICE_KEY } from "../local-shim/index.mjs";

const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
const [first, ...rest] = process.argv.slice(2);
const args = first?.endsWith(".spec.ts") ? [first, ...rest] : ["tests/e2e/busy-shift.spec.ts", ...process.argv.slice(2)];
const result = spawnSync(process.execPath, [cli, "test", ...args], {
  stdio: "inherit",
  env: {
    ...process.env,
    E2E_LIVE: "true",
    E2E_SHIM: "true",
    E2E_BASE_URL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100",
    NEXT_PUBLIC_SUPABASE_URL: process.env.SHIM_URL ?? "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
  },
});
process.exit(result.status ?? 1);
