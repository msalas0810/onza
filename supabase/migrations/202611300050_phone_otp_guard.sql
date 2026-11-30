-- 050 · Acceso por SMS: protección contra abuso. ADITIVA.
-- Supabase ya limita el envío y la verificación de códigos por proyecto; esto agrega límites por TELÉFONO y por IP (guardada solo
-- como hash) antes de que el servidor pida o verifique un código:
--  - envío: espera mínima de 60 s entre códigos al mismo número, 3 por número cada 10 min, 10 por número al día, 20 por IP por hora;
--  - verificación: tras 5 códigos fallidos en 10 min ese número queda bloqueado hasta que pasen.
-- Solo el rol de servicio la ejecuta. Los registros de más de dos días se borran solos.
create table private.otp_requests(
 id bigserial primary key,
 phone text not null check(phone ~ '^\+[1-9][0-9]{7,14}$'),
 ip_hash text not null check(length(ip_hash) between 16 and 128),
 kind text not null check(kind in ('send','verify_fail')),
 created_at timestamptz not null default now()
);
create index otp_requests_phone on private.otp_requests(phone,kind,created_at desc);
create index otp_requests_ip on private.otp_requests(ip_hash,kind,created_at desc);
alter table private.otp_requests enable row level security;
revoke all on private.otp_requests from public,anon,authenticated;

create function public.otp_guard(p_phone text,p_ip_hash text,p_kind text) returns text language plpgsql security definer set search_path='' as $$
declare last_send timestamptz;
begin
 if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then return 'INVALID_PHONE'; end if;
 if p_ip_hash is null or length(p_ip_hash) not between 16 and 128 then return 'INVALID_INPUT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('otp:'||p_phone,0));
 delete from private.otp_requests where created_at<now()-interval '2 days';
 if p_kind='send' then
  select max(created_at) into last_send from private.otp_requests where phone=p_phone and kind='send';
  if last_send>now()-interval '60 seconds' then return 'RESEND_TOO_SOON'; end if;
  if (select count(*) from private.otp_requests where phone=p_phone and kind='send' and created_at>now()-interval '10 minutes')>=3
     or (select count(*) from private.otp_requests where phone=p_phone and kind='send' and created_at>now()-interval '1 day')>=10
     or (select count(*) from private.otp_requests where ip_hash=p_ip_hash and kind='send' and created_at>now()-interval '1 hour')>=20
  then return 'RATE_LIMITED'; end if;
  insert into private.otp_requests(phone,ip_hash,kind) values(p_phone,p_ip_hash,'send');
  return 'OK';
 elsif p_kind='verify_check' then
  if (select count(*) from private.otp_requests where phone=p_phone and kind='verify_fail' and created_at>now()-interval '10 minutes')>=5 then return 'TOO_MANY_ATTEMPTS'; end if;
  return 'OK';
 elsif p_kind='verify_fail' then
  insert into private.otp_requests(phone,ip_hash,kind) values(p_phone,p_ip_hash,'verify_fail');
  return 'OK';
 end if;
 return 'INVALID_INPUT';
end $$;
revoke execute on function public.otp_guard(text,text,text) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function public.otp_guard(text,text,text) to service_role;
 end if;
end $$;
