// Flujo entre portales sobre el MISMO Supabase: el cliente pide (portal Clientes, pago simulado) y el personal del local
// atiende el pedido (portal Negocios); el cliente ve el cambio. Crea UN pedido de prueba (pago simulado) en el entorno de desarrollo.
// Uso: URL_CLIENTES=… URL_NEGOCIOS=… QA_* node scripts/verify-portales-flujo.mjs
import { chromium } from "playwright";

const E = process.env;
const VENUE = "20000000-0000-4000-8000-000000000002";
const PRODUCT = "30000000-0000-4000-8000-000000000011";
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; };

const proxyUrl = E.PW_PROXY ? (E.HTTPS_PROXY || E.https_proxy) : undefined;
const browser = await chromium.launch({ executablePath: E.PW_EXECUTABLE || undefined, ...(proxyUrl ? { proxy: { server: proxyUrl } } : {}) });
const ctx = () => browser.newContext({ locale: "es-CR", ignoreHTTPSErrors: !!proxyUrl });

async function signIn(page, url, email, password) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  const mail = page.locator("input[type=email]:visible").first();
  const viaMail = page.getByText("Continuar con correo", { exact: true });
  for (let i = 0; i < 8 && !(await mail.isVisible()); i++) {
    if (await viaMail.count()) await viaMail.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  const pass = page.locator("input[type=password]:visible").first();
  const submit = page.locator("form:visible button[type=submit]:visible").first();
  await page.waitForTimeout(5000);
  for (let i = 0; i < 25; i++) {
    await mail.fill(email); await pass.fill(password); await page.waitForTimeout(1000);
    if (await submit.isEnabled()) break;
  }
  await submit.click();
  await page.waitForURL((u) => !u.pathname.endsWith("/acceso"), { timeout: 60000 });
}

const customer = await ctx(); const a = await customer.newPage();
await signIn(a, `${E.URL_CLIENTES}/acceso`, E.QA_CUSTOMER_EMAIL, E.QA_CUSTOMER_PASSWORD);
await a.waitForURL((u) => u.pathname === "/onboarding" || u.pathname === "/", { timeout: 60000 });
if (new URL(a.url()).pathname === "/onboarding") {
  await a.waitForTimeout(3000);
  await a.getByLabel("Nombre", { exact: true }).fill("Cliente Prueba Portales");
  await a.getByLabel("@usuario", { exact: true }).fill("qa_portales");
  await a.getByLabel("Número de teléfono").fill("00000000");
  await a.getByLabel("Día", { exact: true }).selectOption("1");
  await a.getByLabel("Mes", { exact: true }).selectOption("1");
  await a.getByLabel("Año", { exact: true }).selectOption("2000");
  await a.getByRole("checkbox", { name: /Acepto las/ }).check();
  await a.getByRole("button", { name: "Continuar", exact: true }).click();
  await a.waitForURL((u) => u.pathname === "/", { timeout: 60000 });
}
check("clientes: inicio de sesión y perfil completo", true);

if (process.env.DEBUG_TEXT) { await a.goto(`${E.URL_CLIENTES}/v/patio-central`, { waitUntil: "domcontentloaded" }); await a.waitForTimeout(4000); console.log("VENUE", (await a.evaluate(() => document.body.innerText)).slice(0, 400)); }
await a.goto(`${E.URL_CLIENTES}/v/patio-central/p/${PRODUCT}`, { waitUntil: "domcontentloaded" });
await a.waitForTimeout(4000);
if (process.env.DEBUG_TEXT) { console.log(a.url()); console.log((await a.evaluate(() => document.body.innerText)).slice(0, 600)); }
await a.getByRole("button", { name: "Agregar", exact: true }).click();
await a.goto(`${E.URL_CLIENTES}/checkout`, { waitUntil: "domcontentloaded" });
if (process.env.DEBUG_TEXT) { await a.waitForTimeout(5000); console.log("CHECKOUT", (await a.evaluate(() => document.body.innerText)).slice(0, 900)); }
await a.getByRole("button", { name: /^Pedir/ }).click();
if (process.env.DEBUG_TEXT) { await a.waitForTimeout(8000); console.log("AFTER", a.url(), (await a.evaluate(() => document.body.innerText)).slice(0, 700)); }
await a.getByText("Recibido · esperando al local", { exact: true }).first().waitFor({ timeout: 60000 });
check("clientes: el pedido se crea con pago simulado y queda esperando al local", true);
const orderId = new URL(a.url()).pathname.split("/").at(-1);

const staff = await ctx(); const b = await staff.newPage();
await signIn(b, `${E.URL_NEGOCIOS}/equipo/acceso`, E.QA_BUSINESS_EMAIL, E.QA_BUSINESS_PASSWORD);
await b.goto(`${E.URL_NEGOCIOS}/staff/${VENUE}`, { waitUntil: "domcontentloaded" });
const order = (await (await a.request.get(`${E.URL_CLIENTES}/api/orders?order=${orderId}`)).json())[0];
if (process.env.DEBUG_TEXT) { await b.waitForTimeout(6000); console.log("STAFF", b.url(), "API-CODE", order.public_code, "ID", orderId, (await b.evaluate(() => document.body.innerText)).slice(0, 700)); }
const card = b.locator(`xpath=(//*[contains(., "${order.public_code}") and not(*[contains(., "${order.public_code}")])]/ancestor::*[.//button[normalize-space()="Aceptar"]])[last()]`);
await card.getByRole("button", { name: "Aceptar", exact: true }).click({ timeout: 60000 });
check("negocios: el personal del local ve el pedido del cliente y lo acepta", true);
await a.getByText("Preparando", { exact: true }).first().waitFor({ timeout: 60000 });
check("clientes: el cliente ve el cambio de estado (misma base, portales distintos)", true);
await card.getByRole("button", { name: "Marcar listo", exact: true }).click();
await a.getByText("Listo para retirar", { exact: true }).first().waitFor({ timeout: 60000 });
check("clientes: el pedido llega a «Listo para retirar»", true);

const lo = await (await a.request.get(`${E.URL_CLIENTES}/api/orders?order=${orderId}`)).json();
check("clientes: la tarjeta digital y el código de retiro están disponibles", !!lo[0].qr_data_url && !!lo[0].pickup_code);
await browser.close();
console.log(failed ? `\n${failed} verificación(es) fallaron` : "\nFlujo entre portales verificado");
process.exit(failed ? 1 : 0);
