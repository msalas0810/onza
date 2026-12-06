// Verificación de extremo a extremo de la vista previa publicada (la demo: Worker onza-branch-preview, publicado desde main), con un navegador real y sesiones reales.
// Es de caja negra: solo habla HTTP con la Preview y con Supabase (onza-dev) como lo haría una persona. No escribe secretos.
//
// Uso:
//   BASE=https://onza-branch-preview.onza.workers.dev EXPECT_COMMIT=<sha> node scripts/verify/preview.mjs [carpeta-de-capturas]
//   (detrás de un proxy, anteponer NODE_USE_ENV_PROXY=1 y PLAYWRIGHT_CHROMIUM=/ruta/al/chromium)
// Credenciales opcionales (si faltan, esa parte se omite y se dice):
//   QA_CUSTOMER_EMAIL / QA_CUSTOMER_PASSWORD   cuenta de cliente con correo
//   QA_STAFF_EMAIL / QA_STAFF_PASSWORD         cuenta de barra con membresía en QA_VENUE_SLUG (por defecto patio-central)
// Fases: A salud y commit · B puertas (404 para quien no es operador) · C invitado · D cliente con correo, barra, pago simulado y puntos.
import { mkdirSync } from "node:fs";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { createServerClient } from "@supabase/ssr";

const BASE = (process.env.BASE ?? "https://onza-branch-preview.onza.workers.dev").replace(/\/$/, "");
const OUT = process.argv[2] ?? "capturas-preview";
const SLUG = process.env.QA_VENUE_SLUG ?? "patio-central";
const { NEXT_PUBLIC_SUPABASE_URL: SUPABASE, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE } = JSON.parse(readFileSync("config/demo.public.json", "utf8"));
mkdirSync(OUT, { recursive: true });

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || !detail ? "" : `  → ${detail}`}`);
  if (!ok) failures++;
};
const note = (text) => console.log(`· ${text}`);

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const violations = [];
const newContext = (viewport = { width: 390, height: 844 }) =>
  browser.newContext({ viewport, deviceScaleFactor: 1 }).then((context) => {
    context.on("page", (page) => {
      page.on("console", (m) => /Content Security Policy|Refused to (load|connect|execute)/i.test(m.text()) && violations.push(m.text().slice(0, 140)));
    });
    return context;
  });

// ---------------------------------------------------------------- A. Salud y commit publicado
{
  const response = await fetch(`${BASE}/api/health`, { cache: "no-store" });
  const health = await response.json().catch(() => ({}));
  check("A · /api/health responde configurado y con pagos simulados", response.ok && health.status === "configured" && health.payments === "mock_only", JSON.stringify(health));
  if (process.env.EXPECT_COMMIT)
    check(`A · el commit publicado es el esperado (${process.env.EXPECT_COMMIT.slice(0, 7)})`, health.commit === process.env.EXPECT_COMMIT, `publicado=${String(health.commit).slice(0, 7)}`);
  else note(`commit publicado: ${health.commit ? String(health.commit).slice(0, 7) : "no informado (build sin GITHUB_SHA)"}`);
}

// ---------------------------------------------------------------- B. Puertas: nada del panel se ve sin ser el operador
{
  const anonymous = await newContext();
  const gets = ["/admin", "/admin/empresas", "/admin/pedidos", "/admin/historial", "/admin/clientes", "/admin/finanzas", "/api/platform-admin/data?view=overview", "/api/platform-admin/drafts", "/equipo"];
  const open = [];
  for (const path of gets) {
    const status = (await anonymous.request.get(`${BASE}${path}`, { maxRedirects: 0 })).status();
    if (status !== 404) open.push(`${path}→${status}`);
  }
  const post = (await anonymous.request.post(`${BASE}/api/platform-admin/commands`, { headers: { origin: BASE, "content-type": "application/json" }, data: "{}" })).status();
  if (post !== 404) open.push(`POST commands→${post}`);
  check("B · sin sesión, el Mega Admin y su API responden 404", open.length === 0, open.join(", "));
  await anonymous.close();
}

// ---------------------------------------------------------------- C. Acceso y pedido como invitado (pago simulado)
async function placeOrder(page, label) {
  await page.goto(`${BASE}/v/${SLUG}`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Agregar", exact: true }).first().click();
  await page.goto(`${BASE}/checkout`, { waitUntil: "networkidle" });
  await page.getByRole("checkbox").nth(0).check();
  await page.getByRole("checkbox").nth(1).check();
  const submitted = page.waitForRequest((r) => r.url().endsWith("/api/commands") && r.method() === "POST");
  await page.getByRole("button", { name: /^Pedir/ }).click();
  await submitted;
  const badge = page.locator(".badge", { hasText: "Recibido · esperando al local" });
  await badge.waitFor({ timeout: 45000 }).catch(() => undefined);
  const ok = await badge.isVisible();
  check(`${label} · el pedido queda «Recibido · esperando al local»`, ok, page.url());
  return ok ? new URL(page.url()).pathname.split("/").at(-1) : null;
}
{
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/acceso`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000);
  check("C · /acceso muestra Google (iframe) sin el aviso «origin is not allowed»", (await page.locator("iframe").count()) >= 1 && (await page.getByText(/origin is not allowed/i).count()) === 0);
  await page.screenshot({ path: `${OUT}/acceso-390.png` });
  await page.getByRole("button", { name: "Continuar como invitado" }).click();
  await page.waitForURL((u) => u.pathname === "/", { timeout: 20000 }).catch(() => undefined);
  await page.locator('a[href^="/v/"]').first().waitFor({ timeout: 20000 }).catch(() => undefined);
  const venues = await page.locator('a[href^="/v/"]').count();
  check("C · el invitado entra y ve los locales", venues >= 3, `${venues} enlaces a locales`);
  const id = await placeOrder(page, "C · invitado");
  if (id) {
    await page.screenshot({ path: `${OUT}/pedido-invitado-390.png` });
    await page.getByRole("button", { name: /^Cancelar pedido/ }).first().click();
    await page.getByRole("button", { name: "Sí, cancelar pedido" }).click();
    const canceled = await page.locator(".badge", { hasText: "Cancelado" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    check("C · el invitado cancela su pedido y queda «Cancelado»", canceled);
  }
  await context.close();
}

// ---------------------------------------------------------------- D. Cliente con correo → barra → pago simulado → puntos
const customer = { email: process.env.QA_CUSTOMER_EMAIL, password: process.env.QA_CUSTOMER_PASSWORD };
const staff = { email: process.env.QA_STAFF_EMAIL, password: process.env.QA_STAFF_PASSWORD };
if (!customer.email || !customer.password) note("D omitida: faltan QA_CUSTOMER_EMAIL/QA_CUSTOMER_PASSWORD");
else {
  const context = await newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/acceso`, { waitUntil: "networkidle" });
  await page.getByText("Continuar con correo").first().click();
  await page.locator('input[autocomplete="username"]').fill(customer.email);
  await page.locator('input[autocomplete="current-password"]').fill(customer.password);
  await page.getByRole("button", { name: "Continuar", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/acceso"), { timeout: 30000 }).catch(() => undefined);
  check("D · el cliente inicia sesión con correo", !page.url().includes("/acceso"), page.url().replace(BASE, ""));
  await page.goto(`${BASE}/cuenta`, { waitUntil: "networkidle" });
  check("D · /cuenta muestra al cliente (sesión de cuenta, no de invitado)", (await page.getByRole("button", { name: /Cerrar sesión/ }).count()) > 0);
  const orderId = await placeOrder(page, "D · cliente");
  await page.screenshot({ path: `${OUT}/pedido-cliente-390.png` });

  if (orderId && staff.email && staff.password) {
    // Sesión de barra con las mismas cookies que dejaría el navegador (formato de @supabase/ssr).
    const jar = [];
    const auth = createServerClient(SUPABASE, PUBLISHABLE, { cookies: { getAll: () => [], setAll: (v) => jar.push(...v) } });
    const { error } = await auth.auth.signInWithPassword({ email: staff.email, password: staff.password });
    check("D · la barra inicia sesión", !error, error?.code ?? error?.message);
    if (!error) {
      const host = new URL(BASE).hostname;
      const staffContext = await newContext({ width: 1280, height: 900 });
      await staffContext.addCookies(jar.map(({ name, value }) => ({ name, value, domain: host, path: "/", secure: true, sameSite: "Lax" })));
      const headers = { origin: BASE, "content-type": "application/json" };
      const code = (await page.getByRole("heading", { level: 1 }).first().textContent().catch(() => ""))?.trim() ?? "";
      const venueId = (await (await fetch(`${SUPABASE}/rest/v1/venues?slug=eq.${SLUG}&select=id`, { headers: { apikey: PUBLISHABLE } })).json())[0]?.id;
      const staffPage = await staffContext.newPage();
      await staffPage.goto(`${BASE}/staff/${venueId}`, { waitUntil: "networkidle" });
      const card = staffPage.locator("article.ocard", { hasText: code });
      const seen = await card.waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      check(`D · la cola de la barra muestra el pedido ${code}`, seen, staffPage.url().replace(BASE, ""));
      await staffPage.screenshot({ path: `${OUT}/barra-cola-1280.png` });
      // Permisos: ni la barra ni el cliente (con sesión real) son el operador: el Mega Admin y su API responden 404 para ambos.
      for (const [who, ctx] of [["la barra", staffContext], ["el cliente", context]]) {
        const leaks = [];
        for (const path of ["/admin", "/admin/empresas", "/admin/pedidos", "/admin/historial", "/admin/clientes", "/admin/finanzas", "/api/platform-admin/data?view=overview", "/api/platform-admin/drafts"]) {
          const status = (await ctx.request.get(`${BASE}${path}`, { maxRedirects: 0 })).status();
          if (status !== 404) leaks.push(`${path}→${status}`);
        }
        const status = (await ctx.request.post(`${BASE}/api/platform-admin/commands`, { headers, data: "{}" })).status();
        if (status !== 404) leaks.push(`POST commands→${status}`);
        check(`D · con sesión, ${who} no ve nada del Mega Admin (404)`, leaks.length === 0, leaks.join(", "));
      }
      const post = async (data) => (await staffContext.request.post(`${BASE}/api/commands`, { headers, data: JSON.stringify({ idempotencyKey: `qa-${data.action}-${orderId.slice(0, 8)}-${Date.now()}`, ...data }) }));
      const accept = await post({ action: "accept", orderId, expectedVersion: 1 });
      check("D · la barra acepta el pedido", accept.ok(), `HTTP ${accept.status()}`);
      await page.reload({ waitUntil: "networkidle" });
      check("D · el cliente ve «Preparando»", await page.locator(".badge", { hasText: "Preparando" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
      const ready = await post({ action: "ready", orderId, expectedVersion: 2 });
      check("D · la barra marca el pedido listo", ready.ok(), `HTTP ${ready.status()}`);
      await page.reload({ waitUntil: "networkidle" });
      check("D · el cliente ve «Listo para retirar» y su QR de autorización", (await page.locator(".badge", { hasText: "Listo para retirar" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false)) && (await page.getByAltText("QR de autorización de retiro").isVisible().catch(() => false)));
      await page.screenshot({ path: `${OUT}/pedido-listo-390.png` });
      const ticket = (await (await context.request.get(`${BASE}/api/orders?order=${orderId}`)).json())[0];
      // Pago simulado: el cobro (y con él los puntos) ocurre al entregar. Entrega con el código privado del cliente.
      const resolved = await (await post({ action: "resolve", venueId, code: ticket?.pickup_code })).json().catch(() => ({}));
      check("D · la barra valida el código de retiro del cliente", Boolean(resolved.claim_id), JSON.stringify(Object.keys(resolved)));
      const capture = await (await post({ action: "capture", orderId, claimId: resolved.claim_id, scenario: "approved" })).json().catch(() => ({}));
      check("D · el pago simulado queda capturado", capture.payment_state === "captured", String(capture.payment_state ?? capture.error));
      const complete = await (await post({ action: "complete", orderId, claimId: resolved.claim_id, physicalHandoff: true })).json().catch(() => ({}));
      check("D · la entrega queda registrada", complete.status === "delivered", String(complete.status ?? complete.error));
      await page.goto(`${BASE}/orders/${orderId}`, { waitUntil: "networkidle" });
      check("D · el cliente ve «Entregado»", await page.locator(".badge", { hasText: "Entregado" }).waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
      // Puntos del local: «Tus puntos» solo lista un local cuando su saldo es mayor que cero. EXPECT_POINTS=1 si el programa está encendido.
      await page.goto(`${BASE}/cuenta`, { waitUntil: "networkidle" });
      const earned = (await page.locator('section[aria-label="Tus puntos"] dd').allTextContents()).map((t) => Number(t.replace(/[^\d]/g, ""))).reduce((a, b) => a + b, 0);
      if (process.env.EXPECT_POINTS === "1") check("D · el cobro acredita puntos al cliente en /cuenta", earned > 0, `saldo=${earned}`);
      else note(`saldo de puntos tras el cobro: ${earned} (EXPECT_POINTS no activado: el programa del local puede estar apagado)`);
      await page.screenshot({ path: `${OUT}/cuenta-puntos-390.png` });
      await staffContext.close();
    }
  } else if (orderId) note("D (barra) omitida: faltan QA_STAFF_EMAIL/QA_STAFF_PASSWORD");
  await context.close();
}

check("sin violaciones de la política de contenido (CSP) en ninguna página", violations.length === 0, [...new Set(violations)].slice(0, 3).join(" | "));
await browser.close();
console.log(failures ? `\n${failures} comprobaciones fallaron` : "\nTodo en orden");
process.exit(failures ? 1 : 0);
