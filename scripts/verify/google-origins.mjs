// Comprueba en un navegador real que Google acepta el Client ID y el origen de cada portal (botón de Google Identity Services).
// Si Google responde «The given origin is not allowed for the given client ID», el origen falta en «Orígenes JavaScript
// autorizados» del cliente OAuth (o aún no se propagó: puede tardar de minutos a horas). Reintenta hasta ATTEMPTS veces.
// Uso: [URL_CLIENTES=… URL_NEGOCIOS=… URL_ADMIN=…] [ATTEMPTS=9] node scripts/verify-google-origins.mjs
import { chromium } from "playwright";
const proxyUrl = process.env.PW_PROXY ? (process.env.HTTPS_PROXY || process.env.https_proxy) : undefined;
const b = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, ...(proxyUrl ? { proxy: { server: proxyUrl } } : {}) });
const URLS = { admin: process.env.URL_ADMIN ?? "https://onza-admin-dev.onza.workers.dev", negocios: process.env.URL_NEGOCIOS ?? "https://onza-negocios-dev.onza.workers.dev", clientes: process.env.URL_CLIENTES ?? "https://onza-clientes-dev.onza.workers.dev" };
const paths = { admin: "/admin/acceso", negocios: "/panel/acceso", clientes: "/acceso" };
async function probe(portal) {
  const ctx = await b.newContext({ ignoreHTTPSErrors: !!proxyUrl, locale: "es-CR" });
  const p = await ctx.newPage(); const logs = []; let status = null;
  p.on("console", (m) => { if (/GSI_LOGGER/.test(m.text())) logs.push(m.text().slice(0, 120)); });
  p.on("response", (r) => { if (r.url().includes("accounts.google.com/gsi/button")) status = r.status(); });
  await p.goto(`${URLS[portal]}${paths[portal]}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await p.waitForTimeout(9000);
  await ctx.close();
  return { status, error: logs[0] ?? null };
}
const ATTEMPTS = Number(process.env.ATTEMPTS ?? 9);
let passed = false;
for (let i = 1; i <= ATTEMPTS; i++) {
  const r = await Promise.all(Object.keys(paths).map(async (k) => [k, await probe(k)]));
  const ok = r.every(([, v]) => v.status === 200 && !v.error);
  console.log(`intento ${i} (${new Date().toISOString().slice(11, 19)}Z): ` + r.map(([k, v]) => `${k}=${v.status}${v.error ? " ORIGEN NO PERMITIDO" : ""}`).join("  "));
  if (ok) { console.log("LISTO: Google acepta el Client ID y los tres orígenes"); passed = true; break; }
  await new Promise((res) => setTimeout(res, 60000));
}
await b.close();
process.exit(passed ? 0 : 1);
