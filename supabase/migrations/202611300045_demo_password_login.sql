-- Acceso con contraseña para la demo, detrás de un flag. ADITIVA (R4): dos columnas nuevas y dos funciones redefinidas.
--
-- Desde 037, el operador, las empresas y el personal de local solo entran con una sesión de Google registrada. Para la demo
-- con inversionistas hacen falta cuentas con contraseña fácil, sin depender de Google ni de un segundo factor real.
--  * `staff_password_login`: si está encendido, `private.auth_is_google()` también acepta una sesión de contraseña. Como todas
--    las puertas laborales (is_staff, is_onza, is_platform_operator, org_role, org_venue_access, org_my, org_scope) pasan por esa
--    función, una sola redefinición las abre a la vez. R1 se mantiene: una cuenta personal sigue sin membresía laboral.
--  * `platform_mfa_optional`: si está encendido, `private.platform_mfa_recent()` no exige TOTP para las acciones sensibles del
--    operador (el proyecto no tiene TOTP activado, PEN-030).
--  * Ninguno de los dos se puede encender sin `demo_enabled`: un proyecto de producción (demo apagado) no puede abrirlos.
--    Apagar `demo_enabled` con un flag encendido también falla: primero se apagan los flags.

alter table private.configuration
  add column staff_password_login boolean not null default false,
  add column platform_mfa_optional boolean not null default false;

create function private.configuration_demo_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.staff_password_login or new.platform_mfa_optional) and not new.demo_enabled then
  raise exception 'DEMO_FLAGS_REQUIRE_DEMO';
 end if;
 return new;
end $$;
create trigger configuration_demo_guard before insert or update on private.configuration
 for each row execute function private.configuration_demo_guard();

create or replace function private.auth_is_google() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select c.staff_password_login and c.demo_enabled from private.configuration c where c.id),false)
     or exists(select 1 from private.google_sessions g
                where g.session_id=coalesce(auth.jwt()->>'session_id','') and g.user_id=auth.uid()) $$;
revoke execute on function private.auth_is_google() from public,anon,authenticated;

create or replace function private.platform_mfa_recent() returns boolean language plpgsql stable security definer set search_path='' as $$
declare entries jsonb:=auth.jwt()->'amr'; entry jsonb;
begin
 if coalesce((select c.platform_mfa_optional and c.demo_enabled from private.configuration c where c.id),false) then return true; end if;
 if coalesce(auth.jwt()->>'aal','')<>'aal2' or jsonb_typeof(entries) is distinct from 'array' then return false; end if;
 for entry in select * from jsonb_array_elements(entries) loop
  if entry->>'method' in ('totp','webauthn') and coalesce((entry->>'timestamp')::numeric,0)>=extract(epoch from now())-900 then return true; end if;
 end loop;
 return false;
end $$;
revoke execute on function private.platform_mfa_recent() from public,anon,authenticated;

-- La app necesita saber si mostrar el formulario de contraseña del equipo. Solo expone el booleano, nada más.
create function public.staff_password_login_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select c.staff_password_login and c.demo_enabled from private.configuration c where c.id),false) $$;
revoke execute on function public.staff_password_login_enabled() from public;
grant execute on function public.staff_password_login_enabled() to anon,authenticated;
