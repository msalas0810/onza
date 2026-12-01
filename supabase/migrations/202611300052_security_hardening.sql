-- 052 · Endurecimiento de seguridad (auditoría del 2026-11-30, D-2026-11-30-09). ADITIVA (R4): funciones y políticas
-- redefinidas con la misma firma, dos funciones privadas nuevas y un dato de configuración. Sin cambios de modelo de negocio.
--
-- 1) Segundo factor del Mega Admin.
--    * `platform_mfa_recent()` deja de mirar `platform_mfa_optional`: toda acción sensible del operador exige TOTP o llave
--      verificada en los últimos 15 minutos (como diseñó 033). El flag queda retirado: la guarda impide volver a encenderlo.
--    * `is_platform_operator()`: una sesión de CONTRASEÑA (la que abre `staff_password_login` en la demo) de una cuenta que ya
--      tiene un segundo factor verificado solo cuenta como operador con `aal2`. Sin factor verificado conserva la lectura del panel
--      y la página de Seguridad para activarlo, pero no las acciones sensibles (punto anterior). Así nadie queda fuera hoy y el
--      requisito se endurece solo en cuanto el operador active su TOTP. Las sesiones de Google no cambian.
-- 2) Catálogo de locales no publicados. Productos, categorías, mapas y puntos de entrega eran legibles por cualquiera aunque el
--    local estuviera en borrador, archivado, suspendido o con su empresa inactiva. Ahora siguen la misma regla de visibilidad que
--    `venues_read` (o el personal del local). En `onza-dev` no hay locales ocultos al aplicar esta migración: no cambia nada visible.

-- ---------------------------------------------------------------------------------------------------------------------
-- 1) Segundo factor del Mega Admin
-- ---------------------------------------------------------------------------------------------------------------------

-- ¿La sesión actual es una sesión de Google registrada por el servidor (037)? A diferencia de `auth_is_google()`, no la abre el
-- flag de contraseña de la demo.
create function private.google_session_registered() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.google_sessions g
                where g.session_id=coalesce(auth.jwt()->>'session_id','') and g.user_id=auth.uid()) $$;
revoke execute on function private.google_session_registered() from public,anon,authenticated;

-- ¿La cuenta tiene un segundo factor verificado? Lee auth.mfa_factors solo si existe (las bases de prueba no lo tienen).
create function private.mfa_verified_factor(p_user uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare result boolean:=false;
begin
 if p_user is null or to_regclass('auth.mfa_factors') is null then return false; end if;
 execute 'select exists(select 1 from auth.mfa_factors f where f.user_id=$1 and f.status::text=''verified'')' into result using p_user;
 return coalesce(result,false);
end $$;
revoke execute on function private.mfa_verified_factor(uuid) from public,anon,authenticated;

create or replace function private.platform_mfa_recent() returns boolean language plpgsql stable security definer set search_path='' as $$
declare entries jsonb:=auth.jwt()->'amr'; entry jsonb;
begin
 -- 052: sin excepción de demo. `platform_mfa_optional` ya no tiene efecto.
 if coalesce(auth.jwt()->>'aal','')<>'aal2' or jsonb_typeof(entries) is distinct from 'array' then return false; end if;
 for entry in select * from jsonb_array_elements(entries) loop
  if entry->>'method' in ('totp','webauthn') and coalesce((entry->>'timestamp')::numeric,0)>=extract(epoch from now())-900 then return true; end if;
 end loop;
 return false;
end $$;
revoke execute on function private.platform_mfa_recent() from public,anon,authenticated;

create or replace function private.is_platform_operator() returns boolean language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); token_email text; account_email text; confirmed timestamptz;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return false; end if;
 if not private.auth_is_google() then return false; end if;
 -- 052: sesión de contraseña (demo) de una cuenta con segundo factor verificado → solo con aal2.
 if not private.google_session_registered() and private.mfa_verified_factor(uid)
    and coalesce(auth.jwt()->>'aal','')<>'aal2' then return false; end if;
 token_email:=lower(btrim(coalesce(auth.jwt()->>'email','')));
 if token_email='' then return false; end if;
 select lower(btrim(u.email)),u.email_confirmed_at into account_email,confirmed from auth.users u where u.id=uid;
 if account_email is null or confirmed is null or account_email<>token_email then return false; end if;
 return exists(select 1 from private.platform_operators o where o.email=account_email and o.role='super_admin');
end $$;

-- El flag queda apagado y retirado (primero se apaga: la guarda nueva rechaza encenderlo).
update private.configuration set platform_mfa_optional=false where id and platform_mfa_optional;

create or replace function private.configuration_demo_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.staff_password_login or new.platform_mfa_optional) and not new.demo_enabled then
  raise exception 'DEMO_FLAGS_REQUIRE_DEMO';
 end if;
 -- 052: el segundo factor del operador ya no es opcional en ningún entorno.
 if new.platform_mfa_optional then raise exception 'MFA_OPTIONAL_RETIRED'; end if;
 return new;
end $$;
revoke execute on function private.configuration_demo_guard() from public,anon,authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2) Catálogo: solo de locales visibles al público (o para su personal)
-- ---------------------------------------------------------------------------------------------------------------------

-- La misma regla que `venues_read` para un local dado. La ejecutan las políticas con los permisos de quien consulta.
create function private.venue_public(p_venue uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.venues v
                where v.id=p_venue and private.venue_visible(v.id,v.organization_id,v.publication_status,v.suspended_at)) $$;
revoke execute on function private.venue_public(uuid) from public;
grant execute on function private.venue_public(uuid) to anon,authenticated;

drop policy products_read on public.products;
create policy products_read on public.products for select
 using (((not archived) and (private.venue_public(venue_id) or private.is_staff(venue_id))) or private.is_staff(venue_id,true));

drop policy categories_read on public.categories;
create policy categories_read on public.categories for select
 using (private.venue_public(venue_id) or private.is_staff(venue_id));

drop policy venue_maps_read on public.venue_maps;
create policy venue_maps_read on public.venue_maps for select to anon,authenticated
 using ((status='published' and (private.venue_public(venue_id) or private.is_staff(venue_id))) or private.is_staff(venue_id,true));

drop policy delivery_spots_read on public.delivery_spots;
create policy delivery_spots_read on public.delivery_spots for select to anon,authenticated
 using ((enabled and (private.venue_public(venue_id) or private.is_staff(venue_id))) or private.is_staff(venue_id,true));

-- ---------------------------------------------------------------------------------------------------------------------
-- 3) Función de plataforma `public.rls_auto_enable()` (la crea Supabase para el event trigger `ensure_rls`, no una migración del
--    repo). El linter la marca como SECURITY DEFINER ejecutable por anon desde /rest/v1/rpc. Un event trigger no necesita que
--    quien hace el DDL tenga EXECUTE, así que se revoca a los roles de la API. Si no existe (bases de prueba), no hace nada.
-- ---------------------------------------------------------------------------------------------------------------------
do $$ begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
  execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
 end if;
end $$;
