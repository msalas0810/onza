-- Reversión de 052: vuelven las políticas de catálogo previas, la guarda de 045 (con 047), `platform_mfa_recent` de 045 e
-- `is_platform_operator` de 036. El valor de `platform_mfa_optional` NO se restaura (queda apagado): encenderlo es una decisión.

drop policy if exists delivery_spots_read on public.delivery_spots;
create policy delivery_spots_read on public.delivery_spots for select to anon,authenticated
 using (enabled or private.is_staff(venue_id, true));

drop policy if exists venue_maps_read on public.venue_maps;
create policy venue_maps_read on public.venue_maps for select to anon,authenticated
 using (status='published' or private.is_staff(venue_id, true));

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select using (true);

drop policy if exists products_read on public.products;
create policy products_read on public.products for select using ((not archived) or private.is_staff(venue_id, true));

drop function if exists private.venue_public(uuid);

create or replace function private.configuration_demo_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if (new.staff_password_login or new.platform_mfa_optional) and not new.demo_enabled then
  raise exception 'DEMO_FLAGS_REQUIRE_DEMO';
 end if;
 return new;
end $$;
revoke execute on function private.configuration_demo_guard() from public,anon,authenticated;

create or replace function private.is_platform_operator() returns boolean language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); token_email text; account_email text; confirmed timestamptz;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return false; end if;
 if not private.auth_is_google() then return false; end if;
 token_email:=lower(btrim(coalesce(auth.jwt()->>'email','')));
 if token_email='' then return false; end if;
 select lower(btrim(u.email)),u.email_confirmed_at into account_email,confirmed from auth.users u where u.id=uid;
 if account_email is null or confirmed is null or account_email<>token_email then return false; end if;
 return exists(select 1 from private.platform_operators o where o.email=account_email and o.role='super_admin');
end $$;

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

drop function if exists private.mfa_verified_factor(uuid);
drop function if exists private.google_session_registered();

-- 3) Vuelve el permiso por defecto de la función de plataforma `rls_auto_enable` (si existe).
do $$ begin
 if to_regprocedure('public.rls_auto_enable()') is not null then
  execute 'grant execute on function public.rls_auto_enable() to public, anon, authenticated';
 end if;
end $$;
