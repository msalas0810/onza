// Sesiones REALES de Supabase para verificar los portales sin la ventana de Google.
// Emite la sesión igual que /api/auth/google (generateLink + verifyOtp) y, si `register`, la registra como sesión de Google
// (public.register_google_session). Devuelve las cookies tal como las escribe @supabase/ssr, listas para Playwright.
// Solo para pruebas contra onza-dev: nunca imprime tokens ni claves.
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const sessionIdOf = (token) => JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).session_id;

export function makeEnv(env = process.env) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL, pub = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, sr = env.SUPABASE_SERVICE_ROLE_KEY, ref = env.PROJECT_REF;
  if (!url || !pub || !sr || !ref) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY o PROJECT_REF");
  if (ref !== "ukdjuubekpanizcmppod" || !url.includes(ref)) throw new Error("Solo corre contra onza-dev");
  const admin = createClient(url, sr, opts);
  return { url, pub, ref, admin };
}

async function cookiesFor(env, session) {
  let captured = [];
  const ssr = createServerClient(env.url, env.pub, { cookies: { getAll: () => [], setAll: (list) => { captured = list; } } });
  const { error } = await ssr.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  if (error) throw new Error(`setSession: ${error.message}`);
  return captured.map(({ name, value }) => ({ name, value }));
}

/** Sesión por enlace por correo (no es de Google); registrada solo si `register`. */
export async function mintSession(env, userId, email, { register }) {
  const link = await env.admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw new Error(`generateLink: ${link.error.message}`);
  const anon = createClient(env.url, env.pub, opts);
  const v = await anon.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (v.error) throw new Error(`verifyOtp: ${v.error.message}`);
  if (register) {
    const r = await env.admin.rpc("register_google_session", { p_session: sessionIdOf(v.data.session.access_token), p_user: userId, p_sub: "live-test" });
    if (r.error) throw new Error(`register: ${r.error.message}`);
  }
  return { session: v.data.session, cookies: await cookiesFor(env, v.data.session) };
}

/** Sesión real iniciada con contraseña (como lo haría cualquiera con una cuenta antigua). */
export async function passwordSession(env, email, password) {
  const anon = createClient(env.url, env.pub, opts);
  const r = await anon.auth.signInWithPassword({ email, password });
  if (r.error) throw new Error(`signInWithPassword: ${r.error.message}`);
  return { session: r.data.session, cookies: await cookiesFor(env, r.data.session) };
}

/** Management API: SQL como propietario (credencial inyectada por el proxy del entorno). */
export async function sql(env, query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${env.ref}/database/query`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`SQL: ${JSON.stringify(body).slice(0, 240)}`);
  return body;
}

export const addCookies = (context, host, cookies) =>
  context.addCookies(cookies.map(({ name, value }) => ({ name, value, domain: host, path: "/", secure: true, httpOnly: false, sameSite: "Lax" })));
