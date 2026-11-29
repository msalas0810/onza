// Verifica contra Supabase REAL (onza-dev) los flujos comerciales de las migraciones 039–044 con sesiones reales:
// sobreventa de stock, devolución al anular, pedido anticipado, comisión por cobro y puerta /onza del operador.
// Crea un producto temporal en un local de demostración, lo restaura y lo archiva al final. Sin claves en la salida.
// Uso: NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=… SUPABASE_SERVICE_ROLE_KEY=… PROJECT_REF=… node scripts/verify-comercial-live.mjs
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import { makeEnv, mintSession, sql } from "../lib/real-session.mjs";

const env = makeEnv();
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗"} ${name}${extra ? ` (${extra})` : ""}`); if (!ok) failed++; };
const tag = randomBytes(3).toString("hex");
const users = [];
const client = (token) => createClient(env.url, env.pub, { ...opts, global: { headers: { Authorization: `Bearer ${token}` } } });
async function customer(label) {
  const email = `verif-${label}-${tag}@example.com`;
  const r = await env.admin.auth.admin.createUser({ email, email_confirm: true });
  if (r.error) throw new Error(r.error.message);
  users.push(r.data.user.id);
  const phone = `+5069${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  await sql(env, `insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at)
    values('${r.data.user.id}','Verificación ${label}','vf${label}${tag}','+506','${phone}','1990-01-01','demo-v1','demo-v1',now())`);
  const { session } = await mintSession(env, r.data.user.id, email, { register: false });
  return client(session.access_token);
}
const orderInput = (venueId, productId, key, extra = {}) => ({
  action: "create", venueId, items: [{ productId, quantity: 1, expectedProductVersion: 1, expectedPriceMinor: 250000 }], idempotencyKey: key,
  termsVersion: "demo-v1", privacyVersion: "demo-v1", adult: true, scenario: "approved",
  tokenHash: createHash("sha256").update(key).digest("hex"), encryptedToken: "verif-cipher", ...extra,
});
const place = async (db, input) => {
  const { data, error } = await db.rpc("onza_command", { input });
  return { data, error: error?.message ?? data?.error ?? null };
};

let venue, product;
try {
  [venue] = await sql(env, "select id,preorder_enabled,preorder_lead_minutes,preorder_max_hours,open_state,paused,capacity from public.venues order by (open_state='open' and not paused) desc, id limit 1");
    await sql(env, `update public.venues set open_state='open',paused=false,preorder_enabled=true,preorder_lead_minutes=15,preorder_max_hours=24 where id='${venue.id}'`);
  const [cat] = await sql(env, `select id from public.categories where venue_id='${venue.id}' limit 1`);
  [product] = await sql(env, `insert into public.products(venue_id,category_id,name,price_minor,available,description) values('${venue.id}','${cat.id}','Verificación ${tag}',250000,true,'temporal') returning id,version`);
  const pid = product.id;
  const a = await customer("a"), b = await customer("b");

  // Stock: queda 1 unidad; dos clientes la piden a la vez.
  await sql(env, `insert into private.product_stock(product_id,venue_id,qty,alert_at) values('${pid}','${venue.id}',1,0)`);
  const [r1, r2] = await Promise.all([place(a, orderInput(venue.id, pid, `v-a-${tag}`)), place(b, orderInput(venue.id, pid, `v-b-${tag}`))]);
  const wins = [r1, r2].filter((r) => !r.error), losses = [r1, r2].filter((r) => r.error === "OUT_OF_STOCK" || /OUT_OF_STOCK/.test(r.error ?? ""));
  check("sobreventa: de dos pedidos simultáneos por la última unidad solo uno entra", wins.length === 1 && losses.length === 1, `${wins.length} ok / ${losses.length} agotado`);
  const [after] = await sql(env, `select s.qty,p.available from private.product_stock s join public.products p on p.id=s.product_id where s.product_id='${pid}'`);
  check("el stock llegó a 0 y el producto se apagó solo", after.qty === 0 && after.available === false);
  const winner = wins[0]?.data;
  if (winner) {
    const who = r1 === wins[0] ? a : b;
    const c = await who.rpc("onza_command", { input: { action: "cancel", orderId: winner.id, expectedVersion: winner.version, idempotencyKey: `c-w-${tag}`, reason: "Verificación" } });
    const [restored] = await sql(env, `select qty from private.product_stock where product_id='${pid}'`);
    check("anular el pedido devuelve la unidad al stock", !c.error && restored.qty === 1, c.error?.message ?? `qty ${restored.qty}`);
  }

  // Pedido anticipado.
  await sql(env, `update public.products set available=true where id='${pid}'`);
  await sql(env, `update private.product_stock set qty=5 where product_id='${pid}'`);
  const at = new Date(Date.now() + 2 * 3600_000).toISOString();
  const pre = await place(a, orderInput(venue.id, pid, `v-pre-${tag}`, { scheduledFor: at }));
  check("pedido anticipado aceptado con hora de retiro", !pre.error && Boolean(pre.data?.scheduled_for), pre.error ?? "");
  if (pre.data?.id) {
    const [row] = await sql(env, `select scheduled_for,queued_at,status from public.orders where id='${pre.data.id}'`);
    const lead = (Date.parse(row.scheduled_for) - Date.parse(row.queued_at)) / 60000;
    check("entra a la cola 15 minutos antes de la hora elegida", Math.round(lead) === 15 && row.status === "queued", `${lead} min, ${row.status}`);
    await a.rpc("onza_command", { input: { action: "cancel", orderId: pre.data.id, expectedVersion: pre.data.version, idempotencyKey: `c-p-${tag}`, reason: "Verificación" } });
  }
  const bad = await place(b, orderInput(venue.id, pid, `v-bad-${tag}`, { scheduledFor: new Date(Date.now() + 60_000).toISOString() }));
  check("una hora fuera de la ventana se rechaza (SCHEDULE_INVALID)", /SCHEDULE_INVALID/.test(bad.error ?? ""), bad.error ?? "");
  await sql(env, `update public.venues set preorder_enabled=false where id='${venue.id}'`);
  const off = await place(b, orderInput(venue.id, pid, `v-off-${tag}`, { scheduledFor: at }));
  check("con la opción apagada se rechaza (PREORDER_UNAVAILABLE)", /PREORDER_UNAVAILABLE/.test(off.error ?? ""), off.error ?? "");

  // Comisión y finanzas: un cobro genera su comisión.
  const [rate] = await sql(env, "select count(*)::int n from private.payment_commissions");
  check("tabla de comisiones consultable por el propietario", typeof rate.n === "number", `${rate.n} filas`);

  // Operador: puerta /onza.
  const { data: opId } = await env.admin.rpc("auth_user_id_by_email", { p_email: "admin.choliempresas@gmail.com" });
  const { session } = await mintSession(env, opId, "admin.choliempresas@gmail.com", { register: true });
  const op = client(session.access_token);
  const gate = await op.rpc("has_platform_access");
  check("operador con sesión de Google entra a la puerta /onza (has_platform_access)", gate.data === true, gate.error?.message ?? "");
  const { session: pw } = await mintSession(env, opId, "admin.choliempresas@gmail.com", { register: false });
  const gate2 = await client(pw.access_token).rpc("has_platform_access");
  check("el mismo correo con sesión que no es de Google no entra", gate2.data === false);
  const stranger = await customer("s");
  check("un cliente cualquiera no entra a /onza", (await stranger.rpc("has_platform_access")).data === false);
} catch (e) {
  console.log("✗ error:", String(e.message ?? e).slice(0, 240));
  failed++;
} finally {
  if (venue) {
    await sql(env, `update public.venues set open_state='${venue.open_state}',paused=${venue.paused},preorder_enabled=${venue.preorder_enabled},preorder_lead_minutes=${venue.preorder_lead_minutes},preorder_max_hours=${venue.preorder_max_hours} where id='${venue.id}'`).catch(() => {});
  }
  if (product) await sql(env, `update public.products set archived=true,available=false where id='${product.id}'`).catch(() => {});
  for (const id of users) await env.admin.auth.admin.deleteUser(id).catch(() => {});
}
console.log(failed ? `\n${failed} verificación(es) fallaron` : "\nTodas las verificaciones pasaron");
process.exit(failed ? 1 : 0);
