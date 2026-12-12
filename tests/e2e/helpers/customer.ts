import type { Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { PRIVACY_VERSION, TERMS_VERSION } from "../../../src/lib/legal";

/**
 * Inicia sesión como cliente en el simulador local (login obligatorio para clientes: ya no hay sesión de invitado en el recorrido).
 * Crea la cuenta ficticia en el shim y deja las cookies de Supabase en el contexto de la página.
 */
const SHIM = process.env.E2E_SHIM_URL ?? "http://127.0.0.1:54321";
export async function loginCustomer(page: Page, email = `cliente-e2e-${Date.now().toString(36)}@correo.test`) {
  await fetch(`${SHIM}/auth/v1/admin/users`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer local-shim-service-role", apikey: "local-shim-service-role" },
    body: JSON.stringify({ email, password: "clave-larga-de-prueba-1", email_confirm: true }),
  });
  const cookies: { name: string; value: string }[] = [];
  const auth = createServerClient(SHIM, "local-shim-publishable", { cookies: { getAll: () => [], setAll: (v) => { cookies.push(...v); } } });
  const { data, error } = await auth.auth.signInWithPassword({ email, password: "cualquiera-largo-1" });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  const done = await auth.rpc("complete_onboarding", {
    input: {
      fullName: "Cliente de prueba", username: `c${Math.random().toString(36).slice(2, 9)}`, phoneCountry: "+506", phone: `8${String(Date.now()).slice(-7)}`,
      birthDate: "1995-05-05", termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION, accepted: "true", news: "false", offers: "false",
    },
  });
  if (done.error) throw new Error(`alta ${email}: ${done.error.message}`);
  const base = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";
  await page.context().addCookies(cookies.map(({ name, value }) => ({ name, value, url: base })));
  return { email, userId: data.user?.id ?? null };
}
