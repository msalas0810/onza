import { test, expect, type Page } from "@playwright/test";

/**
 * Recorrido de caja en el simulador local (`npm run demo:local`, luego `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test pos`).
 * Entra por la puerta de pruebas /interno como administradora de Picnic, crea la caja si falta, abre turno, toma una mesa,
 * envía a cocina, cobra mixto (SINPE + efectivo) y revisa la pantalla de cocina. Solo datos ficticios y pagos simulados.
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

test("caja: turno, mesa, cocina y cobro mixto", async ({ page }) => {
  test.setTimeout(240_000);
  await enterAsAdmin(page);
  await page.goto(`/staff/${PICNIC}/caja`);
  const create = page.getByRole("button", { name: /Crear «Caja 1»/ });
  // La página tarda en hidratar: esperar a la caja o al botón de crearla (isVisible() no espera).
  await create.or(page.getByRole("heading", { name: "Turno" })).first().waitFor({ timeout: 60_000 });
  if (await create.isVisible().catch(() => false)) await create.click();
  await expect(page.getByRole("heading", { name: "Turno" })).toBeVisible({ timeout: 60_000 });
  if (await page.getByRole("button", { name: "Abrir turno" }).isVisible().catch(() => false)) {
    await page.getByRole("button", { name: "Abrir turno" }).click();
    await page.getByLabel("Fondo inicial (₡)").fill("50000");
    await page.getByRole("button", { name: /Abrir turno con/ }).click();
  }
  await expect(page.getByText(/Efectivo esperado/)).toBeVisible();

  await page.locator('[aria-label$=", libre"]').first().click();
  const products = page.locator('button[aria-label^="Agregar "]:not([disabled])');
  await page.getByRole("button", { name: "Cocteles" }).click();
  await products.first().click();
  await expect(page.getByRole("button", { name: /^Enviar \(1\)/ })).toBeVisible();
  await page.getByRole("button", { name: /^Enviar/ }).click();
  await expect(page.getByText("· enviada").first()).toBeVisible();

  await page.getByRole("button", { name: "Más medios de pago" }).click();
  await page.getByRole("button", { name: "SINPE Móvil" }).click();
  await page.getByLabel("Monto (₡)").fill("1000");
  await page.getByLabel("Referencia del comprobante").fill("SINPE 123456");
  await page.getByRole("button", { name: /Agregar sinpe .* otro medio/i }).click();
  await page.getByRole("button", { name: "Efectivo", exact: true }).click();
  await page.getByLabel("Entrega el cliente (₡)").fill("20000");
  await page.getByRole("button", { name: /Agregar efectivo .* otro medio/i }).click();
  // Ningún campo de tarjeta: el datáfono es externo.
  expect(await page.locator('input[autocomplete="cc-number"]').count()).toBe(0);
  await page.locator('[role="dialog"] button').filter({ hasText: /^Registrar/ }).last().click();
  await expect(page.getByText(/pagada\./)).toBeVisible({ timeout: 30_000 });

  await page.goto(`/staff/${PICNIC}/kds`);
  await expect(page.getByRole("heading", { name: "Comandas" })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/· Mesa/).first()).toBeVisible();
  await page.getByRole("button", { name: "Preparar" }).first().click();
  await expect(page.getByText("En preparación").first()).toBeVisible();
});
