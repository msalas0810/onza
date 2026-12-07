-- 060 · Cuentas de cliente: nombre y apellido, teléfono opcional, ingreso con @usuario y límites contra fuerza bruta. ADITIVA (R4).
-- - profiles gana first_name y last_name (nulos en cuentas viejas; full_name se sigue escribiendo, compuesto, para quien lo lee).
-- - phone_country/phone_e164 dejan de ser obligatorios: el alta pide nombre, apellido, @usuario y fecha de nacimiento. Quien ya
--   tiene teléfono lo conserva; el código anterior (que siempre lo manda) sigue funcionando igual.
-- - complete_onboarding acepta {firstName,lastName} además de {fullName}, y una carrera en el índice único devuelve USERNAME_TAKEN.
-- - username_available(): disponibilidad en vivo para el formulario (solo cuentas con sesión, no invitados; con límite).
-- - login_email_for_username() y password_login_guard(): SOLO service_role. Las usa /api/auth/password para resolver un
--   @usuario en el servidor sin revelar si existe y para frenar intentos repetidos. Nunca devuelve cuentas de equipo ni del operador.

alter table public.profiles
  add column if not exists first_name text check (first_name is null or length(btrim(first_name)) between 1 and 60),
  add column if not exists last_name text check (last_name is null or length(btrim(last_name)) between 1 and 60);
alter table public.profiles alter column phone_country drop not null;
alter table public.profiles alter column phone_e164 drop not null;

create or replace function public.complete_onboarding(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 fn text; ln text; nm text; un text; cc text; nat text; e164 text; bd date; tv text; pv text;
 p public.profiles;
begin
 if uid is null then raise exception 'SESSION_REQUIRED'; end if;
 if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'NOT_AUTHORIZED'; end if;
 if exists(select 1 from public.memberships m where m.user_id=uid) then raise exception 'STAFF_ACCOUNT'; end if;
 if input is null or jsonb_typeof(input)<>'object' then raise exception 'INVALID_PROFILE'; end if;
 fn:=nullif(regexp_replace(btrim(coalesce(input->>'firstName','')),'\s+',' ','g'),'');
 ln:=nullif(regexp_replace(btrim(coalesce(input->>'lastName','')),'\s+',' ','g'),'');
 if fn is not null or ln is not null then
  if fn is null or ln is null or length(fn)>60 or length(ln)>60 then raise exception 'INVALID_NAME'; end if;
  nm:=fn||' '||ln;
 else
  nm:=btrim(coalesce(input->>'fullName',''));
 end if;
 un:=lower(btrim(coalesce(input->>'username','')));
 cc:=btrim(coalesce(input->>'phoneCountry',''));
 nat:=regexp_replace(coalesce(input->>'phone',''),'[^0-9]','','g');
 tv:=coalesce(input->>'termsVersion',''); pv:=coalesce(input->>'privacyVersion','');
 if length(nm) not between 2 and 100 then raise exception 'INVALID_NAME'; end if;
 if un !~ '^[a-z0-9_.]{3,20}$' then raise exception 'INVALID_USERNAME'; end if;
 -- Teléfono opcional: sin número no se guarda; con número, mismas reglas que antes.
 if nat='' then
  cc:=null; e164:=null;
 else
  if cc !~ '^\+[0-9]{1,3}$' then raise exception 'INVALID_PHONE'; end if;
  e164:=cc||nat;
  if e164 !~ '^\+[0-9]{8,15}$' then raise exception 'INVALID_PHONE'; end if;
 end if;
 begin bd:=(input->>'birthDate')::date; exception when others then raise exception 'INVALID_BIRTH_DATE'; end;
 if bd is null or bd>current_date or bd<date '1900-01-01' then raise exception 'INVALID_BIRTH_DATE'; end if;
 if bd>(current_date-interval '18 years')::date then raise exception 'UNDERAGE'; end if;
 if tv='' or pv='' or length(tv)>40 or length(pv)>40 or (input->>'accepted') is distinct from 'true' then raise exception 'TERMS_REQUIRED'; end if;
 if exists(select 1 from public.profiles x where lower(x.username)=un and x.user_id<>uid) then raise exception 'USERNAME_TAKEN'; end if;
 begin
  insert into public.profiles(user_id,full_name,first_name,last_name,username,phone_country,phone_e164,birth_date,terms_version,privacy_version,terms_accepted_at,news_opt_in,offers_opt_in)
  values(uid,nm,fn,ln,un,cc,e164,bd,tv,pv,now(),coalesce((input->>'news')='true',false),coalesce((input->>'offers')='true',false))
  on conflict(user_id) do update set full_name=excluded.full_name,first_name=excluded.first_name,last_name=excluded.last_name,username=excluded.username,
   phone_country=coalesce(excluded.phone_country,public.profiles.phone_country),phone_e164=coalesce(excluded.phone_e164,public.profiles.phone_e164),
   birth_date=excluded.birth_date,terms_version=excluded.terms_version,privacy_version=excluded.privacy_version,terms_accepted_at=excluded.terms_accepted_at,
   news_opt_in=excluded.news_opt_in,offers_opt_in=excluded.offers_opt_in,updated_at=now()
  returning * into p;
 exception when unique_violation then
  -- Dos personas eligieron el mismo @usuario al mismo tiempo: gana la primera y la otra recibe el mismo error que el chequeo previo.
  raise exception 'USERNAME_TAKEN';
 end;
 return jsonb_build_object('onboarded',true,'username',p.username);
end $$;

-- Disponibilidad de @usuario mientras se escribe. Solo cuentas con sesión (no invitados) y como mucho 60 consultas cada 10 minutos.
create table if not exists private.username_checks(
 id bigserial primary key,
 user_id uuid not null,
 created_at timestamptz not null default now()
);
create index if not exists username_checks_user on private.username_checks(user_id,created_at desc);
alter table private.username_checks enable row level security;
revoke all on private.username_checks from public,anon,authenticated;

create or replace function public.username_available(p_username text) returns text language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); un text:=lower(btrim(coalesce(p_username,'')));
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'SESSION_REQUIRED'; end if;
 if un !~ '^[a-z0-9_.]{3,20}$' then return 'INVALID'; end if;
 delete from private.username_checks where created_at<now()-interval '1 day';
 if (select count(*) from private.username_checks where user_id=uid and created_at>now()-interval '10 minutes')>=60 then return 'RATE_LIMITED'; end if;
 insert into private.username_checks(user_id) values(uid);
 if exists(select 1 from public.profiles x where lower(x.username)=un and x.user_id<>uid) then return 'TAKEN'; end if;
 return 'AVAILABLE';
end $$;
revoke execute on function public.username_available(text) from public,anon;
grant execute on function public.username_available(text) to authenticated;

-- Correo de una cuenta PERSONAL por su @usuario. Nunca de equipo, empresa ni operador: esas cuentas entran por su propio camino.
create or replace function public.login_email_for_username(p_username text) returns text language sql stable security definer set search_path='' as $$
 select u.email from public.profiles p join auth.users u on u.id=p.user_id
  where lower(p.username)=lower(btrim(coalesce(p_username,'')))
   and u.email is not null
   and not exists(select 1 from public.memberships m where m.user_id=u.id)
   and not exists(select 1 from public.org_memberships o where o.user_id=u.id)
   and not exists(select 1 from private.platform_operators po where po.email=lower(u.email))
  limit 1
$$;

-- Intentos de ingreso con contraseña. Identificador e IP llegan como hash (el servidor nunca guarda el texto).
-- 'check': TOO_MANY_ATTEMPTS con 8 fallos del mismo identificador o 30 de la misma IP en 15 minutos. 'fail': registra un fallo.
create table if not exists private.login_attempts(
 id bigserial primary key,
 identifier_hash text not null check(length(identifier_hash) between 16 and 128),
 ip_hash text not null check(length(ip_hash) between 16 and 128),
 created_at timestamptz not null default now()
);
create index if not exists login_attempts_identifier on private.login_attempts(identifier_hash,created_at desc);
create index if not exists login_attempts_ip on private.login_attempts(ip_hash,created_at desc);
alter table private.login_attempts enable row level security;
revoke all on private.login_attempts from public,anon,authenticated;

create or replace function public.password_login_guard(p_identifier_hash text,p_ip_hash text,p_kind text) returns text language plpgsql security definer set search_path='' as $$
begin
 if p_identifier_hash is null or length(p_identifier_hash) not between 16 and 128 or p_ip_hash is null or length(p_ip_hash) not between 16 and 128 then return 'INVALID_INPUT'; end if;
 if p_kind='check' then
  if (select count(*) from private.login_attempts where identifier_hash=p_identifier_hash and created_at>now()-interval '15 minutes')>=8
     or (select count(*) from private.login_attempts where ip_hash=p_ip_hash and created_at>now()-interval '15 minutes')>=30
  then return 'TOO_MANY_ATTEMPTS'; end if;
  return 'OK';
 elsif p_kind='fail' then
  delete from private.login_attempts where created_at<now()-interval '1 day';
  insert into private.login_attempts(identifier_hash,ip_hash) values(p_identifier_hash,p_ip_hash);
  return 'OK';
 end if;
 return 'INVALID_INPUT';
end $$;

revoke execute on function public.login_email_for_username(text) from public,anon,authenticated;
revoke execute on function public.password_login_guard(text,text,text) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function public.login_email_for_username(text) to service_role;
  grant execute on function public.password_login_guard(text,text,text) to service_role;
 end if;
end $$;
