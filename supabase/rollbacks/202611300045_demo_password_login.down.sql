-- Reversión de 045: vuelve el acceso laboral a exigir una sesión de Google registrada (037) y el segundo factor real del
-- operador (033). Quita los dos flags, su guarda y la función pública que los anunciaba. Revertir 046 antes que esta.
drop function if exists public.staff_password_login_enabled();

create or replace function private.auth_is_google() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.google_sessions g
                where g.session_id=coalesce(auth.jwt()->>'session_id','') and g.user_id=auth.uid()) $$;
revoke execute on function private.auth_is_google() from public,anon,authenticated;

create or replace function private.platform_mfa_recent() returns boolean language plpgsql stable security definer set search_path='' as $$
declare entries jsonb:=auth.jwt()->'amr'; entry jsonb;
begin
 if coalesce(auth.jwt()->>'aal','')<>'aal2' or jsonb_typeof(entries) is distinct from 'array' then return false; end if;
 for entry in select * from jsonb_array_elements(entries) loop
  if entry->>'method' in ('totp','webauthn') and coalesce((entry->>'timestamp')::numeric,0)>=extract(epoch from now())-900 then return true; end if;
 end loop;
 return false;
end $$;
revoke execute on function private.platform_mfa_recent() from public,anon,authenticated;

drop trigger if exists configuration_demo_guard on private.configuration;
drop function if exists private.configuration_demo_guard();
alter table private.configuration
  drop column if exists staff_password_login,
  drop column if exists platform_mfa_optional;
