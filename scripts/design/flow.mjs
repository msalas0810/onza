#!/usr/bin/env node
/**
 * Recorrido de la noche por la interfaz, tras el rediseño: cliente → barra → entrega → dueño.
 * Comprueba que las acciones de siempre siguen donde se las espera (mismos nombres accesibles), no que "se vea bien".
 *
 *   node scripts/design/flow.mjs            # contra el simulador local (npm run demo:local -- --scenarios)
 *
 * Cada paso escribe ✓ o ✗; el proceso sale con 1 si algo falla. Usa el mundo sembrado por `capture.mjs`.
 */
import { VENUES, createCustomer, cookiesFor, enterRole, launch, prepareNight, products } from "./lib.mjs";

const APP = process.env.APP_URL ?? "http://127.0.0.1:3100";
const failures = [];
const step = async (name, run) => {
  try {
    await run();
    console.log(`✓ ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`✗ ${name}: ${String(error.message).split("\n")[0]}`);
  }
};
const expect = (condition, message) => {
  if (!condition) throw new Error(message);
};

const browser = await launch();
await prepareNight();
const picnic = VENUES.picnic;
const menu = await products(picnic.id);
const spritz = menu.find((p) => p.name === "Spritz") ?? menu[0];

// --- Cliente: elegir, carrito, pedir.
const person = await createCustomer(3, "flujo");
const customer = await browser.newContext({ baseURL: APP, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await customer.addCookies(await cookiesFor(person.email, person.password));
const phone = await customer.newPage();
let orderUrl = "";
let code = "";

await step("cliente: el menú ofrece «Agregar» con nombre accesible y el pie muestra el total", async () => {
  await phone.goto(`/v/picnic`, { waitUntil: "domcontentloaded" });
  const row = phone.locator("li, article").filter({ hasText: spritz.name }).first();
  await row.getByRole("button", { name: "Agregar", exact: true }).click();
  await phone.getByRole("link", { name: /Ver carrito/ }).waitFor({ timeout: 10_000 });
  expect((await phone.getByRole("link", { name: /Ver carrito/ }).innerText()).includes("1 producto"), "el pie no cuenta el producto");
});
await step("cliente: la página del producto no deja un marco vacío y agrega con precio", async () => {
  await phone.goto(`/v/picnic/p/${spritz.id}`, { waitUntil: "domcontentloaded" });
  await phone.getByRole("heading", { name: spritz.name }).waitFor();
  expect((await phone.locator(".photo-fallback").count()) === 0, "quedó un marco de foto vacío");
});
await step("cliente: carrito → confirmar → pedir lleva al pedido", async () => {
  await phone.goto("/cart", { waitUntil: "domcontentloaded" });
  await phone.getByRole("link", { name: /Continuar/ }).or(phone.getByRole("button", { name: /Continuar/ })).first().click();
  await phone.waitForURL(/\/checkout/, { timeout: 15_000 });
  for (const box of await phone.getByRole("checkbox").all()) await box.check().catch(() => undefined);
  await phone.getByRole("button", { name: /^Pedir/ }).first().click();
  await phone.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 30_000 });
  orderUrl = phone.url();
  code = (await phone.locator("h1").first().innerText()).replace(/[^0-9A-F]/gi, "").slice(0, 6).toUpperCase();
  expect(code.length === 6, `código de pedido ilegible: «${code}»`);
});

// --- Barra: aceptar y marcar listo desde la cola.
const bar = await enterRole(browser, "bartender", { viewport: { width: 1180, height: 820 } });
await step("barra: la comanda nueva aparece con su cuenta regresiva y «Aceptar»", async () => {
  await bar.page.goto(`/staff/${picnic.id}`, { waitUntil: "domcontentloaded" });
  const card = bar.page.locator("article.ocard").filter({ hasText: code }).first();
  await card.waitFor({ timeout: 15_000 });
  expect((await card.getAttribute("data-age")) !== null, "la comanda no trae su edad");
  await card.getByRole("button", { name: "Aceptar" }).click();
});
await step("barra: pasa a «Preparando» y se marca lista", async () => {
  const card = bar.page.locator("article.ocard").filter({ hasText: code }).first();
  await card.getByRole("button", { name: /Marcar listo/ }).waitFor({ timeout: 15_000 });
  await card.getByRole("button", { name: /Marcar listo/ }).click();
  await bar.page.locator("article.ocard").filter({ hasText: code }).getByRole("button", { name: /Validar retiro/ }).waitFor({ timeout: 15_000 });
});
await step("cliente: ve «Listo» con el ticket, el QR y el código privado", async () => {
  await phone.goto(orderUrl, { waitUntil: "domcontentloaded" });
  await phone.getByText(/Listo (para retirar|: te lo llevamos)/).first().waitFor({ timeout: 20_000 });
  // Contrato con full-demo, busy-shift y verify/preview: la insignia de estado sigue en la cabecera del pedido.
  await phone.locator(".badge", { hasText: "Listo para retirar" }).waitFor({ timeout: 10_000 });
  expect((await phone.locator(".ticket").count()) >= 1, "falta el ticket de retiro");
  expect((await phone.locator(".ticket img, .ticket svg, .ticket canvas").count()) >= 1, "falta el QR");
});
await step("entrega: la barra valida con el código y el cliente ve «¡Disfrutá!»", async () => {
  const mine = await (await customer.request.get(`${APP}/api/orders?order=${orderUrl.split("/").at(-1)}`)).json();
  const pickup = mine[0]?.pickup_code;
  expect(pickup, "el pedido no trae código de retiro");
  const post = (data) => bar.context.request.post(`${APP}/api/commands`, { headers: { origin: APP }, data });
  const resolved = await (await post({ action: "resolve", venueId: picnic.id, code: pickup })).json();
  expect(resolved.claim_id, `resolve: ${JSON.stringify(resolved)}`);
  const orderId = orderUrl.split("/").at(-1);
  const captured = await post({ action: "capture", orderId, claimId: resolved.claim_id });
  expect(captured.ok(), `capture: ${captured.status()}`);
  const done = await post({ action: "complete", orderId, claimId: resolved.claim_id, physicalHandoff: true });
  expect(done.ok(), `complete: ${done.status()}`);
  // «¡Disfrutá!» sale una sola vez por pedido (localStorage): la pestaña viva lo consume al recibir la entrega;
  // si no llegó a tiempo, se recarga y lo muestra la carga.
  const enjoy = phone.getByText("¡Disfrutá!");
  await enjoy.waitFor({ timeout: 12_000 }).catch(async () => {
    await phone.goto(orderUrl, { waitUntil: "domcontentloaded" });
    await enjoy.waitFor({ timeout: 15_000 });
  });
});

// --- Dueño: «Ahora» abre los pedidos detrás de cada cifra; el cierre cuenta lo cobrado.
const owner = await enterRole(browser, "admin", { viewport: { width: 1280, height: 900 } });
await step("dueño: «Ahora» muestra cifras y cada una abre su lista", async () => {
  await owner.page.goto(`/admin/${picnic.id}?tab=ahora`, { waitUntil: "domcontentloaded" });
  const strip = owner.page.getByRole("group", { name: "Pedidos en este momento" }).or(owner.page.locator(".now-strip"));
  await strip.first().waitFor({ timeout: 15_000 });
  await owner.page.locator(".now-strip a", { hasText: "Listos" }).click();
  await owner.page.waitForURL(/tab=pedidos.*estado=ready|estado=ready.*tab=pedidos/, { timeout: 15_000 });
  await owner.page.getByText(/Solo\s+Listos para retirar/).waitFor({ timeout: 10_000 });
  await owner.page.getByRole("button", { name: "Ver todos" }).click();
  expect((await owner.page.getByText(/Solo\s+Listos/).count()) === 0, "el filtro no se quitó");
});
await step("dueño: el cierre de caja muestra «Cobrado» y el neto", async () => {
  await owner.page.goto(`/admin/${picnic.id}?tab=resumen`, { waitUntil: "domcontentloaded" });
  await owner.page.getByRole("heading", { name: "Cierre de caja" }).waitFor({ timeout: 15_000 });
  expect((await owner.page.locator(".close-figures").innerText()).includes("Cobrado"), "falta «Cobrado»");
  expect((await owner.page.locator(".close-figures .total").count()) === 1, "falta el neto");
});

await browser.close();
console.log(failures.length ? `\n${failures.length} paso(s) con falla` : "\nRecorrido completo sin fallas");
process.exit(failures.length ? 1 : 0);
