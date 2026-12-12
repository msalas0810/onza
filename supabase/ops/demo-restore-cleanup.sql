-- Deshace supabase/ops/demo-restore-from-backup.sql: borra los 3 locales demo, sus 3 empresas (solo si is_demo) y las
-- 9 cuentas @onza.test, con todo lo que cuelga de ellos (pedidos de prueba incluidos). No toca nada más.
begin;
create temp table demo_users(id uuid primary key) on commit drop;
insert into demo_users select id from auth.users where email like '%@onza.test' and id in (
 'da94e995-5610-4a44-9f81-a81c1c87484d','1e6cde85-db67-44fc-a941-e553a3ce0796','243571e6-e478-4f19-bb4c-26f6d290ec98',
 '585544de-1c24-4d11-8d53-6d3825351dae','43322796-1b62-47ad-9a3f-03e7c5d68fa9','ee248a09-6121-4e76-a302-341dcba29016',
 'de054a8c-ba8a-4c69-946d-521ca9d44950','b4dc1951-9f69-4878-beb9-d61941fe0899','99b350d3-fd61-40fb-8cc7-37f90f56fd49');
-- Los pedidos se borran con la RPC de purga de la 063 (respeta las tablas append-only).
select private.order_purge(o.id) from public.orders o
 where o.venue_id in ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','10036829-a915-419b-8f85-a6d673a406d1');
delete from public.venues where id in ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','10036829-a915-419b-8f85-a6d673a406d1');
delete from public.organizations where is_demo and id in ('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002','83290c21-ac59-4b11-b474-cee9d0413b2a')
  and not exists (select 1 from public.venues v where v.organization_id = organizations.id);
delete from auth.users where id in (select id from demo_users);
commit;
