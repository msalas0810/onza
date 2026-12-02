import { test, expect, type Page } from "@playwright/test";

// Maqueta ONZA Social (/preview/social): datos ficticios y estado local. No usa base, pagos ni sesión.
const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name });
async function open(page: Page, width = 390, height = 844) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/preview/social");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  // El indicador de desarrollo de Next se superpone a la barra inferior; en producción no existe.
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await expect(page.getByTestId("social-preview")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hola, Valeria" })).toBeVisible();
}
const strip = (page: Page) => page.locator(".sp-demo-strip");

test.describe("ONZA Social · navegación", () => {
  test("las cinco secciones funcionan y conservan su estado al cambiar de pestaña", async ({ page }) => {
    await open(page);
    for (const [tab, heading] of [["Explorar", "Explorar"], ["Bares", "Bares"], ["Rankings", "Rankings"], ["Perfil", "Valeria Mora"]] as const) {
      await nav(page, tab).click();
      await expect(page.getByRole("heading", { name: heading, level: 1 }).first()).toBeVisible();
    }
    // filtro del mapa + pantalla secundaria se recuerdan al volver
    await nav(page, "Explorar").click();
    await page.getByRole("tab", { name: "Visitados" }).click();
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await expect(page.getByRole("heading", { name: "Casa Selva", level: 1 })).toBeVisible();
    await nav(page, "Explorar").click();
    await expect(page.getByRole("tab", { name: "Visitados" })).toHaveAttribute("aria-selected", "true");
    await nav(page, "Bares").click();
    await expect(page.getByRole("heading", { name: "Casa Selva", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Volver" }).click();
    await expect(page.getByRole("heading", { name: "Bares", level: 1 })).toBeVisible();
  });

  test("el mapa muestra el progreso, filtra por categoría y abre el detalle de un bar", async ({ page }) => {
    await open(page);
    await nav(page, "Explorar").click();
    await expect(page.getByText("Guanacaste: 8 de 25 bares desbloqueados")).toBeVisible();
    await page.getByRole("button", { name: "Playa", exact: true }).click();
    await expect(page.getByText(/bares con estos filtros/)).toContainText("de 25");
    await page.getByRole("button", { name: "Playa", exact: true }).click();
    await page.getByRole("button", { name: /^Isla Perla, por descubrir/ }).click();
    await expect(page.getByRole("article", { name: "Detalle de Isla Perla" })).toBeVisible();
    await page.getByRole("button", { name: /Check-in y desbloquear/ }).first().click();
    await expect(page.getByRole("alertdialog")).toContainText("¡Bar desbloqueado!");
    await page.getByRole("button", { name: "Seguir" }).click();
    await expect(page.getByText("Guanacaste: 9 de 25 bares desbloqueados")).toBeVisible();
  });

  test("historias: abrir, reaccionar, ver el bar y ver en el menú", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /Historia de Carlos/ }).click();
    const viewer = page.getByRole("dialog", { name: /Historia de Carlos/ });
    await expect(viewer).toBeVisible();
    await viewer.getByRole("button", { name: "Fuego" }).click();
    await expect(viewer.getByRole("button", { name: "Fuego" })).toHaveAttribute("aria-pressed", "true");
    await viewer.getByRole("textbox").fill("¡Qué buena pinta!");
    await viewer.getByRole("button", { name: "Enviar mensaje" }).click();
    await expect(viewer.getByText("¡Qué buena pinta!")).toBeVisible();
    await viewer.getByRole("button", { name: "Ver en el menú" }).click();
    await expect(page.getByRole("heading", { name: "Salitre Taproom", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Menú" })).toBeVisible();
  });

  test("notificaciones: cada una abre su pantalla", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /Notificaciones/ }).click();
    await page.getByRole("button", { name: /Te invitaron a salir/ }).click();
    await expect(page.getByRole("heading", { name: "Viernes en Tamarindo", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Volver" }).click();
    await expect(page.getByRole("heading", { name: "Notificaciones", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: /Sofía llegó a un bar/ }).click();
    await expect(page.getByRole("heading", { name: "Tintero Rooftop", level: 1 })).toBeVisible();
  });
});

test.describe("ONZA Social · enviar un trago", () => {
  test("flujo completo: verificar, pagar (simulado), aceptar como destinatario y recibir el código", async ({ page }) => {
    await open(page);
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await page.locator(".sp-face", { hasText: "Andrés" }).first().click();
    await page.getByRole("button", { name: "Enviar un trago" }).click();
    const gift = page.getByRole("dialog", { name: /Enviar un trago a Andrés/ });
    await gift.getByRole("button", { name: /Spritz de guayaba/ }).click();
    await gift.getByRole("button", { name: "Continuar" }).click();
    await gift.getByLabel("Dedicatoria (opcional)").fill("¡Por el viernes!");
    await expect(gift.getByRole("button", { name: "Ir a pagar" })).toBeEnabled({ timeout: 6000 });
    await gift.getByRole("button", { name: "Ir a pagar" }).click();
    await expect(gift.getByText(/Pago simulado/).first()).toBeVisible();
    await gift.getByRole("button", { name: /Pagar ₡4\.200 \(simulado\)/ }).click();
    await expect(gift.getByRole("heading", { name: "¡Trago enviado!" })).toBeVisible({ timeout: 6000 });
    await gift.getByRole("button", { name: /Ver como Andrés/ }).click();
    await expect(strip(page)).toContainText("Como Andrés");
    const view = page.getByRole("dialog", { name: /Un trago de Valeria/ });
    await expect(view).toContainText("Pendiente de respuesta");
    await view.getByRole("button", { name: "Aceptar" }).click();
    await expect(view.getByText("Código de entrega")).toBeVisible();
    await expect(view.getByText(/^ONZ-[A-Z0-9]{4}$/)).toBeVisible();
    await view.getByRole("button", { name: "Simular escaneo en barra" }).click();
    await expect(view).toContainText("Entregado", { timeout: 5000 });
    // la remitente ve el resultado
    await page.keyboard.press("Escape");
    await strip(page).getByRole("button").click();
    await page.getByRole("button", { name: /Valeria Mora/ }).click();
    await page.getByRole("button", { name: /Notificaciones/ }).click();
    await expect(page.getByText("Tu trago fue entregado")).toBeVisible();
  });

  test("una persona sin edad verificada no puede recibir alcohol, solo bebidas sin alcohol", async ({ page }) => {
    await open(page);
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await page.locator(".sp-face", { hasText: "Tomás" }).first().click();
    await page.getByRole("button", { name: "Enviar un trago" }).click();
    const gift = page.getByRole("dialog", { name: /Enviar un trago a Tomás/ });
    await expect(gift.getByRole("button", { name: /Spritz de guayaba/ })).toBeDisabled();
    await expect(gift.getByText(/no tiene la edad verificada/)).toBeVisible();
    await expect(gift.getByRole("button", { name: /Virgin colada/ })).toBeEnabled();
  });

  test("rechazar un regalo avisa a quien lo envió", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /Andrés te envió un trago/ }).click();
    const view = page.getByRole("dialog", { name: /Un trago de Andrés/ });
    await view.getByRole("button", { name: "Rechazar" }).click();
    await expect(view).toContainText("Rechazado");
  });
});

test.describe("ONZA Social · avatar, tienda y monedas", () => {
  test("el editor ofrece 10+ opciones y cada elección se refleja en el avatar", async ({ page }) => {
    await open(page);
    await nav(page, "Perfil").click();
    await page.getByRole("button", { name: "Editar avatar" }).click();
    const stage = page.locator(".sp-editor-stage svg");
    const before = await stage.innerHTML();
    await page.getByRole("tab", { name: "Cabello" }).click();
    expect(await page.getByRole("region", { name: "Peinado" }).getByRole("button").count()).toBeGreaterThanOrEqual(10);
    expect(await page.getByRole("region", { name: "Color de cabello" }).getByRole("button").count()).toBeGreaterThanOrEqual(10);
    await page.getByRole("region", { name: "Color de cabello" }).getByRole("button", { name: "Azul" }).click();
    await page.getByRole("region", { name: "Peinado" }).getByRole("button", { name: /Afro/ }).click();
    expect(await stage.innerHTML()).not.toBe(before);
    await page.getByRole("tab", { name: "Masculino" }).click();
    await expect(page.getByRole("tab", { name: "Masculino" })).toHaveAttribute("aria-selected", "true");
    // una pieza premium bloqueada explica cómo conseguirla
    await page.getByRole("region", { name: "Sombrero" }).getByRole("button", { name: /Chistera/ }).click();
    await expect(page.getByRole("status").filter({ hasText: /nivel 6|tienda/i }).first()).toBeVisible();
  });

  test("comprar reduce el saldo, agrega al inventario y permite equipar", async ({ page }) => {
    await open(page);
    await nav(page, "Perfil").click();
    await page.getByRole("button", { name: "Tienda" }).click();
    await expect(page.getByRole("button", { name: /Tenés 420 Avatar Coins/ })).toBeVisible();
    const fedora = page.locator("li", { hasText: "Fedora" });
    await fedora.getByRole("button", { name: "Probar" }).click();
    await fedora.getByRole("button", { name: "Comprar" }).click();
    await expect(page.getByRole("button", { name: /Tenés 200 Avatar Coins/ })).toBeVisible();
    await expect(fedora.getByText("En tu inventario")).toBeVisible();
    await fedora.getByRole("button", { name: "Equipar" }).click();
    await expect(fedora.getByRole("button", { name: "Equipado" })).toBeDisabled();
    // sin saldo suficiente no se puede comprar
    await page.getByRole("tab", { name: "Especiales" }).click();
    await expect(page.locator("li", { hasText: "Marco dorado" }).getByRole("button", { name: "Comprar" })).toBeDisabled();
    // persistencia local
    await page.reload();
    await nav(page, "Perfil").click();
    await page.getByRole("button", { name: "Tienda" }).click();
    await expect(page.getByRole("button", { name: /Tenés 200 Avatar Coins/ })).toBeVisible();
  });

  test("paquetes de monedas ficticios: seleccionar, pagar (simulado) y acreditar", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /Avatar Coins: 420/ }).click();
    await page.getByRole("button", { name: /500/ }).first().click();
    await page.getByRole("button", { name: /Pagar ₡4\.500 \(simulado\)/ }).click();
    await expect(page.getByText("¡Monedas acreditadas!")).toBeVisible({ timeout: 6000 });
    await expect(page.getByText("Sumaste 525 Avatar Coins (simulado).")).toBeVisible();
  });

  test("evolución: reproduce las cinco etapas y permite comparar", async ({ page }) => {
    await open(page);
    await nav(page, "Perfil").click();
    await page.getByRole("button", { name: "Evolución" }).click();
    await expect(page.getByRole("heading", { name: "Social activo" }).first()).toBeVisible();
    await page.getByLabel("Vista previa por nivel").fill("15");
    await expect(page.getByRole("heading", { name: "Legendario" }).first()).toBeVisible();
    await page.getByLabel("Antes").selectOption("0");
    await page.getByLabel("Después").selectOption("4");
    await expect(page.getByRole("figure")).toHaveCount(2);
  });
});

test.describe("ONZA Social · rankings, saldos y salidas", () => {
  test("el ranking sube de posición al ganar XP y no clasifica por alcohol", async ({ page }) => {
    await open(page);
    await nav(page, "Rankings").click();
    await expect(page.getByText("Vas #5 entre tus amigos")).toBeVisible();
    await expect(page.getByText(/no se premia beber más/)).toBeVisible();
    await nav(page, "Explorar").click();
    for (const bar of ["Isla Perla", "Brisa Roja", "Bahía Club"]) {
      await page.getByRole("button", { name: new RegExp(`^${bar}, por descubrir`) }).click();
      await page.getByRole("button", { name: /Check-in y desbloquear/ }).first().click();
      await page.getByRole("button", { name: "Seguir" }).click();
    }
    await nav(page, "Rankings").click();
    await expect(page.getByText(/Vas #[1-4] entre tus amigos/)).toBeVisible();
    await page.getByRole("tab", { name: "Por bar" }).click();
    await page.getByRole("tab", { name: "Exploración" }).click();
    await expect(page.getByText("Tu exploración")).toBeVisible();
  });

  test("tres saldos independientes con movimientos", async ({ page }) => {
    await open(page);
    await nav(page, "Perfil").click();
    await page.getByRole("button", { name: "Ver saldos" }).click();
    await expect(page.getByRole("region", { name: "Cashback" })).toContainText("1 punto = ₡1");
    await expect(page.getByRole("region", { name: "Avatar Coins" })).toContainText("420");
    await expect(page.getByRole("region", { name: "XP" })).toContainText("Sin valor monetario");
    await page.getByRole("tab", { name: "Cashback" }).click();
    await expect(page.getByText("Canje en Tintero Rooftop")).toBeVisible();
  });

  test("pedido simulado desde el menú acredita cashback, monedas y XP", async ({ page }) => {
    await open(page);
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await page.getByRole("tab", { name: "Menú" }).click();
    await page.getByRole("button", { name: "Agregar Spritz de guayaba al pedido" }).click();
    await page.getByRole("button", { name: /Ver pedido/ }).click();
    await page.getByLabel(/Usar cashback de Casa Selva/).check();
    await page.getByRole("button", { name: "Confirmar pedido (simulado)" }).click();
    await expect(page.getByText("Pedido simulado confirmado")).toBeVisible();
    await expect(page.getByText(/No se envió a ningún local ni se cobró/)).toBeVisible();
  });

  test("crear una salida, invitar amigos y votar entre bares", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: /Salidas con amigos/ }).click();
    await page.getByRole("button", { name: "Nueva" }).click();
    await page.getByRole("button", { name: "Crear y enviar invitaciones" }).click();
    await expect(page.locator(".sp-err")).toContainText("nombre");
    await page.getByLabel("Nombre").fill("Sábado de música");
    await page.getByRole("button", { name: "Casa Selva", exact: true }).click();
    await page.getByRole("button", { name: "Tintero Rooftop", exact: true }).click();
    await page.getByRole("checkbox", { name: /Sofía Rojas/ }).check();
    await page.getByRole("checkbox", { name: /Carlos Jiménez/ }).check();
    await page.getByRole("button", { name: "Crear y enviar invitaciones" }).click();
    await expect(page.getByRole("button", { name: /Sábado de música/ })).toBeVisible();
    await page.getByRole("button", { name: /Viernes en Tamarindo/ }).click();
    await expect(page.locator(".sp-pane[data-active=true] .sp-view[data-top=true]").getByText("6 invitados, 4 confirmados")).toBeVisible();
    await page.getByRole("button", { name: "Voy", exact: true }).click();
    await expect(page.locator(".sp-pane[data-active=true] .sp-view[data-top=true]").getByText("6 invitados, 5 confirmados")).toBeVisible();
    await page.getByRole("button", { name: /Marea Alta/ }).first().click();
    await expect(page.getByText("Tu voto")).toBeVisible();
  });
});

test.describe("ONZA Social · presencia y privacidad", () => {
  test("controles de visibilidad, bloqueo y fin de presencia", async ({ page }) => {
    await open(page);
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await page.getByRole("button", { name: /personas presentes/ }).click();
    await expect(page.getByText("Hacé check-in para ver a las demás personas")).toBeVisible();
    await page.getByRole("button", { name: "Check-in", exact: true }).click();
    await expect(page.getByRole("button", { name: /Andrés Brenes/ })).toBeVisible();
    await page.getByLabel(/Mostrar mi presencia/).uncheck();
    await expect(page.getByText("Tu presencia está oculta")).toBeVisible();
    await page.getByLabel(/Mostrar mi presencia/).check();
    await page.getByRole("button", { name: /Andrés Brenes/ }).click();
    await page.getByRole("button", { name: "Bloquear" }).click();
    await expect(page.getByRole("button", { name: /Andrés Brenes/ })).toHaveCount(0);
    await page.getByRole("button", { name: /Usuarios bloqueados \(1\)/ }).click();
    await page.getByRole("button", { name: "Desbloquear" }).click();
    await page.getByRole("button", { name: "Finalizar mi presencia ahora" }).click();
    await expect(page.getByText("No estás en este bar")).toBeVisible();
  });
});

test.describe("ONZA Social · responsive", () => {
  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [1280, 900]] as const)
    test(`sin desbordes horizontales a ${w}px y controles táctiles de 44px`, async ({ page }) => {
      await open(page, w, h);
      for (const tab of ["Inicio", "Explorar", "Bares", "Rankings", "Perfil"]) {
        await nav(page, tab).click();
        const over = await page.evaluate(() => {
          const root = document.querySelector(".sp-phone")!.getBoundingClientRect();
          return document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll(".sp-pane[data-active=true] .sp-view[data-top=true] *")].some((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > root.right + 1 && !el.closest(".sp-scroll-x, .sp-stories, .sp-map, .sp-tabs, .sp-story-row"); });
        });
        expect(over, `${tab} @${w}`).toBe(false);
      }
      await nav(page, "Inicio").click();
      for (const b of await page.locator(".sp-nav button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      if (w >= 960) {
        await expect(page.getByRole("complementary", { name: "Acerca de la maqueta" })).toBeVisible();
        expect((await page.locator(".sp-phone").boundingBox())!.width).toBeLessThanOrEqual(412);
      }
    });
  test("no modifica el producto: el encabezado y la navegación reales quedan ocultos", async ({ page }) => {
    await open(page);
    await expect(page.locator("body > .hdr")).toBeHidden();
    await expect(page.locator("body > .bnav")).toBeHidden();
  });
});

test.describe("ONZA Social · Mis drinks", () => {
  const view = (page: Page) => page.locator(".sp-pane[data-active=true] .sp-view[data-top=true]");
  async function openDrinks(page: Page) {
    await open(page);
    await page.getByRole("button", { name: /Mis drinks: 5 registrados hoy/ }).click();
    await expect(page.getByRole("heading", { name: "Mis drinks", level: 1 })).toBeVisible();
  }

  test("Mi noche muestra 5 drinks: 3 por pedido ONZA y 2 agregados manualmente", async ({ page }) => {
    await openDrinks(page);
    const night = view(page).getByRole("region", { name: "Mi noche" });
    await expect(night).toContainText("5");
    await expect(night).toContainText("3 pedidos mediante ONZA");
    await expect(night).toContainText("2 agregados manualmente");
    await expect(view(page).getByText(/no es una medición verificada/i)).toBeVisible();
    await expect(view(page).getByText("Pedido ONZA").first()).toBeVisible();
    await expect(view(page).getByText("Agregado por mí").first()).toBeVisible();
  });

  test("agregar un drink manual actualiza el total al instante y no genera monedas ni cashback", async ({ page }) => {
    await openDrinks(page);
    await view(page).getByRole("button", { name: "Agregar drink" }).last().click();
    const sheet = page.getByRole("dialog", { name: "Agregar drink" });
    await sheet.getByRole("button", { name: "Vino" }).click();
    await sheet.getByLabel("Cantidad").fill("3");
    await sheet.getByRole("button", { name: "Ayer" }).click();
    await sheet.getByRole("button", { name: "Hoy" }).click();
    await sheet.getByRole("button", { name: "Guardar registro" }).click();
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("8");
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("5 agregados manualmente");
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Inicio" }).click();
    await expect(page.getByRole("button", { name: /Avatar Coins: 420/ })).toBeVisible();
  });

  test("valida cantidad y fecha futura, permite fechas pasadas y una cantidad grande", async ({ page }) => {
    await openDrinks(page);
    await view(page).getByRole("button", { name: "Agregar drink" }).last().click();
    const sheet = page.getByRole("dialog", { name: "Agregar drink" });
    await sheet.getByLabel("Cantidad").fill("");
    await sheet.getByRole("button", { name: "Guardar registro" }).click();
    await expect(sheet.locator(".sp-err")).toContainText("cantidad entera");
    await sheet.getByLabel("Cantidad").fill("120");
    await sheet.getByLabel("Fecha").fill("2999-01-01");
    await sheet.getByRole("button", { name: "Guardar registro" }).click();
    await expect(sheet.locator(".sp-err")).toContainText("futura");
    await sheet.getByLabel("Fecha").fill("2020-05-10");
    await sheet.getByRole("button", { name: "Guardar registro" }).click();
    await view(page).getByRole("tab", { name: "Mi historial" }).click();
    await expect(view(page).getByRole("region", { name: /10 may|domingo 10 may|sábado 10 may|lunes 10 may|martes 10 may|miércoles 10 may|jueves 10 may|viernes 10 may/ })).toContainText("120 drinks registrados");
  });

  test("editar y eliminar un registro manual; los de pedido no se editan", async ({ page }) => {
    await openDrinks(page);
    const row = view(page).locator("li.sp-log", { hasText: "Shot de tequila" });
    await row.getByRole("button", { name: "Editar" }).click();
    const sheet = page.getByRole("dialog", { name: "Editar drink" });
    await sheet.getByLabel("Cantidad").fill("4");
    await sheet.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("8");
    await view(page).locator("li.sp-log", { hasText: "Shot de tequila" }).getByRole("button", { name: "Eliminar" }).click();
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("4");
    await expect(view(page).locator("li.sp-log", { hasText: "Lager" }).getByRole("button", { name: "Editar" })).toHaveCount(0);
  });

  test("evita duplicados: «Sí, ya está contado» no suma otra vez", async ({ page }) => {
    await openDrinks(page);
    await view(page).getByRole("button", { name: "Agregar drink" }).last().click();
    const sheet = page.getByRole("dialog", { name: "Agregar drink" });
    await sheet.getByRole("button", { name: "Cerveza" }).click();
    await sheet.getByLabel("Establecimiento (opcional)").selectOption({ label: "Casa Selva · Tamarindo" });
    await sheet.getByRole("button", { name: "Guardar registro" }).click();
    await expect(sheet.getByText("¿Es el mismo pedido?")).toBeVisible();
    await sheet.getByRole("button", { name: "Sí, ya está contado" }).click();
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("5");
  });

  test("un pedido ONZA suma solo bebidas; fallo y devolución no duplican", async ({ page }) => {
    await open(page);
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await page.getByRole("tab", { name: "Menú" }).click();
    await page.getByRole("button", { name: "Agregar Lager artesanal al pedido" }).click();
    await page.getByRole("button", { name: "Agregar Lager artesanal al pedido" }).click();
    await page.getByRole("button", { name: /Ver pedido/ }).click();
    const sheet = page.getByRole("dialog", { name: "Tu pedido" });
    await sheet.getByRole("button", { name: "Simular pago fallido" }).click();
    await expect(sheet.getByRole("alert")).toContainText("no se registró ningún drink");
    await sheet.getByRole("button", { name: "Confirmar pedido (simulado)" }).click();
    await expect(sheet.getByText("+2 drinks registrados · Pedido ONZA")).toBeVisible();
    await sheet.getByRole("button", { name: "Listo" }).click();
    await nav(page, "Perfil").click();
    await page.getByRole("button", { name: /Mis drinks/ }).click();
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("7");
    await view(page).locator("li.sp-log", { hasText: "Lager artesanal" }).first().getByRole("button", { name: "Simular devolución" }).click();
    await expect(view(page).getByRole("region", { name: "Mi noche" })).toContainText("5");
  });

  test("compartir mi noche en el feed y verlo actualizado con nuevos registros", async ({ page }) => {
    await openDrinks(page);
    await view(page).getByRole("button", { name: "Compartir mi noche" }).click();
    const sheet = page.getByRole("dialog", { name: "Compartir mi noche" });
    await sheet.getByLabel("Una fotografía").uncheck();
    await expect(sheet.getByText("Hoy lleva 5 drinks registrados").first()).toBeVisible();
    await sheet.getByRole("tab", { name: "Tarjeta" }).click();
    await expect(sheet.getByRole("button", { name: "Compartir tarjeta" })).toBeVisible();
    await sheet.getByRole("tab", { name: "Feed" }).click();
    await sheet.getByRole("button", { name: "Publicar en el feed" }).click();
    await nav(page, "Inicio").click();
    await expect(view(page).locator("article[data-kind=drinks]").first()).toContainText("Hoy lleva 5 drinks registrados");
  });

  test("la publicación de Carlos muestra drinks, bebida y bar, con las acciones pedidas", async ({ page }) => {
    await open(page);
    const post = page.locator("article[data-kind=drinks]").first();
    await expect(post).toContainText("Carlos");
    await expect(post).toContainText("Hoy lleva 3 drinks registrados");
    await expect(post).toContainText("Está tomando gin tonic");
    for (const name of ["Reaccionar", "Comentar", "Ver perfil", "Ver bar", "Enviar un trago"]) await expect(post.getByRole("button", { name })).toBeVisible();
    await post.getByRole("button", { name: "Ver bar" }).click();
    await expect(page.getByRole("heading", { name: "Salitre Taproom", level: 1 })).toBeVisible();
  });

  test("Drink Story con el contador del día", async ({ page }) => {
    await openDrinks(page);
    await view(page).getByRole("button", { name: "Compartir mi noche" }).click();
    const sheet = page.getByRole("dialog", { name: "Compartir mi noche" });
    await sheet.getByRole("tab", { name: "Drink Story" }).click();
    await sheet.getByRole("button", { name: "Publicar Drink Story" }).click();
    await nav(page, "Inicio").click();
    await page.getByRole("button", { name: /Historia de Valeria|Tu historia/ }).first().click();
    await expect(page.getByRole("dialog", { name: /Historia de Valeria/ })).toContainText("Hoy lleva 5 drinks registrados");
  });
});

test.describe("ONZA Social · integración con la app de pedidos", () => {
  test("se entra desde Amigos, Juego y Cuenta, y la salida vuelve a Amigos", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const from of ["/amigos", "/juego"]) {
      await page.goto(from);
      await page.getByRole("link", { name: "ONZA Social" }).click();
      await expect(page).toHaveURL(/\/preview\/social$/);
      await expect(page.getByTestId("social-preview")).toBeVisible();
    }
    await page.goto("/cuenta");
    await page.getByRole("link", { name: "Abrir ONZA Social" }).click();
    await expect(page.getByTestId("social-preview")).toBeVisible();
    await page.getByRole("link", { name: "Volver a ONZA, a Amigos" }).click();
    await expect(page).toHaveURL(/\/amigos$/);
    await expect(page.locator("body > .hdr")).toBeVisible();
  });
  test("Explorar no cambia: no tiene acceso a ONZA Social", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /ONZA Social|^Social$/ })).toHaveCount(0);
  });
  test("los locales que existen en el catálogo real enlazan a su pantalla de pedido", async ({ page }) => {
    await open(page);
    await nav(page, "Bares").click();
    await page.getByRole("button", { name: /Patio Central/ }).first().click();
    await expect(page.getByRole("link", { name: "Pedir en ONZA" })).toHaveAttribute("href", "/v/patio-central");
    await page.getByRole("button", { name: "Volver" }).click();
    await page.getByRole("button", { name: /Casa Selva/ }).first().click();
    await expect(page.getByRole("link", { name: "Pedir en ONZA" })).toHaveCount(0);
  });
});
