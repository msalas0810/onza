-- Reversión de 045: auth_is_google vuelve a la definición de 037, platform_mfa_recent a la de 033; quita el flag y su guarda.
drop function if exists public.staff_password_login_enabled();

create or replace function private.auth_is_google() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.google_sessions g
                where g.session_id=coalesce(auth.jwt()->>'session_id','') and g.user_id=auth.uid()) $$;

create or replace function private.platform_mfa_recent() returns boolean language plpgsql stable security definer set search_path='' as $$
declare entries jsonb:=auth.jwt()->'amr'; entry jsonb;
begin
 if coalesce(auth.jwt()->>'aal','')<>'aal2' or jsonb_typeof(entries) is distinct from 'array' then return false; end if;
 for entry in select * from jsonb_array_elements(entries) loop
  if entry->>'method' in ('totp','webauthn') and coalesce((entry->>'timestamp')::numeric,0)>=extract(epoch from now())-900 then return true; end if;
 end loop;
 return false;
end $$;

drop trigger if exists configuration_demo_guard on private.configuration;
drop function if exists private.configuration_demo_guard();
alter table private.configuration drop column if exists staff_password_login, drop column if exists platform_mfa_optional;
