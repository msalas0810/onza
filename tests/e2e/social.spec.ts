import { test, expect, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";

// Amigos y Juego con datos reales: corre contra el demo local (npm run demo:local → migraciones reales sobre PGlite).
// Uso: `npm run demo:local -- --social` y, en otra terminal, ONZA_APP=http://127.0.0.1:3100 npx playwright test -c playwright.local.config.ts social
const SHIM = process.env.SHIM_URL ?? "http://127.0.0.1:54321";
async function login(page: Page, email: string) {
  const cookies: { name: string; value: string }[] = [];
  const auth = createServerClient(SHIM, process.env.SHIM_KEY ?? "local-shim-publishable", { cookies: { getAll: () => [], setAll: (v) => { cookies.push(...v); } } });
  const { error } = await auth.auth.signInWithPassword({ email, password: "demo" });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  await page.context().addCookies(cookies.map(({ name, value }) => ({ name, value, domain: "127.0.0.1", path: "/", sameSite: "Lax" as const })));
}
const note = (page: Page) => page.locator(".sx-note[data-tone=ok], .sx-note[data-tone=danger]");
test.describe.configure({ mode: "serial" });
// Social se usa en el celular: la barra inferior de cuatro secciones solo existe debajo de 1024 px.
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });

test("Amigos: solicitud, aceptación, «Estoy acá» y regalo con la regla real de la base", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await login(a, "valeria@correo.demo");
  await login(b, "diego@correo.demo");
  await a.goto("/amigos");
  await expect(a.getByRole("navigation", { name: "Social" }).getByRole("link", { name: "Explorar" })).toBeVisible();
  await a.getByPlaceholder("@usuario").fill("diegor");
  await a.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(note(a)).toContainText("Solicitud enviada a @diegor");
  await b.goto("/amigos");
  await b.getByRole("button", { name: "Aceptar" }).first().click();
  await expect(note(b)).toContainText("Ahora sos amistad de @valeriac");
  // Compartir está apagado por defecto: solo se muestra a las amistades si la persona lo elige.
  await expect(b.getByRole("radio", { name: /^Nadie/ })).toBeChecked();
  await b.getByRole("radio", { name: /^Mis amistades/ }).check();
  await b.getByRole("button", { name: "Estoy acá" }).click();
  await expect(b.getByRole("region", { name: "¿Dónde estás?" }).getByText("Listo, tus amistades ven que estás acá.")).toBeVisible();
  await a.reload();
  await expect(a.locator("#friends-t")).toContainText("(1)");
  await a.getByRole("button", { name: "Enviar un trago a @diegor" }).click();
  const sheet = a.getByRole("dialog", { name: "Enviar un trago a @diegor" });
  await expect(sheet.getByText(/todavía no está activado/)).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Enviar/ })).toBeDisabled();
});

test("Juego: nivel, saldos, accesos y logros reales", async ({ page }) => {
  await login(page, "tomas@correo.demo");
  await page.goto("/juego");
  await expect(page.getByRole("heading", { name: "@tomasq" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Tus saldos" })).toContainText("Avatar Coins");
  await expect(page.getByRole("region", { name: "Tus saldos" })).toContainText("Cashback");
  await expect(page.getByRole("navigation", { name: "Social" }).getByRole("link", { name: "Avatar" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Ranking" }).getByRole("link", { name: "Costa Rica" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Logros" })).toBeVisible();
});

test("Mi avatar: el cambio de base se guarda en la base", async ({ page }) => {
  await login(page, "tomas@correo.demo");
  await page.goto("/avatar");
  await page.getByRole("button", { name: "Tono 4" }).click();
  await expect(note(page)).toContainText("Avatar actualizado");
  await page.reload();
  await expect(page.getByRole("button", { name: "Tono 4" })).toHaveAttribute("aria-pressed", "true");
});

test("Tienda: probar sin comprar y reglas reales de precio, nivel y exclusivos", async ({ page }) => {
  await login(page, "tomas@correo.demo");
  await page.goto("/avatar?vista=tienda");
  const items = page.locator("article.sx-item");
  const exclusive = items.filter({ hasText: "Sombrero exclusivo" });
  await expect(exclusive.getByText(/Exclusivo/)).toBeVisible();
  await expect(exclusive.getByRole("button", { name: "Comprar" })).toHaveCount(0);
  const paid = items.filter({ hasText: "Gorra provisional" });
  await paid.getByRole("button", { name: "Probar" }).click();
  await expect(paid.getByRole("button", { name: "Probando" })).toBeVisible();
  await expect(paid.getByRole("button", { name: "Comprar" })).toBeDisabled();
  await expect(paid.getByText(/Te faltan \d+ monedas/)).toBeVisible();
  await expect(page.getByText(/compra de monedas no está disponible/)).toBeVisible();
});

test("Ranking, mapa de bares e historias cargan con datos reales", async ({ page }) => {
  await login(page, "valeria@correo.demo");
  await page.goto("/juego?ranking=amigos");
  await expect(page.getByRole("list", { name: "Clasificación" })).toContainText("Vos");
  await page.goto("/juego?ranking=costa-rica");
  await expect(page.getByRole("heading", { name: "Ranking" })).toBeVisible();
  // Next deja un anunciador de rutas vacío con role=alert: solo cuenta una alerta con texto.
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
  await page.goto("/bares");
  await expect(page.getByText(/Desbloqueaste \d+ de \d+ bares/)).toBeVisible();
  await page.locator(".sx-pin").first().click();
  await expect(page.getByRole("article", { name: /Detalle de/ })).toBeVisible();
  await page.goto("/historias");
  await page.getByRole("button", { name: "Compartir un trago" }).click();
  await expect(page.getByRole("dialog", { name: "Nueva Drink Story" })).toBeVisible();
});

test("Pedidos y Explorar no cambian: sin accesos ni rutas de demo", async ({ page }) => {
  await login(page, "valeria@correo.demo");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /ONZA Social/ })).toHaveCount(0);
  const r = await page.goto("/preview/social");
  expect(r?.status()).toBe(404);
});

test("Mis drinks: agregar, editar, eliminar, fecha pasada y compartir el total con una amistad", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await login(a, "valeria@correo.demo");
  await login(b, "diego@correo.demo");
  await a.goto("/amigos?vista=drinks");
  const night = a.getByRole("region", { name: "Mi noche" });
  await expect(night).toContainText("0");
  await a.getByRole("button", { name: "Agregar drink" }).click();
  let sheet = a.getByRole("dialog", { name: "Agregar drink" });
  await sheet.getByRole("button", { name: "Vino" }).click();
  await sheet.getByLabel("Cantidad").fill("3");
  await sheet.getByRole("button", { name: "Guardar registro" }).click();
  await expect(night).toContainText("3");
  await expect(night).toContainText("3 agregados por mí");
  await a.getByRole("button", { name: /^Editar/ }).first().click();
  sheet = a.getByRole("dialog", { name: "Editar drink" });
  await sheet.getByLabel("Cantidad").fill("2");
  await sheet.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(night).toContainText("2");
  await a.getByRole("button", { name: "Agregar drink" }).click();
  sheet = a.getByRole("dialog", { name: "Agregar drink" });
  await sheet.getByLabel("Fecha").fill("2025-03-14");
  await sheet.getByLabel("Cantidad").fill("120");
  await sheet.getByRole("button", { name: "Guardar registro" }).click();
  // El día mostrado depende del corte de las 6 a. m. de Costa Rica y de la zona horaria del navegador: se verifica el registro, no la fecha.
  await expect(a.locator("#hist-t").locator("xpath=..").getByText("120 drinks registrados")).toBeVisible();
  await expect(night).toContainText("2");
  await a.getByLabel(/Mostrar mi total de hoy/).check();
  await expect(a.locator(".sx-note[data-tone=ok]")).toContainText("ven tu total de hoy");
  await b.goto("/amigos");
  await expect(b.getByText("Hoy lleva 2 drinks registrados")).toBeVisible();
  await a.getByRole("button", { name: /^Eliminar/ }).first().click();
  await expect(a.locator(".sx-note[data-tone=ok]")).toContainText("eliminado");
});

test("Mis drinks: no se aceptan fechas futuras ni cantidades inválidas", async ({ page }) => {
  await login(page, "tomas@correo.demo");
  await page.goto("/amigos?vista=drinks");
  await page.getByRole("button", { name: "Agregar drink" }).click();
  const sheet = page.getByRole("dialog", { name: "Agregar drink" });
  await sheet.getByLabel("Cantidad").fill("");
  await sheet.getByRole("button", { name: "Guardar registro" }).click();
  await expect(sheet.locator(".sx-note[data-tone=danger]")).toContainText("cantidad entera");
  await sheet.getByLabel("Cantidad").fill("1");
  await sheet.getByLabel("Fecha").fill("2999-01-01");
  await sheet.getByRole("button", { name: "Guardar registro" }).click();
  await expect(sheet.locator(".sx-note[data-tone=danger]")).toContainText("futuro");
});

test("Salidas: crear con una amistad, que confirme y vote, y ver sus drinks de la salida", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await login(a, "valeria@correo.demo");
  await login(b, "diego@correo.demo");
  await a.goto("/amigos?vista=salidas");
  await a.getByRole("button", { name: "Nueva salida" }).click();
  const sheet = a.getByRole("dialog", { name: "Nueva salida" });
  await sheet.getByRole("button", { name: "Crear e invitar" }).click();
  await expect(sheet.locator(".sx-note[data-tone=danger]")).toContainText("nombre");
  await sheet.getByLabel("Nombre").fill("Sábado de prueba");
  await sheet.locator("fieldset").first().getByRole("button").first().click();
  await sheet.getByRole("checkbox", { name: /diegor/ }).check();
  await sheet.getByRole("button", { name: "Crear e invitar" }).click();
  await expect(a.getByRole("article", { name: "Sábado de prueba" })).toContainText("2 invitados, 1 confirmados");
  await b.goto("/amigos?vista=salidas");
  const card = b.getByRole("article", { name: "Sábado de prueba" });
  await card.getByRole("button", { name: "Voy", exact: true }).click();
  await expect(b.locator(".sx-note[data-tone=ok]")).toContainText("Confirmaste");
  await b.getByRole("article", { name: "Sábado de prueba" }).getByRole("button", { name: /votos?/ }).first().click();
  await expect(b.locator(".sx-note[data-tone=ok]")).toContainText("Votaste");
  await a.reload();
  await expect(a.getByRole("article", { name: "Sábado de prueba" })).toContainText("2 invitados, 2 confirmados");
  await expect(a.getByRole("article", { name: "Sábado de prueba" })).toContainText("1 voto");
});
