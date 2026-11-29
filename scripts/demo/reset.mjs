// Reinicia un proyecto Supabase de DEMO con datos ficticios y cuentas de prueba (ver docs/demo.md).
//
//   DEMO_MODE=true DEMO_PASSWORD=… node --env-file=.env.local scripts/demo/reset.mjs --confirm=<ref-del-proyecto>
//
// BORRA pedidos, check-ins, amistades, historias, monedas y puntos, los locales que no son de la demo y TODAS las cuentas
// salvo las de los operadores reales (private.platform_operators fuera de onza.test). Antes hacé un respaldo.
// Después crea las cuentas de scripts/demo/accounts.mjs con DEMO_PASSWORD, la semilla y un historial de ventas de 14 días.
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { managementSql, projectRefOf, serviceRoleKey, sqlString as q } from "../lib/supabase-management.mjs";
import { CROWD, CUSTOMERS, DEMO_DOMAIN, FRIENDSHIPS, OPERATOR, ORGS, TEAM, VENUES, crowdEmail } from "./accounts.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const password = process.env.DEMO_PASSWORD ?? "";
const confirm = process.argv.find((a) => a.startsWith("--confirm="))?.slice("--confirm=".length);
const fail = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};
if (process.env.DEMO_MODE !== "true") fail("Solo con DEMO_MODE=true.");
if (!url) fail("Falta NEXT_PUBLIC_SUPABASE_URL.");
const ref = projectRefOf(url);
if (confirm !== ref) fail(`Confirmá el proyecto que se va a borrar: --confirm=${ref}`);
if (password.length < 6) fail("DEMO_PASSWORD debe tener al menos 6 caracteres.");

const sql = (query) => managementSql(ref, query);
const admin = createClient(url, await serviceRoleKey(ref), { auth: { persistSession: false, autoRefreshToken: false } });
const step = (text) => console.log(`→ ${text}`);
const DEMO_VENUES = Object.values(VENUES);
const DEMO_ORGS = Object.values(ORGS);
const uuidList = (ids) => `array[${ids.map((id) => `${q(id)}::uuid`).join(",")}]`;

const counts = async () =>
  (await sql(`select (select count(*) from auth.users)::int users, (select count(*) from public.orders)::int orders,
    (select count(*) from public.venues)::int venues, (select count(*) from public.organizations)::int orgs`))[0];
console.log("Antes:", await counts());

// 1) Borrar: transacciones, ledgers, locales ajenos a la demo y lo que depende de las cuentas que se van a borrar.
step("Borrando pedidos, actividad, ledgers, locales y empresas que no son de la demo");
await sql(`
begin;
create function pg_temp.purge(tbl regclass, keycol text, keys uuid[], delete_root boolean default true, depth int default 0) returns void language plpgsql as $f$
declare c record; has_id boolean; child_ids uuid[]; cond text;
begin
 if keys is null or cardinality(keys)=0 then return; end if;
 if depth>8 then raise exception 'PURGE_TOO_DEEP %', tbl; end if;
 for c in select con.conrelid::regclass as child, con.conkey, con.confkey from pg_constraint con where con.contype='f' and con.confrelid=tbl and con.conrelid<>tbl loop
  cond:=format('(%s) in (select %s from %s where %I = any($1))',
   (select string_agg(quote_ident(a.attname),',' order by k.ord) from unnest(c.conkey) with ordinality k(n,ord) join pg_attribute a on a.attrelid=c.child and a.attnum=k.n),
   (select string_agg(quote_ident(a.attname),',' order by k.ord) from unnest(c.confkey) with ordinality k(n,ord) join pg_attribute a on a.attrelid=tbl and a.attnum=k.n),
   tbl, keycol);
  select exists(select 1 from pg_attribute where attrelid=c.child and attname='id' and atttypid='uuid'::regtype and not attisdropped) into has_id;
  if has_id then
   execute format('select array_agg(id) from %s where %s', c.child, cond) into child_ids using keys;
   perform pg_temp.purge(c.child,'id',child_ids,true,depth+1);
  else
   execute format('delete from %s where %s', c.child, cond) using keys;
  end if;
 end loop;
 if delete_root then execute format('delete from %s where %I = any($1)', tbl, keycol) using keys; end if;
end $f$;
truncate public.orders cascade;
truncate private.coin_ledger, private.xp_ledger, private.economy_audit_log, private.loyalty_config_log, private.loyalty_ledger, private.loyalty_allocations, private.stock_movements cascade;
delete from public.venue_checkins where true;
delete from public.friendships where true;
delete from private.demo_crowd where true;
select pg_temp.purge('public.venues','id',array(select id from public.venues where id <> all(${uuidList(DEMO_VENUES)})));
select pg_temp.purge('public.organizations','id',array(select id from public.organizations where id <> all(${uuidList(DEMO_ORGS)})));
select pg_temp.purge('auth.users','id',array(select u.id from auth.users u where lower(coalesce(u.email,'')) not in
  (select o.email from private.platform_operators o where o.email not like '%@${DEMO_DOMAIN}')), false);
delete from public.memberships where true;
commit;`);

// 2) Cuentas: se borran por la API de Auth (sesiones e identidades incluidas). Quedan solo los operadores reales.
step("Borrando cuentas (se conservan los operadores reales)");
const keep = new Set((await sql(`select email from private.platform_operators where email not like '%@${DEMO_DOMAIN}'`)).map((r) => r.email));
for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (error) fail(`listUsers: ${error.message}`);
  const doomed = data.users.filter((u) => !keep.has((u.email ?? "").toLowerCase()));
  for (const u of doomed) {
    const { error: e } = await admin.auth.admin.deleteUser(u.id);
    if (e) fail(`deleteUser ${u.email}: ${e.message}`);
  }
  if (data.users.length < 200) break;
  if (doomed.length > 0) page--; // la página se corrió al borrar
}

// 3) Semilla: locales, menús, empresas y coordenadas (todo ficticio).
step("Cargando la semilla de locales, menús y empresas");
await sql(readFileSync("supabase/seed.sql", "utf8"));
await sql(readFileSync("supabase/demo/demo-seed.sql", "utf8"));

// 4) Cuentas de la demo.
step("Creando cuentas de la demo");
const create = async (email, name, pass = password) => {
  const { data, error } = await admin.auth.admin.createUser({ email, password: pass, email_confirm: true, user_metadata: { full_name: name } });
  if (error) fail(`createUser ${email}: ${error.message}`);
  return data.user.id;
};
const ids = {};
ids[OPERATOR.email] = await create(OPERATOR.email, OPERATOR.name);
for (const t of TEAM) ids[t.email] = await create(t.email, t.name);
for (const c of CUSTOMERS) ids[c.email] = await create(c.email, c.name);
const crowd = [];
let n = 0;
for (const { venue, people } of CROWD)
  for (let i = 0; i < people; i++) {
    n++;
    const email = crowdEmail(n);
    crowd.push({ email, venue, id: await create(email, `Persona ${n}`, randomBytes(18).toString("base64url")) });
  }

// 5) Perfiles, empresas, operador demo, amistades y flags.
step("Perfiles, membresías, amistades y configuración de la demo");
const profile = (id, name, username, drink) =>
  `(${q(id)},${q(name)},${q(username)},'+506',${q(`+5068${String(Math.abs(hash(username))).padStart(7, "0").slice(0, 7)}`)},'1996-04-12','borrador-2026-11-17','borrador-2026-11-17',now(),${q(drink)})`;
function hash(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return h;
}
const profiles = [
  ...CUSTOMERS.map((c) => profile(ids[c.email], c.name, c.username, c.drink)),
  ...crowd.map((p, i) => profile(p.id, `Persona ${i + 1}`, `persona${String(i + 1).padStart(2, "0")}`, null)),
];
const byUser = Object.fromEntries(CUSTOMERS.map((c) => [c.username, ids[c.email]]));
await sql(`
begin;
insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at,favorite_drink)
values ${profiles.join(",\n")};
insert into public.org_memberships(organization_id,user_id,role,venue_ids) values
${TEAM.map((t) => `(${q(t.org)},${q(ids[t.email])},${q(t.role)},${t.venues ? uuidList(t.venues) : "null"})`).join(",\n")};
select private.sync_org_members(id) from public.organizations where id = any(${uuidList(DEMO_ORGS)});
select set_config('onza.allow_operator_change','on',true);
delete from private.platform_operators where email like '%@${DEMO_DOMAIN}';
insert into private.platform_operators(email,role) values(${q(OPERATOR.email)},'super_admin');
select set_config('onza.allow_operator_change','off',true);
insert into public.friendships(requester,addressee,status,responded_at) values
${FRIENDSHIPS.map(([a, b, ok]) => `(${q(byUser[a])},${q(byUser[b])},${ok ? "'accepted'" : "'pending'"},${ok ? "now()" : "null"})`).join(",\n")};
update private.configuration set demo_enabled=true, accounts_required=true, staff_password_login=true, platform_mfa_optional=true, allow_scenarios=false where id;
commit;`);

// 6) Multitud y amigos «en» un local para el mapa de Actividad.
step("Actividad: multitud y amigos en los locales");
const entries = [
  ...crowd.map((p) => ({ userId: p.id, venueId: p.venue, share: false })),
  ...CUSTOMERS.filter((c) => c.at).map((c) => ({ userId: ids[c.email], venueId: c.at, share: true })),
];
const set = await admin.rpc("demo_crowd_set", { entries });
if (set.error) fail(`demo_crowd_set: ${set.error.message}`);
const refresh = await admin.rpc("demo_refresh_activity");
if (refresh.error) fail(`demo_refresh_activity: ${refresh.error.message}`);

// 7) Historial de 14 días: pedidos entregados y cobrados (simulados) para que Ventas y Resumen tengan curvas.
step("Historial de ventas de 14 días (simulado)");
const buyers = [...CUSTOMERS.map((c) => ids[c.email]), ...crowd.map((p) => p.id)];
for (const [venue, base] of [[VENUES.picnic, 14], [VENUES.salaNorte, 10], [VENUES.patioCentral, 7]]) {
  await sql(`
begin;
with plan as (
 select gs as k,
  ((current_date - d) + time '18:00' + make_interval(mins => (random()*360)::int)) at time zone 'America/Costa_Rica' as at
 from generate_series(1,14) d,
 lateral generate_series(1, ${base} + case when extract(isodow from current_date - d) in (4,5,6) then ${base} else 0 end + (random()*4)::int) gs
), picked as (
 select gen_random_uuid() as id, p.at, pr.id as product_id, pr.name, pr.price_minor, 1 + (random()*2)::int as qty,
  (${uuidList(buyers)})[1 + floor(random()*${buyers.length})::int] as buyer
 from plan p
 cross join lateral (select id, name, price_minor from public.products where venue_id=${q(venue)} and available and p.k > -1 order by random() limit 1) pr
), o as (
 insert into public.orders(id,venue_id,customer_id,public_code,status,total_minor,created_at,queued_at,preparing_at,ready_at,delivered_at,deadline,business_date)
 select id, ${q(venue)}, buyer, upper(substr(replace(gen_random_uuid()::text,'-',''),1,6)), 'delivered', price_minor*qty,
  at, at, at + make_interval(secs => 40 + (random()*180)::int), at + make_interval(secs => 300 + (random()*420)::int),
  at + make_interval(secs => 480 + (random()*300)::int), at + interval '5 minutes',
  ((at at time zone 'America/Costa_Rica') - interval '6 hours')::date
 from picked returning id
), items as (
 insert into public.order_items(order_id,venue_id,product_id,name_snapshot,unit_price_minor_snapshot,quantity,line_total_minor)
 select id, ${q(venue)}, product_id, name, price_minor, qty, price_minor*qty from picked returning order_id
), pay as (
 insert into private.payments(id,order_id,merchant_config_ref,status,authorized_minor,expires_at)
 select gen_random_uuid(), id, ${q(`mock:${venue}`)}, 'authorized', price_minor*qty, at + interval '2 hours' from picked returning id, order_id, authorized_minor
)
insert into private.payment_operations(payment_id,type,idempotency_key,status,provider_state,amount_minor,created_at)
select pay.id, op.type, 'demo-'||op.type||'-'||pay.order_id, op.state, op.state, pay.authorized_minor, p.at + op.after
from pay join picked p on p.id=pay.order_id
cross join (values ('authorize','authorized',interval '0 minutes'),('capture','captured',interval '9 minutes')) op(type,state,after);
-- Un pago nace autorizado (guarda de la 021) y se captura después, como en el flujo real.
update private.payments set status='captured', captured_minor=authorized_minor
 where status='authorized' and merchant_config_ref=${q(`mock:${venue}`)}
   and order_id in (select id from public.orders where venue_id=${q(venue)} and status='delivered');
commit;`);
}

const after = await counts();
console.log("Después:", after);
console.log(`
Listo. Cuentas (contraseña: la de DEMO_PASSWORD):
  Mega admin   ${OPERATOR.email}
${TEAM.map((t) => `  ${t.role === "owner" ? "Dueño/a     " : "Barra       "} ${t.email}`).join("\n")}
  Clientes     ${CUSTOMERS.map((c) => c.username).join(", ")} (@${DEMO_DOMAIN})
  Multitud     ${crowd.length} cuentas sin login para el mapa
La actividad del mapa dura 3 horas: renovala con «Refrescar demo» en Mega admin o con npm run demo:refresh.`);
