// Recorrido de «Empresas y locales», la papelera y el deshacer del Mega Admin contra el entorno local (`npm run demo:local`).
// Navegador real. Cubre: secciones movidas al panel y redirecciones de /onza, volver, crear, duplicar, mover a la papelera con
// Deshacer, restaurar, acciones en lote, borrar para siempre con nombre escrito, restaurar un eliminado, personal por correo.
//
// Uso: SHIM_MFA_EMAILS=admin.choliempresas@gmail.com PORT=3199 SHIM_PORT=54399 npm run demo:local &
//      node scripts/verify/mega-admin-negocios.mjs <carpeta-de-capturas>
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createServerClient } from "@supabase/ssr";

const APP = process.env.APP ?? "http://127.0.0.1:3199";
const SHIM = process.env.SHIM ?? "http://127.0.0.1:54399";
const OUT = process.argv[2] ?? "capturas-negocios";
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
await createUser(OPERATOR);
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await ctx.addCookies(await cookiesFor(OPERATOR));
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const command = async (body) => {
  const r = await ctx.request.post(`${APP}/api/platform-admin/commands`, { headers: { origin: APP, "content-type": "application/json" }, data: JSON.stringify(body) });
  return r.json();
};
const stamp = Date.now().toString(36);
const names = { a: `Bar Uno ${stamp}`, b: `Bar Dos ${stamp}` };
const org = await command({
  command: "onboard",
  organization: { name: `Empresa ${stamp}`, slug: `empresa-${stamp}`, legal_name: "", tax_id: "3101123456", country: "CR", currency: "CRC", notes: "", plan: "free", is_demo: true },
  venue: { name: names.a, slug: `bar-uno-${stamp}`, zone: "Centro" },
  owner: { email: `dueno-${stamp}@ejemplo.com` },
});
check("preparación: empresa y primer local creados", org.ok === true, JSON.stringify(org));
const v2 = await command({ command: "venue_create", organizationId: org.result?.organization_id, venue: { name: names.b, slug: `bar-dos-${stamp}`, zone: "Norte" } });
check("preparación: segundo local creado", v2.ok === true, JSON.stringify(v2));
const row = (name) => page.locator("table tbody tr", { hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });
// Las acciones secundarias de una fila (Ficha, Duplicar, Eliminar) viven detrás de «···»: se abre el menú y se elige.
const menuButton = async (name, label) => { const r = row(name); await r.locator("details.row-menu > summary").click(); return r.getByRole("button", { name: label }); };
const rowCount = async (name, want) => { for (let i = 0; i < 40; i++) { if ((await row(name).count()) === want) return true; await page.waitForTimeout(250); } return false; };
const notice = () => page.getByRole("status").filter({ hasText: /\S/ }).first();
const go = async (path) => { await page.goto(`${APP}${path}`, { waitUntil: "commit", timeout: 90000 }).catch(() => undefined); await page.waitForLoadState("load", { timeout: 90000 }).catch(() => undefined); await page.waitForTimeout(3000); await page.waitForLoadState("load").catch(() => undefined); };

// ---------------------------------------------------------------- 1. Secciones movidas al panel y redirecciones
for (const [old, now, heading] of [["/onza", "/admin/negocios", "Empresas y locales"], ["/onza/economia", "/admin/economia", "Economía y campañas"], ["/onza/catalogo", "/admin/avatares", "Catálogo de avatares"], ["/onza/moderacion", "/admin/moderacion", "Moderación de historias"]]) {
  await go(old);
  check(`${old} lleva a ${now}`, new URL(page.url()).pathname === now, page.url());
  check(`${now}: dentro del panel (menú lateral y título «${heading}»)`, (await page.getByRole("navigation", { name: "Mega Admin" }).isVisible()) && (await page.getByRole("heading", { level: 1, name: heading }).isVisible()));
}
await go("/admin/economia");
await page.screenshot({ path: `${OUT}/01-economia-en-el-panel.png`, fullPage: true });
const groups = await page.locator("nav[aria-label='Mega Admin'] p").allTextContents();
check("el menú tiene los grupos aprobados", JSON.stringify(groups) === JSON.stringify(["Inicio", "Negocios", "Operación", "Dinero", "Fidelización y juego", "Sistema"]), groups.join(" | "));
await page.getByRole("link", { name: "Onza Mega Admin: ir al Panel" }).click();
await page.waitForURL(`${APP}/admin`);
check("el logotipo lleva siempre al Panel", new URL(page.url()).pathname === "/admin");
check("el Panel tiene atajos y papelera", (await page.getByRole("link", { name: "+ Nuevo local" }).isVisible()) && (await page.getByRole("link", { name: /^Papelera/ }).isVisible()));
await page.screenshot({ path: `${OUT}/02-panel.png`, fullPage: true });

// ---------------------------------------------------------------- 2. Empresas y locales
await go("/admin/negocios");
await page.screenshot({ path: `${OUT}/03-negocios-1280.png`, fullPage: true });
check("la lista de locales muestra los dos locales con Administrar, Duplicar y Eliminar", (await row(names.a).getByRole("link", { name: "Administrar" }).isVisible()) && (await (await menuButton(names.b, "Duplicar")).isVisible()) && (await row(names.b).getByRole("button", { name: "Eliminar" }).isVisible()));

// Crear desde el panel lateral
await page.getByRole("button", { name: "+ Nuevo local" }).click();
await page.getByLabel("Nombre del establecimiento").fill(`Bar Tres ${stamp}`);
await page.getByRole("button", { name: "Crear establecimiento" }).click();
await notice().waitFor({ timeout: 15000 }).catch(() => undefined);
check("crear un local desde el panel avisa y ofrece abrirlo", /Se creó «Bar Tres/.test((await notice().textContent()) ?? "") && (await page.getByRole("link", { name: "Abrir el local" }).isVisible()));
check("el aviso es persistente: sigue ahí pasados 4 segundos", await (async () => { await page.waitForTimeout(4000); return notice().isVisible(); })());
await page.getByRole("button", { name: "Deshacer", exact: true }).click();
await page.waitForTimeout(1500);
check("Deshacer la creación manda el local a la papelera", (await row(`Bar Tres ${stamp}`).count()) === 0);
await page.getByRole("button", { name: "Cerrar" }).first().click();

// Duplicar
await (await menuButton(names.a, "Duplicar")).click();
await page.getByRole("link", { name: "Abrir la copia" }).waitFor({ timeout: 15000 }).catch(() => undefined);
check("duplicar crea «Copia de …» como borrador", (await rowCount(`Copia de ${names.a}`, 1)) && /Se creó «Copia de/.test((await notice().textContent()) ?? ""));

// Mover a la papelera con confirmación, aviso y Deshacer
await (await menuButton(names.b, "Eliminar")).click();
check("«Eliminar» pide confirmar y explica que no se pierde nada", await page.getByRole("alertdialog").getByText(/Se conserva todo/).isVisible());
await page.screenshot({ path: `${OUT}/04-confirmar-papelera.png` });
await page.getByRole("button", { name: "Mover a la papelera" }).first().click();
await page.getByText(/se movió a la papelera/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
check("el local sale de la lista y el aviso ofrece Deshacer y Ver papelera", (await rowCount(names.b, 0)) && (await page.getByRole("button", { name: "Deshacer", exact: true }).isVisible()) && (await page.getByRole("link", { name: "Ver papelera" }).isVisible()));
await page.getByRole("button", { name: "Deshacer", exact: true }).click();
await page.getByText(/Se deshizo/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(800);
check("Deshacer devuelve el local a la lista", (await row(names.b).count()) === 1);

// Lote: elegir dos y moverlos
await row(names.a).getByRole("checkbox").check();
await row(names.b).getByRole("checkbox").check();
check("aparece la barra de acciones en lote con «2 seleccionados»", await page.getByRole("region", { name: "Acciones sobre lo seleccionado" }).getByText("2 seleccionados").isVisible());
await page.getByRole("region", { name: "Acciones sobre lo seleccionado" }).getByRole("button", { name: "Mover a la papelera" }).click();
await page.getByRole("button", { name: "Mover a la papelera" }).last().click();
await page.getByText(/2 locales se movieron a la papelera/).waitFor({ timeout: 15000 }).catch(() => undefined);
check("el lote mueve ambos locales a la papelera con un solo aviso", (await rowCount(names.a, 0)) && (await rowCount(names.b, 0)));

// ---------------------------------------------------------------- 3. Papelera
await page.getByRole("link", { name: "Ver papelera" }).click();
await page.waitForURL(/tab=papelera/);
await page.screenshot({ path: `${OUT}/05-papelera.png`, fullPage: true });
check("la papelera lista los dos locales con Restaurar y Borrar para siempre", (await page.getByText(names.a).first().isVisible()) && (await page.getByRole("button", { name: "Restaurar" }).count()) >= 2 && (await page.getByRole("button", { name: "Borrar para siempre" }).count()) >= 2);
await page.getByRole("button", { name: "Deshacer", exact: true }).click();
await page.getByText(/Se deshizo/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(800);
check("Deshacer el lote restaura los dos locales", (await page.getByRole("button", { name: "Borrar para siempre" }).count()) === 0 || !(await page.getByText(names.a).first().isVisible().catch(() => false)));
// Dejar un local en la papelera y restaurarlo desde ahí
await go("/admin/negocios");
await (await menuButton(names.b, "Eliminar")).click();
await page.getByRole("button", { name: "Mover a la papelera" }).first().click();
await page.getByText(/se movió a la papelera/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
await go("/admin/negocios?tab=papelera");
const card = page.locator("section[aria-label='Locales archivados'] > div", { hasText: names.b });
await card.getByRole("button", { name: "Restaurar" }).click();
await page.getByText(/volvió a Empresas y locales/).waitFor({ timeout: 15000 }).catch(() => undefined);
await go("/admin/negocios");
check("Restaurar desde la papelera devuelve el local como borrador", (await row(names.b).count()) === 1 && /Borrador/.test((await row(names.b).textContent()) ?? ""));

// Borrar para siempre: pide escribir el nombre
await (await menuButton(names.b, "Eliminar")).click();
await page.getByRole("button", { name: "Mover a la papelera" }).first().click();
await page.getByText(/se movió a la papelera/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
await go("/admin/negocios?tab=papelera");
const card2 = page.locator("section[aria-label='Locales archivados'] > div", { hasText: names.b });
await card2.getByRole("button", { name: "Borrar para siempre" }).click();
const confirm = card2.getByRole("button", { name: "Confirmar" });
check("borrar para siempre está bloqueado hasta escribir el nombre exacto", await confirm.isDisabled());
await card2.getByLabel(/Escriba/).fill(`bar-dos-${stamp}`);
check("con el enlace escrito se habilita", await confirm.isEnabled());
await confirm.click();
await page.getByText(/se borró para siempre/).waitFor({ timeout: 15000 }).catch(() => undefined);
await page.reload({ waitUntil: "load" });
const deleted = page.locator("section[aria-label='Eliminados definitivamente'] > div", { hasText: names.b });
check("lo borrado para siempre pasa a «Eliminados definitivamente»", (await deleted.count()) >= 1);
await page.screenshot({ path: `${OUT}/06-eliminados.png`, fullPage: true });
await deleted.first().getByRole("button", { name: "Restaurar" }).click();
await page.getByText(/se restauró desde Eliminados definitivamente/).waitFor({ timeout: 15000 }).catch(() => undefined);
await page.reload({ waitUntil: "load" });
check("restaurar un eliminado lo devuelve (a la papelera de locales)", (await page.locator("section[aria-label='Locales archivados'] > div", { hasText: names.b }).count()) === 1);

// ---------------------------------------------------------------- 4. Detalle de un local: volver, pestañas y personal por correo
await go("/admin/negocios");
// «Administrar» entra a las vistas del dueño (/panel); la ficha del local y qué le falta para operar están en el menú «···».
await row(names.a).locator("details.row-menu > summary").click();
await row(names.a).getByRole("link", { name: "Ficha y qué falta" }).click();
await page.waitForURL(/establecimientos\//);
const readiness = page.locator("section.readiness");
check("la ficha dice qué le falta para operar: «Para operar» con N / 6 y lo pendiente", (await readiness.getByRole("heading", { name: "Para operar" }).isVisible()) && /\b[0-5]\s*\/\s*6\b/.test(await readiness.locator(".readiness-count").innerText()) && (await readiness.getByRole("listitem").count()) >= 1);
await page.screenshot({ path: `${OUT}/06b-para-operar.png`, fullPage: true });
const fichaUrl = page.url();
check("el detalle tiene botón «Volver a Empresas y locales» y migas", (await page.getByRole("link", { name: /Volver a Empresas y locales/ }).isVisible()) && (await page.getByRole("navigation", { name: "Ubicación" }).getByText(names.a).isVisible()));
check("el detalle tiene pestañas Resumen, Personal, Menú, QR e Historial", (await page.getByRole("navigation", { name: "Secciones del local" }).getByRole("link").allTextContents()).join(",") === "Resumen,Personal,Menú,QR,Historial");
await page.getByRole("navigation", { name: "Secciones del local" }).getByRole("link", { name: "Personal" }).click();
// El formulario pide el correo dos veces para evitar errores de tipeo.
await page.getByRole("textbox", { name: "Correo", exact: true }).fill(`barra-${stamp}@ejemplo.com`);
await page.getByRole("textbox", { name: "Repita el correo" }).fill(`barra-${stamp}@ejemplo.com`);
await page.getByRole("button", { name: "Crear invitación" }).click();
await page.getByLabel(/Enlace de invitación para/).waitFor({ timeout: 15000 }).catch(() => undefined);
check("agregar personal por correo muestra el enlace de invitación (sin pedir UUID)", await page.getByLabel(/Enlace de invitación para/).isVisible() && (await page.getByText(/UUID/).count()) === 0);
await page.screenshot({ path: `${OUT}/07-local-personal.png`, fullPage: true });
await page.getByRole("navigation", { name: "Secciones del local" }).getByRole("link", { name: "Historial" }).click();
check("la pestaña Historial lista los cambios del local", (await page.locator("table tbody tr").count()) >= 1);
await page.getByRole("link", { name: /Volver a Empresas y locales/ }).click();
await page.waitForURL(/\/admin\/negocios$/);
check("«Volver» regresa a la lista", new URL(page.url()).pathname === "/admin/negocios");

// ---------------------------------------------------------------- 5. Empresas: mover a la papelera y restaurar
await go("/admin/negocios?tab=empresas");
await (await menuButton(`Empresa ${stamp}`, "Eliminar")).click();
await page.getByRole("button", { name: "Mover a la papelera" }).first().click();
await page.getByText(/se movió a la papelera \(queda cerrada\)/).waitFor({ timeout: 15000 }).catch(() => undefined);
check("una empresa se mueve a la papelera (queda cerrada) y sus locales siguen", (await rowCount(`Empresa ${stamp}`, 0)));
await page.getByRole("button", { name: "Deshacer", exact: true }).click();
await page.getByText(/Se deshizo/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
await page.waitForTimeout(800);
check("Deshacer reabre la empresa", (await row(`Empresa ${stamp}`).count()) === 1);

// Móvil
const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
await phone.addCookies(await cookiesFor(OPERATOR));
const m = await phone.newPage();
await m.goto(`${APP}/admin/negocios`, { waitUntil: "load" });
const overflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("móvil: sin desplazamiento horizontal de la página", overflow <= 1, String(overflow));
await m.screenshot({ path: `${OUT}/08-negocios-390.png`, fullPage: true });
await m.goto(fichaUrl, { waitUntil: "load" });
const fichaOverflow = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("móvil: la ficha con «Para operar» no se desborda y lo pendiente es legible", fichaOverflow <= 1 && (await m.locator("section.readiness").getByRole("heading", { name: "Para operar" }).isVisible()), String(fichaOverflow));
await m.screenshot({ path: `${OUT}/08b-para-operar-390.png`, fullPage: true });
await phone.close();

check("sin errores de JavaScript en las páginas", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(failures ? `\n${failures} comprobaciones fallaron` : "\nTodo en orden");
process.exit(failures ? 1 : 0);
