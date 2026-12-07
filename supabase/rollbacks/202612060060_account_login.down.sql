-- Revierte 060. Solo si ningún perfil quedó sin teléfono (el alta nueva no lo pide): si hay, frena en vez de inventar números.
do $$ begin
 if exists(select 1 from public.profiles where phone_e164 is null or phone_country is null) then
  raise exception 'Hay perfiles sin teléfono creados con el alta nueva: no se puede volver a exigirlo sin decidir qué hacer con ellos.';
 end if;
end $$;
drop function if exists public.password_login_guard(text,text,text);
drop function if exists public.login_email_for_username(text);
drop function if exists public.username_available(text);
drop table if exists private.login_attempts;
drop table if exists private.username_checks;
alter table public.profiles alter column phone_country set not null;
alter table public.profiles alter column phone_e164 set not null;
-- complete_onboarding vuelve a la versión de 202611170010 (reaplicar ese bloque create function con create or replace).
alter table public.profiles drop column if exists first_name, drop column if exists last_name;
