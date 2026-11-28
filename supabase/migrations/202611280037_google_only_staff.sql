-- Google como único acceso para Negocios y Mega Admin (continúa 036). Redefine 3 funciones (con reversión), agrega 1 tabla y 3 RPC de servidor.
--
-- Qué es una «sesión de Google»: una sesión que el backend de Onza registró DESPUÉS de verificar el ID token de Google
-- (firma, emisor, audiencia, vigencia, nonce y correo verificado). El registro guarda el `session_id` del token de Supabase.
-- Una sesión de contraseña, de enlace por correo o de cualquier otro método tiene otro session_id y NO está registrada,
-- aunque la cuenta sea la misma. (El claim app_metadata.provider no sirve: el servidor de autenticación lo reescribe a
-- `email` al emitir la sesión; se comprobó contra onza-dev.)
--  1) `private.auth_is_google()` = el session_id del token está registrado para ese usuario.
--  2) El personal de local heredado (`is_staff`, `is_onza`) exige sesión de Google: no quedan accesos por contraseña.
--  3) `public.business_login_allowed(correo)`: solo servidor. Negocios abre sesión únicamente a quien ya tiene membresía de
--     empresa o de local, o una invitación pendiente; no crea cuentas para nadie más.
--  4) `register_google_session` y `auth_user_id_by_email`: solo servidor (service_role).

create table private.google_sessions(
 session_id text primary key check(length(session_id) between 1 and 80),
 user_id uuid not null,
 google_sub text,
 created_at timestamptz not null default now()
);
create index google_sessions_user on private.google_sessions(user_id);
alter table private.google_sessions enable row level security;
revoke all on private.google_sessions from public,anon,authenticated;

create or replace function private.auth_is_google() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.google_sessions g
                where g.session_id=coalesce(auth.jwt()->>'session_id','') and g.user_id=auth.uid()) $$;

create function public.register_google_session(p_session text,p_user uuid,p_sub text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_session is null or length(p_session) not between 8 and 80 or p_user is null then raise exception 'INVALID_INPUT'; end if;
 delete from private.google_sessions where created_at<now()-interval '90 days';
 insert into private.google_sessions(session_id,user_id,google_sub) values(p_session,p_user,left(coalesce(p_sub,''),64))
 on conflict(session_id) do nothing;
end $$;

create function public.auth_user_id_by_email(p_email text) returns uuid language sql stable security definer set search_path='' as $$
 select u.id from auth.users u where lower(btrim(u.email))=lower(btrim(p_email)) limit 1 $$;

create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and private.auth_is_google()
  and exists(select 1 from public.memberships where user_id=auth.uid() and role='onza') $$;

create or replace function private.is_staff(v uuid,admin_only boolean default false) returns boolean language sql stable security definer set search_path='' as $$
  select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false
    and private.auth_is_google()
    and not private.password_change_pending()
    and (private.is_onza() or exists(select 1 from public.memberships m where m.user_id=auth.uid() and m.venue_id=v and (not admin_only or m.role in ('admin','onza'))))
$$;

create function public.business_login_allowed(p_email text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u join public.org_memberships m on m.user_id=u.id and m.status='active'
                where lower(btrim(u.email))=lower(btrim(p_email)))
     or exists(select 1 from auth.users u join public.memberships m on m.user_id=u.id
                where lower(btrim(u.email))=lower(btrim(p_email)))
     or exists(select 1 from public.org_invitations i
                where i.email=lower(btrim(p_email)) and i.accepted_at is null and i.revoked_at is null and i.expires_at>now()) $$;
revoke execute on function public.business_login_allowed(text),public.register_google_session(text,uuid,text),public.auth_user_id_by_email(text)
 from public,anon,authenticated;
revoke execute on function private.auth_is_google() from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function public.business_login_allowed(text),public.register_google_session(text,uuid,text),public.auth_user_id_by_email(text) to service_role;
 end if;
end $$;
