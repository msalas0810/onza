import { test, expect, type Browser, type BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";

/**
 * Panel de empresa en el simulador local con el operador de plataforma habilitado:
 * `SHIM_MFA_EMAILS=admin.choliempresas@gmail.com npm run demo:local`, luego `E2E_BASE_URL=http://127.0.0.1:3100 npx playwright test panel-ux`.
 * Crea una empresa ficticia con el asistente, acepta la invitación como dueño y comprueba navegación, cancelar, editar, retirar y restaurar.
 */
const SHIM = "http://127.0.0.1:54321";
const OPERATOR = "admin.choliempresas@gmail.com";
const stamp = Date.now().toString(36);
const OWNER = `dueno-${stamp}@barcentral.test`;
const COMPANY = `Bar Prueba ${stamp}`;

async function session(browser: Browser, baseURL: string, email: string, viewport = { width: 1280, height: 900 }): Promise<BrowserContext> {
  await fetch(`${SHIM}/auth/v1/admin/users`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer local-shim-service-role", apikey: "local-shim-service-role" },
    body: JSON.stringify({ email, password: "clave-larga-de-prueba-1", email_confirm: true }),
  });
  const cookies: { name: string; value: string }[] = [];
  const auth = createServerClient(SHIM, "local-shim-publishable", { cookies: { getAll: () => [], setAll: (v) => { cookies.push(...v); } } });
  const { error } = await auth.auth.signInWithPassword({ email, password: "cualquiera-largo-1" });
  if (error) throw new Error(error.message);
  const context = await browser.newContext({ viewport, baseURL });
  await context.addCookies(cookies.map(({ name, value }) => ({ name, value, url: baseURL })));
  return context;
}

test.skip(!process.env.E2E_BASE_URL, "Necesita el simulador local en marcha (E2E_BASE_URL).");

test("panel: menú móvil, pestañas de caja, ajustes con cambios pendientes y terminales editables", async ({ browser }) => {
  test.setTimeout(300_000);
  const baseURL = process.env.E2E_BASE_URL!;

  // Alta de la empresa con el asistente del Mega Admin.
  const op = await session(browser, baseURL, OPERATOR);
  const wizard = await op.newPage();
  await wizard.goto("/admin/nueva-empresa");
  const fresh = wizard.getByRole("button", { name: "Empezar de cero" });
  if (await fresh.isVisible().catch(() => false)) await fresh.click();
  await wizard.getByLabel("Nombre comercial").fill(COMPANY);
  await wizard.getByLabel("Documento de identidad").fill("3-101-123456");
  await wizard.getByLabel("Teléfono de contacto (+506)").fill("8888 7777");
  await wizard.getByLabel("Razón social").fill(`${COMPANY} S.A.`);
  await wizard.waitForTimeout(1200);
  const next = wizard.getByRole("button", { name: "Siguiente" });
  await next.click();
  await wizard.getByLabel("Zona").fill("Escazú");
  await wizard.waitForTimeout(500);
  await next.click();
  await wizard.getByLabel("Correo de la persona administradora").fill(OWNER);
  await wizard.getByLabel(/Repita el correo/).fill(OWNER);
  await wizard.waitForTimeout(500);
  await next.click();
  await wizard.getByRole("button", { name: "Crear empresa" }).click();
  await wizard.getByText("Empresa creada").waitFor({ timeout: 30_000 });
  const link = await wizard.locator("input[readonly]").nth(1).inputValue();
  await op.close();

  // El dueño acepta la invitación y entra desde un teléfono.
  const owner = await session(browser, baseURL, OWNER, { width: 390, height: 844 });
  const accepted = await owner.request.post("/api/panel/invitations/accept-self", { headers: { origin: baseURL, "content-type": "application/json" }, data: JSON.stringify({ token: link.split("/").at(-1) }) });
  expect(accepted.status()).toBe(200);
  const page = await owner.newPage();
  await page.goto("/panel");

  // 1) En el teléfono el menú existe, abre y lleva a Caja sin buscar nada.
  await expect(page.getByRole("heading", { name: /^Resumen/ })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Sin pedidos en este período")).toBeVisible();
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("navigation", { name: "Panel de empresa" }).getByRole("link", { name: "Caja y turnos" }).click();
  await expect(page.getByRole("heading", { name: /^Caja y turnos/ })).toBeVisible({ timeout: 60_000 }); // un solo local: queda elegido
  await expect(page.getByRole("link", { name: "Para revisar" })).toBeVisible();

  // 2) Pestañas por URL: «Volver» del navegador conserva el contexto.
  await page.getByRole("link", { name: "Ajustes y terminales" }).click();
  await expect(page).toHaveURL(/ver=ajustes/);
  await expect(page.getByRole("heading", { name: "Ajustes de caja" })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/panel\/caja/);
  await page.goForward();

  // 3) Ajustes: cambios pendientes visibles, descartables y guardables.
  const save = page.getByRole("button", { name: "Guardar ajustes" });
  const discard = page.getByRole("button", { name: "Descartar cambios" });
  await expect(save).toBeDisabled();
  await expect(page.getByText("Sin cambios pendientes.")).toBeVisible();
  const service = page.getByLabel("Servicio en mesas y cuentas (%)");
  const original = await service.inputValue();
  await service.fill("12");
  await expect(page.getByText("Hay cambios sin guardar.")).toBeVisible();
  await discard.click();
  await expect(service).toHaveValue(original);
  await expect(save).toBeDisabled();
  await service.fill("12");
  await save.click();
  await expect(page.getByText("Ajustes guardados.")).toBeVisible();
  await expect(page.getByText("Sin cambios pendientes.")).toBeVisible({ timeout: 30_000 });

  // 4) Terminal: crear → editar (con Cancelar) → retirar → restaurar.
  await page.getByLabel("Nueva terminal").fill("Barra uno");
  await page.getByRole("button", { name: "Crear", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Barra uno" })).toBeVisible({ timeout: 30_000 });
  const row = page.getByRole("row", { name: /Barra uno/ });
  await row.getByRole("button", { name: "Editar" }).click();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await row.getByRole("button", { name: "Editar" }).click();
  await page.getByRole("dialog").getByLabel("Nombre").fill("Barra principal");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("cell", { name: "Barra principal" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("row", { name: /Barra principal/ }).getByRole("button", { name: "Editar" }).click();
  await page.getByRole("button", { name: "Retirar terminal" }).click();
  await expect(page.getByRole("heading", { name: "Terminales retiradas" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("cell", { name: "Barra principal" })).toHaveCount(0);
  await page.getByRole("button", { name: "Restaurar" }).click();
  await expect(page.getByRole("cell", { name: "Barra principal" })).toBeVisible({ timeout: 30_000 });
  await owner.close();
});
