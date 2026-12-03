import { defineConfig } from "@playwright/test";
// E2E_BASE_URL apunta a una app que ya está corriendo (por ejemplo `npm run demo:local`): no se levanta otra.
const external = process.env.E2E_BASE_URL;
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: external ?? "http://127.0.0.1:3000", headless: true, channel: "chrome" },
  webServer: external ? undefined : {
    command: "npm run dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    // Simulated payment outcomes exist for these tests only.
    env: { ENABLE_PAYMENT_SCENARIOS: "true" },
  },
  reporter: "list",
});
