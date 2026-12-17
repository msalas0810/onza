-- Preparación de lanzamiento: SOLO LECTURA (select). Pegalo en el SQL Editor del proyecto de PRODUCCIÓN (o corrélo con
-- `supabase db query --linked -f supabase/ops/launch-readiness.sql`). No modifica nada. Cada fila dice qué se espera y qué hay.
-- `ok` = la fila cumple lo esperado para un perfil comercial. Hoy hay filas que NO pueden cumplirse sin una decisión previa:
-- ver docs/operacion/lanzamiento-checklist.md (B1: el checkout comercial está cerrado, por eso `demo_enabled` debe estar apagado).
with cfg as (select * from private.configuration where id)
select * from (
  select 1 n, 'allow_scenarios apagado (resultados de pago simulados cerrados)' control, 'false' expected, allow_scenarios::text actual, not allow_scenarios ok from cfg
  union all select 2, 'staff_password_login apagado (el equipo entra solo con Google)', 'false', staff_password_login::text, not staff_password_login from cfg
  union all select 3, 'platform_mfa_optional apagado (el operador exige segundo factor)', 'false', platform_mfa_optional::text, not platform_mfa_optional from cfg
  union all select 4, 'demo_enabled apagado (con false la base rechaza todo pedido: es intencional, el checkout comercial está cerrado)', 'false', demo_enabled::text, not demo_enabled from cfg
  union all select 5, 'accounts_required encendido', 'true', accounts_required::text, accounts_required from cfg
  union all select 6, 'ningún pago que no sea simulado (no hay proveedor real)', '0', (select count(*) from private.payments where provider<>'mock')::text, (select count(*) from private.payments where provider<>'mock')=0
  union all select 7, 'empresas marcadas is_demo', '0', (select count(*) from public.organizations where is_demo)::text, (select count(*) from public.organizations where is_demo)=0
  union all select 8, 'locales visibles en Explorar de empresas is_demo (fixtures a la vista)', '0',
    (select count(*) from public.venues v join public.organizations o on o.id=v.organization_id where o.is_demo and v.demo_listed)::text,
    (select count(*) from public.venues v join public.organizations o on o.id=v.organization_id where o.is_demo and v.demo_listed)=0
  union all select 9, 'locales visibles sin empresa (no se sabe de quién son)', '0',
    (select count(*) from public.venues where demo_listed and organization_id is null)::text,
    (select count(*) from public.venues where demo_listed and organization_id is null)=0
  union all select 10, 'cuentas de prueba (@onza.test, @example.com, @correo.demo)', '0',
    (select count(*) from auth.users where email ~* '@(onza\.test|example\.com|correo\.demo|equipo\.demo)$')::text,
    (select count(*) from auth.users where email ~* '@(onza\.test|example\.com|correo\.demo|equipo\.demo)$')=0
  union all select 11, 'tablas de public sin RLS', '0',
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity)::text,
    (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity)=0
  union all select 12, 'programador de vencimientos (pg_cron) con trabajos programados (PEN-005)', '>=1',
    coalesce(case when to_regclass('cron.job') is null then 'pg_cron sin instalar'
      else (xpath('/row/c/text()', query_to_xml('select count(*) c from cron.job', false, true, '')))[1]::text end, 'sin datos'),
    coalesce(case when to_regclass('cron.job') is null then false
      else ((xpath('/row/c/text()', query_to_xml('select count(*) c from cron.job', false, true, '')))[1]::text)::int>=1 end, false)
  union all select 13, 'buckets públicos (esperado: solo venue-images y menu-photos)', 'menu-photos,venue-images',
    (select coalesce(string_agg(id,',' order by id),'') from storage.buckets where public)::text,
    (select coalesce(string_agg(id,',' order by id),'') from storage.buckets where public)='menu-photos,venue-images'
  union all select 14, 'migraciones aplicadas (comparar con supabase/migrations)', '>=65', (select count(*) from supabase_migrations.schema_migrations)::text,
    (select count(*) from supabase_migrations.schema_migrations)>=65
) t order by n;
