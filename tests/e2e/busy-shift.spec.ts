/**
 * Una noche cargada de punta a punta: dos locales, seis clientes pidiendo a la vez, dos personas de barra en la misma cola y una
 * administración por local mirando. Al final se concilia cada pedido contra el resumen, el cierre de caja y el CSV.
 *
 * Solo contra una base desechable (Supabase local de CI, o `npm run demo:local -- --scenarios` + `npm run test:shift:local`). Los resultados de pago son simulados: no existe ningún cobro real.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  addSession,
  assertDisposable,
  BASE,
  businessNight,
  command,
  createInput,
  createPerson,
  getJson,
  grant,
  menu,
  newCredentials,
  onboard,
  prepareDisposable,
  run,
  signedIn,
  transition,
  type Person,
  type Product,
} from "./helpers/shift";

const A = { id: "20000000-0000-4000-8000-000000000004", slug: "picnic" };
const B = { id: "20000000-0000-4000-8000-000000000001", slug: "sala-norte" };
const SHIM = process.env.E2E_SHIM === "true";
const desktop = { width: 1440, height: 900 };

type Order = {
  id: string;
  version: number;
  public_code: string;
  status: string;
  payment_state: string;
  total_minor: number;
  pickup_code?: string;
  claim_id?: string;
  claimed_elsewhere?: boolean;
  capture_state?: string;
};
type Close = {
  report: {
    orders: number;
    delivered_orders: number;
    canceled_orders: number;
    captured_minor: number;
    refunded_minor: number;
    net_minor: number;
    issues: { order_code: string; kind: string }[];
  };
};
type Range = { delivered_orders: number; captured_minor: number; refunded_minor: number; net_minor: number };

const card = (page: Page, order: { public_code: string }): Locator =>
  page.locator(`article[aria-label="Pedido ${order.public_code}"]`);

async function fetchOrder(page: Page, id: string): Promise<Order> {
  const reply = await command(page, { action: "get", orderId: id });
  expect(reply.ok, `consultar pedido: ${String(reply.body.error)}`).toBe(true);
  return reply.body as unknown as Order;
}

async function addToCart(page: Page, slug: string, names: string[]) {
  await page.goto(`/v/${slug}`);
  await page.waitForLoadState("networkidle").catch(() => undefined);
  for (const name of names) {
    await page.locator("li, article").filter({ hasText: name }).first().getByRole("button", { name: /Agregar/ }).first().click();
  }
}

async function openCheckout(page: Page) {
  await page.goto("/checkout");
  await page.waitForLoadState("networkidle").catch(() => undefined);
  const send = page.getByRole("button", { name: /^Pedir/ });
  await expect(send).toBeVisible({ timeout: 45_000 });
  // Sin cuenta aceptada de antes, el pedido pide mayoría de edad y condiciones.
  for (const box of await page.getByRole("checkbox").all()) await box.check();
  await expect(send).toBeEnabled({ timeout: 45_000 });
  return send;
}

const orderIdFromUrl = async (page: Page) => {
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/, { timeout: 60_000 });
  return new URL(page.url()).pathname.split("/").at(-1)!;
};

/** Validar un retiro como lo hace la barra sin cámara: código privado, cobro en el local y entrega. */
async function openPickup(bar: Page, code: string) {
  await bar.getByRole("button", { name: "Validar retiro" }).filter({ visible: true }).first().click();
  const field = bar.getByRole("textbox", { name: /Código privado/ });
  const manual = bar.getByRole("button", { name: "Ingresar código" });
  await field.waitFor({ timeout: 5000 }).catch(() => manual.click({ timeout: 5000 }));
  await field.fill(code);
  await bar.getByRole("button", { name: "Validar", exact: true }).click();
}

test("noche cargada: dos locales, cola compartida, fallos y conciliación", async ({ browser }) => {
  test.skip(process.env.E2E_LIVE !== "true", "Requiere una base desechable con cuentas reales; no se sustituye por mocks.");
  test.setTimeout(600_000);
  assertDisposable();
  await prepareDisposable([A.id, B.id]);

  const night = businessNight();
  const timings: Record<string, number[]> = {};
  const time = (name: string, since: number) => (timings[name] ??= []).push(Date.now() - since);
  const checks: string[] = [];
  const pageErrors: string[] = [];
  // Un clic que no encuentra su botón falla en la línea que es, no al vencer la prueba entera.
  const watch = (page: Page, who: string) => {
    page.setDefaultTimeout(30_000);
    page.on("pageerror", (e) => pageErrors.push(`${who}: ${e.message}`));
  };
  const contexts: { close(): Promise<void> }[] = [];
  const open = async (person: Person, who: string, viewport?: { width: number; height: number }) => {
    const session = await signedIn(browser, person, viewport);
    contexts.push(session.context);
    watch(session.page, who);
    return session;
  };

  /* ---------- Equipo y clientes ---------- */
  const [barA1p, barA2p, adminAp, barBp, adminBp, p2, p3, p4, p5, p6] = await Promise.all(
    ["barra-a1", "barra-a2", "admin-a", "barra-b", "admin-b", "cliente2", "cliente3", "cliente4", "cliente5", "cliente6"].map(createPerson),
  );
  await grant(barA1p, A.id, "bartender");
  await grant(barA2p, A.id, "bartender");
  await grant(adminAp, A.id, "admin");
  await grant(barBp, B.id, "bartender");
  await grant(adminBp, B.id, "admin");
  for (const [index, person] of [p2, p3, p4, p5, p6].entries()) await onboard(person, index + 2);

  const barA1 = (await open(barA1p, "barra A1", desktop)).page;
  const barA2Session = await open(barA2p, "barra A2", desktop);
  const barA2 = barA2Session.page;
  const adminA = (await open(adminAp, "admin A", desktop)).page;
  const barB = (await open(barBp, "barra B", desktop)).page;
  const adminB = (await open(adminBp, "admin B", desktop)).page;
  const c2 = (await open(p2, "cliente 2")).page;
  const c3 = (await open(p3, "cliente 3")).page;
  const c4 = (await open(p4, "cliente 4")).page;
  const c5 = (await open(p5, "cliente 5")).page;
  const c6 = (await open(p6, "cliente 6")).page;

  const itemsA = await menu(A.id);
  const itemsB = await menu(B.id);
  const A_ = (name: string): Product => itemsA.get(name)!;
  const B_ = (name: string): Product => itemsB.get(name)!;
  // Punto de partida conocido aunque una corrida anterior se haya cortado.
  for (const name of ["Mojito", "Cerveza", "Spritz", "Limonada"])
    await command(adminA, { action: "product_availability", venueId: A.id, productId: A_(name).id, available: true });

  const report = async (admin: Page, venue: string) => {
    const [close, range] = await Promise.all([
      getJson(admin, `/api/summary?venue=${venue}&from=${night}&to=${night}&view=close`),
      getJson(admin, `/api/summary?venue=${venue}&from=${night}&to=${night}`),
    ]);
    expect(close.status).toBe(200);
    expect(range.status).toBe(200);
    return { close: (close.body as Close).report, range: range.body as Range };
  };
  const beforeA = await report(adminA, A.id);
  const beforeB = await report(adminB, B.id);

  await adminA.goto(`/admin/${A.id}?tab=ahora`);
  await adminB.goto(`/admin/${B.id}?tab=ahora`);
  await Promise.all([barA1.goto(`/staff/${A.id}`), barA2.goto(`/staff/${A.id}`), barB.goto(`/staff/${B.id}`)]);

  /* ---------- Alta por correo desde la pantalla de acceso ---------- */
  const signup = newCredentials("cliente1");
  const c1Context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark", baseURL: BASE });
  contexts.push(c1Context);
  const c1 = await c1Context.newPage();
  watch(c1, "cliente 1");
  const handle = `n1${Date.now().toString(36)}`;
  await test.step("alta y perfil por la interfaz", async () => {
    const started = Date.now();
    await c1.goto(`/acceso?next=${encodeURIComponent(`/v/${A.slug}`)}`);
    await c1.getByRole("button", { name: "Crear cuenta", exact: true }).click();
    await c1.getByLabel("Correo").fill(signup.email);
    await c1.getByLabel("Contraseña nueva").fill(signup.password);
    await c1.getByRole("button", { name: "Crear cuenta", exact: true }).click();
    // Sin confirmación por correo (Supabase local y simulador) la cuenta abre sesión y pasa directo al alta en tres pasos.
    await c1.waitForURL(/\/onboarding/, { timeout: 60_000 });
    await c1.getByLabel("Nombre", { exact: true }).fill("Prueba");
    await c1.getByLabel("Apellido").fill(`Cliente ${run}`);
    await c1.getByRole("button", { name: "Continuar", exact: true }).click();
    await c1.getByLabel("@usuario").fill(handle);
    await expect(c1.getByText(`@${handle} está libre`)).toBeVisible({ timeout: 15_000 });
    // Abandonar a mitad del alta y volver: retoma en el paso del @usuario con lo escrito.
    await c1.getByRole("button", { name: "Continuar", exact: true }).click();
    await expect(c1.getByText("Paso 3 de 3")).toBeVisible();
    await c1.goto(`/v/${A.slug}`);
    await c1.waitForURL(/\/onboarding\?next=/, { timeout: 30_000 });
    await expect(c1.getByText("Paso 3 de 3")).toBeVisible();
    await c1.getByLabel("Día", { exact: true }).selectOption("5");
    await c1.getByLabel("Mes", { exact: true }).selectOption("5");
    await c1.getByLabel("Año", { exact: true }).selectOption("1995");
    await c1.getByRole("checkbox", { name: /acepto las/i }).check();
    await c1.getByRole("button", { name: "Terminar", exact: true }).click();
    await c1.waitForURL(new RegExp(`/v/${A.slug}`), { timeout: 60_000 });
    time("alta_y_perfil_ms", started);
  });

  await test.step("entrar con @usuario y contraseña en otro navegador", async () => {
    const other = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark", baseURL: BASE });
    contexts.push(other);
    const page = await other.newPage();
    await page.goto(`/acceso?modo=entrar&next=${encodeURIComponent(`/v/${A.slug}`)}`);
    await page.getByLabel("Correo o @usuario").fill(`@${handle}`);
    await page.getByLabel("Contraseña", { exact: true }).fill("otra-incorrecta-1");
    if (!SHIM) {
      // Contraseña errónea y usuario inexistente dan el mismo mensaje (el simulador acepta cualquier contraseña).
      // Cada intento espera su propia respuesta 401: así el segundo mensaje no es el que dejó el primero.
      const attempt = async () => {
        const reply = page.waitForResponse((r) => r.url().endsWith("/api/auth/password") && r.request().method() === "POST");
        await page.getByRole("button", { name: "Entrar", exact: true }).click();
        const response = await reply;
        expect(response.status()).toBe(401);
        expect(((await response.json()) as { error?: string }).error).toBe("INVALID_CREDENTIALS");
        await expect(page.locator(".notice.error")).toHaveText("Usuario o contraseña incorrectos.");
      };
      await attempt();
      await page.getByLabel("Correo o @usuario").fill("nadie_existe_x");
      await attempt();
      await page.getByLabel("Correo o @usuario").fill(`@${handle}`);
    }
    await page.getByLabel("Contraseña", { exact: true }).fill(signup.password);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await page.waitForURL(new RegExp(`/v/${A.slug}`), { timeout: 60_000 });
    await other.close();
  });

  /* ---------- Todos piden a la vez ---------- */
  const orders: Record<string, Order> = {};
  const sentAt: Record<string, number> = {};
  const createByApi = async (page: Page, key: string, input: Record<string, unknown>) => {
    sentAt[key] = Date.now();
    const reply = await command(page, input);
    expect(reply.ok, `${key}: ${String(reply.body.error)}`).toBe(true);
    orders[key] = reply.body as unknown as Order;
    time("crear_pedido_ms", sentAt[key]);
  };
  await test.step("seis pedidos concurrentes, con doble toque y reintentos", async () => {
    await addToCart(c1, A.slug, ["Mojito", "Cerveza"]);
    await addToCart(c2, A.slug, ["Mojito"]);
    await addToCart(c6, B.slug, ["Negroni"]);
    const [send1, send2, send6] = [await openCheckout(c1), await openCheckout(c2), await openCheckout(c6)];
    const repeated = createInput(A.id, [[A_("Spritz"), 2]]);
    sentAt.c1 = sentAt.c2 = Date.now();
    await Promise.all([
      send1.click(),
      send2.dblclick(),
      send6.click(),
      (async () => {
        sentAt.c3 = Date.now();
        const replies = await Promise.all([command(c3, repeated), command(c3, repeated), command(c3, repeated)]);
        expect(replies.map((r) => r.status)).toEqual([200, 200, 200]);
        expect(new Set(replies.map((r) => r.body.id)).size).toBe(1);
        orders.c3 = replies[0].body as unknown as Order;
        checks.push("mismo intento enviado 3 veces a la vez: 1 pedido");
      })(),
      createByApi(c4, "c4", createInput(A.id, [[A_("Cerveza"), 3]])),
      createByApi(c5, "c5", createInput(B.id, [[B_("Paloma"), 1], [B_("Cerveza"), 1]])),
    ]);
    for (const [key, page] of [["c1", c1], ["c2", c2], ["c6", c6]] as const)
      orders[key] = await fetchOrder(page, await orderIdFromUrl(page));
    const mine = await getJson(c2, "/api/orders");
    expect(mine.body as unknown[]).toHaveLength(1);
    checks.push("doble toque en «Pedir»: 1 pedido");

    for (const key of ["c1", "c2", "c3", "c4"]) {
      await expect(card(barA1, orders[key])).toBeVisible({ timeout: 45_000 });
      await expect(card(barA2, orders[key])).toBeVisible({ timeout: 45_000 });
      // Cota superior, no latencia: entre el envío y esta comprobación pasan los demás pasos de la ráfaga.
      time("rafaga_visible_en_ambas_barras_cota_superior_ms", sentAt[key]);
    }
    for (const key of ["c5", "c6"]) await expect(card(barB, orders[key])).toBeVisible({ timeout: 45_000 });
    await expect(card(barB, orders.c1)).toHaveCount(0);
    await expect(card(barA1, orders.c5)).toHaveCount(0);
    checks.push("cada barra ve solo los pedidos de su local");
  });

  /* ---------- Dos personas aceptan a la vez ---------- */
  await test.step("aceptación simultánea", async () => {
    const before = await fetchOrder(barA1, orders.c3.id);
    const replies = await Promise.all([command(barA1, transition("accept", before)), command(barA2, transition("accept", before))]);
    expect(replies.filter((r) => r.ok)).toHaveLength(1);
    const after = await fetchOrder(barA1, orders.c3.id);
    expect(after.status).toBe("preparing");
    expect(after.version).toBe(before.version + 1);
    checks.push(`aceptación simultánea por API: 1 gana, la otra recibe ${String(replies.find((r) => !r.ok)?.body.error)}`);

    // Lo mismo tocando «Aceptar» en las dos pantallas a la vez.
    await Promise.all(
      [barA1, barA2].map((bar) =>
        card(bar, orders.c1)
          .getByRole("button", { name: "Aceptar", exact: true })
          .click({ timeout: 10_000 })
          .catch(() => undefined),
      ),
    );
    await expect.poll(async () => (await fetchOrder(barA1, orders.c1.id)).status).toBe("preparing");
    for (const bar of [barA1, barA2])
      await expect(card(bar, orders.c1).getByRole("button", { name: "Marcar listo" })).toBeVisible({ timeout: 45_000 });
    checks.push("doble «Aceptar» desde dos pantallas: un solo cambio y ambas convergen");
  });

  /* ---------- Cancelación del cliente ---------- */
  await test.step("el cliente cancela antes de que lo acepten", async () => {
    await createByApi(c3, "cancelado", createInput(A.id, [[A_("Limonada"), 1]]));
    await expect(card(barA1, orders.cancelado)).toBeVisible({ timeout: 45_000 });
    await c3.goto(`/orders/${orders.cancelado.id}`);
    await c3.getByRole("button", { name: "Cancelar pedido" }).click();
    await c3.getByRole("button", { name: "Sí, cancelar pedido" }).click();
    await expect.poll(async () => (await fetchOrder(c3, orders.cancelado.id)).status).toBe("canceled");
    await expect(card(barA1, orders.cancelado)).toHaveCount(0, { timeout: 45_000 });
    checks.push("cancelación del cliente: sale de la cola");
  });

  /* ---------- Se acaba un producto ---------- */
  await test.step("la barra rechaza por falta de stock y lo marca agotado", async () => {
    await createByApi(c4, "sinStock", createInput(A.id, [[A_("Spritz"), 1]]));
    await card(barA2, orders.sinStock).getByRole("button", { name: "Rechazar", exact: true }).click({ timeout: 45_000 });
    await barA2.getByRole("checkbox", { name: "Spritz" }).check();
    await barA2.getByRole("button", { name: "Rechazar pedido" }).click();
    await expect.poll(async () => (await fetchOrder(barA2, orders.sinStock.id)).status).toBe("canceled");
    const fresh = (await menu(A.id)).get("Spritz")!;
    expect(fresh.available).toBe(false);
    const refused = await command(c2, createInput(A.id, [[fresh, 1]]));
    expect(refused.body.error).toBe("OUT_OF_STOCK");
    await barA1.reload();
    await barA1.getByRole("button", { name: /^Agotados/ }).click();
    await barA1.getByRole("switch", { name: /Spritz/ }).click();
    await expect.poll(async () => (await menu(A.id)).get("Spritz")!.available).toBe(true);
    await barA1.keyboard.press("Escape");
    checks.push("agotado: pedido nuevo rechazado con OUT_OF_STOCK; otra persona lo repone");
  });

  /* ---------- Precio desactualizado ---------- */
  await test.step("cambia el precio con el carrito abierto", async () => {
    const original = (await menu(A.id)).get("Limonada")!;
    await addToCart(c2, A.slug, ["Limonada"]);
    const send = await openCheckout(c2);
    const raised = await command(adminA, {
      action: "product_save",
      venueId: A.id,
      productId: original.id,
      expectedVersion: original.version,
      priceMinor: original.price_minor + 50_000,
    });
    expect(raised.ok, String(raised.body.error)).toBe(true);
    const before = ((await getJson(c2, "/api/orders")).body as unknown[]).length;
    await send.click();
    await expect(c2.getByText(/Limonada cambió de precio/)).toBeVisible({ timeout: 30_000 });
    expect(((await getJson(c2, "/api/orders")).body as unknown[]).length).toBe(before);
    await c2.getByRole("button", { name: /^Aceptar/ }).click();
    await c2.getByRole("button", { name: /^Pedir/ }).click();
    orders.precio = await fetchOrder(c2, await orderIdFromUrl(c2));
    expect(orders.precio.total_minor).toBe(original.price_minor + 50_000);
    const current = (await menu(A.id)).get("Limonada")!;
    const restored = await command(adminA, {
      action: "product_save",
      venueId: A.id,
      productId: current.id,
      expectedVersion: current.version,
      priceMinor: original.price_minor,
    });
    expect(restored.ok).toBe(true);
    checks.push("precio cambiado: no se crea el pedido hasta aceptar el nuevo total");
  });

  /* ---------- Pago rechazado y reintento (simulado) ---------- */
  await test.step("autorización rechazada y reintento", async () => {
    const declined = await command(c5, createInput(B.id, [[B_("Margarita"), 1]], { scenario: "declined" }));
    const queue = (await getJson(barB, `/api/orders?venue=${B.id}`)).body as Order[];
    if (declined.ok) {
      orders.rechazado = declined.body as unknown as Order;
      expect(orders.rechazado.status).not.toBe("queued");
      expect(queue.filter((o) => o.id === orders.rechazado.id && o.status === "queued")).toHaveLength(0);
    }
    await createByApi(c5, "reintento", createInput(B.id, [[B_("Margarita"), 1]]));
    expect(orders.reintento.status).toBe("queued");
    checks.push(
      `autorización simulada rechazada (${declined.ok ? orders.rechazado.status : String(declined.body.error)}): no entra a la cola; el reintento sí`,
    );
  });

  /* ---------- Preparar ---------- */
  const move = async (bar: Page, key: string, action: "accept" | "ready") => {
    const reply = await command(bar, transition(action, await fetchOrder(bar, orders[key].id)));
    expect(reply.ok, `${action} ${key}: ${String(reply.body.error)}`).toBe(true);
  };
  await c1.goto(`/orders/${orders.c1.id}`);
  for (const key of ["c2", "c4", "precio"]) await move(barA1, key, "accept");
  await test.step("aviso de «listo» al cliente", async () => {
    const started = Date.now();
    await card(barA2, orders.c1).getByRole("button", { name: "Marcar listo" }).click();
    await expect(c1.locator(".badge", { hasText: "Listo para retirar" })).toBeVisible({ timeout: 45_000 });
    time("listo_en_barra_a_pantalla_del_cliente_ms", started);
    await expect(c1.getByAltText("QR de autorización de retiro")).toBeVisible();
  });
  for (const key of ["c2", "c3", "c4"]) await move(barA2, key, "ready");

  /* ---------- Se corta la red de una de las barras ---------- */
  await test.step("desconexión y reconexión", async () => {
    await barA1.context().setOffline(true);
    await createByApi(c6, "sinRed", createInput(A.id, [[A_("Cerveza"), 1]]));
    // Latencia limpia: del envío del pedido a verlo en una barra ya abierta, sin recargar (incluye el comando en el servidor).
    await expect(card(barA2, orders.sinRed)).toBeVisible({ timeout: 45_000 });
    time("envio_hasta_verlo_en_barra_abierta_ms", sentAt.sinRed);
    await expect(card(barA1, orders.sinRed)).toHaveCount(0);
    const back = Date.now();
    await barA1.context().setOffline(false);
    await expect(card(barA1, orders.sinRed)).toBeVisible({ timeout: 60_000 });
    time("reconexion_hasta_ver_el_pedido_ms", back);
    checks.push("sin red: la otra barra sigue; al volver la red aparece lo pendiente sin recargar");
  });

  /* ---------- Retiros ---------- */
  const codeOf = async (page: Page, key: string) => {
    const reply = await getJson(page, `/api/orders?order=${orders[key].id}`);
    const code = (reply.body as Order[])[0]?.pickup_code;
    expect(code, `código de retiro de ${key}`).toBeTruthy();
    return code!;
  };
  const resolve = (bar: Page, venueId: string, code: string) => command(bar, { action: "resolve", venueId, code });
  const finish = async (bar: Page, key: string, claim: string) => {
    const captured = await command(bar, { action: "capture", orderId: orders[key].id, claimId: claim });
    expect(captured.body.payment_state, `cobro ${key}: ${String(captured.body.error)}`).toBe("captured");
    const done = await command(bar, { action: "complete", orderId: orders[key].id, claimId: claim, physicalHandoff: true });
    expect(done.body.status, `entrega ${key}: ${String(done.body.error)}`).toBe("delivered");
  };

  await test.step("retiro por la interfaz y código reutilizado", async () => {
    const code = await codeOf(c1, "c1");
    await openPickup(barA1, code);
    await barA1.getByRole("button", { name: /Marcar como cobrado/ }).click();
    await barA1.getByRole("checkbox", { name: /Entregué/ }).check();
    await barA1.getByRole("button", { name: "Confirmar entrega" }).click();
    await expect(barA1.getByText(/Entregado #/)).toBeVisible({ timeout: 30_000 });
    await barA1.getByRole("button", { name: "Volver a la cola" }).click();
    await expect(c1.locator(".badge", { hasText: "Entregado" })).toBeVisible({ timeout: 45_000 });
    expect((await resolve(barA2, A.id, code)).body.error).toBe("ALREADY_DELIVERED");
    checks.push("QR/código usado: la segunda barra recibe ALREADY_DELIVERED");
  });

  await test.step("canje simultáneo y cobro rechazado", async () => {
    const code = await codeOf(c3, "c3");
    const replies = await Promise.all([resolve(barA1, A.id, code), resolve(barA2, A.id, code)]);
    const views = replies.map((r) => r.body as unknown as Order);
    expect(views.filter((v) => v.claim_id)).toHaveLength(1);
    expect(views.filter((v) => v.claimed_elsewhere)).toHaveLength(1);
    checks.push("dos barras validan el mismo código a la vez: solo una puede entregar");
    const winner = views[0].claim_id ? 0 : 1;
    const owner = winner === 0 ? barA1 : barA2;
    const other = winner === 0 ? barA2 : barA1;
    const claim = views[winner].claim_id!;
    expect((await command(other, { action: "capture", orderId: orders.c3.id, claimId: claim })).status).toBe(409);
    const declined = await command(owner, { action: "capture", orderId: orders.c3.id, claimId: claim, scenario: "declined" });
    expect(declined.body.capture_state).toBe("declined");
    const blocked = await command(owner, { action: "complete", orderId: orders.c3.id, claimId: claim, physicalHandoff: true });
    expect(blocked.ok && blocked.body.status === "delivered").toBe(false);
    const canceled = await command(
      adminA,
      transition("cancel", await fetchOrder(adminA, orders.c3.id), "Cobro rechazado en la simulación"),
    );
    expect(canceled.ok, String(canceled.body.error)).toBe(true);
    checks.push("cobro simulado rechazado: no se puede entregar; administración cancela");
  });

  await test.step("cobro sin respuesta: consultar, no volver a cobrar", async () => {
    const claim = String((await resolve(barA2, A.id, await codeOf(c4, "c4"))).body.claim_id);
    const unknown = await command(barA2, { action: "capture", orderId: orders.c4.id, claimId: claim, scenario: "timeout_after_success" });
    expect(unknown.body.payment_state).toBe("unknown");
    const checked = await command(barA2, { action: "reconcile", orderId: orders.c4.id, claimId: claim });
    expect(checked.body.payment_state).toBe("captured");
    const replays = await Promise.all(
      [0, 1].map(() => command(barA2, { action: "capture", orderId: orders.c4.id, claimId: claim })),
    );
    for (const r of replays) expect(r.body.payment_state).toBe("captured");
    for (let i = 0; i < 2; i++) {
      const done = await command(barA2, { action: "complete", orderId: orders.c4.id, claimId: claim, physicalHandoff: true });
      expect(done.body.status).toBe("delivered");
    }
    checks.push("cobro sin respuesta: se consulta y se registra una sola vez");
  });

  await test.step("devolución desde administración", async () => {
    await finish(barA1, "c2", String((await resolve(barA1, A.id, await codeOf(c2, "c2"))).body.claim_id));
    const refund = await command(adminA, { action: "refund", orderId: orders.c2.id, reason: "Devolución de la simulación" });
    expect(refund.ok, String(refund.body.error)).toBe(true);
    const twice = await command(adminA, { action: "refund", orderId: orders.c2.id, reason: "Devolución de la simulación" });
    expect(twice.ok).toBe(true);
    checks.push("devolución repetida: se registra una sola vez");
  });

  await test.step("segundo local", async () => {
    for (const key of ["c5", "reintento"]) await move(barB, key, "accept");
    for (const key of ["c5", "reintento"]) await move(barB, key, "ready");

    await finish(barB, "c5", String((await resolve(barB, B.id, await codeOf(c5, "c5"))).body.claim_id));
  });

  /* ---------- Aislamiento entre locales y entre clientes ---------- */
  await test.step("aislamiento", async () => {
    const foreignQueue = await getJson(barB, `/api/orders?venue=${A.id}`);
    expect(foreignQueue.status === 403 || (foreignQueue.body as unknown[]).length === 0).toBe(true);
    const foreignAccept = await command(barB, transition("accept", await fetchOrder(barA1, orders.sinRed.id)));
    expect(foreignAccept.ok).toBe(false);
    const readyCode = await codeOf(c5, "reintento");
    expect((await resolve(barA1, A.id, readyCode)).ok).toBe(false);
    expect((await resolve(barB, A.id, readyCode)).ok).toBe(false);
    const foreignStock = await command(barB, { action: "bar_availability", venueId: A.id, productId: A_("Mojito").id, available: false });
    expect(foreignStock.ok).toBe(false);
    for (const path of [
      `/api/summary?venue=${A.id}&from=${night}&to=${night}`,
      `/api/summary?venue=${A.id}&from=${night}&to=${night}&view=close`,
      `/api/export?venue=${A.id}&from=${night}&to=${night}`,
    ]) {
      expect((await getJson(adminB, path)).status, `admin B ${path}`).toBe(403);
      expect((await getJson(barA1, path)).status, `barra sin administración ${path}`).toBe(403);
      expect([401, 403]).toContain((await getJson(c4, path)).status);
    }
    const peek = await getJson(c4, `/api/orders?order=${orders.c2.id}`);
    expect(peek.status !== 200 || (peek.body as unknown[]).length === 0).toBe(true);
    const staffOrders = await command(barA1, createInput(A.id, [[A_("Cerveza"), 1]]));
    expect(staffOrders.body.error).toBe("STAFF_CANNOT_ORDER");
    checks.push("aislamiento: otra barra, otra administración, un cliente y la barra sin permiso quedan fuera");
  });

  /* ---------- Cambio de sesión en el mismo teléfono ---------- */
  await test.step("cambio de sesión", async () => {
    await addToCart(c1, A.slug, ["Mojito"]);
    await c1.goto("/cuenta");
    await c1.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await c1.waitForURL(/\/acceso/, { timeout: 45_000 });
    await addSession(c1Context, p6);
    await c1.goto("/cart");
    await c1.waitForLoadState("networkidle").catch(() => undefined);
    await expect(c1.getByText("Mojito")).toHaveCount(0);
    const mine = (await getJson(c1, "/api/orders")).body as Order[];
    expect(mine.some((o) => o.id === orders.c1.id)).toBe(false);
    expect(mine.some((o) => o.id === orders.sinRed.id)).toBe(true);
    const gone = await getJson(c1, `/api/orders?order=${orders.c1.id}`);
    expect(gone.status !== 200 || (gone.body as unknown[]).length === 0).toBe(true);
    checks.push("otra persona en el mismo teléfono no ve carrito ni pedidos anteriores");
  });

  /* ---------- Conciliación ---------- */
  const discrepancies: string[] = [];
  const same = (what: string, expected: number, actual: number) => {
    if (expected !== actual) discrepancies.push(`${what}: esperado ${expected}, mostrado ${actual}`);
  };
  const tally: Record<string, unknown> = {};
  const reconcile = async (label: string, admin: Page, venue: string, keys: string[], before: Awaited<ReturnType<typeof report>>) => {
    const view = await Promise.all(keys.map((key) => fetchOrder(admin, orders[key].id)));
    const sum = (list: Order[]) => list.reduce((total, o) => total + o.total_minor, 0);
    const captured = sum(view.filter((o) => ["captured", "refunded"].includes(o.payment_state)));
    const refunded = sum(view.filter((o) => o.payment_state === "refunded"));
    // El cierre no cuenta los intentos cuya autorización falló (041, `p.status<>'failed'`); el CSV sí los lista.
    const counted = view.filter((o) => o.payment_state !== "failed");
    const delivered = counted.filter((o) => o.status === "delivered").length;
    const closed = counted.filter((o) => ["canceled", "expired", "uncollected"].includes(o.status)).length;
    const after = await report(admin, venue);
    same(`${label} pedidos`, counted.length, after.close.orders - before.close.orders);
    same(`${label} entregados`, delivered, after.close.delivered_orders - before.close.delivered_orders);
    same(`${label} cerrados sin entrega`, closed, after.close.canceled_orders - before.close.canceled_orders);
    same(`${label} cobrado`, captured, after.close.captured_minor - before.close.captured_minor);
    same(`${label} devuelto`, refunded, after.close.refunded_minor - before.close.refunded_minor);
    same(`${label} neto`, captured - refunded, after.close.net_minor - before.close.net_minor);
    same(`${label} resumen: entregados`, delivered, after.range.delivered_orders - before.range.delivered_orders);
    same(`${label} resumen: cobrado`, captured, after.range.captured_minor - before.range.captured_minor);
    same(`${label} resumen: devuelto`, refunded, after.range.refunded_minor - before.range.refunded_minor);

    const csv = await admin.request.get(`${BASE}/api/export?venue=${venue}&from=${night}&to=${night}`);
    expect(csv.status()).toBe(200);
    const lines = (await csv.text()).split("\r\n");
    for (const order of view) {
      const line = lines.find((row) => row.split(",")[1]?.replaceAll('"', "") === order.public_code);
      if (!line) {
        discrepancies.push(`${label} CSV: falta #${order.public_code}`);
        continue;
      }
      const total = (order.total_minor / 100).toFixed(2);
      if (!line.includes(total)) discrepancies.push(`${label} CSV: #${order.public_code} sin el total ${total}`);
    }
    tally[label] = {
      pedidos: counted.length,
      autorizacion_fallida: view.length - counted.length,
      entregados: delivered,
      cerrados_sin_entrega: closed,
      abiertos: counted.length - delivered - closed,
      cobrado_crc: captured / 100,
      devuelto_crc: refunded / 100,
      neto_crc: (captured - refunded) / 100,
    };
    return after;
  };

  const keysA = ["c1", "c2", "c3", "c4", "cancelado", "sinStock", "precio", "sinRed"];
  const keysB = ["c5", "c6", "reintento", ...(orders.rechazado ? ["rechazado"] : [])];
  const finalA = await reconcile("local A", adminA, A.id, keysA, beforeA);
  await reconcile("local B", adminB, B.id, keysB, beforeB);

  await test.step("el cierre en pantalla muestra lo mismo que la base", async () => {
    await adminA.goto(`/admin/${A.id}?tab=resumen`);
    const figures = adminA.locator(".close-figures .total dd");
    await expect(figures).toBeVisible({ timeout: 45_000 });
    const shown = Number((await figures.innerText()).replace(/[^\d]/g, ""));
    same("pantalla: neto del cierre", finalA.close.net_minor / 100, shown);
    mkdirSync("test-results/evidence", { recursive: true });
    await adminA.addStyleTag({ content: "nextjs-portal{display:none}" });
    await adminA.screenshot({ path: "test-results/evidence/cierre-1440-dark.png", fullPage: true });
  });

  const summary = {
    noche_operativa: night,
    entorno: process.env.E2E_SHIM === "true" ? "simulador local (PGlite)" : "Supabase local",
    pagos: "simulados; ningún cobro real",
    comprobado: checks,
    conciliacion: tally,
    discrepancias: discrepancies,
    errores_de_pagina: pageErrors,
    tiempos_ms: Object.fromEntries(
      Object.entries(timings).map(([name, values]) => [name, { muestras: values.length, max: Math.max(...values), min: Math.min(...values) }]),
    ),

  };
  mkdirSync("test-results/evidence", { recursive: true });
  writeFileSync("test-results/evidence/busy-shift.json", `${JSON.stringify(summary, null, 2)}\n`);
  console.log(JSON.stringify(summary, null, 2));
  await test.info().attach("noche.json", { body: JSON.stringify(summary), contentType: "application/json" });

  await Promise.all(contexts.map((context) => context.close()));
  expect(discrepancies).toEqual([]);
  expect(pageErrors).toEqual([]);
});
