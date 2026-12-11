// Utilidades de las capturas de diseño: sesiones por rol, una noche con pedidos a distintas edades y una sola forma de abrir
// Chromium. Solo contra el simulador local (`npm run demo:local -- --prod --scenarios`), nunca contra una base alojada.
//
// Variables: APP (default http://127.0.0.1:3100), SHIM (default http://127.0.0.1:54321).
import { randomBytes, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { chromium } from "playwright";

export const APP = process.env.APP ?? "http://127.0.0.1:3100";
export const SHIM = process.env.SHIM ?? "http://127.0.0.1:54321";
export const SERVICE_KEY = "local-shim-service-role";
export const PUBLISHABLE_KEY = "local-shim-publishable";
export const TESTER_CODE = "onza-demo-local-2026";
export const OPERATOR = "admin.choliempresas@gmail.com";

export const VENUES = {
  picnic: { id: "20000000-0000-4000-8000-000000000004", slug: "picnic" },
  salaNorte: { id: "20000000-0000-4000-8000-000000000001", slug: "sala-norte" },
  patio: { id: "20000000-0000-4000-8000-000000000002", slug: "patio-central" },
};
export const PICNIC_TABLE_7 = "50000000-0000-4000-8000-000000000007";

/** Un navegador con el Chromium ya instalado en la máquina (o el de Playwright si no hay uno propio). */
export function launch() {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM || (process.env.CI ? undefined : "/opt/pw-browsers/chromium");
  return chromium.launch({ executablePath, args: ["--no-sandbox"] });
}

export async function sql(query) {
  const response = await fetch(`${SHIM}/__fixture/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql: query }),
  });
  if (!response.ok) throw new Error(`fixture sql ${response.status}: ${await response.text()}`);
  return response.json().catch(() => null);
}

export async function adminCreate(email, given) {
  const password = given ?? randomBytes(18).toString("base64url");
  const response = await fetch(`${SHIM}/auth/v1/admin/users`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY },
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  if (!response.ok && response.status !== 422) throw new Error(`crear ${email}: ${response.status}`);
  const body = await response.json().catch(() => ({}));
  return { id: body.id, password };
}

/** Cookies de sesión con el mismo formato que `@supabase/ssr` (el simulador acepta cualquier contraseña). */
export async function cookiesFor(email, password = "cualquiera-largo-1") {
  const cookies = [];
  const auth = createServerClient(SHIM, PUBLISHABLE_KEY, { cookies: { getAll: () => [], setAll: (v) => cookies.push(...v) } });
  const { error } = await auth.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sesión de ${email}: ${error.message}`);
  const { hostname } = new URL(APP);
  return cookies.map(({ name, value }) => ({ name, value, domain: hostname, path: "/", sameSite: "Lax" }));
}

export async function contextFor(browser, email, options = {}) {
  const context = await browser.newContext({ baseURL: APP, ...options });
  if (email) await context.addCookies(await cookiesFor(email));
  return context;
}

/** Entrada de un rol con un clic, como `/interno`: el servidor decide el destino. */
export async function enterRole(browser, role, options = {}) {
  const context = await browser.newContext({ baseURL: APP, ...options });
  const page = await context.newPage();
  await page.goto("/interno");
  const reply = await page.evaluate(
    async ({ role, code }) => {
      const r = await fetch("/api/demo-session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, code }) });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    { role, code: TESTER_CODE },
  );
  if (reply.status !== 200) throw new Error(`rol ${role}: ${JSON.stringify(reply)}`);
  return { context, page, next: reply.body.next };
}

const TERMS = "demo-v1";
const run = randomBytes(2).toString("hex");
async function onboardPerson(person, index, tag) {
  const jar = [];
  const auth = createServerClient(SHIM, PUBLISHABLE_KEY, { cookies: { getAll: () => [], setAll: (v) => jar.push(...v) } });
  const { error } = await auth.auth.signInWithPassword({ email: person.email, password: person.password });
  if (error) throw new Error(`ingreso ${person.email}: ${error.message}`);
  const { error: rpc } = await auth.rpc("complete_onboarding", {
    input: {
      fullName: person.name,
      username: `${tag}${run}${index}`,
      phoneCountry: "+506",
      phone: `8${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`,
      birthDate: "1995-05-05",
      termsVersion: TERMS,
      privacyVersion: TERMS,
      accepted: "true",
      news: "false",
      offers: "false",
    },
  });
  if (rpc) throw new Error(`alta ${person.email}: ${rpc.message}`);
}

const NAMES = ["Camila Rojas", "Diego Vargas", "Valeria Núñez", "Tomás Chacón", "Sofía Quesada", "Mateo Zamora", "Lucía Alvarado", "Andrés Brenes", "Paula Solano", "Gabriel Esquivel", "Daniela Mora", "Esteban Jiménez", "Fernanda Castro", "Santiago Araya", "Isabella Carvajal"];

let serial = 0;
export async function createCustomer(index, tag = "dis") {
  const unique = serial++;
  const email = `${tag}.${unique}.${randomBytes(2).toString("hex")}@noche.test`;
  const made = await adminCreate(email);
  const person = { id: made.id, email, password: made.password, name: NAMES[index % NAMES.length] };
  await onboardPerson(person, unique, tag);
  return person;
}

async function post(context, path, data) {
  const response = await context.request.post(`${APP}${path}`, { headers: { origin: APP }, data });
  return { status: response.status(), body: await response.json().catch(() => ({})) };
}

export async function products(venueId) {
  const response = await fetch(`${SHIM}/rest/v1/products?select=id,name,price_minor,version,available&venue_id=eq.${venueId}`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  return response.json();
}

/** El simulador arranca con los pagos simulados apagados y los locales de ejemplo ocultos: se encienden para las capturas. */
export async function prepareNight() {
  await sql("update private.configuration set allow_scenarios=true where id");
  for (const venue of Object.values(VENUES)) await sql(`update public.venues set demo_listed=true where id='${venue.id}'`);
}

export function createInput(venueId, lines, extra = {}) {
  return {
    action: "create",
    venueId,
    items: lines.map(([p, quantity]) => ({ productId: p.id, quantity, expectedProductVersion: p.version, expectedPriceMinor: p.price_minor })),
    idempotencyKey: randomUUID(),
    termsVersion: TERMS,
    privacyVersion: TERMS,
    adult: true,
    scenario: "approved",
    ...extra,
  };
}

/**
 * Una noche con `count` pedidos en un local. Cada pedido nace en el estado que corresponde a su edad:
 * los más viejos ya están aceptados, los más nuevos esperan. Devuelve los pedidos con su persona y su cuenta.
 */
export async function seedNight(browser, venue, { count = 15 } = {}) {
  const menu = await products(venue.id);
  const byName = Object.fromEntries(menu.map((p) => [p.name, p]));
  const names = Object.keys(byName);
  const orders = [];
  for (let i = 0; i < count; i++) {
    const person = await createCustomer(i);
    const context = await contextFor(browser, person.email);
    const lines = [
      [byName[names[i % names.length]], 1 + (i % 3)],
      ...(i % 4 === 0 ? [[byName[names[(i + 2) % names.length]], 1]] : []),
    ];
    const reply = await post(context, "/api/commands", createInput(venue.id, lines));
    if (reply.status !== 200) throw new Error(`pedido ${i}: ${reply.status} ${JSON.stringify(reply.body)}`);
    orders.push({ person, context, order: reply.body });
  }
  return { orders, menu };
}

/** Rejuvenece o envejece los pedidos: la cola de la barra ordena por antigüedad. */
export async function ageOrders(entries, minutesList) {
  for (let i = 0; i < entries.length; i++) {
    const minutes = minutesList[i % minutesList.length];
    await sql(`update public.orders set created_at = now() - interval '${minutes} minutes' where id='${entries[i].order.id}'`);
  }
}

export async function transitionOrder(staffPage, order, action, reason) {
  const fresh = await post(staffPage.context(), "/api/commands", { action: "get", orderId: order.id });
  return post(staffPage.context(), "/api/commands", {
    action,
    orderId: order.id,
    expectedVersion: fresh.body.version,
    idempotencyKey: randomUUID(),
    ...(reason ? { reason } : {}),
  });
}

/** Palabras de 4+ letras que ocupan dos renglones: el navegador las partió a la fuerza porque no cabían enteras. */
export const brokenWords = (page) =>
  page.evaluate(() => {
    const found = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      if (!el || el.closest("script, style, noscript, [aria-hidden='true'], .sr-only, .dock-unit")) continue;
      const frame = el.getBoundingClientRect();
      if (frame.width < 4 || frame.height < 4 || getComputedStyle(el).visibility === "hidden") continue;
      for (const m of node.textContent.matchAll(/[\p{L}\p{N}]{4,}/gu)) { // palabras reales: una URL o una fecha parten en sus signos
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (rects.length < 2) continue;
        const tops = rects.map((r) => r.top);
        if (Math.max(...tops) - Math.min(...tops) > rects[0].height * 0.6) found.add(m[0]);
      }
    }
    return [...found];
  });
