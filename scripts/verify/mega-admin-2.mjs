// Recorrido del Mega Admin 2.0 contra el entorno local (`npm run demo:local`: migraciones reales sobre una base simulada), con un
// navegador real: rutas nuevas cerradas para todos menos el operador, búsqueda global, tabla (buscar, ordenar, exportar), deshacer y
// rehacer desde el encabezado, comparador con restauración parcial, papelera, borrador autoguardado, pedidos, clientes y finanzas,
// y capturas en escritorio y móvil.
//
// Uso: SHIM_MFA_EMAILS=admin.choliempresas@gmail.com PORT=3199 SHIM_PORT=54399 npm run demo:local &
//      node scripts/verify/mega-admin-2.mjs <carpeta-de-capturas>
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const APP = process.env.APP ?? "http://127.0.0.1:3199";
const SHIM = process.env.SHIM ?? "http://127.0.0.1:54399";
const OUT = process.argv[2] ?? "capturas-mega-admin";
const OPERATOR = "admin.choliempresas@gmail.com";
mkdirSync(OUT, { recursive: true });

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${name}${ok || !detail ? "" : `  → ${detail}`}`);
  if (!ok) failures++;
};
async function createUser(email) {
  await fetch(`${SHIM}/auth/v1/admin/users`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer local-shim-service-role", apikey: "local-shim-service-role" },
    body: JSON.stringify({ email, password: "clave-larga-de-prueba-1", email_confirm: true }),
  });
}
async function cookiesFor(email) {
  const cookies = [];
  const auth = createServerClient(SHIM, "local-shim-publishable", { cookies: { getAll: () => [], setAll: (v) => cookies.push(...v) } });
  const { error } = await auth.auth.signInWithPassword({ email, password: "cualquiera-largo-1" });
  if (error) throw new Error(`Sesión de ${email}: ${error.message}`);
  return cookies.map(({ name, value }) => ({ name, value, domain: "127.0.0.1", path: "/", sameSite: "Lax" }));
}
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM || undefined });
const newContext = async (email, viewport = { width: 1280, height: 900 }) => {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
  if (email) await context.addCookies(await cookiesFor(email));
  return context;
};
const api = (context) => ({
  command: async (body) => {
    const r = await context.request.post(`${APP}/api/platform-admin/commands`, { headers: { origin: APP, "content-type": "application/json" }, data: JSON.stringify(body) });
    return { status: r.status(), body: await r.json().catch(() => null) };
  },
});

for (const path of ["/admin", "/admin/pedidos", "/admin/historial", "/admin/clientes", "/admin/finanzas", "/admin/nueva-empresa", "/admin/empresas"])
  await fetch(`${APP}${path}`, { redirect: "manual" }).catch(() => undefined);
await createUser(OPERATOR);
await createUser("impostor@ejemplo.com");

// ---------------------------------------------------------------- A. Rutas nuevas: 404 para todos menos el operador
const newPaths = ["/admin/pedidos", "/admin/clientes", "/admin/historial", "/admin/historial?tab=papelera", "/admin/historial/1", "/api/platform-admin/drafts", "/api/platform-admin/data?view=search&q=bar"];
for (const [label, email] of [["sin sesión", null], ["consumidor", "maria@correo.demo"], ["admin de local", "ana@equipo.demo"], ["otro correo verificado", "impostor@ejemplo.com"]]) {
  const context = await newContext(email);
  const bad = [];
  for (const path of newPaths) {
    const code = (await context.request.get(`${APP}${path}`, { maxRedirects: 0 })).status();
    if (code !== 404) bad.push([path, code]);
  }
  const put = (await context.request.put(`${APP}/api/platform-admin/drafts`, { headers: { origin: APP, "content-type": "application/json" }, data: JSON.stringify({ key: "x1", payload: {} }) })).status();
  if (put !== 404) bad.push(["PUT drafts", put]);
  check(`${label}: 404 en las rutas nuevas`, bad.length === 0, JSON.stringify(bad));
  await context.close();
}

// ---------------------------------------------------------------- B. Operador
const ctx = await newContext(OPERATOR);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const { command } = api(ctx);

const stamp = Date.now().toString(36);
const created = await command({
  command: "onboard",
  organization: { name: `Bar Prueba ${stamp}`, slug: `bar-prueba-${stamp}`, legal_name: "", tax_id: "3101123456", country: "CR", currency: "CRC", notes: "", plan: "free", is_demo: true },
  venue: { name: `Local Prueba ${stamp}`, slug: `local-prueba-${stamp}`, zone: "Centro" },
  owner: { email: `dueno-${stamp}@ejemplo.com` },
});
check("alta de empresa por la API", created.status === 200 && created.body?.ok, JSON.stringify(created.body));
const orgId = created.body?.result?.organization_id;
const venueId = created.body?.result?.venue_id;

// Un cambio devuelve sus versiones reversibles para el deshacer del encabezado.
const upd = await command({ command: "org_update", id: orgId, values: { notes: "Nota de prueba" } });
check("una acción devuelve las versiones que dejó", upd.body?.versions?.length === 1, JSON.stringify(upd.body));

// Dashboard y marco
await page.goto(`${APP}/admin`);
const navOk = await page.getByRole("navigation", { name: "Mega Admin" }).isVisible();
const searchOk = await page.getByRole("combobox", { name: /Buscar en toda la plataforma/ }).isVisible();
const menuHidden = !(await page.getByRole("button", { name: "Menú" }).isVisible());
check("marco: barra lateral con grupos, búsqueda global y sin botón Menú en escritorio", navOk && searchOk && menuHidden, JSON.stringify({ navOk, searchOk, menuHidden }));
await page.screenshot({ path: `${OUT}/01-dashboard-1280.png`, fullPage: true });

// Búsqueda global (Ctrl+K)
await page.keyboard.press("Control+k");
await page.keyboard.type(`prueba ${stamp}`.slice(0, 12));
await page.getByRole("combobox", { name: /Buscar en toda la plataforma/ }).fill(`Bar Prueba ${stamp}`);
const option = page.getByRole("option").filter({ hasText: `Bar Prueba ${stamp}` }).first();
await option.waitFor({ timeout: 10000 }).catch(() => undefined);
check("búsqueda global encuentra la empresa", await option.isVisible());
await page.screenshot({ path: `${OUT}/02-busqueda-1280.png` });
await page.getByRole("combobox", { name: /Buscar en toda la plataforma/ }).press("Enter");
await page.waitForURL(`**/admin/empresas/${orgId}`, { timeout: 15000 }).catch(() => undefined);
check("Enter abre la ficha de la empresa", page.url().endsWith(`/admin/empresas/${orgId}`), page.url());

// Deshacer / rehacer desde el encabezado (la pila es por pestaña: se registra la acción desde esta página).
await page.evaluate(() => sessionStorage.clear());
await page.evaluate(async (id) => {
  const r = await fetch("/api/platform-admin/commands", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ command: "org_update", id, values: { notes: "Antes de deshacer" } }) });
  const body = await r.json();
  const s = { undo: [{ versionIds: body.versions.map((v) => v.id), title: body.versions.map((v) => v.title).join(", "), at: new Date().toISOString() }], redo: [] };
  sessionStorage.setItem("onza.admin.history.v1", JSON.stringify(s));
}, orgId);
await page.reload();
const undoBtn = page.getByRole("button", { name: /^Deshacer:/ });
check("el botón Deshacer muestra la última acción", await undoBtn.isEnabled());
await undoBtn.click();
await page.getByRole("button", { name: /^Rehacer:/ }).waitFor({ timeout: 15000 }).catch(() => undefined);
const notesAfterUndo = await ctx.request.get(`${APP}/api/platform-admin/data?view=organization&id=${orgId}`).then((r) => r.json()).then((b) => b.data?.organization?.notes);
check("Deshacer devuelve la nota anterior", notesAfterUndo === "Nota de prueba", String(notesAfterUndo));
await page.getByRole("button", { name: /^Rehacer:/ }).click();
await page.getByRole("button", { name: /^Deshacer:/ }).waitFor({ timeout: 15000 }).catch(() => undefined);
const notesAfterRedo = await ctx.request.get(`${APP}/api/platform-admin/data?view=organization&id=${orgId}`).then((r) => r.json()).then((b) => b.data?.organization?.notes);
check("Rehacer vuelve a aplicarla", notesAfterRedo === "Antes de deshacer", String(notesAfterRedo));

// Historial: tabla con búsqueda, orden y exportación; comparador con restauración parcial.
await page.goto(`${APP}/admin/historial?entidad=public.organizations&id=${orgId}`);
const rows = page.locator("table tbody tr");
check("historial del registro: altas, cambios y restauraciones", (await rows.count()) >= 4, String(await rows.count()));
await page.getByRole("searchbox", { name: "Buscar en la tabla" }).fill("Deshacer desde el panel");
await page.waitForTimeout(300);
check("la tabla filtra por texto y lo deja en la URL", (await rows.count()) === 1 && page.url().includes("h_q="), `${await rows.count()} ${page.url()}`);
await page.getByRole("searchbox", { name: "Buscar en la tabla" }).fill("");
await page.getByRole("button", { name: /^Fecha/ }).click();
check("ordenar por columna marca aria-sort", (await page.locator('th[aria-sort="ascending"]').count()) === 1);
const [download] = await Promise.all([page.waitForEvent("download", { timeout: 10000 }).catch(() => null), page.getByRole("button", { name: "Exportar CSV" }).click()]);
check("exportar CSV descarga un archivo", Boolean(download && (await download.suggestedFilename()).startsWith("historial-")));
await page.screenshot({ path: `${OUT}/03-historial-1280.png`, fullPage: true });

const firstUpdate = upd.body.versions[0].id;
await page.goto(`${APP}/admin/historial/${firstUpdate}`);
await page.screenshot({ path: `${OUT}/04-comparador-1280.png`, fullPage: true });
await page.getByLabel("Motivo (obligatorio, queda en la auditoría)").fill("Prueba del comparador");
await page.getByRole("button", { name: /Volver a los valores de «Antes»/ }).click();
const conflict = page.getByText("El registro cambió después de esta versión");
await conflict.waitFor({ timeout: 10000 }).catch(() => undefined);
check("comparador: detecta que el campo cambió después", await conflict.isVisible());
await page.getByRole("button", { name: "Aplicar de todos modos" }).click();
await page.waitForURL((u) => !u.pathname.endsWith(`/${firstUpdate}`), { timeout: 15000 }).catch(() => undefined);
const notesAfterForce = await ctx.request.get(`${APP}/api/platform-admin/data?view=organization&id=${orgId}`).then((r) => r.json()).then((b) => b.data?.organization?.notes);
check("comparador: restauración forzada aplicada y abre la versión nueva", notesAfterForce === "" && /\/admin\/historial\/\d+$/.test(page.url()), `${notesAfterForce} ${page.url()}`);

// Papelera: archivar y eliminar el local, recuperarlo desde la interfaz.
await command({ command: "venue_status", id: venueId, action: "archive" });
const del = await command({ command: "venue_delete", id: venueId, confirmSlug: `local-prueba-${stamp}` });
check("eliminar un local archivado", del.body?.ok === true, JSON.stringify(del.body));
await page.goto(`${APP}/admin/historial?tab=papelera`);
const trashLink = page.getByRole("link", { name: `Local Prueba ${stamp}` });
check("el local eliminado aparece en la papelera", await trashLink.isVisible());
await page.screenshot({ path: `${OUT}/05-papelera-1280.png`, fullPage: true });
await trashLink.click();
await page.getByLabel("Motivo (obligatorio, queda en la auditoría)").fill("Eliminado por error");
await page.getByRole("button", { name: "Recuperar el registro completo" }).click();
await page.waitForTimeout(1500);
const back = await ctx.request.get(`${APP}/api/platform-admin/data?view=venue&id=${venueId}`).then((r) => r.status());
check("el local vuelve a existir", back === 200, String(back));

// Borrador autoguardado del alta de empresa.
await ctx.request.delete(`${APP}/api/platform-admin/drafts?key=wizard:nueva-empresa`, { headers: { origin: APP } });
await page.goto(`${APP}/admin/nueva-empresa`, { waitUntil: "networkidle" });
await page.getByText("El formulario se guarda solo mientras escribe.").waitFor();
await page.getByLabel("Nombre comercial").fill(`Borrador ${stamp}`);
await page.getByText(/Borrador guardado a las/).waitFor({ timeout: 10000 }).catch(() => undefined);
check("el alta se guarda sola", await page.getByText(/Borrador guardado a las/).isVisible());
await page.reload();
await page.getByText("Hay un borrador sin terminar").waitFor({ timeout: 10000 }).catch(() => undefined);
check("al volver ofrece continuar el borrador", await page.getByText("Hay un borrador sin terminar").isVisible());
await page.getByRole("button", { name: "Continuar el borrador" }).click();
check("continuar recupera los datos", (await page.getByLabel("Nombre comercial").inputValue()) === `Borrador ${stamp}`);
await page.screenshot({ path: `${OUT}/06-borrador-1280.png`, fullPage: true });

// Pedidos, clientes y finanzas.
// Un pedido real en la base simulada (cliente de prueba, pago simulado) para abrir su ficha.
{
  const client = createClient(SHIM, "local-shim-publishable", { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email: "maria@correo.demo", password: "cualquiera-largo-1" });
  const { data: products } = await client.from("products").select("id,venue_id,version").eq("available", true).eq("archived", false).limit(20);
  let made = null;
  for (const p of products ?? []) {
    const { data } = await client.rpc("onza_command", { input: { action: "create", venueId: p.venue_id, items: [{ productId: p.id, quantity: 1, expectedProductVersion: p.version }], idempotencyKey: `ma2-${stamp}-${p.id}`, termsVersion: "demo-v1", privacyVersion: "demo-v1", adult: true, scenario: "approved" } });
    if (data && !data.error) { made = data; break; }
  }
  console.log(made ? "· pedido de prueba creado" : "· no se pudo crear un pedido de prueba en la base simulada");
}
for (const [path, name, shot] of [["/admin/pedidos", "Pedidos", "07-pedidos"], ["/admin/clientes", "Clientes", "08-clientes"], ["/admin/finanzas", "Finanzas", "09-finanzas"]]) {
  const res = await page.goto(`${APP}${path}`);
  await page.getByRole("heading", { level: 1, name, exact: true }).waitFor({ timeout: 30000 }).catch(() => undefined);
  check(`${name}: la página carga`, res?.status() === 200 && (await page.getByRole("heading", { level: 1, name, exact: true }).isVisible()), String(res?.status()));
  await page.screenshot({ path: `${OUT}/${shot}-1280.png`, fullPage: true });
}
await page.goto(`${APP}/admin/pedidos`);
await page.getByRole("heading", { level: 1, name: "Pedidos", exact: true }).waitFor({ timeout: 30000 }).catch(() => undefined);
const orderLink = page.locator("table tbody a").first();
if (await orderLink.count()) {
  await orderLink.click();
  await page.waitForURL(/\/admin\/pedidos\/[0-9a-f-]{36}$/, { timeout: 15000 }).catch(() => undefined);
  await page.getByRole("heading", { name: "Pago" }).waitFor({ timeout: 30000 }).catch(() => undefined);
  check("la ficha del pedido muestra pago y línea de tiempo", (await page.getByRole("heading", { name: "Pago" }).isVisible()) && (await page.getByRole("heading", { name: "Línea de tiempo" }).isVisible()));
  await page.screenshot({ path: `${OUT}/10-pedido-1280.png`, fullPage: true });
} else console.log("· (sin pedidos en la base simulada: no se abrió una ficha)");

check("sin errores de JavaScript en las páginas", errors.length === 0, errors.join(" | "));
await ctx.close();

// ---------------------------------------------------------------- C. Móvil (390 px)
const mobile = await newContext(OPERATOR, { width: 390, height: 844 });
const m = await mobile.newPage();
await m.goto(`${APP}/admin/pedidos`);
await m.getByRole("heading", { level: 1, name: "Pedidos", exact: true }).waitFor({ timeout: 30000 }).catch(() => undefined);
const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("móvil: sin desplazamiento horizontal de la página", overflow <= 1, String(overflow));
check("móvil: el menú está plegado", !(await m.getByRole("navigation", { name: "Mega Admin" }).isVisible()));
await m.screenshot({ path: `${OUT}/11-pedidos-390.png`, fullPage: true });
await m.getByRole("button", { name: "Menú" }).click();
check("móvil: el botón Menú despliega los módulos", await m.getByRole("link", { name: "Historial y papelera" }).isVisible());
await m.screenshot({ path: `${OUT}/12-menu-390.png` });
await mobile.close();

await browser.close();
console.log(failures ? `\n${failures} comprobaciones fallaron` : "\nTodo en orden");
process.exit(failures ? 1 : 0);
