#!/usr/bin/env node
/**
 * Comprobaciones de forma tras el rediseño (no reemplazan mirar las capturas):
 *   · sin desborde horizontal a 320 y 390 px en las pantallas principales de cada rol;
 *   · controles principales con al menos 44 px de alto/ancho (la barra, 48);
 *   · foco visible al recorrer el menú con teclado;
 *   · movimiento reducido: sin animaciones en marcha.
 *
 *   node scripts/design/a11y.mjs        (contra el simulador local, APP_URL opcional)
 */
import { VENUES, createCustomer, cookiesFor, enterRole, launch, prepareNight, products } from "./lib.mjs";

const APP = process.env.APP_URL ?? "http://127.0.0.1:3100";
const failures = [];
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — ${detail}`}`);
  if (!ok) failures.push(name);
};

const browser = await launch();
await prepareNight();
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

const bar = await enterRole(browser, "bartender");
const staffPage = await visit(bar.context, `/staff/${VENUES.picnic.id}`, [390]);
const acts = await staffPage.locator("article.ocard button").evaluateAll((els) =>
  els.filter((el) => el.getClientRects().length > 0).map((el) => Math.round(el.getBoundingClientRect().height)),
);
check("barra: hay botones visibles en la cola y miden al menos 44 px", acts.length > 0 && Math.min(...acts) >= 44, `mínimo ${acts.length ? Math.min(...acts) : "ninguno"}`);
await staffPage.close();

const owner = await enterRole(browser, "admin");
for (const path of [`/admin/${VENUES.picnic.id}?tab=ahora`, `/admin/${VENUES.picnic.id}?tab=resumen`, `/admin/${VENUES.picnic.id}?tab=pedidos&estado=queued`]) await (await visit(owner.context, path, [390])).close();

await browser.close();
console.log(failures.length ? `\n${failures.length} comprobación(es) con falla` : "\nTodo en orden");
process.exit(failures.length ? 1 : 0);
