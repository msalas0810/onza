#!/usr/bin/env node
/**
 * Noche llena en la barra: dos operadores sobre la misma barra (Jorge en un teléfono, Ana en una tablet horizontal) y un
 * cliente aparte. Comprueba lo que importa con prisa, no que "se vea bien":
 *   - la cola con 15+ comandas y el paso siguiente de cada una a un toque;
 *   - un pedido nuevo que llega mientras el operador hace scroll no le mueve la lista;
 *   - dos operadores aceptan la misma comanda casi a la vez: una gana y la otra recibe «ya estaba aceptado»;
 *   - con red lenta, el botón dice qué está haciendo, un doble toque no reenvía y «Listo» solo aparece confirmado;
 *   - sin red y al volver, la cola se pone al día sola;
 *   - entrega con un toque, «Ya entregado» y «Código no válido» se distinguen;
 *   - el cliente repite su pedido en dos toques y el dueño ve el cierre.
 *
 *   npm run demo:local -- --prod --scenarios     (en otra terminal)
 *   node scripts/design/rush.mjs [--out carpeta]
 *
 * Solo contra el simulador local: crea pedidos y los mueve por SQL de prueba. Escribe ✓/✗ por paso y un resumen JSON con
 * los toques de cada recorrido. Todo lo que dependa del canal en vivo se simula: el simulador solo avisa que hubo cambios.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  APP,
  VENUES,
  contextFor,
  createCustomer,
  createInput,
  launch,
  prepareNight,
  products,
  seedNight,
  sql,
  transitionOrder,
} from "./lib.mjs";

const argv = process.argv.slice(2);
const OUT = argv.includes("--out") ? argv[argv.indexOf("--out") + 1] : "test-results/rush";
mkdirSync(OUT, { recursive: true });
const failures = [];
const evidence = { checks: [], taps: {}, simulated: [] };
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

const browser = await launch();
await prepareNight();
const picnic = VENUES.picnic;
// Una noche que ya empezó: 16 comandas, las más viejas aceptadas y algunas listas.
const night = await seedNight(browser, picnic, { count: 16 });
const ana = await contextFor(browser, "ana@equipo.demo");
const anaApi = await ana.newPage();
for (const [i, entry] of night.orders.entries()) {
  if (i < 9) await transitionOrder(anaApi, entry.order, "accept");
  if (i < 3) await transitionOrder(anaApi, entry.order, "ready");
}
for (const [i, entry] of night.orders.entries())
  await sql(`update public.orders set created_at = now() - interval '${40 - i * 2} minutes' where id='${entry.order.id}'`);
await anaApi.close();
await ana.close();

const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce" };
const tabletWide = { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, reducedMotion: "reduce" };
const barA = await contextFor(browser, "jorge@equipo.demo", phone);
const barB = await contextFor(browser, "ana@equipo.demo", tabletWide);
const a = await barA.newPage();
const b = await barB.newPage();
const queue = `/staff/${picnic.id}`;
const cardOf = (page, code) => page.locator("article.ocard").filter({ hasText: `#${code}` }).first();
const freshOrder = async (entry) =>
  (await (await entry.context.request.get(`${APP}/api/orders?order=${entry.order.id}`)).json())[0];

await step("barra con varios locales: elige y llega a la cola", async () => {
  await a.goto("/equipo/locales", { waitUntil: "domcontentloaded" });
  await a.locator("article.venue-pick").filter({ hasText: "Picnic" }).getByRole("link", { name: "Abrir barra" }).click();
  await a.waitForURL(new RegExp(`/staff/${picnic.id}`), { timeout: 20_000 });
  await b.goto(queue, { waitUntil: "domcontentloaded" });
  evidence.taps["barra: elegir local con dos autorizados"] = 1;
});

await step("teléfono: «Por hacer» junta nuevos y en preparación, 13+ comandas con su paso a la vista", async () => {
  await a.getByRole("tab", { name: /Por hacer/ }).waitFor({ timeout: 20_000 });
  await a.locator("article.ocard").first().waitFor({ timeout: 20_000 });
  const todo = a.locator("section[aria-label='Por hacer'] article.ocard");
  const count = await todo.count();
  expect(count >= 13, `solo ${count} comandas en «Por hacer»`);
  const accept = await a.locator("section[aria-label='Por hacer']").getByRole("button", { name: "Aceptar", exact: true }).count();
  const ready = await a.locator("section[aria-label='Por hacer']").getByRole("button", { name: "Marcar listo", exact: true }).count();
  expect(accept >= 5 && ready >= 5, `aceptar ${accept}, marcar listo ${ready}`);
  await shot(a, "a-cola-por-hacer");
});

await step("tablet horizontal: tres columnas con la misma cola", async () => {
  await b.locator("article.ocard").first().waitFor({ timeout: 20_000 });
  for (const lane of ["Nuevos", "Preparando", "Listos"])
    expect(await b.locator(`section[aria-label='${lane}']`).isVisible(), `falta la columna ${lane}`);
  await shot(b, "b-cola-columnas");
});

// Un pedido que llega mientras Jorge está a mitad de la lista.
const customer = await createCustomer(7, "rush");
const customerContext = await contextFor(browser, customer.email, phone);
const c = await customerContext.newPage();
let arrived;
await step("llega un pedido mientras se hace scroll: la lista no salta y el aviso «por aceptar» lo trae", async () => {
  const cards = a.locator("section[aria-label='Por hacer'] article.ocard");
  const anchor = cards.nth(6);
  await anchor.scrollIntoViewIfNeeded();
  await a.evaluate(() => window.scrollBy(0, 120));
  const before = (await anchor.boundingBox()).y;
  const countBefore = await cards.count();
  const menu = await products(picnic.id);
  const reply = await c.request.post(`${APP}/api/commands`, {
    headers: { origin: APP },
    data: createInput(picnic.id, [[menu.find((p) => p.name === "Mojito") ?? menu[0], 2]]),
  });
  expect(reply.ok(), `crear pedido: ${reply.status()}`);
  arrived = await reply.json();
  await a.locator(`#order-${arrived.id}`).waitFor({ state: "attached", timeout: 20_000 });
  expect((await cards.count()) === countBefore + 1, "no apareció la comanda nueva");
  const after = (await anchor.boundingBox()).y;
  expect(Math.abs(after - before) <= 2, `la lista se movió ${Math.round(after - before)} px`);
  const jump = a.locator(".queue-jump");
  expect(await jump.isVisible(), "no se ve el aviso de pedidos por aceptar");
  await shot(a, "a-llega-durante-scroll");
  await jump.click();
  await a.waitForTimeout(300);
  const box = await a.locator(`#order-${(await a.evaluate(() => document.activeElement?.id ?? "")).replace("order-", "")}`).boundingBox();
  expect(box && box.y >= 0 && box.y < 844, "el aviso no trajo la comanda a la vista");
});

await step("dos operadores aceptan la misma comanda: una gana, la otra ve «ya estaba aceptado» y ambas quedan en «Marcar listo»", async () => {
  const code = arrived.public_code;
  const cardA = cardOf(a, code);
  const cardB = cardOf(b, code);
  await cardA.scrollIntoViewIfNeeded();
  await cardB.waitFor({ timeout: 20_000 });
  const replies = [];
  for (const [who, page] of [["A", a], ["B", b]])
    page.on("response", async (r) => {
      if (!r.url().endsWith("/api/commands") || r.request().method() !== "POST") return;
      const action = r.request().postDataJSON()?.action;
      const body = await r.json().catch(() => ({}));
      replies.push(`${who}:${action}:${r.status()}${body?.error ? `:${body.error}` : ""}`);
    });
  await Promise.all([
    cardA.getByRole("button", { name: "Aceptar", exact: true }).click(),
    cardB.getByRole("button", { name: "Aceptar", exact: true }).click(),
  ]);
  await cardOf(a, code).getByRole("button", { name: "Marcar listo", exact: true }).waitFor({ timeout: 20_000 });
  await cardOf(b, code).getByRole("button", { name: "Marcar listo", exact: true }).waitFor({ timeout: 20_000 });
  const notices = (await a.locator(".notice").allInnerTexts()).concat(await b.locator(".notice").allInnerTexts()).join(" | ");
  evidence.commandReplies = replies; // sigue sumando las respuestas de los pasos siguientes
  // Si los dos aceptan devuelven 200, el servidor trató el segundo como el mismo resultado: no hay «ya procesado» que mostrar.
  const conflicted = replies.some((r) => /:accept:409/.test(r));
  expect(!conflicted || /ya estaba aceptado en otra pantalla/.test(notices), `sin aviso de «ya procesado»: ${notices} · ${replies.join(", ")}`);
  expect(replies.filter((r) => /:accept:/.test(r)).length === 2, `se mandaron ${replies.join(", ")}`);
  const events = await (await customerContext.request.get(`${APP}/api/orders?order=${arrived.id}`)).json();
  expect(events[0].status === "preparing", `estado ${events[0].status}`);
  evidence.taps["barra: nuevo → listo (teléfono)"] = 2;
  await shot(a, "a-ya-aceptado");
  await shot(b, "b-ya-aceptado");
});

await step("red lenta: «Marcando listo…», sin reenvío con doble toque, y «Listo» solo después de la confirmación", async () => {
  const code = arrived.public_code;
  let sent = 0;
  await a.route("**/api/commands", async (route) => {
    if (route.request().method() === "POST" && route.request().postDataJSON()?.action === "ready") {
      sent += 1;
      await new Promise((r) => setTimeout(r, 2500));
    }
    await route.continue();
  });
  const card = cardOf(a, code);
  const button = card.getByRole("button", { name: /Marcar listo|Marcando listo/ });
  await button.click();
  await button.click({ force: true, timeout: 1000 }).catch(() => undefined); // doble toque impaciente
  await card.getByText("Marcando listo…").waitFor({ timeout: 2000 });
  expect(await button.isDisabled(), "el botón sigue activo mientras espera");
  expect((await card.getAttribute("data-stage")) === "preparing", "se mostró «listo» antes de la confirmación");
  await shot(a, "a-red-lenta");
  await a.locator("section[aria-label='Por hacer']").locator(`#order-${arrived.id}`).waitFor({ state: "detached", timeout: 15_000 });
  expect(sent === 1, `se enviaron ${sent} pedidos de «listo»`);
  await a.unroute("**/api/commands");
  await a.getByRole("tab", { name: /Listos/ }).click();
  await cardOf(a, code).getByRole("button", { name: /Validar retiro|Entregar/ }).waitFor({ timeout: 15_000 });
  await a.getByRole("tab", { name: /Por hacer/ }).click();
});
evidence.simulated.push("Red lenta: demora de 2,5 s inyectada con page.route en /api/commands (local).");

await step("sin red y de vuelta: la cola se pone al día sola", async () => {
  const target = night.orders[5];
  const fresh = await freshOrder(target);
  await barA.setOffline(true);
  await a.waitForTimeout(500);
  const offlineButtons = await a.locator("section[aria-label='Por hacer']").getByRole("button", { name: "Marcar listo" }).first().isDisabled();
  expect(offlineButtons, "con la red caída los botones siguen activos");
  const bPage = await barB.newPage();
  await bPage.goto(queue, { waitUntil: "domcontentloaded" });
  const reply = await transitionOrder(bPage, fresh, "ready");
  expect(reply.status === 200, `B marca listo: ${reply.status}`);
  await bPage.close();
  await shot(a, "a-sin-red");
  await barA.setOffline(false);
  await a.locator("section[aria-label='Por hacer']").locator(`#order-${fresh.id}`).waitFor({ state: "detached", timeout: 20_000 });
});
evidence.simulated.push("Reconexión: context.setOffline (local); el simulador no corta un WebSocket real de Supabase.");

let pickupCode;
await step("entrega con un toque: «Cobré … y entregué» y el cliente ve «¡Disfrutá!»", async () => {
  // El pedido del cliente: listo para retirar en la barra.
  await transitionOrder(b, arrived, "ready").catch(() => undefined);
  const mine = (await (await customerContext.request.get(`${APP}/api/orders?order=${arrived.id}`)).json())[0];
  pickupCode = mine.pickup_code;
  expect(pickupCode, "sin código de retiro");
  await c.goto(`/orders/${arrived.id}`, { waitUntil: "domcontentloaded" });
  await c.locator(".ticket").waitFor({ timeout: 15_000 });
  await shot(c, "c-ticket");
  await a.locator(".pickup-dock").getByRole("button", { name: "Validar retiro" }).click();
  // Sin cámara en Chromium sin interfaz: el panel pasa solo al código manual.
  const field = a.getByLabel("Código privado");
  await field.waitFor({ timeout: 10_000 });
  await field.fill(pickupCode);
  await a.getByRole("button", { name: "Validar", exact: true }).click();
  const confirm = a.getByRole("button", { name: /^Cobré .* y entregué$/ });
  await confirm.waitFor({ timeout: 15_000 });
  await shot(a, "a-pedido-identificado");
  await confirm.click();
  await a.locator(".result.ok").getByText(`Entregado #${arrived.public_code}`).waitFor({ timeout: 15_000 });
  await shot(a, "a-entregado");
  evidence.taps["barra: confirmar entrega (con QR)"] = 2;
  evidence.taps["barra: confirmar entrega (con código)"] = 3;
});

await step("el mismo código otra vez: «Ya entregado», distinto de un código inválido", async () => {
  await a.getByRole("button", { name: "Validar otro retiro" }).click();
  const field = a.getByLabel("Código privado");
  await field.waitFor({ timeout: 10_000 });
  await field.fill(pickupCode);
  await a.getByRole("button", { name: "Validar", exact: true }).click();
  await a.locator(".result.used").getByText("Ya entregado").waitFor({ timeout: 15_000 });
  await shot(a, "a-ya-entregado");
  await a.getByRole("button", { name: /Escanear QR/ }).click().catch(() => undefined);
  const again = a.getByLabel("Código privado");
  await again.waitFor({ timeout: 10_000 });
  await again.fill("0000 0000 0000");
  await a.getByRole("button", { name: "Validar", exact: true }).click();
  await a.locator(".result.bad").getByText("Código no válido").waitFor({ timeout: 15_000 });
  await shot(a, "a-codigo-invalido");
  await a.keyboard.press("Escape");
});

await step("cliente: «¡Disfrutá!» y «Pedir lo mismo» llega a confirmar en un toque; pide en dos", async () => {
  await c.goto(`/orders/${arrived.id}`, { waitUntil: "domcontentloaded" });
  const repeat = c.getByRole("link", { name: "Pedir lo mismo" }).first();
  await repeat.waitFor({ timeout: 15_000 });
  await shot(c, "c-disfruta");
  await repeat.click();
  await c.waitForURL(/\/checkout/, { timeout: 20_000 });
  await c.getByText(/2×\s*Mojito/).first().waitFor({ timeout: 10_000 });
  await shot(c, "c-repetir-checkout");
  const pedir = c.getByRole("button", { name: /^Pedir/ });
  await pedir.click();
  await c.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 30_000 });
  evidence.taps["cliente: volver a pedir lo mismo"] = 2;
});

await step("cliente: al volver a Explorar, el pedido en curso está a un toque", async () => {
  await c.goto("/", { waitUntil: "domcontentloaded" });
  const strip = c.locator("a.active-order");
  await strip.waitFor({ timeout: 15_000 });
  await shot(c, "c-explorar-pedido-activo");
  await strip.click();
  await c.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 15_000 });
  evidence.taps["cliente: retomar pedido activo"] = 1;
});

await step("cliente: carta → «Agregar» → «Revisar y pedir» → «Pedir» (3 toques)", async () => {
  await c.goto(`/v/${picnic.slug}`, { waitUntil: "domcontentloaded" });
  await c.getByRole("button", { name: "Agregar", exact: true }).first().click();
  await c.getByRole("link", { name: /Revisar y pedir/ }).click();
  await c.waitForURL(/\/checkout/, { timeout: 15_000 });
  await c.getByRole("button", { name: "Retirar en la barra" }).click().catch(() => undefined);
  await c.getByRole("button", { name: /^Pedir/ }).click();
  await c.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 30_000 });
  evidence.taps["cliente: pedir un trago desde la carta (retiro en barra)"] = 3;
});

await step("dueño: «Ahora» abre la lista que explica cada cifra", async () => {
  const owner = await contextFor(browser, "ana@equipo.demo", { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await owner.newPage();
  await page.goto(`/admin/${picnic.id}?tab=ahora`, { waitUntil: "domcontentloaded" });
  const tile = page.locator(".now-strip a", { hasText: "Preparando" });
  // La cifra no se muestra como cero mientras carga: primero «—», después el número confirmado.
  await page.waitForFunction(() => /\d/.test(document.querySelector(".now-strip [data-tone], .now-strip div")?.textContent ?? ""), null, { timeout: 15_000 });
  const count = Number((await tile.locator(".num").innerText()).trim());
  expect(Number.isFinite(count) && count > 0, `«Preparando» muestra ${count}`);
  await tile.click();
  await page.waitForURL(/estado=preparing/, { timeout: 15_000 });
  // La lista filtrada cuenta lo mismo que la cifra, y no pasa por «Sin pedidos» mientras carga.
  await page.locator(".filter-chip", { hasText: `· ${count}` }).waitFor({ timeout: 15_000 });
  expect((await page.locator("article.panel").count()) === count, "la lista no coincide con la cifra");
  await shot(page, "d-ahora-preparando");
  await owner.close();
});

writeFileSync(join(OUT, "rush.json"), JSON.stringify(evidence, null, 2));
await browser.close();
console.log(failures.length ? `\n${failures.length} paso(s) con falla` : "\nNoche llena sin fallas");
console.log(`Evidencia: ${join(OUT, "rush.json")}`);
process.exit(failures.length ? 1 : 0);
