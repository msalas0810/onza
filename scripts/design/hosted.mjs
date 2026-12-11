#!/usr/bin/env node
/**
 * Recorrido del invitado en el sitio alojado (no crea pedidos: solo agrega al carrito del navegador), a 320, 360 y 390 px
 * con movimiento reducido: Explorar → local → «Agregar» (≥44 px, foco por teclado, sin animaciones infinitas) → pie → /cart,
 * más acceso, acceso del equipo y 404. Comprueba desborde y palabras partidas. La barra, el dueño y el Mega Admin necesitan
 * credenciales que no están en el repo (PEN-062/063): esos roles se prueban en el simulador con `a11y.mjs` y `flow.mjs`.
 *
 *   node scripts/design/hosted.mjs [carpeta-de-capturas]       # HOST=https://… para otro destino
 */
import { mkdirSync } from "node:fs";
import { launch, brokenWords } from "./lib.mjs";
const HOST = process.env.HOST ?? "https://onza-branch-preview.onza.workers.dev";
const OUT = process.argv[2] ?? "capturas/alojado";
mkdirSync(OUT, { recursive: true });
const browser = await launch();
let fails = 0;
const ok = (c, m, extra = "") => { console.log(`${c ? "✓" : "✗"} ${m}${extra ? " — " + extra : ""}`); if (!c) fails++; };
for (const w of [320, 360, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, reducedMotion: "reduce", colorScheme: "dark" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const go = async (path) => { for (let i = 0; i < 3; i++) { const r = await page.goto(HOST + path, { waitUntil: "load" }).catch(() => null); if (r && r.status() < 500) return r; await page.waitForTimeout(1500); } };
  await go("/");
  await page.waitForTimeout(1200);
  const guest = page.getByText("Continuar como invitado").first();
  if (await guest.count()) { await guest.click(); await page.waitForTimeout(2500); }
  const rows = page.locator("a[href^='/v/']");
  ok((await rows.count()) >= 1, `${w}: Explorar lista locales`, String(await rows.count()));
  ok((await brokenWords(page)).length === 0, `${w}: Explorar sin palabras partidas`, JSON.stringify((await brokenWords(page)).slice(0, 3)));
  const o1 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok(o1 <= 1, `${w}: Explorar sin desborde`, String(o1));
  await page.screenshot({ path: `${OUT}/explorar-${w}.png` });
  await rows.first().click();
  await page.waitForURL(/\/v\//);
  await page.waitForTimeout(1500);
  const add = page.getByRole("button", { name: /^Agregar/ }).first();
  ok((await add.count()) >= 1, `${w}: la carta ofrece «Agregar»`);
  if ((await add.count()) >= 1) {
    const box = await add.boundingBox();
    ok(box && box.width >= 44 && box.height >= 44, `${w}: «Agregar» ≥44×44`, box ? `${Math.round(box.width)}×${Math.round(box.height)}` : "");
    await page.keyboard.press("Tab");
    await add.focus();
    const outline = await add.evaluate((el) => { const c = getComputedStyle(el); return { style: c.outlineStyle, width: parseFloat(c.outlineWidth) }; });
    ok(outline.style !== "none" && outline.width >= 2, `${w}: el foco por teclado de «Agregar» se ve`, JSON.stringify(outline));
    const infinite = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity).length);
    ok(infinite === 0, `${w}: con movimiento reducido no hay animaciones infinitas`, String(infinite));
    await add.click();
    await page.waitForTimeout(900);
    ok((await brokenWords(page)).length === 0, `${w}: carta con pie del carrito sin palabras partidas`, JSON.stringify((await brokenWords(page)).slice(0, 3)));
    await page.screenshot({ path: `${OUT}/carta-${w}.png` });
    await page.goto(`${HOST}/cart`, { waitUntil: "load" });
    await page.waitForTimeout(1200);
    ok((await brokenWords(page)).length === 0, `${w}: carrito sin palabras partidas`, JSON.stringify((await brokenWords(page)).slice(0, 3)));
    const o2 = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(o2 <= 1, `${w}: carrito sin desborde`, String(o2));
    await page.screenshot({ path: `${OUT}/carrito-${w}.png` });
  }
  for (const path of ["/acceso", "/equipo/acceso", "/no-existe-esta-ruta"]) {
    await go(path);
    await page.waitForTimeout(700);
    const bw = await brokenWords(page);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(bw.length === 0 && ov <= 1, `${w}: ${path} sin palabras partidas ni desborde`, `${bw.slice(0, 3).join("|")} ${ov}`);
  }
  ok(errors.length === 0, `${w}: sin errores de página`, errors.slice(0, 2).join(" | "));
  await ctx.close();
}
await browser.close();
console.log(fails ? `${fails} fallaron` : "Todo en orden");
process.exit(fails ? 1 : 0);
