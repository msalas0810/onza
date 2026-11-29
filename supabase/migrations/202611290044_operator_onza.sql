-- 044: el operador único de la plataforma (Google + MFA) también administra economía, catálogo y moderación (/onza).
-- Antes solo entraba quien tuviera una membresía con rol `onza`; ahora esa puerta acepta también al operador, de modo que
-- el Mega Admin cubre campañas y economía sin una segunda identidad. Aditivo: la membresía `onza` sigue funcionando.
create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and private.auth_is_google()
  and (private.is_platform_operator() or exists(select 1 from public.memberships where user_id=auth.uid() and role='onza')) $$;
