#!/usr/bin/env node
/**
 * Comprobaciones de forma tras el rediseño (no reemplazan mirar las capturas):
 *   · sin desborde horizontal a 320 y 390 px en las pantallas principales de cada rol;
 *   · controles principales con al menos 44 px de alto/ancho (la barra, 48);
 *   · foco visible al recorrer el menú con teclado;
 *   · movimiento reducido: sin animaciones en marcha;
 *   · ninguna palabra partida a mitad de renglón («Marg/arita», «product/os»), también con un trago en el carrito.
 *
 *   node scripts/design/a11y.mjs        (contra el simulador local, APP_URL opcional)
 */
import { OPERATOR, VENUES, adminCreate, createCustomer, cookiesFor, enterRole, launch, prepareNight, products, seedNight, brokenWords } from "./lib.mjs";

const APP = process.env.APP_URL ?? "http://127.0.0.1:3100";
const failures = [];
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — ${detail}`}`);
  if (!ok) failures.push(name);
};

const browser = await launch();
await prepareNight();
// La cola necesita comandas para medir sus botones; si el cupo del local ya está lleno, las que haya sirven.
await seedNight(browser, VENUES.picnic, { count: 5 }).catch((error) => console.log(`(sin comandas nuevas: ${String(error.message).split("\n")[0]})`));
const spritz = (await products(VENUES.picnic.id)).find((p) => p.name === "Spritz");
const person = await createCustomer(5, "a11y");

async function visit(context, path, widths = [320, 390]) {
  const page = await context.newPage();
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(700);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`${path} a ${width}px sin desborde horizontal`, overflow <= 0, `${overflow}px de más`);
    const split = await brokenWords(page);
    check(`${path} a ${width}px sin palabras partidas`, split.length === 0, split.slice(0, 6).join(", "));
  }
  return page;
}

const customer = await browser.newContext({ baseURL: APP, hasTouch: true, isMobile: true });
await customer.addCookies(await cookiesFor(person.email, person.password));
for (const path of ["/", "/v/picnic", `/v/picnic/p/${spritz.id}`, "/cart", "/orders", "/cuenta"]) await (await visit(customer, path)).close();

// Menú: foco por teclado visible y botón «+» de al menos 44 px.
const menu = await customer.newPage();
await menu.setViewportSize({ width: 390, height: 800 });
await menu.goto("/v/picnic", { waitUntil: "domcontentloaded" });
await menu.waitForTimeout(700);
const add = menu.getByRole("button", { name: "Agregar", exact: true }).first();
const box = await add.boundingBox();
check("menú: «Agregar» mide al menos 44×44", !!box && box.width >= 43.5 && box.height >= 43.5, JSON.stringify(box));
await add.focus();
const outline = await add.evaluate((el) => {
  const s = getComputedStyle(el);
  return { width: parseFloat(s.outlineWidth), style: s.outlineStyle };
});
check("menú: el foco por teclado se ve (contorno ≥ 2 px)", outline.style !== "none" && outline.width >= 2, JSON.stringify(outline));
const animations = await menu.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length);
check("movimiento reducido: ninguna animación infinita en el menú", animations === 0, `${animations} en curso`);

// Con unidades en el carrito el control cambia de forma: ahí se partían los nombres y el pie.
for (const width of [320, 360, 390]) {
  await menu.setViewportSize({ width, height: 800 });
  await menu.goto("/v/picnic", { waitUntil: "domcontentloaded" });
  await menu.waitForTimeout(700);
  const first = menu.getByRole("button", { name: "Agregar", exact: true }).first();
  await first.click();
  await menu.getByRole("link", { name: /Revisar y pedir/ }).waitFor({ timeout: 10_000 });
  await menu.waitForTimeout(500);
  const split = await brokenWords(menu);
  check(`carta con un trago agregado a ${width}px sin palabras partidas`, split.length === 0, split.slice(0, 6).join(", "));
  const over = await menu.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(`carta con un trago agregado a ${width}px sin desborde`, over <= 0, `${over}px de más`);
}
await menu.close();

const bar = await enterRole(browser, "bartender");
const staffPage = await visit(bar.context, `/staff/${VENUES.picnic.id}`, [320, 390]);
const acts = await staffPage.locator("article.ocard button").evaluateAll((els) =>
  els.filter((el) => el.getClientRects().length > 0).map((el) => Math.round(el.getBoundingClientRect().height)),
);
check("barra: hay botones visibles en la cola y miden al menos 44 px", acts.length > 0 && Math.min(...acts) >= 44, `mínimo ${acts.length ? Math.min(...acts) : "ninguno"}`);
await staffPage.close();

const owner = await enterRole(browser, "admin");
for (const path of [`/admin/${VENUES.picnic.id}?tab=ahora`, `/admin/${VENUES.picnic.id}?tab=resumen`, `/admin/${VENUES.picnic.id}?tab=pedidos&estado=queued`]) await (await visit(owner.context, path, [320, 390])).close();

// Mega Admin en el teléfono: las tablas son fichas (sin desplazarse de lado) y los filtros se pliegan detrás de un botón de 44 px.
await adminCreate(OPERATOR, "clave-larga-de-prueba-1");
const operator = await browser.newContext({ baseURL: APP, hasTouch: true, isMobile: true });
await operator.addCookies(await cookiesFor(OPERATOR));
for (const path of ["/admin", "/admin/negocios", "/admin/negocios?tab=empresas", "/admin/pedidos", "/admin/clientes", "/admin/finanzas", "/admin/usuarios", "/admin/historial", "/admin/auditoria", "/admin/seguridad", "/admin/economia", "/admin/avatares", "/admin/moderacion"]) await (await visit(operator, path, [320, 390])).close();
const hub = await operator.newPage();
for (const width of [320, 390]) {
  await hub.setViewportSize({ width, height: 800 });
  await hub.goto("/admin/negocios", { waitUntil: "domcontentloaded" });
  await hub.waitForTimeout(700);
  const toggle = hub.getByRole("button", { name: /Filtrar y ordenar/ });
  const toggleBox = await toggle.boundingBox();
  check(`Mega Admin a ${width}px: «Filtrar y ordenar» mide al menos 44 px`, !!toggleBox && toggleBox.height >= 43.5, JSON.stringify(toggleBox));
  const stateFilter = hub.locator("[role=search] label", { hasText: /^Estado/ });
  check(`Mega Admin a ${width}px: los filtros empiezan plegados`, (await stateFilter.count()) === 1 && !(await stateFilter.isVisible()));
  const wrapScroll = await hub.evaluate(() => { const w = document.querySelector("table")?.parentElement; return w ? w.scrollWidth - w.clientWidth : 0; });
  check(`Mega Admin a ${width}px: la lista de locales no se desplaza de lado`, wrapScroll <= 1, `${wrapScroll}px`);
  await toggle.click();
  check(`Mega Admin a ${width}px: al abrir se ven los filtros y «aria-expanded» cambia`, (await stateFilter.isVisible()) && (await toggle.getAttribute("aria-expanded")) === "true");
}
await hub.close();

await browser.close();
console.log(failures.length ? `\n${failures.length} comprobación(es) con falla` : "\nTodo en orden");
process.exit(failures.length ? 1 : 0);
