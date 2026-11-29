// Comprueba con sesiones REALES de Supabase Auth que cada cuenta de la demo entra con su contraseña y ve lo suyo.
//   DEMO_PASSWORD=… node --env-file-if-exists=.env.local scripts/verify/demo-accounts.mjs
// Solo lee (y renueva la actividad del mapa con el operador demo). No imprime claves.
import { createClient } from "@supabase/supabase-js";
import { projectRefOf } from "../lib/supabase-management.mjs";
import { CUSTOMERS, OPERATOR, TEAM, VENUES } from "../demo/accounts.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const password = process.env.DEMO_PASSWORD;
if (!url || !password) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y DEMO_PASSWORD");
const ref = projectRefOf(url);
const publishable =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  (await (await fetch(`https://api.supabase.com/v1/projects/${ref}/api-keys`, {
    headers: process.env.SUPABASE_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}` } : {},
  })).json()).find((k) => k.name === "anon")?.api_key;

let failures = 0;
const check = (label, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
};
const session = async (email) => {
  const db = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await db.auth.signInWithPassword({ email, password });
  check(`entra con contraseña: ${email}`, !error, error?.message);
  return db;
};

// Mega admin: acceso de plataforma (sin TOTP en la demo) y renovar la actividad.
const op = await session(OPERATOR.email);
const access = await op.rpc("platform_access", { sensitive: true });
check("mega admin: acceso de plataforma con acción sensible", !access.error, access.error?.message);
const refresh = await op.rpc("demo_refresh_activity");
check("mega admin: «Refrescar demo»", !refresh.error && refresh.data?.people > 0, refresh.error?.message ?? `${refresh.data?.people} personas`);
const overview = await op.rpc("platform_overview", { input: {} });
check("mega admin: resumen de plataforma", !overview.error, overview.error?.message);

// Dueños y barras: panel de empresa y su local.
for (const t of TEAM) {
  const db = await session(t.email);
  const orgs = await db.rpc("org_my");
  check(`${t.email}: ve su empresa`, !orgs.error && Array.isArray(orgs.data) && orgs.data.some((o) => o.organization_id === t.org), orgs.error?.message);
  const account = await db.rpc("current_account");
  check(`${t.email}: cuenta laboral`, account.data?.kind === "staff", JSON.stringify(account.data));
  const venue = t.venues?.[0] ?? (t.org.endsWith("1") ? VENUES.picnic : VENUES.salaNorte);
  const queue = await db.rpc("onza_command", { input: { action: "list", venueId: venue } });
  check(`${t.email}: abre la cola de su local`, !queue.error && !queue.data?.error, queue.error?.message ?? queue.data?.error);
  const other = t.org.endsWith("1") ? VENUES.salaNorte : VENUES.picnic;
  const foreign = await db.rpc("onza_command", { input: { action: "list", venueId: other } });
  check(`${t.email}: NO abre la cola de otra empresa`, Boolean(foreign.error || foreign.data?.error));
}

// Clientes: perfil completo, amigos y mapa con calor.
const ana = await session(CUSTOMERS[0].email);
const me = await ana.rpc("current_account");
check("ana: cliente con perfil", me.data?.kind === "customer" && me.data?.onboarded === true, JSON.stringify(me.data));
const social = await ana.rpc("social_overview");
const friends = social.data?.friends ?? [];
check("ana: tiene 3 amigos y una solicitud pendiente", friends.length === 3 && (social.data?.incoming ?? []).length === 1, `${friends.length} amigos`);
const map = await ana.rpc("venue_activity");
check("mapa de actividad con 3 locales con calor", (map.data ?? []).length === 3, (map.data ?? []).map((v) => `${v.slug}:${v.level}`).join(", "));
const hugo = await session(CUSTOMERS[7].email);
const lonely = await hugo.rpc("social_overview");
check("hugo: sin amigos (para mostrar «agregar por @»)", (lonely.data?.friends ?? []).length === 0);

console.log(failures ? `\n${failures} fallas` : "\nTodo en orden.");
process.exit(failures ? 1 : 0);
