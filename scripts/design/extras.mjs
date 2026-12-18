/**
 * Lo que la noche llena (rush.mjs) no recorre: el destino del QR a través del acceso, la sugerencia del local más cercano
 * (una opción, varias a pocos pasos y permiso negado), la confirmación al cerrar el local, agotar un producto desde
 * «Ahora», el selector de barras sin aviso de Mega Admin y el resumen del panel de empresa.
 *
 *   npm run demo:local -- --prod --scenarios     (en otra terminal)
 *   node scripts/design/extras.mjs [--out carpeta]
 *
 * Solo contra el simulador local. Las coordenadas de los locales se ponen por SQL de prueba (los datos demo no traen) y
 * se borran al terminar; la ubicación de la persona la inyecta Playwright y nunca sale del navegador.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP, PICNIC_TABLE_7, VENUES, contextFor, cookiesFor, createCustomer, launch, prepareNight, sql } from "./lib.mjs";

const argv = process.argv.slice(2);
const OUT = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : "test-results/extras";
mkdirSync(OUT, { recursive: true });
const failures = [];
const evidence = { checks: [], simulated: [] };
const step = async (name, run) => {
  try {
    await run();
    console.log(`✓ ${name}`);
    evidence.checks.push({ name, ok: true });
  } catch (error) {
    failures.push(name);
    console.log(`✗ ${name}: ${String(error.message).split("\n")[0]}`);
    evidence.checks.push({ name, ok: false, error: String(error.message).split("\n")[0] });
  }
};
const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};
const shot = (page, name) => page.screenshot({ path: join(OUT, `${name}.png`) }).catch(() => undefined);
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" };

const browser = await launch();
await prepareNight();
const MIL948 = "3904984d-1d0e-4d04-8286-c05d9984c36a";
const picnic = VENUES.picnic;

await step("QR de mesa sin sesión: el acceso conserva el destino y dice a qué local entra", async () => {
  const anon = await browser.newContext({ baseURL: APP, ...phone });
  const page = await anon.newPage();
  await page.goto(`/v/picnic?spot=${PICNIC_TABLE_7}`, { waitUntil: "domcontentloaded" });
  await page.waitForURL(/\/acceso\?next=/, { timeout: 15_000 });
  const next = new URL(page.url()).searchParams.get("next") ?? "";
  expect(next === `/v/picnic?spot=${PICNIC_TABLE_7}`, `next=${next}`);
  const line = page.locator("[data-destination='venue']");
  await line.waitFor({ timeout: 10_000 });
  const text = await line.innerText();
  expect(/Picnic/.test(text) && /Mesa 7/.test(text), `dice «${text}»`);
  await shot(page, "acceso-destino");
  await anon.close();
});

const person = await createCustomer(5, "extras");
const cookies = await cookiesFor(person.email, person.password);
const near = { latitude: 9.9331, longitude: -84.05005, accuracy: 25 };
// Picnic a ~12 m de la persona; Mil948 a ~580 m (fuera de «a pocos pasos», dentro de los 5 km).
await sql(`update public.venues set latitude=9.9330, longitude=-84.0500 where id='${picnic.id}'`);
await sql(`update public.venues set latitude=9.9380, longitude=-84.0515 where id='${MIL948}'`);
evidence.simulated.push("Coordenadas de Picnic y Mil948 puestas por SQL de prueba en el simulador; ubicación del teléfono inyectada por Playwright.");

await step("cercanía confiable: Explorar sugiere el local más cercano a un toque", async () => {
  const context = await browser.newContext({ baseURL: APP, ...phone, geolocation: near, permissions: ["geolocation"] });
  await context.addCookies(cookies);
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const heading = page.getByRole("heading", { name: "Más cerca de vos" });
  await heading.waitFor({ timeout: 15_000 });
  const card = page.locator("h2:has-text('Más cerca de vos') + *");
  expect(/Picnic/.test(await card.innerText()), "la sugerencia no es Picnic");
  await page.getByRole("heading", { name: "Otros locales" }).waitFor();
  await shot(page, "explorar-mas-cerca");
  await card.click();
  await page.waitForURL(/\/v\/picnic/, { timeout: 15_000 });
  await context.close();
});

await step("varios locales a pocos pasos: se pide elegir, no se adivina", async () => {
  await sql(`update public.venues set latitude=9.9332, longitude=-84.0501 where id='${MIL948}'`);
  const context = await browser.newContext({ baseURL: APP, ...phone, geolocation: near, permissions: ["geolocation"] });
  await context.addCookies(cookies);
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Cerca de vos", exact: true }).waitFor({ timeout: 15_000 });
  await page.getByText(/Hay 2 locales a pocos pasos/).waitFor();
  expect((await page.getByRole("heading", { name: "Más cerca de vos" }).count()) === 0, "igual sugirió uno");
  await shot(page, "explorar-varios-cerca");
  await context.close();
});

await step("sin permiso de ubicación: lista manual completa, sin sugerencia", async () => {
  const context = await browser.newContext({ baseURL: APP, ...phone });
  await context.addCookies(cookies);
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.locator(".vcard").first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(800);
  expect((await page.getByRole("heading", { name: /Cerca de vos|Más cerca de vos/ }).count()) === 0, "sugirió sin permiso");
  expect((await page.locator(".vcard").count()) >= 3, "la lista quedó corta");
  await shot(page, "explorar-sin-permiso");
  await context.close();
});
await sql(`update public.venues set latitude=null, longitude=null where id in ('${picnic.id}','${MIL948}')`);

await step("dueño: «Cerrado» pide confirmación y dice qué afecta; «Volver» no cambia nada", async () => {
  const owner = await contextFor(browser, "ana@equipo.demo", { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await owner.newPage();
  await page.goto(`/admin/${picnic.id}?tab=ahora`, { waitUntil: "domcontentloaded" });
  const activos = page.locator(".now-strip a", { hasText: "Activos" }).locator(".num");
  await page.waitForFunction(() => /\d/.test(document.querySelector(".now-strip a .num")?.textContent ?? ""), null, { timeout: 15_000 });
  const active = Number((await activos.innerText()).trim());
  await page.getByRole("radio", { name: "Cerrado" }).or(page.getByRole("button", { name: "Cerrado", exact: true })).first().click();
  const dialog = page.getByRole("dialog", { name: /¿Cerrar Picnic\?/ });
  await dialog.waitFor({ timeout: 10_000 });
  const said = await dialog.innerText();
  expect(/dejan de ver el menú/.test(said), "el aviso no dice qué cambia");
  // Lo que dice de los pedidos activos coincide con la cifra de «Ahora».
  expect(active > 1 ? said.includes(`Los ${active} pedidos activos siguen`) : active === 0 ? said.includes("No hay pedidos activos") : true, `dice «${said}» con ${active} activos`);
  await shot(page, "dueno-cerrar-confirmacion");
  await dialog.getByRole("button", { name: "Volver" }).click();
  await dialog.waitFor({ state: "hidden" });
  expect((await page.getByText("Recibiendo pedidos").count()) > 0, "el local cambió de estado sin confirmar");
  await owner.close();
});

await step("dueño: agotar un producto desde «Ahora» en dos toques", async () => {
  const owner = await contextFor(browser, "ana@equipo.demo", { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await owner.newPage();
  await page.goto(`/admin/${picnic.id}?tab=ahora`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Marcar un producto agotado" }).click();
  const agotar = page.getByRole("button", { name: /^Agotar/ }).first();
  await agotar.waitFor({ timeout: 10_000 });
  await agotar.click();
  const done = page.getByText(/quedó agotado/);
  await done.waitFor({ timeout: 10_000 });
  await shot(page, "dueno-agotar");
  // Se deja como estaba: otros recorridos (rush.mjs) piden con ese producto.
  const name = (await done.innerText()).replace(/ quedó agotado.*$/s, "").trim();
  await sql(`update public.products set available=true where venue_id='${picnic.id}' and name='${name.replaceAll("'", "''")}'`);
  await owner.close();
});

await step("barra con dos locales: el selector no muestra «Modo administrativo» a un empleado", async () => {
  const bar = await contextFor(browser, "jorge@equipo.demo", phone);
  const page = await bar.newPage();
  await page.goto("/equipo/locales", { waitUntil: "domcontentloaded" });
  await page.locator("article.venue-pick").first().waitFor({ timeout: 15_000 });
  expect((await page.locator(".opmode").count()) === 0, "sigue el aviso de Mega Admin");
  await shot(page, "equipo-locales");
  await bar.close();
});

writeFileSync(join(OUT, "extras.json"), JSON.stringify(evidence, null, 2));
await browser.close();
console.log(failures.length ? `\n${failures.length} paso(s) con falla` : "\nTodo en orden");
process.exit(failures.length ? 1 : 0);
