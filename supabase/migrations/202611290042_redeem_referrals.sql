-- Fidelización: canje de puntos en el pedido y referidos. ADITIVA salvo un índice único que se redefine (ver abajo).
--
-- CANJE (sin reescribir onza_command)
--  * El cliente aplica puntos a su propio pedido mientras el cobro siga solo AUTORIZADO (antes de entregar): un punto vale ₡1 (100
--    unidades menores), con tope por local (`redeem_max_percent`, 50 % por defecto) y solo si el local lo permite.
--  * Se consumen los abonos más próximos a vencer primero (FIFO), igual que la reversa y el vencimiento. Un punto nunca se gasta dos veces.
--  * El cobro baja en ese valor: `authorized_minor` se ajusta al canjear y `captured_minor` (y la operación de captura) se reducen
--    al capturar, así el neto, la comisión, la conciliación y los reembolsos ya ven el monto real.
--  * Si el pedido se anula o vence antes de cobrar, o se reembolsa, los puntos vuelven al cliente (una sola vez por abono), con una
--    vigencia mínima de 7 días. Los puntos devueltos son un abono más (`earn` con marca `restore`).
-- REFERIDOS
--  * Cada cliente tiene un código; un cliente nuevo (sin pedidos entregados) puede aplicar UN código. Cuando su primer pedido
--    entregado alcanza el monto mínimo, ambos reciben Avatar Coins (con tope mensual por quien invita). Un reembolso revierte el premio.

alter table public.loyalty_programs
 add column redeem_enabled boolean not null default true,
 add column redeem_max_percent integer not null default 50 check(redeem_max_percent between 0 and 100);
alter table public.orders add column redeemed_minor integer not null default 0 check(redeemed_minor>=0);

-- Los abonos devueltos por un canje anulado no ocupan el cupo «un abono por pedido y campaña».
drop index if exists private.loyalty_one_earn_per_bucket;
create unique index loyalty_one_earn_per_bucket on private.loyalty_ledger(order_id,coalesce(campaign_id,'00000000-0000-0000-0000-000000000000'::uuid))
 where kind='earn' and not (metadata ? 'restore');
create unique index loyalty_one_restore on private.loyalty_ledger((metadata->>'redeem_id'),(metadata->>'earn_id')) where kind='earn' and (metadata ? 'restore');

-- Valor en dinero de lo canjeado en el pedido, descontando lo ya devuelto.
create or replace function private.order_redeemed_minor(p_order uuid) returns integer language sql stable security definer set search_path='' as $$
 select greatest(coalesce(-sum(l.points) filter (where l.kind='redeem'),0)-coalesce(sum(l.points) filter (where l.kind='earn' and l.metadata ? 'restore'),0),0)::integer*100
 from private.loyalty_ledger l where l.order_id=p_order $$;

-- ---------------------------------------------------------------------------
-- Canje
-- ---------------------------------------------------------------------------

create function public.loyalty_redeem_preview(p_venue uuid,p_total_minor integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); prog public.loyalty_programs; bal integer; cap integer;
begin
 if p_total_minor is null or p_total_minor<=0 or p_total_minor>1000000000 then raise exception 'INVALID_INPUT'; end if;
 select * into prog from public.loyalty_programs where venue_id=p_venue;
 if not found or not prog.enabled or not prog.redeem_enabled or prog.redeem_max_percent=0 then return jsonb_build_object('enabled',false); end if;
 perform private.loyalty_expire(p_venue,uid);
 select coalesce(sum(l.points),0)::integer into bal from private.loyalty_ledger l where l.venue_id=p_venue and l.customer_id=uid;
 cap:=floor(p_total_minor::numeric*prog.redeem_max_percent/100/100)::integer;
 return jsonb_build_object('enabled',true,'balance',greatest(bal,0),'max_points',greatest(least(bal,cap),0),'point_minor',100,'max_percent',prog.redeem_max_percent);
end $$;

create function public.loyalty_redeem_order(p_order uuid,p_points integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); o public.orders; p private.payments; prog public.loyalty_programs; bal integer; cap integer; rid uuid; remaining integer; take integer; e record;
begin
 if p_points is null or p_points<=0 or p_points>100000 then raise exception 'INVALID_INPUT'; end if;
 select * into o from public.orders where id=p_order for update;
 if not found or o.customer_id<>uid then raise exception 'NOT_FOUND'; end if;
 select * into p from private.payments where order_id=o.id for update;
 if not found or p.status<>'authorized' or o.status not in ('queued','preparing','ready') then raise exception 'INVALID_TRANSITION'; end if;
 if exists(select 1 from private.loyalty_ledger l where l.order_id=o.id and l.kind='redeem') then raise exception 'ALREADY_REDEEMED'; end if;
 select * into prog from public.loyalty_programs where venue_id=o.venue_id;
 if not found or not prog.enabled or not prog.redeem_enabled or prog.redeem_max_percent=0 then raise exception 'REDEEM_DISABLED'; end if;
 perform private.loyalty_lock(o.venue_id);
 perform private.loyalty_expire(o.venue_id,uid);
 cap:=floor(o.total_minor::numeric*prog.redeem_max_percent/100/100)::integer;
 if p_points>cap then raise exception 'REDEEM_LIMIT'; end if;
 select coalesce(sum(l.points),0)::integer into bal from private.loyalty_ledger l where l.venue_id=o.venue_id and l.customer_id=uid;
 if bal<p_points then raise exception 'INSUFFICIENT_POINTS'; end if;
 insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points,metadata)
 values(o.venue_id,uid,o.id,'redeem',-p_points,jsonb_build_object('max_percent',prog.redeem_max_percent)) returning id into rid;
 remaining:=p_points;
 for e in select l.id,l.points-coalesce((select sum(a.points) from private.loyalty_allocations a where a.earn_id=l.id),0) as rem
   from private.loyalty_ledger l where l.venue_id=o.venue_id and l.customer_id=uid and l.kind='earn' and l.expires_at>now() order by l.expires_at,l.created_at,l.id loop
  continue when e.rem<=0;
  take:=least(e.rem,remaining);
  insert into private.loyalty_allocations(consumer_id,earn_id,points) values(rid,e.id,take);
  remaining:=remaining-take;
  exit when remaining=0;
 end loop;
 if remaining>0 then raise exception 'INSUFFICIENT_POINTS'; end if;
 update private.payments set authorized_minor=greatest(o.total_minor-p_points*100,0) where id=p.id;
 update public.orders set redeemed_minor=p_points*100 where id=o.id;
 perform private.event(o,'points_redeemed',null,jsonb_build_object('points',p_points,'value_minor',p_points*100));
 return jsonb_build_object('points',p_points,'value_minor',p_points*100,'payable_minor',greatest(o.total_minor-p_points*100,0));
end $$;

-- Devuelve los puntos de un canje (una sola vez por abono): pedido anulado o vencido antes de cobrar, o reembolsado.
create function private.loyalty_restore_redeem(p_order uuid) returns integer language plpgsql security definer set search_path='' as $$
declare v uuid; r record; a record; e private.loyalty_ledger; n integer:=0; got integer;
begin
 select venue_id into v from public.orders where id=p_order;
 if not found then return 0; end if;
 perform private.loyalty_lock(v);
 for r in select l.id,l.venue_id,l.customer_id from private.loyalty_ledger l where l.order_id=p_order and l.kind='redeem' loop
  for a in select al.earn_id,al.points from private.loyalty_allocations al where al.consumer_id=r.id loop
   select * into e from private.loyalty_ledger where id=a.earn_id;
   insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points,funder,campaign_id,expires_at,metadata)
   values(r.venue_id,r.customer_id,p_order,'earn',a.points,e.funder,e.campaign_id,greatest(e.expires_at,now()+interval '7 days'),jsonb_build_object('restore',true,'redeem_id',r.id,'earn_id',a.earn_id))
   on conflict do nothing;
   get diagnostics got=row_count;
   n:=n+got;
  end loop;
 end loop;
 if n>0 then update public.orders set redeemed_minor=0 where id=p_order; end if;
 return n;
end $$;

create function private.loyalty_on_order_release() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from private.payments p where p.order_id=new.id and p.status='captured') then return null; end if;
 perform private.loyalty_restore_redeem(new.id);
 return null;
end $$;
create trigger zz_loyalty_redeem_release after update of status on public.orders for each row
 when (new.status in ('canceled','expired') and old.status in ('pending_authorization','queued','preparing','ready'))
 execute function private.loyalty_on_order_release();

create function private.loyalty_on_payment_refund() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.loyalty_restore_redeem(new.order_id);
 return null;
end $$;
create trigger zz_loyalty_redeem_refund after update of status on private.payments for each row
 when (new.status='refunded' and old.status is distinct from 'refunded') execute function private.loyalty_on_payment_refund();

-- El cobro es el total del pedido menos lo canjeado: se ajusta la captura y su operación (solo si traen el total completo).
create function private.payment_net_of_redeem() returns trigger language plpgsql security definer set search_path='' as $$
declare total integer; red integer;
begin
 select o.total_minor into total from public.orders o where o.id=new.order_id;
 red:=private.order_redeemed_minor(new.order_id);
 if red>0 and new.captured_minor=total then new.captured_minor:=greatest(total-red,0); end if;
 return new;
end $$;
create trigger a_payments_net_of_redeem before update of captured_minor on private.payments for each row
 when (new.captured_minor is distinct from old.captured_minor and new.captured_minor>0) execute function private.payment_net_of_redeem();

create function private.payment_op_net_of_redeem() returns trigger language plpgsql security definer set search_path='' as $$
declare total integer; red integer;
begin
 if new.type='capture' then
  select o.total_minor into total from private.payments p join public.orders o on o.id=p.order_id where p.id=new.payment_id;
  select private.order_redeemed_minor(p.order_id) into red from private.payments p where p.id=new.payment_id;
  if red>0 and new.amount_minor=total then new.amount_minor:=greatest(total-red,0); end if;
 end if;
 return new;
end $$;
create trigger a_payment_ops_net_of_redeem before insert on private.payment_operations for each row execute function private.payment_op_net_of_redeem();

-- Ajustes del canje por local (administración del local).
create function public.loyalty_redeem_settings_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare venue uuid; pct integer; flag boolean; prog public.loyalty_programs;
begin
 if auth.uid() is null then raise exception 'NOT_AUTHORIZED'; end if;
 begin venue:=(input->>'venueId')::uuid; exception when others then raise exception 'INVALID_INPUT'; end;
 if not private.is_staff(venue,true) then raise exception 'NOT_AUTHORIZED'; end if;
 if jsonb_typeof(input->'redeemEnabled')<>'boolean' or jsonb_typeof(input->'redeemMaxPercent')<>'number' then raise exception 'INVALID_INPUT'; end if;
 flag:=(input->>'redeemEnabled')::boolean;
 if (input->>'redeemMaxPercent')::numeric<>trunc((input->>'redeemMaxPercent')::numeric) then raise exception 'INVALID_INPUT'; end if;
 pct:=(input->>'redeemMaxPercent')::integer;
 if pct not between 0 and 100 then raise exception 'INVALID_INPUT'; end if;
 perform private.loyalty_lock(venue);
 update public.loyalty_programs set redeem_enabled=flag,redeem_max_percent=pct,version=version+1,updated_at=now() where venue_id=venue returning * into prog;
 return to_jsonb(prog);
end $$;

-- ---------------------------------------------------------------------------
-- Referidos
-- ---------------------------------------------------------------------------

alter table public.economy_settings
 add column referral_referrer_coins integer not null default 100 check(referral_referrer_coins between 0 and 100000),
 add column referral_referred_coins integer not null default 50 check(referral_referred_coins between 0 and 100000),
 add column referral_min_order_minor integer not null default 300000 check(referral_min_order_minor>=0),
 add column referral_monthly_cap integer not null default 10 check(referral_monthly_cap between 0 and 1000);

create table private.referral_codes(
 user_id uuid primary key references auth.users(id) on delete cascade,
 code text not null unique check(code ~ '^[A-HJ-NP-Z2-9]{8}$'),
 created_at timestamptz not null default now()
);
create table private.referrals(
 referred_id uuid primary key references auth.users(id) on delete cascade,
 referrer_id uuid not null references auth.users(id) on delete cascade,
 code text not null,
 status text not null default 'pending' check(status in ('pending','rewarded','void')),
 created_at timestamptz not null default now(),
 rewarded_at timestamptz,
 order_id uuid references public.orders(id),
 referrer_coins integer not null default 0,
 referred_coins integer not null default 0,
 note text,
 check(referrer_id<>referred_id)
);
create index referrals_referrer on private.referrals(referrer_id,status);
alter table private.referral_codes enable row level security;
alter table private.referrals enable row level security;
revoke all on private.referral_codes,private.referrals from public,anon,authenticated;

create function public.referral_my() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); c text; alphabet text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; tries integer:=0; s public.economy_settings; applied private.referrals;
begin
 select code into c from private.referral_codes where user_id=uid;
 while c is null and tries<20 loop
  tries:=tries+1;
  c:=(select string_agg(substr(alphabet,1+floor(random()*32)::integer,1),'') from generate_series(1,8));
  begin insert into private.referral_codes(user_id,code) values(uid,c); exception when unique_violation then c:=null; select code into c from private.referral_codes where user_id=uid; end;
 end loop;
 if c is null then raise exception 'CONNECTION_ERROR'; end if;
 select * into s from public.economy_settings;
 select * into applied from private.referrals where referred_id=uid;
 return jsonb_build_object('code',c,'referrer_coins',s.referral_referrer_coins,'referred_coins',s.referral_referred_coins,'min_order_minor',s.referral_min_order_minor,
  'invited',(select count(*) from private.referrals where referrer_id=uid),
  'rewarded',(select count(*) from private.referrals where referrer_id=uid and status='rewarded'),
  'coins_earned',coalesce((select sum(referrer_coins) from private.referrals where referrer_id=uid and status='rewarded'),0),
  'applied',case when applied.referred_id is null then null else jsonb_build_object('status',applied.status,'coins',applied.referred_coins,
     'by',(select '@'||p.username from public.profiles p where p.user_id=applied.referrer_id)) end);
end $$;

create function public.referral_apply(p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); c text:=upper(btrim(coalesce(p_code,''))); rc private.referral_codes;
begin
 if c !~ '^[A-HJ-NP-Z2-9]{8}$' then raise exception 'INVALID_CODE'; end if;
 select * into rc from private.referral_codes where code=c;
 if not found then raise exception 'INVALID_CODE'; end if;
 if rc.user_id=uid then raise exception 'REFERRAL_SELF'; end if;
 if exists(select 1 from private.referrals where referred_id=uid) then raise exception 'ALREADY_REFERRED'; end if;
 if exists(select 1 from public.orders o where o.customer_id=uid and o.status='delivered') then raise exception 'NOT_NEW_CUSTOMER'; end if;
 insert into private.referrals(referred_id,referrer_id,code) values(uid,rc.user_id,c);
 return jsonb_build_object('status','pending');
end $$;

create function private.referral_on_delivered() returns trigger language plpgsql security definer set search_path='' as $$
declare rf private.referrals; s public.economy_settings; rewarded_30d integer; a integer; b integer;
begin
 begin
  select * into rf from private.referrals where referred_id=new.customer_id and status='pending' for update;
  if not found then return null; end if;
  select * into s from public.economy_settings;
  if new.total_minor<s.referral_min_order_minor then return null; end if;
  select count(*) into rewarded_30d from private.referrals where referrer_id=rf.referrer_id and status='rewarded' and rewarded_at>now()-interval '30 days';
  if rewarded_30d>=s.referral_monthly_cap then
   update private.referrals set status='void',note='Tope mensual de referidos alcanzado',rewarded_at=now(),order_id=new.id where referred_id=rf.referred_id;
   return null;
  end if;
  a:=private.coin_grant(rf.referrer_id,s.referral_referrer_coins,'earn','Referido: tu amigo hizo su primer pedido','referral',rf.referred_id::text,'referral:'||rf.referred_id::text);
  b:=private.coin_grant(rf.referred_id,s.referral_referred_coins,'earn','Bienvenida por tu código de referido','referral',rf.referred_id::text,'referral-bonus:'||rf.referred_id::text);
  update private.referrals set status='rewarded',rewarded_at=now(),order_id=new.id,referrer_coins=a,referred_coins=b where referred_id=rf.referred_id;
 exception when others then
  insert into private.economy_flags(user_id,kind,details) values(new.customer_id,'trigger_error',jsonb_build_object('fn','referral_on_delivered','order_id',new.id,'sqlstate',sqlstate,'message',sqlerrm));
 end;
 return null;
end $$;
create trigger referral_order_delivered after update of status on public.orders for each row
 when (new.status='delivered' and old.status is distinct from 'delivered') execute function private.referral_on_delivered();

-- Un reembolso del pedido que dio el premio lo revierte.
create function private.referral_on_refund() returns trigger language plpgsql security definer set search_path='' as $$
declare rf private.referrals;
begin
 begin
  select * into rf from private.referrals where order_id=new.order_id and status='rewarded' for update;
  if not found then return null; end if;
  perform private.coin_revoke(rf.referrer_id,rf.referrer_coins,'Referido revertido por reembolso','referral',rf.referred_id::text,'referral-revoke:'||rf.referred_id::text);
  perform private.coin_revoke(rf.referred_id,rf.referred_coins,'Bienvenida revertida por reembolso','referral',rf.referred_id::text,'referral-bonus-revoke:'||rf.referred_id::text);
  update private.referrals set status='void',note='Pedido reembolsado' where referred_id=rf.referred_id;
 exception when others then
  insert into private.economy_flags(user_id,kind,details) values(rf.referrer_id,'trigger_error',jsonb_build_object('fn','referral_on_refund','order_id',new.order_id,'sqlstate',sqlstate,'message',sqlerrm));
 end;
 return null;
end $$;
create trigger zz_referral_refund after update of status on private.payments for each row
 when (new.status='refunded' and old.status is distinct from 'refunded') execute function private.referral_on_refund();

-- Valores del premio de referidos (administración global de Onza).
create function public.economy_referral_settings_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a integer; b integer; m integer; cap integer;
begin
 if not private.is_onza() then raise exception 'NOT_AUTHORIZED'; end if;
 a:=private.in_int(input,'referrerCoins',0,100000); b:=private.in_int(input,'referredCoins',0,100000);
 m:=private.in_int(input,'minOrderMinor',0,1000000000); cap:=private.in_int(input,'monthlyCap',0,1000);
 update public.economy_settings set referral_referrer_coins=a,referral_referred_coins=b,referral_min_order_minor=m,referral_monthly_cap=cap,updated_at=now(),updated_by=auth.uid() where id;
 return jsonb_build_object('referrer_coins',a,'referred_coins',b,'min_order_minor',m,'monthly_cap',cap);
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('loyalty_redeem_preview','loyalty_redeem_order','loyalty_redeem_settings_save','referral_my','referral_apply','economy_referral_settings_save') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('loyalty_restore_redeem','loyalty_on_order_release','loyalty_on_payment_refund','payment_net_of_redeem','payment_op_net_of_redeem','referral_on_delivered','referral_on_refund') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;
