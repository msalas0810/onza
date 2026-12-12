-- Restaura en onza-dev SOLO los datos de demostración que borró el reinicio del 2026-12-10 (PEN-065), copiándolos del
-- esquema de respaldo `backup_reset_20261210`. No toca White Lotus ni ninguna cuenta real. Sin secretos: las contraseñas
-- (hash) se copian del respaldo y nunca pasan por este archivo. Deshacer: supabase/ops/demo-restore-cleanup.sql.
-- Alcance: 3 empresas demo (is_demo), 3 locales (Picnic, Patio Central, La Ronda) con menú, stock, puntos de entrega y
-- plano, y 9 cuentas @onza.test (2 clientes, 5 del equipo de Picnic/Patio, 2 de La Ronda). Sin pedidos ni historial.
-- Los locales quedan listados (demo_listed=true), como antes del reinicio: con demo_listed=false la página /v/<slug>
-- responde 404 y la demo no funciona. Por eso aparecen en Explorar junto a White Lotus; se quitan con el script de limpieza.
begin;
create or replace function pg_temp.cp(src text, dst text, cond text) returns int language plpgsql as $$
declare cols text; n int;
begin
  select string_agg(quote_ident(d.column_name), ',' order by d.ordinal_position) into cols
  from information_schema.columns d
  where d.table_schema = split_part(dst, '.', 1) and d.table_name = split_part(dst, '.', 2) and d.is_generated = 'NEVER'
    and exists (select 1 from information_schema.columns s
                where s.table_schema = 'backup_reset_20261210' and s.table_name = src and s.column_name = d.column_name);
  execute format('insert into %s (%s) select %s from backup_reset_20261210.%I where %s on conflict do nothing', dst, cols, cols, src, cond);
  get diagnostics n = row_count;
  raise notice '% -> %: %', src, dst, n;
  return n;
end $$;

create temp table demo_users(id uuid primary key) on commit drop;
insert into demo_users values
 ('da94e995-5610-4a44-9f81-a81c1c87484d'),('1e6cde85-db67-44fc-a941-e553a3ce0796'),
 ('243571e6-e478-4f19-bb4c-26f6d290ec98'),('585544de-1c24-4d11-8d53-6d3825351dae'),('43322796-1b62-47ad-9a3f-03e7c5d68fa9'),
 ('ee248a09-6121-4e76-a302-341dcba29016'),('de054a8c-ba8a-4c69-946d-521ca9d44950'),
 ('b4dc1951-9f69-4878-beb9-d61941fe0899'),('99b350d3-fd61-40fb-8cc7-37f90f56fd49');
create temp table demo_venues(id uuid primary key) on commit drop;
insert into demo_venues values ('20000000-0000-4000-8000-000000000004'),('20000000-0000-4000-8000-000000000002'),('10036829-a915-419b-8f85-a6d673a406d1');
create temp table demo_orgs(id uuid primary key) on commit drop;
insert into demo_orgs values ('70000000-0000-4000-8000-000000000001'),('70000000-0000-4000-8000-000000000002'),('83290c21-ac59-4b11-b474-cee9d0413b2a');

select pg_temp.cp('public__organizations', 'public.organizations', 'id in (select id from demo_orgs) and is_demo');
select pg_temp.cp('private__org_billing', 'private.org_billing', 'org_id in (select id from demo_orgs)');
select pg_temp.cp('private__organization_secrets', 'private.organization_secrets', 'organization_id in (select id from demo_orgs)');
select pg_temp.cp('public__venues', 'public.venues', 'id in (select id from demo_venues)');
update public.venues set demo_listed = true where id in (select id from demo_venues);
select pg_temp.cp('public__categories', 'public.categories', 'venue_id in (select id from demo_venues)');
select pg_temp.cp('public__products', 'public.products', 'venue_id in (select id from demo_venues)');
select pg_temp.cp('private__product_stock', 'private.product_stock', 'venue_id in (select id from demo_venues)');
select pg_temp.cp('public__delivery_spots', 'public.delivery_spots', 'venue_id in (select id from demo_venues)');
select pg_temp.cp('public__venue_maps', 'public.venue_maps', 'venue_id in (select id from demo_venues)');
select pg_temp.cp('public__loyalty_programs', 'public.loyalty_programs', 'venue_id in (select id from demo_venues)');

select pg_temp.cp('auth__users', 'auth.users', 'id in (select id from demo_users) and email like ''%@onza.test''');
select pg_temp.cp('auth__identities', 'auth.identities', 'user_id in (select id from demo_users)');
-- El alta en auth.users puede crear un perfil vacío por trigger: se reemplaza por el del respaldo (nombre y @usuario).
delete from public.profiles where user_id in (select id from demo_users)
  and exists (select 1 from backup_reset_20261210.public__profiles b where b.user_id = profiles.user_id);
select pg_temp.cp('public__profiles', 'public.profiles', 'user_id in (select id from demo_users)');
select pg_temp.cp('public__staff_accounts', 'public.staff_accounts', 'user_id in (select id from demo_users)');
select pg_temp.cp('public__org_memberships', 'public.org_memberships', 'user_id in (select id from demo_users) and organization_id in (select id from demo_orgs)');
select pg_temp.cp('public__memberships', 'public.memberships', 'user_id in (select id from demo_users) and venue_id in (select id from demo_venues)');
-- La barra de La Ronda tenía el acceso revocado por la prueba de bordes del 2026-12-08: se devuelve.
insert into public.memberships(user_id, venue_id, role)
values ('99b350d3-fd61-40fb-8cc7-37f90f56fd49', '10036829-a915-419b-8f85-a6d673a406d1', 'bartender') on conflict do nothing;
commit;
