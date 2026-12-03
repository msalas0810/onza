/**
 * El mapa social contra una base desechable con las reglas reales (RLS y RPC): amistad, ubicación opcional y quién ve dónde estás.
 * En CI corre contra el Supabase local; en el simulador, `npm run demo:local -- --social` + `npm run test:social:local`.
 * Necesita ONZA_SOCIAL=true. No usa datos de nadie: crea tres cuentas nuevas en cada corrida.
 */
import { mkdirSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect as base, test, type Page } from "@playwright/test";
import { assertDisposable, createPerson, onboard, prepareDisposable, run, signedIn, type Person } from "./helpers/shift";

// En CI la app corre con el servidor de desarrollo, que compila cada pantalla al entrar.
const expect = base.configure({ timeout: 45_000 });
test.describe.configure({ timeout: 300_000 });

const venue = { id: "20000000-0000-4000-8000-000000000004", name: "Picnic" };
// Punto en Barrio Escalante, con cifras reconocibles para comprobar que no sale del teléfono.
const spot = { latitude: 9.934123, longitude: -84.063987, accuracy: 20 };
const sizes = { phone: { width: 390, height: 844 }, tablet: { width: 834, height: 1112 }, desktop: { width: 1440, height: 900 } };

const friendsHere = (page: Page) => page.getByRole("region", { name: "Tus amistades" });
const presence = (page: Page) => page.getByRole("region", { name: "¿Dónde estás?" });

/** Entra y espera a que la pantalla quede quieta: un toque antes de que React esté listo no hace nada. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState("networkidle").catch(() => undefined);
}

async function evidence(page: Page, name: string) {
  mkdirSync("test-results/evidence/social", { recursive: true });
  const original = page.viewportSize()!;
  for (const [size, viewport] of Object.entries(sizes)) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => scrollTo(0, 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} desborda en ${size}`).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/evidence/social/${name}-${size}.png`, fullPage: true });
  }
  await page.setViewportSize(original);
}

/** Lo que ve una amistad (o una persona extraña) al abrir el mapa: si aparece o no el local de la otra. */
async function seesFriendAt(page: Page, friend: Person, visible: boolean) {
  await open(page, "/actividad");
  const here = friendsHere(page);
  await expect(here).toBeVisible();
  if (visible) {
    await expect(here.getByText(`@${friend.name}`)).toBeVisible();
    await expect(here.getByRole("link", { name: new RegExp(venue.name) })).toBeVisible();
  } else {
    await expect(here.getByText(`@${friend.name}`)).toHaveCount(0);
    await expect(here.getByRole("link", { name: new RegExp(venue.name) })).toHaveCount(0);
  }
}

test("Mapa social: amistad, ubicación opcional y visibilidad que se puede apagar", async ({ browser }) => {
  assertDisposable();
  await prepareDisposable([venue.id]);

  // `name` guarda el usuario (@) que crea el alta: es lo que se muestra en las listas.
  const people: Person[] = [];
  for (const [index, tag] of ["comparte", "amistad", "extrana"].entries()) {
    const person = await createPerson(tag);
    await onboard(person, index);
    people.push({ ...person, name: `n${run}${index}` });
  }
  const [sharer, friend, stranger] = people as [Person, Person, Person];

  const a = await signedIn(browser, sharer);
  const b = await signedIn(browser, friend);
  const c = await signedIn(browser, stranger);

  // La ubicación del teléfono solo se pide al tocar el botón y no viaja en ninguna petición.
  await a.context.grantPermissions(["geolocation"]);
  await a.context.setGeolocation(spot);
  await a.context.addInitScript(() => {
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    const counter = window as unknown as { geoAsks: number };
    counter.geoAsks = 0;
    navigator.geolocation.getCurrentPosition = (ok, fail, options) => {
      counter.geoAsks++;
      real(ok, fail, options);
    };
  });
  const sent: string[] = [];
  a.page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));

  await open(a.page, "/amigos");
  await a.page.getByPlaceholder("@usuario").fill(friend.name);
  await a.page.getByRole("button", { name: "Enviar" }).click();
  await expect(a.page.getByText(`Solicitud enviada a @${friend.name}`)).toBeVisible();
  await open(b.page, "/amigos");
  await b.page.getByRole("button", { name: "Aceptar" }).first().click();
  await expect(b.page.getByText(`Ahora sos amistad de @${sharer.name}`)).toBeVisible();

  await open(a.page, "/actividad");
  await expect(a.page.getByRole("group", { name: "Mapa de Costa Rica" })).toBeVisible();
  const asks = () => a.page.evaluate(() => (window as unknown as { geoAsks: number }).geoAsks);
  expect(await asks(), "pidió la ubicación sin que nadie tocara nada").toBe(0);
  await a.page.getByRole("button", { name: "Ver dónde estoy" }).click();
  await expect(a.page.getByRole("img", { name: "Tu ubicación aproximada" })).toBeVisible();
  expect(await asks()).toBe(1);
  await evidence(a.page, "01-mapa-con-mi-punto");

  // Por defecto nadie ve el nombre; compartir con amistades es una elección explícita.
  await presence(a.page).getByRole("combobox").first().selectOption(venue.id);
  await expect(presence(a.page).getByRole("radio", { name: /^Nadie/ })).toBeChecked();
  await presence(a.page).getByRole("button", { name: "Estoy acá" }).click();
  await expect(presence(a.page).getByText("Nadie ve tu nombre")).toBeVisible();
  await seesFriendAt(b.page, sharer, false);

  await presence(a.page).getByRole("radio", { name: /^Mis amistades/ }).check();
  await expect(presence(a.page).getByText("Te ven tus amistades")).toBeVisible();
  await seesFriendAt(b.page, sharer, true);
  await seesFriendAt(c.page, sharer, false);
  await evidence(a.page, "02-comparto-con-amistades");
  await evidence(b.page, "03-amistad-me-ve");

  // Privacidad general en «Nadie»: oculta también ante amistades aunque el «Estoy acá» siga compartido (migración 058).
  const privacy = async (value: "friends" | "nobody") => {
    await open(a.page, "/avatar");
    const select = a.page.locator("select").filter({ has: a.page.locator('option[value="everyone"]') });
    await select.selectOption(value);
    await expect(a.page.getByText("Privacidad guardada.")).toBeVisible();
  };
  await privacy("nobody");
  await seesFriendAt(b.page, sharer, false);
  await privacy("friends");
  await seesFriendAt(b.page, sharer, true);

  await open(a.page, "/actividad");
  await presence(a.page).getByRole("radio", { name: /^Nadie/ }).check();
  await expect(presence(a.page).getByText("Nadie ve tu nombre")).toBeVisible();
  await seesFriendAt(b.page, sharer, false);
  await presence(a.page).getByRole("button", { name: "Ya me fui" }).click();
  await expect(presence(a.page).getByRole("button", { name: "Estoy acá" })).toBeVisible();

  // Con la sesión propia tampoco se lee la tabla directamente: ni una amistad ni una persona extraña.
  for (const person of [friend, stranger]) {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect((await db.auth.signInWithPassword({ email: person.email, password: person.password })).error).toBeNull();
    const rows = await db.from("venue_checkins").select("*");
    expect(rows.data ?? []).toHaveLength(0);
    if (process.env.E2E_SHIM !== "true") expect(rows.error?.code).toBe("42501");
  }

  const leaked = sent.filter((line) => line.includes(String(spot.latitude)) || line.includes(String(Math.abs(spot.longitude))));
  expect(leaked, "la ubicación salió del teléfono").toEqual([]);

  for (const { context } of [a, b, c]) await context.close();
});

test("Mapa social: sin permiso de ubicación el mapa y «Estoy acá» siguen funcionando", async ({ browser }) => {
  assertDisposable();
  const person = await createPerson("sinpermiso");
  await onboard(person, 3);
  const { context, page } = await signedIn(browser, person);
  await open(page, "/actividad");
  await page.getByRole("button", { name: "Ver dónde estoy" }).click();
  await expect(page.getByText("No diste permiso de ubicación. El mapa funciona igual: elegí el local.")).toBeVisible({ timeout: 20_000 });
  await presence(page).getByRole("combobox").first().selectOption(venue.id);
  await expect(presence(page).getByRole("button", { name: "Estoy acá" })).toBeEnabled();
  await context.close();
});
