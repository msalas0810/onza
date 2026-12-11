// Recorrido visual de Onza por rol: capturas reales de cada pantalla, estados y dispositivos, sobre una noche con 15 comandas.
//
// Uso (simulador local, no sirve contra una base alojada):
//   SHIM_MFA_EMAILS=<correo-del-operador> npm run demo:local -- --prod --scenarios --social
//   node scripts/design/capture.mjs --out capturas/despues [--only cliente,barra] [--list]
// Cada archivo se llama `<NN>-<id>__<dispositivo>-<tema>.png`. Después, `python3 scripts/design/sheets.py <carpeta>`
// arma las hojas de contacto. El movimiento reducido se activa para que cada captura sea determinista.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  APP,
  OPERATOR,
  PICNIC_TABLE_7,
  VENUES,
  ageOrders,
  cookiesFor,
  adminCreate,
  createCustomer,
  enterRole,
  brokenWords,
  launch,
  prepareNight,
  products,
  seedNight,
  sql,
} from "./lib.mjs";
import { randomUUID } from "node:crypto";

const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const OUT = flag("out", "capturas/despues");
const words = []; // escenas donde el navegador partió una palabra a mitad de renglón
const ONLY = flag("only", "")?.split(",").filter(Boolean) ?? [];
// --device m390,desk y --theme dark limitan la ronda (iterar rápido); sin ellos se capturan todos.
const DEVICE_FILTER = flag("device", "")?.split(",").filter(Boolean) ?? [];
const THEME_FILTER = flag("theme", "")?.split(",").filter(Boolean) ?? [];
mkdirSync(OUT, { recursive: true });

export const DEVICES = {
  m390: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  m320: { viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true },
  ipadL: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true },
  desk: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const browser = await launch();
const log = [];
const misses = [];
let counter = 0;
const note = (message) => {
  console.log(message);
  log.push(message);
};

/* ---------------------------------------------------------------- sesiones y contextos */
const sessions = {}; // rol -> cookies
const contexts = new Map(); // `${rol}|${dispositivo}|${tema}` -> { context, page }
async function sessionFor(role) {
  if (role === "anon") return [];
  if (sessions[role]) return sessions[role];
  if (role === "mega") {
    await adminCreate(OPERATOR, "clave-larga-de-prueba-1"); // 422 = ya existe
    sessions[role] = await cookiesFor(OPERATOR);
  }
  else if (role === "nuevo") {
    const person = await createCustomer(40, "vacio");
    sessions[role] = await cookiesFor(person.email, person.password);
  } else if (role === "sinperfil") {
    sessions[role] = await cookiesFor(`sin.perfil.${randomUUID().slice(0, 6)}@noche.test`).catch(async () => {
      const email = `sin.perfil.${randomUUID().slice(0, 6)}@noche.test`;
      await fetch(`${process.env.SHIM ?? "http://127.0.0.1:54321"}/auth/v1/admin/users`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer local-shim-service-role", apikey: "local-shim-service-role" },
        body: JSON.stringify({ email, password: "clave-larga-de-prueba-1", email_confirm: true }),
      });
      return cookiesFor(email);
    });
  } else {
    const { context } = await enterRole(browser, role);
    sessions[role] = (await context.cookies()).filter((c) => c.name.startsWith("sb-") || c.name.startsWith("onza"));
    await context.close();
  }
  return sessions[role];
}
async function pageFor(role, device, theme, fresh = false) {
  const key = `${role}|${device}|${theme}`;
  if (!fresh && contexts.has(key)) return contexts.get(key).page;
  const context = await browser.newContext({
    baseURL: APP,
    colorScheme: theme,
    reducedMotion: "reduce",
    locale: "es-CR",
    timezoneId: "America/Costa_Rica",
    ...DEVICES[device],
  });
  const cookies = await sessionFor(role);
  if (cookies.length) await context.addCookies(cookies.map((c) => ({ ...c, domain: new URL(APP).hostname })));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  contexts.set(key, { context, page });
  return page;
}

const settle = async (page, ms = 500) => {
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(ms);
};

/** Captura una pantalla en cada dispositivo y tema pedidos. `act` prepara el estado (abrir una hoja, escribir, etc.). */
async function snap(id, role, path, { devices = ["m390"], themes = ["dark"], act, full = false, group = role } = {}) {
  if (ONLY.length && !ONLY.includes(group)) return;
  counter += 1;
  const n = String(counter).padStart(2, "0");
  for (const device of devices)
    for (const theme of themes) {
      if ((DEVICE_FILTER.length && !DEVICE_FILTER.includes(device)) || (THEME_FILTER.length && !THEME_FILTER.includes(theme))) continue;
      try {
        const page = await pageFor(role, device, theme, !!act);
        if (path) await page.goto(path, { waitUntil: "domcontentloaded" });
        await settle(page);
        if (act) await act(page, device);
        await settle(page, 350);
        const file = join(OUT, `${n}-${id}__${device}-${theme}.png`);
        await page.screenshot({
          path: file,
          fullPage: full,
          ...(full ? { clip: undefined } : {}),
        });
        const split = await brokenWords(page);
        if (split.length) {
          words.push(`${id} ${device}/${theme}: ${split.slice(0, 8).join(", ")}`);
          note(`⚠ ${n}-${id} ${device}/${theme}: palabras partidas → ${split.slice(0, 8).join(", ")}`);
        }
        note(`✓ ${n}-${id} ${device}/${theme}`);
      } catch (error) {
        misses.push(`${id} ${device}/${theme}: ${String(error.message).split("\n")[0]}`);
        note(`✗ ${n}-${id} ${device}/${theme}: ${String(error.message).split("\n")[0]}`);
      } finally {
        if (act) {
          const key = `${role}|${device}|${theme}`;
          await contexts.get(key)?.context.close().catch(() => undefined);
          contexts.delete(key);
        }
      }
    }
}
const click = async (page, name, options = {}) => {
  const target = page.getByRole(options.role ?? "button", { name, exact: options.exact ?? false }).filter({ visible: true }).first();
  await target.click({ timeout: 6000 });
};

/* ---------------------------------------------------------------- una noche con datos */
const SKIP_WORLD = argv.includes("--skip-world");
note("— Noche: pedidos, edades y estados");
if (!SKIP_WORLD) {
  await prepareNight();
  // Una empresa con tres locales y su dueña (para el panel del dueño) y otra recién dada de alta, con un local sin terminar.
  await sql(`
    insert into public.organizations(id,name,slug,legal_name,contact_name,contact_email,plan,is_demo) values
     ('30000000-0000-4000-8000-0000000000a1','Grupo Escalante','grupo-escalante','Grupo Escalante S.A.','Ana Rojas','ana@equipo.demo','standard',true),
     ('30000000-0000-4000-8000-0000000000a2','Cervecería La Ronda','cerveceria-la-ronda','Cervecería La Ronda S.A.','Pendiente',null,'free',true) on conflict do nothing;
    update public.venues set organization_id='30000000-0000-4000-8000-0000000000a1' where slug in ('picnic','sala-norte','patio-central');
    insert into public.org_memberships(organization_id,user_id,role) select '30000000-0000-4000-8000-0000000000a1', id, 'owner' from auth.users where email='ana@equipo.demo' on conflict do nothing;`).catch((e) => note(`  (organizaciones: ${e.message})`));
}
const bartenderCookies = await sessionFor("bartender");
const staff = await browser.newContext({ baseURL: APP });
await staff.addCookies(bartenderCookies.map((c) => ({ ...c, domain: new URL(APP).hostname })));
const post = async (context, path, data) => {
  const response = await context.request.post(`${APP}${path}`, { headers: { origin: APP }, data });
  return { status: response.status(), body: await response.json().catch(() => ({})) };
};
const getJson = async (context, path) => (await context.request.get(`${APP}${path}`)).json().catch(() => null);
const transition = async (order, action, reason) => {
  const fresh = await post(staff, "/api/commands", { action: "get", orderId: order.id });
  return post(staff, "/api/commands", { action, orderId: order.id, expectedVersion: fresh.body.version, idempotencyKey: randomUUID(), ...(reason ? { reason } : {}) });
};
async function deliver(entry, venueId) {
  const [mine] = (await getJson(entry.context, `/api/orders?order=${entry.order.id}`)) ?? [];
  const resolved = await post(staff, "/api/commands", { action: "resolve", venueId, code: mine.pickup_code });
  await post(staff, "/api/commands", { action: "capture", orderId: entry.order.id, claimId: resolved.body.claim_id });
  return post(staff, "/api/commands", { action: "complete", orderId: entry.order.id, claimId: resolved.body.claim_id, physicalHandoff: true });
}

const night = SKIP_WORLD ? { orders: [] } : await seedNight(browser, VENUES.picnic, { count: 13 });
// 0-2 listos para retirar (los más viejos), 3-8 en preparación, 9-11 ya entregados, 12 cancelado.
const ages = [41, 38, 35, 31, 27, 23, 19, 16, 13, 70, 66, 62, 58];
if (!SKIP_WORLD) {
  await ageOrders(night.orders, ages);
  for (const entry of night.orders.slice(0, 9)) await transition(entry.order, "accept");
  for (const entry of night.orders.slice(0, 3)) await transition(entry.order, "ready");
  for (const entry of night.orders.slice(9, 12)) {
    await transition(entry.order, "accept");
    await transition(entry.order, "ready");
    await deliver(entry, VENUES.picnic.id);
  }
  await transition(night.orders[12].order, "cancel", "Sin stock de la bebida");
  await sql("update public.venues set demo_listed=true");
}
/** Seis comandas nuevas con su cuenta regresiva de 5 minutos para aceptarlas: se piden justo antes de mirar la barra. */
async function freshQueued() {
  if (SKIP_WORLD && !argv.includes("--fresh")) return;
  // Las comandas nuevas de una ronda anterior ya vencieron (5 min): se retiran para no llenar la capacidad del local.
  await sql(`update public.orders set status='expired' where status='queued' and venue_id='${VENUES.picnic.id}'`);
  const fresh = await seedNight(browser, VENUES.picnic, { count: 6 });
  const seconds = [270, 205, 150, 95, 50, 12];
  for (let i = 0; i < fresh.orders.length; i++)
    await sql(`update public.orders set created_at=now()-interval '${seconds[i]} seconds', queued_at=now()-interval '${seconds[i]} seconds', deadline=now()+interval '${300 - seconds[i]} seconds' where id='${fresh.orders[i].order.id}'`);
}

const picnicProducts = await products(VENUES.picnic.id);
const spritz = picnicProducts.find((p) => p.name === "Spritz") ?? picnicProducts[0];

/* ---------------------------------------------------------------- 1. Sin sesión */
const both = { devices: ["m390", "desk"], themes: ["dark", "light"] };
await snap("acceso", "anon", "/acceso", { ...both, group: "acceso" });
await snap("acceso-m320", "anon", "/acceso", { devices: ["m320"], group: "acceso" });
await snap("registro", "anon", "/acceso?modo=crear", { ...both, group: "acceso" });
await snap("acceso-error", "anon", "/acceso?modo=entrar", {
  group: "acceso",
  themes: ["dark", "light"],
  act: async (page) => {
    await page.locator('input[type="email"], input[name="email"], input[autocomplete="username"]').first().fill("correo-que-no-existe");
    await page.locator('input[type="password"]').first().fill("x");
    await page.getByRole("button", { name: /^Entrar$/ }).filter({ visible: true }).first().click().catch(() => undefined);
    await page.waitForTimeout(700);
  },
});
await snap("recuperar", "anon", "/recuperar", { group: "acceso", themes: ["dark", "light"] });
await snap("equipo-acceso", "anon", "/equipo/acceso", { devices: ["m390", "desk"], themes: ["dark", "light"], group: "acceso" });
await snap("panel-acceso", "anon", "/panel/acceso", { devices: ["m390", "desk"], themes: ["dark", "light"], group: "acceso" });
await snap("onboarding", "sinperfil", "/onboarding", { devices: ["m390", "desk"], themes: ["dark", "light"], group: "acceso" });
await snap("interno", "anon", "/interno", { group: "acceso", themes: ["dark", "light"] });
await snap("politicas", "anon", "/policies", { group: "acceso", themes: ["dark", "light"] });
await snap("no-existe", "anon", "/esta-pantalla-no-existe", { group: "acceso", themes: ["dark", "light"] });

/* ---------------------------------------------------------------- 2. Cliente */
await snap("explorar", "customer", "/", { devices: ["m390", "m320", "ipad", "desk"], themes: ["dark", "light"], group: "cliente" });
await snap("explorar-busqueda", "customer", "/", {
  group: "cliente",
  themes: ["dark", "light"],
  act: async (page) => {
    await page.getByRole("combobox").or(page.getByRole("searchbox")).or(page.locator('input[type="search"], input[placeholder*="Buscar"]')).first().fill("pic");
    await page.waitForTimeout(500);
  },
});
await snap("explorar-vacio", "customer", "/", {
  group: "cliente",
  act: async (page) => {
    await page.locator('input[type="search"], input[placeholder*="Buscar"]').first().fill("zzzz");
    await page.waitForTimeout(500);
  },
});
await snap("local", "customer", "/v/picnic", { devices: ["m390", "m320", "ipad", "desk"], themes: ["dark", "light"], group: "cliente" });
await snap("local-largo", "customer", "/v/picnic", { group: "cliente", full: true });
await snap("producto", "customer", `/v/picnic/p/${spritz.id}`, { devices: ["m390", "desk"], themes: ["dark", "light"], group: "cliente" });
await snap("carrito-vacio", "nuevo", "/cart", { group: "cliente", themes: ["dark", "light"] });
await snap("agregado", "customer", `/v/picnic?spot=${PICNIC_TABLE_7}`, {
  group: "cliente",
  themes: ["dark", "light"],
  act: async (page) => {
    await page.locator("li, article").filter({ hasText: "Spritz" }).first().getByRole("button", { name: /Agregar/ }).first().click();
    await page.locator("li, article").filter({ hasText: "Mojito" }).first().getByRole("button", { name: /Agregar/ }).first().click();
    await page.waitForTimeout(400);
  },
});
await snap("carrito", "customer", "/v/picnic", {
  group: "cliente",
  devices: ["m390", "desk"],
  themes: ["dark", "light"],
  act: async (page) => {
    for (const name of ["Spritz", "Mojito", "Cerveza"])
      await page.locator("li, article").filter({ hasText: name }).first().getByRole("button", { name: /Agregar/ }).first().click();
    await page.goto("/cart");
  },
});
await snap("checkout", "customer", "/v/picnic", {
  group: "cliente",
  devices: ["m390", "desk"],
  themes: ["dark", "light"],
  act: async (page) => {
    for (const name of ["Spritz", "Mojito", "Cerveza"])
      await page.locator("li, article").filter({ hasText: name }).first().getByRole("button", { name: /Agregar/ }).first().click();
    await page.goto("/checkout");
    await settle(page, 900);
  },
});
await snap("picnic-mapa", "customer", `/v/picnic`, {
  group: "cliente",
  devices: ["m390", "ipad", "desk"],
  themes: ["dark", "light"],
  act: async (page) => {
    await click(page, /Marcar en el mapa/);
    await settle(page, 900);
  },
});
await snap("picnic-mapa-pin", "customer", `/v/picnic`, {
  group: "cliente",
  devices: ["m390"],
  themes: ["dark", "light"],
  act: async (page) => {
    await click(page, /Marcar en el mapa/);
    await settle(page, 900);
    const map = page.locator('[class*="plan"], [class*="map"]').filter({ has: page.locator("img, svg") }).first();
    const box = await map.boundingBox().catch(() => null);
    if (box) await page.mouse.click(box.x + box.width * 0.58, box.y + box.height * 0.45);
    await page.waitForTimeout(500);
  },
});
await snap("picnic-mesa", "customer", `/v/picnic?spot=${PICNIC_TABLE_7}`, { group: "cliente", devices: ["m390", "desk"], themes: ["dark", "light"] });

// Pedido de María por la interfaz y su recorrido con la barra.
note("— Pedido de María por la interfaz");
let mariaOrder = null;
if (!ONLY.length || ONLY.includes("cliente")) {
  const page = await pageFor("customer", "m390", "dark", true);
  try {
    await page.goto(`/v/picnic?spot=${PICNIC_TABLE_7}`, { waitUntil: "domcontentloaded" });
    await settle(page);
    for (const name of ["Spritz", "Mojito"])
      await page.locator("li, article").filter({ hasText: name }).first().getByRole("button", { name: /Agregar/ }).first().click();
    await page.goto("/checkout");
    await settle(page, 1200);
    for (const box of await page.getByRole("checkbox").all()) await box.check().catch(() => undefined);
    await page.getByRole("button", { name: /^Pedir/ }).first().click();
    await page.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 30_000 });
    mariaOrder = { id: new URL(page.url()).pathname.split("/").at(-1) };
    note(`  pedido ${mariaOrder.id}`);
  } catch (error) {
    misses.push(`pedido de María: ${error.message.split("\n")[0]}`);
  }
}
if (mariaOrder) {
  const orderPath = `/orders/${mariaOrder.id}`;
  const stage = (id) => snap(id, "customer", orderPath, { group: "cliente", devices: ["m390", "desk"], themes: ["dark", "light"] });
  await stage("pedido-espera");
  await transition(mariaOrder, "accept");
  await stage("pedido-preparando");
  await transition(mariaOrder, "ready");
  await stage("pedido-listo");
  await snap("pedido-listo-m320", "customer", orderPath, { group: "cliente", devices: ["m320"], themes: ["dark"] });
}
let pickupOrder = null;
if (!ONLY.length || ONLY.includes("cliente")) {
  const page = await pageFor("customer", "m390", "dark", true);
  try {
    await page.goto("/v/picnic", { waitUntil: "domcontentloaded" });
    await settle(page);
    for (const name of ["Cerveza", "Gin tonic"])
      await page.locator("li, article").filter({ hasText: name }).first().getByRole("button", { name: /Agregar/ }).first().click();
    await page.goto("/checkout");
    await settle(page, 1200);
    for (const box of await page.getByRole("checkbox").all()) await box.check().catch(() => undefined);
    await page.getByRole("button", { name: /^Pedir/ }).first().click();
    await page.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 30_000 });
    pickupOrder = { id: new URL(page.url()).pathname.split("/").at(-1) };
    await transition(pickupOrder, "accept");
    await transition(pickupOrder, "ready");
    await snap("retiro-listo", "customer", `/orders/${pickupOrder.id}`, { group: "cliente", devices: ["m390", "m320", "desk"], themes: ["dark", "light"] });
  } catch (error) {
    misses.push(`pedido de retiro: ${error.message.split("\n")[0]}`);
  }
}
await snap("pedidos", "customer", "/orders", { devices: ["m390", "desk"], themes: ["dark", "light"], group: "cliente" });
await snap("pedidos-vacio", "nuevo", "/orders", { group: "cliente", themes: ["dark", "light"] });
await snap("cuenta", "customer", "/cuenta", { devices: ["m390", "desk"], themes: ["dark", "light"], group: "cliente" });
await snap("cuenta-largo", "customer", "/cuenta", { group: "cliente", full: true, themes: ["dark"] });
await snap("cuenta-editar", "customer", "/cuenta", {
  group: "cliente",
  act: async (page) => {
    await click(page, /Editar perfil/);
    await settle(page, 500);
  },
});
await snap("actividad", "customer", "/actividad", { group: "social", devices: ["m390", "desk"], themes: ["dark", "light"] });
for (const [id, path] of [["amigos", "/amigos"], ["juego", "/juego"], ["avatar", "/avatar"], ["tienda", "/tienda"], ["ranking", "/ranking"], ["bares", "/bares"], ["historias", "/historias"]])
  await snap(id, "customer", path, { group: "social", devices: ["m390", "desk"], themes: ["dark", "light"] });
await snap("sesion-activa", "anon", "/sesion-activa", { group: "acceso" });

if (mariaOrder) {
  const entry = { order: mariaOrder, context: (await pageFor("customer", "m390", "dark")).context() };
  await deliver(entry, VENUES.picnic.id);
  await snap("pedido-entregado", "customer", `/orders/${mariaOrder.id}`, { group: "cliente", devices: ["m390", "desk"], themes: ["dark", "light"] });
}

/* ---------------------------------------------------------------- 3. Barra */
await freshQueued();
const bar = `/staff/${VENUES.picnic.id}`;
await snap("equipo-locales", "bartender", "/equipo/locales", { group: "barra", devices: ["m390", "ipadL"], themes: ["dark", "light"] });
await snap("cola", "bartender", bar, { group: "barra", devices: ["m390", "m320", "ipad", "ipadL", "desk"], themes: ["dark", "light"] });
await snap("cola-largo", "bartender", bar, { group: "barra", devices: ["m390"], themes: ["dark"], full: true });
await snap("cola-validar", "bartender", bar, {
  group: "barra",
  devices: ["m390", "ipadL"],
  themes: ["dark", "light"],
  act: async (page) => {
    await click(page, /Validar retiro/);
    await settle(page, 600);
  },
});
await snap("cola-agotados", "bartender", bar, {
  group: "barra",
  devices: ["m390", "ipadL"],
  themes: ["dark"],
  act: async (page) => {
    await page.getByText(/agotados/i).filter({ visible: true }).first().click().catch(() => undefined);
    await settle(page, 600);
  },
});

/* ---------------------------------------------------------------- 4. Administrador del local */
await freshQueued();
await snap("panel", "admin", "/panel", { group: "admin", devices: ["m390", "desk"], themes: ["dark", "light"] });
for (const tab of ["ahora", "pedidos", "menu", "disponibilidad", "entrega", "negocio", "equipo", "fidelizacion", "resumen"])
  await snap(`admin-${tab}`, "admin", `/admin/${VENUES.picnic.id}?tab=${tab}`, {
    group: "admin",
    devices: tab === "ahora" || tab === "resumen" ? ["m390", "ipad", "desk"] : ["m390", "desk"],
    themes: tab === "ahora" || tab === "resumen" ? ["dark", "light"] : ["dark"],
  });
await snap("admin-resumen-largo", "admin", `/admin/${VENUES.picnic.id}?tab=resumen`, { group: "admin", devices: ["desk"], themes: ["light"], full: true });
await snap("admin-menu-editar", "admin", `/admin/${VENUES.picnic.id}?tab=menu&editar=${spritz.id}`, { group: "admin", devices: ["m390", "desk"], themes: ["dark", "light"] });
await snap("admin-qr", "admin", `/admin/${VENUES.picnic.id}/qr`, { group: "admin", devices: ["m390", "desk"] });
await snap("panel-inicio", "admin", "/panel", { group: "admin", devices: ["m390", "desk"], themes: ["dark", "light"] });
for (const [id, path] of [["menu", "/panel/menu"], ["personal", "/panel/personal"], ["ventas", "/panel/ventas"], ["clientes", "/panel/clientes"], ["horarios", "/panel/horarios"], ["inventario", "/panel/inventario"]])
  await snap(`panel-${id}`, "admin", path, { group: "admin", devices: ["m390", "desk"], themes: ["dark", "light"] });

/* ---------------------------------------------------------------- 5. Mega admin */
const mega = { group: "mega", devices: ["desk", "m390"], themes: ["light", "dark"] };
await snap("mega-inicio", "mega", "/admin", mega);
for (const [id, path] of [["negocios", "/admin/negocios"], ["empresas", "/admin/empresas"], ["establecimientos", "/admin/establecimientos"], ["pedidos", "/admin/pedidos"], ["clientes", "/admin/clientes"], ["usuarios", "/admin/usuarios"], ["historial", "/admin/historial"], ["auditoria", "/admin/auditoria"], ["finanzas", "/admin/finanzas"], ["seguridad", "/admin/seguridad"], ["economia", "/admin/economia"], ["avatares", "/admin/avatares"], ["moderacion", "/admin/moderacion"]])
  await snap(`mega-${id}`, "mega", path, { group: "mega", devices: ["desk"], themes: ["light", "dark"] });
await snap("mega-nueva-empresa", "mega", "/admin/nueva-empresa", { group: "mega", devices: ["desk", "m390"], themes: ["light", "dark"] });
await snap("mega-nuevo-establecimiento", "mega", "/admin/nuevo-establecimiento", { group: "mega", devices: ["desk"], themes: ["light", "dark"] });
await snap("mega-pedidos-m390", "mega", "/admin/pedidos", { group: "mega", devices: ["m390"], themes: ["dark"] });

writeFileSync(join(OUT, "_log.txt"), `${log.join("\n")}\n\nFALLAS (${misses.length})\n${misses.join("\n")}\n`);
writeFileSync(join(OUT, "_palabras-partidas.txt"), `${words.join("\n")}\n`);
console.log(`\nListo: ${counter} escenas, ${misses.length} fallas, ${words.length} con palabras partidas. Registro en ${join(OUT, "_log.txt")}`);
await browser.close();
