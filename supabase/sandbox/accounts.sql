-- Entorno demo AISLADO (sandbox): flags, cuentas ficticias y empresa de ejemplo.
-- SOLO para un proyecto de Supabase dedicado al demo (nunca `onza-dev` ni producción). Orden: migraciones 001–047, luego
-- `supabase/seed.sql` (locales y menús ficticios) y por último este archivo.
--
-- Las contraseñas NO están en el repo: los marcadores __DEMO_*_PASSWORD__ se sustituyen al aplicar (ver docs/demo.md) y las mismas
-- contraseñas se cargan como secretos del Worker del sandbox. Nadie las teclea: el servidor entra por /api/demo-session.
-- Idempotente: se puede volver a aplicar (renueva contraseñas y membresías sin duplicar nada).

-- 1) Flags: contraseña para el equipo y MFA opcional, posibles solo con demo_enabled (guarda de la migración 045).
update private.configuration set demo_enabled=true where id;
update private.configuration set staff_password_login=true, platform_mfa_optional=true, accounts_required=false where id; -- false = los invitados pueden pedir (GUEST_ORDERS=true en el Worker)

-- 2) El operador del sandbox es una cuenta ficticia: el correo real del operador no existe en esta base.
do $$ begin
 perform set_config('onza.allow_operator_change','on',true);
 perform set_config('onza.allow_sandbox_operator','on',true); -- excepción de la migración 048, solo en este proyecto de demo
 delete from private.platform_operators where true;
 insert into private.platform_operators(email,role) values('mega@demo.onza.test','super_admin');
 perform set_config('onza.allow_operator_change','off',true);
 perform set_config('onza.allow_sandbox_operator','off',true);
end $$;

-- 3) Cuentas ficticias (correo confirmado, contraseña con bcrypt). Los campos de token en '' evitan que GoTrue falle al leerlas.
do $$
declare r record;
begin
 for r in select * from (values
   ('10000000-0000-4000-8000-0000000000a1'::uuid,'cliente@demo.onza.test','__DEMO_CUSTOMER_PASSWORD__'),
   ('10000000-0000-4000-8000-0000000000a2'::uuid,'empleado@demo.onza.test','__DEMO_BARTENDER_PASSWORD__'),
   ('10000000-0000-4000-8000-0000000000a3'::uuid,'admin@demo.onza.test','__DEMO_ADMIN_PASSWORD__'),
   ('10000000-0000-4000-8000-0000000000a4'::uuid,'mega@demo.onza.test','__DEMO_MEGA_PASSWORD__')
 ) as t(id,email,password) loop
  insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
    created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
  values('00000000-0000-0000-0000-000000000000',r.id,'authenticated','authenticated',r.email,
    extensions.crypt(r.password,extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',
    now(),now(),'','','','')
  on conflict(id) do update set encrypted_password=excluded.encrypted_password,
    email_confirmed_at=coalesce(auth.users.email_confirmed_at,now()),updated_at=now();
  insert into auth.identities(provider_id,user_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(r.id::text,r.id,jsonb_build_object('sub',r.id::text,'email',r.email,'email_verified',true,'phone_verified',false),
    'email',now(),now(),now())
  on conflict(provider_id,provider) do nothing;
 end loop;
end $$;

-- 4) Cliente ficticio con perfil completo (no pasa por el onboarding).
insert into public.profiles(user_id,full_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at)
values('10000000-0000-4000-8000-0000000000a1','Cliente Demo','cliente_demo','+506','+50688880000','1995-06-15','demo','demo',now())
on conflict(user_id) do nothing;

-- 5) Empresa ficticia con los cuatro locales de la semilla. El administrador es dueño de la empresa; el empleado, personal de
--    Sala Norte (la sincronización crea su membresía de barra). Mega Admin no pertenece a ninguna empresa.
insert into public.organizations(id,name,slug,legal_name,plan,is_demo,contact_name,contact_email)
values('70000000-0000-4000-8000-000000000001','Grupo Demo Onza','grupo-demo','Grupo Demo Onza (ficticio)','standard',true,
  'Admin Demo','admin@demo.onza.test')
on conflict(id) do nothing;
insert into private.organization_secrets(organization_id) values('70000000-0000-4000-8000-000000000001') on conflict do nothing;

update public.venues set organization_id='70000000-0000-4000-8000-000000000001'
 where slug in ('sala-norte','patio-central','club-cero','picnic') and organization_id is null;

insert into public.org_memberships(organization_id,user_id,role,venue_ids)
values('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-0000000000a3','owner',null)
on conflict(organization_id,user_id) do nothing;
insert into public.org_memberships(organization_id,user_id,role,venue_ids)
select '70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-0000000000a2','staff',array[v.id]
  from public.venues v where v.slug='sala-norte'
on conflict(organization_id,user_id) do nothing;

select private.sync_org_members('70000000-0000-4000-8000-000000000001');
