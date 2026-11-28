// Verifica los tres portales ya desplegados (solo lectura y accesos; no crea pedidos ni cambia datos).
// Uso: URL_CLIENTES=… URL_NEGOCIOS=… URL_ADMIN=… QA_* node scripts/verify-portales.mjs
// Las credenciales llegan por variables de entorno (nunca por argumentos ni al repo) y no se imprimen.
import { chromium } from "playwright";

const U = { clientes: process.env.URL_CLIENTES, negocios: process.env.URL_NEGOCIOS, admin: process.env.URL_ADMIN };
for (const [k, v] of Object.entries(U)) if (!v) throw new Error(`Falta URL_${k.toUpperCase()}`);
const E = process.env;
const VENUE = "20000000-0000-4000-8000-000000000002";
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? "✓" : "✗"} ${name}`); if (!ok) failed++; };
const status = async (ctx, url) => (await ctx.request.get(url, { maxRedirects: 0 })).status();

// En la sesión de Claude Code el navegador sale por el proxy del entorno y no conoce su CA: PW_PROXY=1 lo configura (solo para pruebas).
const proxyUrl = process.env.PW_PROXY ? (process.env.HTTPS_PROXY || process.env.https_proxy) : undefined;
const browser = await chromium.launch({ executablePath: process.env.PW_EXECUTABLE || undefined, ...(proxyUrl ? { proxy: { server: proxyUrl } } : {}) });
const newCtx = () => browser.newContext({ locale: "es-CR", ignoreHTTPSErrors: !!proxyUrl });

async function login(page, base, path, email, password) {
  await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  const viaMail = page.getByText("Continuar con correo", { exact: true });
  const mail = page.locator("input[type=email]:visible").first();
  // La pantalla de clientes pide elegir «Continuar con correo»; el clic solo funciona cuando la página ya hidrató.
  for (let i = 0; i < 8 && !(await mail.isVisible()); i++) {
    if (await viaMail.count()) await viaMail.click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }
  await mail.waitFor({ timeout: 30000 });
  const pass = page.locator("input[type=password]:visible").first();
  const submit = page.locator("form:visible button[type=submit]:visible").first();
  // Antes de hidratar, React ignora lo escrito y el botón sigue deshabilitado: se vuelve a escribir hasta que se habilite.
  await page.waitForTimeout(5000); // hidratación
  for (let i = 0; i < 25; i++) {
    await mail.fill(email);
    await pass.fill(password);
    await page.waitForTimeout(1000);
    if (await submit.isEnabled()) break;
  }
  await submit.click();
  await page.waitForTimeout(6000);
}

// ---------------- Aislamiento de rutas entre portales (sin sesión) ----------------
{
  const ctx = await newCtx();
  for (const [portal, base] of Object.entries(U)) {
    const own = { clientes: "/acceso", negocios: "/panel/acceso", admin: "/admin/acceso" }[portal];
    check(`${portal}: su acceso responde 200`, (await status(ctx, base + own)) === 200);
    check(`${portal}: /api/health responde 200`, (await status(ctx, base + "/api/health")) === 200);
  }
  check("clientes: /admin, /panel, /onza y /api/platform-admin/data son 404", (await Promise.all(["/admin", "/panel", "/onza", "/api/platform-admin/data", "/equipo/acceso"].map((p) => status(ctx, U.clientes + p)))).every((s) => s === 404));
  check("negocios: /admin/acceso, /acceso, /cart y /onza son 404", (await Promise.all(["/admin/acceso", "/acceso", "/cart", "/onza"].map((p) => status(ctx, U.negocios + p)))).every((s) => s === 404));
  check("admin: /panel/acceso, /acceso, /cart y /v/x son 404", (await Promise.all(["/panel/acceso", "/acceso", "/cart", "/v/sala-norte"].map((p) => status(ctx, U.admin + p)))).every((s) => s === 404));
  check("admin sin sesión: /admin y /admin/empresas son 404 (no revelan el panel)", (await Promise.all(["/admin", "/admin/empresas", "/admin/auditoria", "/api/platform-admin/data"].map((p) => status(ctx, U.admin + p)))).every((s) => s === 404));
  check("la raíz de negocios lleva a /panel y la de admin a /admin", (await status(ctx, U.negocios + "/")) === 307 && (await status(ctx, U.admin + "/")) === 307);
  await ctx.close();
}

// ---------------- Portal de clientes ----------------
{
  const ctx = await newCtx(); const page = await ctx.newPage();
  await login(page, U.clientes, "/acceso", E.QA_CUSTOMER_EMAIL, E.QA_CUSTOMER_PASSWORD);
  const url = page.url();
  check("clientes: la cuenta de cliente entra (onboarding o inicio)", /\/(onboarding)?(\?|$)/.test(new URL(url).pathname + new URL(url).search) || !url.includes("/acceso"));
  const venue = await ctx.request.get(`${U.clientes}/v/patio-central`);
  check("clientes: el menú público de un local carga", venue.status() === 200);
  for (const p of ["/tienda", "/juego", "/orders"]) {
    const r = await ctx.request.get(U.clientes + p, { maxRedirects: 0 });
    check(`clientes: ${p} responde (200 o paso de onboarding), no 404/500`, [200, 307].includes(r.status()));
  }
  const noPanel = await ctx.request.get(U.clientes + "/panel", { maxRedirects: 0 });
  check("clientes: con sesión de cliente /panel y /admin siguen siendo 404", noPanel.status() === 404 && (await status(ctx, U.clientes + "/admin")) === 404);
  await ctx.close();
}

// ---------------- Portal de negocios ----------------
{
  const ctx = await newCtx(); const page = await ctx.newPage();
  const anon = await ctx.request.get(U.negocios + "/panel", { maxRedirects: 0 });
  // Next envía la redirección de una página dinámica dentro de la respuesta (ya con estado 200).
  check("negocios: /panel sin sesión lleva al acceso del propio portal", (anon.headers().location ?? "").includes("/panel/acceso") || (await anon.text()).includes("/panel/acceso?next=%2Fpanel"));
  await login(page, U.negocios, "/panel/acceso", E.QA_BUSINESS_EMAIL, E.QA_BUSINESS_PASSWORD);
  check("negocios: la cuenta de empresa ve el panel de su empresa", (await page.getByText("QA Portales").count()) > 0);
  for (const p of ["/panel/clientes", "/panel/menu", "/panel/personal", "/panel/horarios"]) {
    const r = await ctx.request.get(U.negocios + p);
    check(`negocios: ${p} responde 200`, r.status() === 200);
  }
  const adm = await ctx.request.get(`${U.negocios}/admin/${VENUE}`, { maxRedirects: 0 });
  check("negocios: la administración del local (legado) está disponible al personal", adm.status() === 200);
  check("negocios: el panel de plataforma no existe (404)", (await status(ctx, U.negocios + "/admin/empresas")) === 404);
  const cross = await ctx.request.post(U.negocios + "/api/platform-admin/data", { data: {}, maxRedirects: 0 });
  check("negocios: la API de plataforma es 404", cross.status() === 404);
  await ctx.close();

  // Una cuenta de cliente no entra al portal de empresa.
  const c2 = await newCtx(); const p2 = await c2.newPage();
  await login(p2, U.negocios, "/panel/acceso", E.QA_CUSTOMER_EMAIL, E.QA_CUSTOMER_PASSWORD);
  check("negocios: una cuenta de cliente no ve ninguna empresa", (await p2.getByText("QA Portales").count()) === 0);
  await c2.close();
}

// ---------------- Portal Mega Admin ----------------
{
  const ctx = await newCtx(); const page = await ctx.newPage();
  await login(page, U.admin, "/admin/acceso", E.QA_OPERATOR_EMAIL, E.QA_OPERATOR_PASSWORD);
  check("admin: el operador entra y ve el resumen global", (await page.getByRole("heading", { name: "Resumen global" }).count()) === 1);
  for (const p of ["/admin/empresas", "/admin/establecimientos", "/admin/usuarios", "/admin/auditoria", "/admin/seguridad", "/admin/nueva-empresa"]) {
    const r = await ctx.request.get(U.admin + p);
    check(`admin: ${p} responde 200 al operador`, r.status() === 200);
  }
  await page.goto(`${U.admin}/admin/empresas`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  check("admin: la lista de empresas incluye la de prueba", (await page.getByText("QA Portales").count()) > 0);
  check("admin: el operador no ve el portal de clientes ni de empresa", (await status(ctx, U.admin + "/panel")) === 404 && (await status(ctx, U.admin + "/cart")) === 404);
  await ctx.close();

  // Una cuenta de empresa o de cliente recibe 404 en el panel de plataforma.
  for (const [who, email, pw] of [["empresa", E.QA_BUSINESS_EMAIL, E.QA_BUSINESS_PASSWORD], ["cliente", E.QA_CUSTOMER_EMAIL, E.QA_CUSTOMER_PASSWORD]]) {
    const c = await newCtx(); const p = await c.newPage();
    await login(p, U.admin, "/admin/acceso", email, pw);
    const codes = await Promise.all(["/admin", "/admin/empresas", "/admin/auditoria"].map((x) => status(c, U.admin + x)));
    check(`admin: una cuenta de ${who} recibe 404 en todo el panel`, codes.every((s) => s === 404));
    await c.close();
  }
}

await browser.close();
console.log(failed ? `\n${failed} verificación(es) fallaron` : "\nTodas las verificaciones pasaron");
process.exit(failed ? 1 : 0);
