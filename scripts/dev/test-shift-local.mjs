// Corre la simulación de una noche contra el simulador en memoria. Arrancá antes `npm run demo:local -- --scenarios`. No sirve contra bases alojadas: la prueba se niega si la base no es local.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { PUBLISHABLE_KEY, SERVICE_KEY } from "../local-shim/index.mjs";

const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
const result = spawnSync(process.execPath, [cli, "test", "tests/e2e/busy-shift.spec.ts", ...process.argv.slice(2)], {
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
