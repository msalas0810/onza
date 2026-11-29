// Verificación de los tres portales publicados, con sesiones REALES de Supabase (onza-dev). Reemplaza el inicio de sesión por
// contraseña de los verificadores anteriores: la ventana de Google es lo único que se sustituye (emite la sesión el mismo código
// que /api/auth/google y la registra como sesión de Google). Crea y retira sus datos de prueba.
// Uso: URL_CLIENTES=… URL_NEGOCIOS=… URL_ADMIN=… PROJECT_REF=… SUPABASE vars… node scripts/verify-portales.mjs
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { chromium } from "playwright";
import { addCookies, makeEnv, mintSession, passwordSession, sql } from "../lib/real-session.mjs";

const U = { clientes: process.env.URL_CLIENTES, negocios: process.env.URL_NEGOCIOS, admin: process.env.URL_ADMIN };
for (const [k, v] of Object.entries(U)) if (!v) throw new Error(`Falta URL_${k.toUpperCase()}`);
const host = (url) => new URL(url).hostname;
const OPERATOR = "admin.choliempresas@gmail.com";
const PATIO = "20000000-0000-4000-8000-000000000002", SALA = "20000000-0000-4000-8000-000000000001";
const PRODUCT = "30000000-0000-4000-8000-000000000011";
const env = makeEnv();
const tag = randomBytes(3).toString("hex");
const orgA = randomUUID(), orgB = randomUUID();
const mail = (who) => `qa-${who}-${tag}@gmail.com`;
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${!ok && extra ? ` (${extra})` : ""}`); if (!ok) failed++; };

const proxyUrl = process.env.PW_PROXY ? (process.env.HTTPS_PROXY || process.env.https_proxy) : undefined;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, ...(proxyUrl ? { proxy: { server: proxyUrl } } : {}) });
const open = async (portal, cookies) => {
  const context = await browser.newContext({ locale: "es-CR", ignoreHTTPSErrors: !!proxyUrl });
  if (cookies) await addCookies(context, host(U[portal]), cookies);
  return context;
};
const status = async (context, portal, path) => (await context.request.get(U[portal] + path, { maxRedirects: 0 })).status();
const text = async (page) => page.evaluate(() => document.body.innerText);
const go = async (page, portal, path, wait = 4500) => { await page.goto(U[portal] + path, { waitUntil: "domcontentloaded", timeout: 60000 }); await page.waitForTimeout(wait); };

const created = [];
const user = async (email, password) => {
  const r = await env.admin.auth.admin.createUser({ email, email_confirm: true, ...(password ? { password } : {}) });
  if (r.error) throw new Error(`createUser ${email}: ${r.error.message}`);
  created.push(r.data.user.id);
  return r.data.user.id;
};
let original = [];
try {
  // ---------------- Datos de prueba ----------------
  original = await sql(env, `select id,organization_id,demo_listed from public.venues where id in ('${PATIO}','${SALA}')`);
  const { data: opId } = await env.admin.rpc("auth_user_id_by_email", { p_email: OPERATOR });
  const ids = { customer: await user(mail("cliente")), ownerA: await user(mail("dueno-a")), ownerB: await user(mail("dueno-b")), outsider: await user(mail("ajeno")), invitee: await user(mail("invitado")) };
  const pw = randomBytes(18).toString("base64url");
  ids.legacy = await user(mail("clave"), pw);
  const inviteToken = randomBytes(32).toString("base64url");
  await sql(env, `insert into public.organizations(id,name,slug,is_demo) values('${orgA}','Prueba A ${tag}','prueba-a-${tag}',true),('${orgB}','Prueba B ${tag}','prueba-b-${tag}',true);
    update public.venues set organization_id='${orgA}', demo_listed=true where id='${PATIO}';
    update public.venues set organization_id='${orgB}' where id='${SALA}';
    insert into public.org_memberships(organization_id,user_id,role) values('${orgA}','${ids.ownerA}','owner'),('${orgB}','${ids.ownerB}','owner'),('${orgA}','${ids.legacy}','owner');
    insert into public.memberships(user_id,venue_id,role) values('${ids.ownerA}','${PATIO}','admin'),('${ids.ownerB}','${SALA}','admin'),('${ids.legacy}','${PATIO}','admin');
    insert into public.org_invitations(organization_id,email,role,token_hash) values('${orgA}','${mail("invitado")}','admin','${createHash("sha256").update(inviteToken).digest("hex")}')`);
  const S = {};
  for (const [name, id] of Object.entries(ids)) if (name !== "legacy") S[name] = (await mintSession(env, id, mail({ customer: "cliente", ownerA: "dueno-a", ownerB: "dueno-b", outsider: "ajeno", invitee: "invitado" }[name]), { register: true })).cookies;
  S.operator = (await mintSession(env, opId, OPERATOR, { register: true })).cookies;
  S.legacyPassword = (await passwordSession(env, mail("clave"), pw)).cookies;
  S.ownerAMagic = (await mintSession(env, ids.ownerA, mail("dueno-a"), { register: false })).cookies;

  // ---------------- Sin sesión: aislamiento de rutas y pantallas de acceso ----------------
  { const c = await open();
    for (const [portal, own] of [["clientes", "/acceso"], ["negocios", "/panel/acceso"], ["admin", "/admin/acceso"]]) check(`${portal}: su acceso responde 200`, (await status(c, portal, own)) === 200);
    check("clientes: /admin, /panel, /onza y la API de plataforma son 404", (await Promise.all(["/admin", "/panel", "/onza", "/api/platform-admin/data"].map((p) => status(c, "clientes", p)))).every((s) => s === 404));
    check("negocios: /admin/acceso, /acceso, /cart y /onza son 404", (await Promise.all(["/admin/acceso", "/acceso", "/cart", "/onza"].map((p) => status(c, "negocios", p)))).every((s) => s === 404));
    check("admin: /panel/acceso, /acceso, /cart y /v/x son 404", (await Promise.all(["/panel/acceso", "/acceso", "/cart", "/v/sala-norte"].map((p) => status(c, "admin", p)))).every((s) => s === 404));
    check("admin sin sesión: el panel y su API son 404 (no revelan que existe)", (await Promise.all(["/admin", "/admin/empresas", "/admin/auditoria", "/api/platform-admin/data"].map((p) => status(c, "admin", p)))).every((s) => s === 404));
    const pages = await Promise.all([["admin", "/admin/acceso"], ["negocios", "/panel/acceso"], ["negocios", "/equipo/acceso"]].map(async ([p, path]) => (await (await c.request.get(U[p] + path)).text())));
    check("admin y negocios: ninguna pantalla de acceso ofrece contraseña", pages.every((h) => !h.includes('type="password"')));
    check("ninguna pantalla de acceso del personal ofrece restablecer contraseña", pages.every((h) => !/olvid|restablec/i.test(h)));
    await c.close(); }

  // ---------------- Mega Admin ----------------
  { const c = await open("admin", S.operator); const p = await c.newPage();
    await go(p, "admin", "/admin", 6000);
    check("admin: el operador (sesión de Google) ve el resumen global", (await p.getByRole("heading", { name: "Resumen global" }).count()) === 1);
    for (const path of ["/admin/empresas", "/admin/establecimientos", "/admin/usuarios", "/admin/auditoria", "/admin/seguridad", "/admin/nueva-empresa"]) check(`admin: ${path} responde 200 al operador`, (await status(c, "admin", path)) === 200);
    await go(p, "admin", "/admin/empresas", 6000);
    check("admin: la lista de empresas incluye las de prueba", (await text(p)).includes(`Prueba A ${tag}`));
    check("admin: el operador no alcanza las rutas de los otros portales", (await status(c, "admin", "/panel")) === 404 && (await status(c, "admin", "/cart")) === 404);
    await c.close(); }
  for (const [who, key] of [["dueño de un negocio", "ownerA"], ["cliente", "customer"], ["cuenta de Google sin autorización", "outsider"], ["operador con sesión NO registrada (enlace por correo)", null], ["cuenta con contraseña", "legacyPassword"]]) {
    const cookies = key ? S[key] : (await mintSession(env, opId, OPERATOR, { register: false })).cookies;
    const c = await open("admin", cookies);
    const codes = await Promise.all(["/admin", "/admin/empresas", "/admin/auditoria", "/api/platform-admin/data"].map((p) => status(c, "admin", p)));
    check(`admin: ${who} recibe 404 en todo el panel`, codes.every((s) => s === 404), codes.join(","));
    await c.close();
  }
  { const c = await open("negocios", S.operator); // la sesión de un portal no existe en otro host
    const cc = await open("admin"); check("admin: sin la cookie del portal, la sesión de otro host no sirve (404)", (await status(cc, "admin", "/admin")) === 404); await cc.close(); await c.close(); }

  // ---------------- Negocios ----------------
  const staffBlocked = async (c, venue) => { const p = await c.newPage(); await go(p, "negocios", `/staff/${venue}`, 5000); const body = await text(p); await p.close(); return !body.includes("Recibiendo pedidos") && !body.includes("Validar retiro"); };
  { const c = await open("negocios", S.ownerA); const p = await c.newPage();
    await go(p, "negocios", "/panel", 6000);
    check("negocios: el dueño A ve el panel de su empresa", (await text(p)).includes(`Prueba A ${tag}`));
    for (const path of ["/panel/clientes", "/panel/menu", "/panel/personal", "/panel/horarios"]) check(`negocios: ${path} responde 200`, (await status(c, "negocios", path)) === 200);
    await go(p, "negocios", `/panel?empresa=${orgB}`, 6000);
    check("negocios: el dueño A no ve nada de la empresa B (ni forzando su identificador)", !(await text(p)).includes(`Prueba B ${tag}`));
    const own = await p.context().newPage(); await go(own, "negocios", `/staff/${PATIO}`, 5000);
    check("negocios: el dueño A opera la barra de su local", (await text(own)).includes("Recibiendo pedidos"));
    check("negocios: el dueño A NO opera la barra del local de la empresa B", await staffBlocked(c, SALA));
    check("negocios: el panel de plataforma no existe (404)", (await status(c, "negocios", "/admin/empresas")) === 404 && (await c.request.post(U.negocios + "/api/platform-admin/data", { data: {}, maxRedirects: 0 })).status() === 404);
    await c.close(); }
  { const c = await open("negocios", S.ownerB); const p = await c.newPage(); await go(p, "negocios", "/panel", 6000);
    check("negocios: el dueño B ve su empresa y no la A", (await text(p)).includes(`Prueba B ${tag}`) && !(await text(p)).includes(`Prueba A ${tag}`));
    check("negocios: el dueño B NO opera la barra del local de la empresa A", await staffBlocked(c, PATIO));
    await c.close(); }
  for (const [who, key] of [["cliente", "customer"], ["cuenta de Google sin autorización", "outsider"], ["dueño con sesión NO registrada (enlace por correo)", "ownerAMagic"], ["empleado con contraseña (sesión real)", "legacyPassword"]]) {
    const c = await open("negocios", S[key]); const p = await c.newPage(); await go(p, "negocios", "/panel", 6000);
    check(`negocios: ${who} no ve ninguna empresa`, !(await text(p)).includes("Prueba A") && !(await text(p)).includes("Prueba B"));
    check(`negocios: ${who} no opera la barra de ningún local`, await staffBlocked(c, PATIO));
    await c.close();
  }
  { // Invitaciones: la cuenta equivocada no acepta; la correcta sí.
    const wrong = await open("negocios", S.outsider);
    const bad = await wrong.request.post(U.negocios + "/api/panel/invitations/accept-self", { data: { token: inviteToken }, headers: { Origin: U.negocios } });
    check("negocios: otra cuenta de Google no puede aceptar una invitación ajena", bad.status() >= 400, String(bad.status())); await wrong.close();
    const c = await open("negocios", S.invitee);
    const ok = await c.request.post(U.negocios + "/api/panel/invitations/accept-self", { data: { token: inviteToken }, headers: { Origin: U.negocios } });
    check("negocios: la cuenta invitada acepta su invitación", ok.status() === 200, String(ok.status()));
    const p = await c.newPage(); await go(p, "negocios", "/panel", 6000);
    check("negocios: la persona invitada ve la empresa que la invitó", (await text(p)).includes(`Prueba A ${tag}`));
    const again = await c.request.post(U.negocios + "/api/panel/invitations/accept-self", { data: { token: inviteToken }, headers: { Origin: U.negocios } });
    check("negocios: la invitación es de un solo uso", again.status() >= 400, String(again.status()));
    await c.close(); }
  { const c = await open("negocios"); const lookup = await c.request.post(U.negocios + "/api/panel/invitations/lookup", { data: { token: inviteToken }, headers: { Origin: U.negocios } });
    check("negocios: una invitación usada ya no se puede consultar como pendiente", lookup.status() >= 400 || !(await lookup.text()).includes("pending"), String(lookup.status())); await c.close(); }

  // ---------------- Clientes: pedir con pago simulado y que Negocios lo atienda ----------------
  { const c = await open("clientes", S.customer); const a = await c.newPage();
    await go(a, "clientes", "/", 5000);
    if (new URL(a.url()).pathname === "/onboarding") {
      await a.waitForTimeout(3000);
      await a.getByLabel("Nombre", { exact: true }).fill("Cliente Prueba");
      await a.getByLabel("@usuario", { exact: true }).fill(`qa_${tag}`);
      await a.getByLabel("Número de teléfono").fill("00000000");
      await a.getByLabel("Día", { exact: true }).selectOption("1");
      await a.getByLabel("Mes", { exact: true }).selectOption("1");
      await a.getByLabel("Año", { exact: true }).selectOption("2000");
      await a.getByRole("checkbox", { name: /Acepto las/ }).check();
      await a.getByRole("button", { name: "Continuar", exact: true }).click();
      await a.waitForURL((u) => u.pathname === "/", { timeout: 60000 });
    }
    check("clientes: una cuenta de Google nueva completa su perfil y entra", true);
    await go(a, "clientes", `/v/patio-central/p/${PRODUCT}`, 5000);
    await a.getByRole("button", { name: "Agregar", exact: true }).click();
    await go(a, "clientes", "/checkout", 5000);
    await a.getByRole("button", { name: /^Pedir/ }).click();
    await a.getByText("Recibido · esperando al local", { exact: true }).first().waitFor({ timeout: 60000 });
    check("clientes: el pedido se crea con pago simulado y queda esperando al local", true);
    const orderId = new URL(a.url()).pathname.split("/").at(-1);
    const order = (await (await a.request.get(`${U.clientes}/api/orders?order=${orderId}`)).json())[0];

    const staff = await open("negocios", S.ownerA); const b = await staff.newPage();
    await go(b, "negocios", `/staff/${PATIO}`, 6000);
    const cardWith = (button) => b.locator(`xpath=(//*[contains(., "${order.public_code}") and not(*[contains(., "${order.public_code}")])]/ancestor::*[.//button[normalize-space()="${button}"]])[last()]`);
    await cardWith("Aceptar").getByRole("button", { name: "Aceptar", exact: true }).first().click({ timeout: 60000 });
    check("negocios: el personal (sesión de Google) ve el pedido del cliente y lo acepta", true);
    await a.getByText("Preparando", { exact: true }).first().waitFor({ timeout: 60000 });
    check("clientes: el cliente ve el cambio de estado (misma base, portales distintos)", true);
    await cardWith("Marcar listo").getByRole("button", { name: "Marcar listo", exact: true }).first().click({ timeout: 60000 });
    await a.getByText("Listo para retirar", { exact: true }).first().waitFor({ timeout: 60000 });
    check("clientes: el pedido llega a «Listo para retirar»", true);
    await staff.close();
    const sc = await open("clientes", S.ownerA); const sp = await sc.newPage(); await go(sp, "clientes", "/cart", 5000);
    check("clientes: una cuenta del personal no compra como cliente (se le ofrece cambiar de cuenta)", sp.url().includes("/sesion-activa"), sp.url());
    await sc.close(); await c.close(); }
} catch (error) {
  console.error("✗ error inesperado:", error.message);
  failed++;
} finally {
  await browser.close();
  try {
    const list = created.map((id) => `'${id}'`).join(",") || "'00000000-0000-0000-0000-000000000000'";
    await sql(env, `delete from public.org_invitations where organization_id in ('${orgA}','${orgB}');
      delete from public.memberships where user_id in (${list});
      delete from public.org_memberships where organization_id in ('${orgA}','${orgB}');
      ${original.map((v) => `update public.venues set organization_id=${v.organization_id ? `'${v.organization_id}'` : "null"}, demo_listed=${v.demo_listed} where id='${v.id}';`).join("\n")}
      delete from public.organizations where id in ('${orgA}','${orgB}');
      delete from private.google_sessions where user_id in (${list}) or google_sub='live-test'`);
    for (const id of created) await env.admin.auth.admin.deleteUser(id).catch(() => undefined);
    console.log("(datos de prueba retirados; los pedidos de prueba, de pago simulado, quedan en el historial)");
  } catch (e) { console.error("limpieza incompleta:", e.message); }
}
console.log(failed ? `\n${failed} verificación(es) fallaron` : "\nLos tres portales verificados con sesiones reales");
process.exit(failed ? 1 : 0);
