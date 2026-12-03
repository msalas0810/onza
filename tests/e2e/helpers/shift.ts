/**
 * Cuentas y comandos para la simulación de una noche (busy-shift.spec.ts). Solo contra bases desechables: el Supabase local de
 * CI o el simulador (`E2E_SHIM=true`). Crea personas nuevas en cada corrida y nunca toca las que ya existen.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { PRIVACY_VERSION, TERMS_VERSION } from "../../../src/lib/legal";

export const BASE = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
const SHIM = process.env.E2E_SHIM === "true";
const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY!;
const noPersist = { auth: { persistSession: false, autoRefreshToken: false } };

export function assertDisposable() {
  const host = new URL(url()).hostname;
  if (host !== "127.0.0.1" && host !== "localhost")
    throw new Error("La simulación de la noche solo corre contra una base local desechable.");
}

export type Person = { id: string; email: string; password: string; name: string };
export const run = randomBytes(3).toString("hex");

export function newCredentials(tag: string): Omit<Person, "id"> {
  return {
    email: `${tag}.${run}@noche.test`,
    password: randomBytes(18).toString("base64url"),
    name: `Prueba ${tag} ${run}`,
  };
}

export async function createPerson(tag: string): Promise<Person> {
  const credentials = newCredentials(tag);
  const admin = createClient(url(), serviceKey(), noPersist);
  const { data, error } = await admin.auth.admin.createUser({
    email: credentials.email,
    password: credentials.password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`No se pudo crear la cuenta de prueba ${tag}: ${error?.message}`);
  return { ...credentials, id: data.user.id };
}

async function fixtureSql(sql: string) {
  const response = await fetch(`${url()}/__fixture/sql`, {
    method: "POST",
    headers: { Authorization: `Bearer ${serviceKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql }),
  });
  if (!response.ok) throw new Error(`fixture ${response.status}`);
}

/**
 * El simulador arranca sin resultados de pago simulados y con los locales de ejemplo del seed ocultos; la simulación necesita
 * ambas cosas. En CI el flujo enciende los resultados antes de las pruebas y el seed ya muestra los locales.
 */
export async function prepareDisposable(venueIds: string[]) {
  if (!SHIM) return;
  await fixtureSql("update private.configuration set allow_scenarios=true where id");
  for (const id of venueIds) await fixtureSql(`update public.venues set demo_listed=true where id='${id}'`);
}

export async function grant(person: Person, venueId: string, role: "admin" | "bartender") {
  if (SHIM)
    return fixtureSql(
      `insert into public.staff_accounts(user_id,display_name,must_change_password) values('${person.id}','${person.name}',false) on conflict do nothing;
       insert into public.memberships(user_id,venue_id,role) values('${person.id}','${venueId}','${role}')`,
    );
  const admin = createClient(url(), serviceKey(), noPersist);
  const { error } = await admin.from("memberships").insert({ user_id: person.id, venue_id: venueId, role });
  if (error) throw new Error(`No se pudo asignar el permiso: ${error.message}`);
}

/** Perfil de consumidor completo, con el mismo comando que usa el formulario de alta. */
export async function onboard(person: Person, index: number) {
  const db = createClient(url(), publishable(), noPersist);
  const signIn = await db.auth.signInWithPassword({ email: person.email, password: person.password });
  if (signIn.error) throw new Error(`Ingreso de ${person.email}: ${signIn.error.message}`);
  const { error } = await db.rpc("complete_onboarding", {
    input: {
      fullName: person.name,
      username: `n${run}${index}`,
      phoneCountry: "+506",
      phone: `8${String(Date.now()).slice(-6)}${index}`,
      birthDate: "1995-05-05",
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      accepted: "true",
      news: "false",
      offers: "false",
    },
  });
  if (error) throw new Error(`Alta de ${person.email}: ${error.message}`);
}

/** Contexto de navegador con la sesión de una persona, como la deja el ingreso real (cookies de @supabase/ssr). */
export async function signedIn(
  browser: Browser,
  person: Person,
  viewport = { width: 390, height: 844 },
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ viewport, colorScheme: "dark", baseURL: BASE });
  await addSession(context, person);
  return { context, page: await context.newPage() };
}

export async function addSession(context: BrowserContext, person: Person) {
  const cookies: { name: string; value: string }[] = [];
  const auth = createServerClient(url(), publishable(), {
    cookies: { getAll: () => [], setAll: (values) => void cookies.push(...values) },
  });
  const { error } = await auth.auth.signInWithPassword({ email: person.email, password: person.password });
  if (error) throw new Error(`Ingreso de ${person.email}: ${error.message}`);
  const { hostname } = new URL(BASE);
  await context.addCookies(
    cookies.map(({ name, value }) => ({ name, value, domain: hostname, path: "/", sameSite: "Lax" as const })),
  );
}

export type Reply = { status: number; ok: boolean; body: Record<string, unknown> };

/** El mismo endpoint que usan los botones de la app, con la sesión de esa página. */
export async function command(page: Page, data: Record<string, unknown>): Promise<Reply> {
  const response = await page.request.post(`${BASE}/api/commands`, { headers: { origin: BASE }, data });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status(), ok: response.ok(), body };
}

export async function getJson(page: Page, path: string): Promise<{ status: number; body: unknown }> {
  const response = await page.request.get(`${BASE}${path}`);
  return { status: response.status(), body: await response.json().catch(() => null) };
}

export type Product = { id: string; name: string; price_minor: number; version: number; available: boolean };

export async function menu(venueId: string): Promise<Map<string, Product>> {
  const db = createClient(url(), serviceKey(), noPersist);
  const { data, error } = await db.from("products").select("id,name,price_minor,version,available").eq("venue_id", venueId);
  if (error) throw new Error(error.message);
  return new Map((data as Product[]).map((p) => [p.name, p]));
}

export function createInput(venueId: string, lines: [Product, number][], extra: Record<string, unknown> = {}) {
  return {
    action: "create",
    venueId,
    items: lines.map(([p, quantity]) => ({
      productId: p.id,
      quantity,
      expectedProductVersion: p.version,
      expectedPriceMinor: p.price_minor,
    })),
    idempotencyKey: randomUUID(),
    termsVersion: "demo-v1",
    privacyVersion: "demo-v1",
    adult: true,
    scenario: "approved",
    ...extra,
  };
}

export const transition = (action: "accept" | "ready" | "cancel", order: { id: string; version: number }, reason?: string) => ({
  action,
  orderId: order.id,
  expectedVersion: order.version,
  idempotencyKey: randomUUID(),
  ...(reason ? { reason } : {}),
});

/** Fecha de la noche operativa en Costa Rica (corta a las 06:00 = 12:00 UTC). */
export const businessNight = () => new Date(Date.now() - 12 * 3_600_000).toISOString().slice(0, 10);
