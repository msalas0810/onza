-- Reversión de 037: vuelve auth_is_google a la definición de 036, is_onza a la de 003, is_staff a la de 011; quita los RPC y la tabla.
drop function if exists public.business_login_allowed(text);
drop function if exists public.register_google_session(text,uuid,text);
drop function if exists public.auth_user_id_by_email(text);

create or replace function private.is_staff(v uuid,admin_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
    and not private.password_change_pending()
    and (private.is_onza() or exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.venue_id=v and (not admin_only or m.role in ('admin','onza'))))
$$;

create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and exists(select 1 from public.memberships where user_id=auth.uid() and role='onza')$$;

create or replace function private.auth_is_google() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->'app_metadata'->>'provider','')='google' $$;

drop table if exists private.google_sessions;
