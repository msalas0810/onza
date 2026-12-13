import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
export const ids = {
  customer: "10000000-0000-4000-8000-000000000001",
  other: "10000000-0000-4000-8000-000000000002",
  staff: "10000000-0000-4000-8000-000000000003",
  admin: "10000000-0000-4000-8000-000000000004",
  venue: "20000000-0000-4000-8000-000000000001",
  patio: "20000000-0000-4000-8000-000000000002",
  product: "30000000-0000-4000-8000-000000000001",
};
/** Migraciones del plan de pulido, en orden. Se aplican después de las anteriores, igual que en el proyecto. */
export const LATER_MIGRATIONS = [
  "202611190013_order_window_availability.sql",
  "202611190014_profile_avatar.sql",
  "202611190016_summary_range.sql",
  "202611190017_venue_cover_focus.sql",
  "202611190018_abuse_waitlist.sql",
  "202611190019_auto_accept.sql",
  "202611190020_profile_details.sql",
  "202611210021_audit_hardening.sql",
  "202611210022_revoke_public_table_writes.sql",
  "202611210023_scale_fixes.sql",
  "202611210024_resolve_rate_limit.sql",
  "202611260025_location_delivery.sql",
  "202611270026_delivery_map.sql",
  "202611270027_social_activity.sql",
  "202611270028_loyalty_foundation.sql",
  "202611270029_economy_core.sql",
  "202611270030_avatar_store.sql",
  "202611270031_social_game.sql",
  "202611280033_platform_operator.sql",
  "202611280034_organizations.sql",
  "202611280035_platform_rpc.sql",
  "202611280036_google_only_access.sql",
  "202611280037_google_only_staff.sql",
  "202611280038_google_only_org_rpc.sql",
  "202611290039_inventory.sql",
  "202611290040_billing.sql",
  "202611290041_finance_reports.sql",
  "202611290042_redeem_referrals.sql",
  "202611290043_preorders.sql",
  "202611290044_operator_onza.sql",
  "202611300045_demo_password_login.sql",
  "202611300046_demo_activity_and_venue_org.sql",
  "202611300047_demo_guard_hardening.sql",
  "202611300048_single_operator_hardening.sql",
  "202611300049_guest_claim_orders.sql",
  "202611300050_phone_otp_guard.sql",
  "202611300051_guest_no_points.sql",
  // Endurecimiento de la auditoría del 2026-11-30: MFA del Mega Admin y catálogo de locales no publicados.
  "202611300052_security_hardening.sql",
  "202612010053_admin_history.sql",
  "202612010054_venue_duplicate.sql",
  "202612020055_drinks_outings.sql",
  "202612020056_drinks_outings_rls.sql",
  "202612030057_bar_availability.sql",
  // Recuperadas de onza-dev el 2026-12-11 (aplicadas en la base sin archivo en main): D-2026-12-11-01.
  "202612030058_presence_nobody_hides_friends.sql",
  "202612030059_order_cancel_note.sql",
  "202612060060_account_login.sql",
  "202612070061_social_national_board.sql",
  "202612080062_rls_initplan.sql",
  "202612090063_platform_order_delete.sql",
  "202612110065_operator_business_admin.sql",
  "202612110066_pos_core.sql",
  "202612110067_operator_audit_redact.sql",
  "202612110068_pos_kitchen.sql",
  "202612110069_inventory_recipes.sql",
  "202612110070_pos_reconciliation.sql",
  "202612110071_staff_time_and_signals.sql",
  "202612120072_pos_pricing.sql",
  "202612120073_fiscal_core.sql",
  "202612120074_pos_floor.sql",
  "202612130075_pos_fk_indexes.sql",
];
export async function database() {
  const db = new PGlite();
  await db.exec(
    `create role anon;create role authenticated;
     -- Como en un proyecto Supabase: cada objeto nuevo de public nace con todos los privilegios para anon/authenticated.
     alter default privileges in schema public grant all on tables to anon,authenticated;
     alter default privileges in schema public grant all on functions to anon,authenticated;
     create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;`,
  );
  await db.exec(
    `create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$; grant usage on schema auth to authenticated,anon;grant execute on all functions in schema auth to authenticated,anon;`,
  );
  await db.exec(
    readFileSync("supabase/migrations/202611150001_core.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202611150003_platform.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202611160004_explicit_private_permissions.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync("supabase/migrations/202611160005_venue_images.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202611160007_product_images.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202611160008_secure_pickup.sql", "utf8"),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202611160009_venue_coordinates.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202611170010_customer_accounts.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync(
      "supabase/migrations/202611170011_team_management.sql",
      "utf8",
    ),
  );
  await db.exec(
    readFileSync("supabase/migrations/202611170012_demo_listing.sql", "utf8"),
  );
  for (const file of LATER_MIGRATIONS)
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  // Los resultados de pago simulados (rechazo, timeout) son solo de pruebas: el valor por defecto de la base es cerrado.
  await db.exec("update private.configuration set allow_scenarios=true where id");
  await db.exec(
    `insert into auth.users values('${ids.customer}'),('${ids.other}'),('${ids.staff}'),('${ids.admin}');insert into public.memberships(user_id,venue_id,role) values('${ids.staff}','${ids.venue}','bartender'),('${ids.admin}','${ids.venue}','admin');`,
  );
  return db;
}
export async function actor(
  db: PGlite,
  user = ids.customer,
  session = "device-a",
  anonymous = true,
) {
  await db.exec("reset role");
  // Sesión de Google registrada (migración 037): el personal solo opera con ella.
  const registry = (await db.query<{ t: string | null }>("select to_regclass('private.google_sessions')::text as t")).rows[0].t;
  if (!anonymous && registry)
    await db.query("insert into private.google_sessions(session_id,user_id) values($1,$2) on conflict(session_id) do update set user_id=excluded.user_id", [session, user]);
  // El correo de la cuenta viaja en el token (como en Supabase): así el operador autorizado se reconoce por su correo verificado.
  const email = (await db.query<{ e: string | null }>("select email as e from auth.users where id=$1", [user])).rows[0]?.e;
  await db.query(`select set_config('request.jwt.claims',$1,false)`, [
    JSON.stringify({ sub: user, session_id: session, is_anonymous: anonymous, ...(email ? { email } : {}), app_metadata: { provider: "google" }, amr: [{ method: "oauth", timestamp: Math.floor(Date.now() / 1000) }] }),
  ]);
  await db.exec("set role authenticated");
}
export async function command(db: PGlite, input: Record<string, unknown>) {
  const result = await db.query<{ result: Record<string, unknown> }>(
    "select public.onza_command($1::jsonb) as result",
    [JSON.stringify(input)],
  );
  const value = result.rows[0].result;
  if (value.error) throw new Error(String(value.error));
  return value;
}
export function createInput(
  key = "order-one",
  extra: Record<string, unknown> = {},
) {
  return {
    action: "create",
    venueId: ids.venue,
    items: [{ productId: ids.product, quantity: 2, expectedProductVersion: 1 }],
    idempotencyKey: key,
    termsVersion: "demo-v1",
    privacyVersion: "demo-v1",
    adult: true,
    scenario: "approved",
    tokenHash: createHash("sha256").update(key).digest("hex"),
    encryptedToken: "test-cipher",
    ...extra,
  };
}

// The Supabase storage schema does not exist in PGlite. This installs the minimum (objects table with RLS, foldername)
// and runs the REAL venue-images storage migration. It does not test size/MIME limits: the Storage service enforces those.
export async function installStorageStub(db: PGlite) {
  await db.exec("reset role");
  await db.exec(`
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,owner uuid default auth.uid());
    create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon,authenticated;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    grant select on storage.buckets to anon,authenticated;
  `);
  await db.exec(
    readFileSync(
      "supabase/migrations/202611160006_venue_images_storage.sql",
      "utf8",
    ),
  );
}
