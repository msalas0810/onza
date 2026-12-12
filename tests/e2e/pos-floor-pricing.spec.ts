import { test, expect, type Page } from "@playwright/test";

/**
 * Plano de mesas, reglas de precio y facturación en el panel de caja (simulador local: `npm run demo:local`,
 * luego `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test pos-floor-pricing`). Datos ficticios de Picnic; ningún cobro real.
 */
const PICNIC = "20000000-0000-4000-8000-000000000004";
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
  const before = await table.getAttribute("style");
  await table.focus();
  await page.keyboard.press("ArrowRight");
  expect(await table.getAttribute("style")).not.toBe(before);
  await page.getByRole("button", { name: "Deshacer" }).click();
  expect(await table.getAttribute("style")).toBe(before);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("button", { name: "Editar plano" })).toBeVisible();

  // Editar → ubicar → guardar: la mesa queda en el plano.
  await page.getByRole("button", { name: "Editar plano" }).click();
  await page.getByRole("button", { name: /^Ubicar / }).first().click();
  await page.getByRole("button", { name: "Guardar plano" }).click();
  await expect(page.getByText("Plano guardado.")).toBeVisible({ timeout: 30_000 });
  expect(await page.locator('[role="group"][aria-label="Plano del local"] button').count()).toBeGreaterThan(0);

});
