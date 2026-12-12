import { test, expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";

/**
 * Plano de mesas, reglas de precio y facturación en el panel de caja (simulador local: `npm run demo:local`,
 * luego `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test pos-floor-pricing`). Datos ficticios de Picnic; ningún cobro real.
 */
const PICNIC = "20000000-0000-4000-8000-000000000004";
const SHIM = process.env.E2E_SHIM_URL ?? "http://127.0.0.1:54321";
const OPERATOR = "admin.choliempresas@gmail.com";
const CODE = "onza-demo-local-2026";

async function enterAsAdmin(page: Page) {
  await page.goto("/interno");
  const admin = page.getByRole("button", { name: /Administrador de negocio/ });
  await admin.click();
  await page.locator('input[type="password"]').fill(CODE);
  await admin.click();
  await expect(page).toHaveURL(/\/equipo\/locales|\/staff\/|\/admin\//, { timeout: 60_000 });
}

test.skip(!process.env.E2E_BASE_URL, "Necesita el simulador local en marcha (E2E_BASE_URL).");

test("plano de mesas editable con cancelar, deshacer y guardar", async ({ page }) => {
  test.setTimeout(240_000);
  await enterAsAdmin(page);
  await page.goto(`/staff/${PICNIC}/mesas`);
  await expect(page.getByRole("heading", { name: "Plano de mesas" })).toBeVisible({ timeout: 60_000 });

  // Editar → ubicar → mover con el teclado → Deshacer → Cancelar no guarda nada.
  await page.getByRole("button", { name: "Editar plano" }).click();
  const place = page.getByRole("button", { name: /^Ubicar / }).first();
  await place.waitFor({ timeout: 30_000 });
  await place.click();
  const table = page.locator('[role="group"][aria-label="Plano del local"] button').first();
  const before = (await table.boundingBox())!.x;
  await table.focus();
  await page.keyboard.press("ArrowRight");
  expect((await table.boundingBox())!.x).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Deshacer" }).click();
  expect(Math.round((await table.boundingBox())!.x)).toBe(Math.round(before));
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("button", { name: "Editar plano" })).toBeVisible();

  // Editar → ubicar → guardar: la mesa queda en el plano.
  await page.getByRole("button", { name: "Editar plano" }).click();
  await page.getByRole("button", { name: /^Ubicar / }).first().click();
  await page.getByRole("button", { name: "Guardar plano" }).click();
  await expect(page.getByText("Plano guardado.")).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('[role="group"][aria-label="Plano del local"] button').count()).toBeGreaterThan(0);

});

async function operatorSession(browser: Browser, baseURL: string): Promise<BrowserContext> {
  await fetch(`${SHIM}/auth/v1/admin/users`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer local-shim-service-role", apikey: "local-shim-service-role" },
    body: JSON.stringify({ email: OPERATOR, password: "clave-larga-de-prueba-1", email_confirm: true }),
  });
  const cookies: { name: string; value: string }[] = [];
  const auth = createServerClient(SHIM, "local-shim-publishable", { cookies: { getAll: () => [], setAll: (v) => { cookies.push(...v); } } });
  const { error } = await auth.auth.signInWithPassword({ email: OPERATOR, password: "cualquiera-largo-1" });
  if (error) throw new Error(error.message);
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, baseURL });
  await context.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL })));
  return context;
}

test("Mega Admin: pestaña Caja del local activa y desactiva un módulo y muestra el estado real", async ({ browser }) => {
  test.setTimeout(180_000);
  const ctx = await operatorSession(browser, process.env.E2E_BASE_URL!);
  const page = await ctx.newPage();
  await page.goto(`/admin/establecimientos/${PICNIC}?tab=caja`);
  await expect(page.getByRole("heading", { name: "Funciones de caja de este local" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Facturación electrónica:/)).toBeVisible();
  const kds = page.getByRole("switch", { name: /Pantalla de cocina y barra/ });
  const was = await kds.isChecked();
  await kds.click();
  await expect(page.getByText(/Podés volver a cambiarlo/)).toBeVisible({ timeout: 30_000 });
  await expect(kds).toBeChecked({ checked: !was });
  await kds.click();
  await expect(kds).toBeChecked({ checked: was, timeout: 30_000 });
  await ctx.close();
});
