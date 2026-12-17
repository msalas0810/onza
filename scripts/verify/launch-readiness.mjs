#!/usr/bin/env node
/**
 * Verificación de lanzamiento, de caja negra y con SESIÓN LIMPIA (contexto de navegador nuevo, sin cookies ni almacenamiento).
 *
 *   node scripts/verify/launch-readiness.mjs --config                      # solo reglas: wrangler.jsonc, entorno production
 *   BASE=https://… node scripts/verify/launch-readiness.mjs [--expect demo|commercial] [--local] [--out carpeta]
 *
 * Qué comprueba (no compra nada, no activa pagos y no crea pedidos):
 *   1. /api/health: configurado, pagos «mock_only», commit y perfil (demo | commercial | invalid).
 *   2. Rutas de simulador o de herramientas: /interno, /design-system y /api/demo-session responden 404 a una sesión limpia.
 *   3. Recorrido público: Explorar → local → «Agregar» → carrito → checkout, con el aviso de cobro simulado visible y sin campos
 *      de tarjeta (número, vencimiento, CVV) ni marcos de un procesador de pagos.
 *   4. Acceso público: /acceso y /equipo/acceso cargan; el equipo no ofrece contraseña si el perfil es commercial.
 *   5. Cabeceras de seguridad básicas.
 * El invitado se crea con el botón «Continuar como invitado» (una sesión anónima en Auth; nada más se escribe).
 * Los pedidos reales de prueba solo se hacen en el simulador local (scripts/design/flow.mjs, tests/e2e).
 * Salida: ✓/✗ por control y, al final, un JSON con el resumen. Código de salida distinto de 0 si algo falla.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseJsonc, productionConfigProblems } from "../lib/launch-gate.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
let fails = 0;
const results = [];
const ok = (cond, message, extra = "") => {
  console.log(`${cond ? "✓" : "✗"} ${message}${extra ? ` — ${extra}` : ""}`);
  results.push({ ok: !!cond, message, extra });
  if (!cond) fails++;
};

if (flag("--config")) {
  const problems = productionConfigProblems(parseJsonc(readFileSync("wrangler.jsonc", "utf8")));
  ok(problems.length === 0, "wrangler.jsonc · production sin modo demo, simuladores ni pagos reales", problems.join(" | "));
  console.log(fails ? `\n${fails} control(es) fallaron` : "\nTodo en orden");
  process.exit(fails ? 1 : 0);
}

const BASE = (process.env.BASE ?? "https://onza-branch-preview.onza.workers.dev").replace(/\/$/, "");
const EXPECT = opt("--expect", "demo");
const OUT = opt("--out", "");
if (OUT) mkdirSync(OUT, { recursive: true });
const { launch } = await import("../design/lib.mjs");

async function get(path, init) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(BASE + path, { redirect: "manual", ...init }).catch(() => null);
    if (r && r.status < 500) return r;
    await new Promise((res) => setTimeout(res, 1500));
  }
  return null;
}

// 1. Salud y perfil
const health = await get("/api/health");
const body = health ? await health.json().catch(() => null) : null;
ok(health?.status === 200 && body?.status === "configured", "/api/health: configurado", JSON.stringify(body));
ok(body?.payments === "mock_only", "/api/health: pagos «mock_only» (no hay proveedor real)");
if (flag("--local")) console.log("· --local: no se exige el commit compilado (solo lo fijan los despliegues hechos por CI)");
else ok(/^[0-9a-f]{40}$/.test(body?.commit ?? ""), "/api/health: informa el commit publicado", body?.commit?.slice(0, 7) ?? "sin commit");
if (body && "profile" in body) ok(body.profile === EXPECT, `/api/health: perfil «${EXPECT}»`, String(body.profile));
else console.log(`· /api/health no informa «profile» (versión anterior a este candidato): se omite el control de perfil`);
ok(!/sbp_|sb_secret_|service_role|eyJ/.test(JSON.stringify(body)), "/api/health: sin secretos");

// 2. Rutas de simulador o herramientas
for (const path of ["/interno", "/design-system"]) {
  const r = await get(path);
  ok(r?.status === 404, `${path} no existe para una sesión limpia`, `HTTP ${r?.status ?? "sin respuesta"}`);
}
const demoSession = await get("/api/demo-session", { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: "{}" });
ok(demoSession?.status === 404, "/api/demo-session (acceso de un clic) no existe para una sesión limpia", `HTTP ${demoSession?.status ?? "sin respuesta"}`);
const gate = await get("/admin/pedidos");
ok([302, 307, 308, 404].includes(gate?.status ?? 0), "/admin/pedidos (Mega Admin) no sirve contenido a una sesión limpia", `HTTP ${gate?.status}`);

// 5. Cabeceras
const home = await get("/acceso");
const headers = home ? Object.fromEntries(home.headers) : {};
ok(headers["x-content-type-options"] === "nosniff", "cabecera X-Content-Type-Options: nosniff");
ok(!!headers["content-security-policy"] || !!headers["x-frame-options"], "cabecera CSP o X-Frame-Options presente");
ok(!headers["x-powered-by"], "sin cabecera X-Powered-By");

// 3-4. Recorrido público con sesión limpia
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, reducedMotion: "reduce", storageState: { cookies: [], origins: [] } });
const page = await ctx.newPage();
const errors = [];
const frames = new Set();
page.on("pageerror", (e) => errors.push(e.message));
page.on("framenavigated", (f) => { if (f.parentFrame()) frames.add(new URL(f.url(), BASE).host); });
const go = async (path) => { for (let i = 0; i < 3; i++) { const r = await page.goto(BASE + path, { waitUntil: "load" }).catch(() => null); if (r && r.status() < 500) return r; await page.waitForTimeout(1500); } return null; };
const snap = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.png` }); };

await go("/");
await page.waitForTimeout(1200);
const guest = page.getByText("Continuar como invitado").first();
if (await guest.count()) { await guest.click(); await page.waitForTimeout(2500); }
const rows = page.locator("a[href^='/v/']");
await rows.first().waitFor({ timeout: 20000 }).catch(() => null);
const venueCount = await rows.count();
ok(venueCount >= 1, "Explorar lista locales", String(venueCount));
const names = (await rows.allInnerTexts()).map((t) => t.split("\n").map((l) => l.trim()).find((l) => l.length > 2) ?? "").filter(Boolean);
console.log(`· Locales visibles: ${names.join(", ")}`);
await snap("1-explorar");
if (venueCount >= 1) {
  await rows.first().click();
  await page.waitForURL(/\/v\//);
  await page.waitForTimeout(1500);
  await snap("2-local");
  const add = page.getByRole("button", { name: /^Agregar/ }).first();
  ok((await add.count()) >= 1, "la carta ofrece «Agregar»");
  if ((await add.count()) >= 1) {
    await add.click();
    await page.waitForTimeout(900);
    await go("/cart");
    await page.waitForTimeout(1000);
    await snap("3-carrito");
    await go("/checkout");
    await page.waitForTimeout(1500);
    await snap("4-checkout");
    const text = await page.locator("body").innerText();
    if (EXPECT === "commercial") {
      ok(/Pedidos próximamente/.test(text), "perfil comercial: el checkout está CERRADO («Pedidos próximamente»)");
      ok((await page.getByRole("button", { name: /^Pedir/ }).count()) === 0, "perfil comercial: no hay botón «Pedir»");
      ok(!/Demostración/.test(text), "perfil comercial: ningún rótulo de «Demostración»");
    } else {
      ok(/Demostración: Onza no cobra|Cobro simulado: Onza no cobra/.test(text), "checkout: el cobro simulado está identificado como tal", (text.match(/(Demostración|Cobro simulado)[^.]*\./) ?? [""])[0]);
    }
    const cardInputs = await page.locator("input[autocomplete^='cc-'], input[name*='card' i], input[name*='cvv' i], input[name*='cvc' i], input[placeholder*='tarjeta' i]").count();
    ok(cardInputs === 0, "checkout: ningún campo de tarjeta (número, vencimiento, CVV)", String(cardInputs));
    const foreign = [...frames].filter((host) => host !== new URL(BASE).host && host !== "accounts.google.com"); // Google solo dibuja el botón de acceso
    ok(foreign.length === 0, "checkout: sin marcos externos de un procesador de pagos", foreign.join(","));
  }
}
for (const path of ["/acceso", "/equipo/acceso"]) {
  const r = await go(path);
  await page.waitForTimeout(700);
  ok(r?.status() === 200, `${path} carga`, `HTTP ${r?.status()}`);
  const t = await page.locator("body").innerText();
  if (path === "/equipo/acceso") {
    const password = await page.locator("input[type='password']").count();
    if (EXPECT === "commercial") ok(password === 0, "perfil comercial: el equipo no ve el acceso con contraseña (solo Google)", String(password));
    else console.log(`· ${path}: ${password ? "ofrece contraseña del equipo (demo)" : "solo Google"}`);
  }
  if (EXPECT === "commercial") ok(!/Acceso de demostración|onza\.test/.test(t), `${path}: sin rastros de acceso de demostración`);
}
ok(errors.length === 0, "sin errores de página en el recorrido", errors.slice(0, 2).join(" | "));
await browser.close();

const summary = { base: BASE, expect: EXPECT, commit: body?.commit ?? null, profile: body?.profile ?? null, venues: names, passed: results.filter((r) => r.ok).length, failed: fails };
console.log(`\n${JSON.stringify(summary)}`);
if (OUT) writeFileSync(`${OUT}/resumen.json`, JSON.stringify({ ...summary, results }, null, 2));
console.log(fails ? `${fails} control(es) fallaron` : "Todo en orden");
process.exit(fails ? 1 : 0);
