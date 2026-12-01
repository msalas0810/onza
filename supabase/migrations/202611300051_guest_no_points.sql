-- 051 · Puntos solo para cuentas registradas; el invitado compra y no acumula ni canjea.
-- ADITIVA (R4): una columna con valor por defecto, una función nueva y cuerpos reemplazados con la misma firma.
-- Compatible con el frontend desplegado (045–050): no cambia firmas ni quién puede comprar (eso sigue en accounts_required y 049).
--
-- 1) public.orders.guest: lo fija el servidor al crear el pedido, según el JWT. Nunca lo envía el navegador.
-- 2) Acumular (cashback del local): toda cuenta registrada, aunque no haya completado el perfil. Una compra de invitado nunca
--    acumula, tampoco después de trasladarse a una cuenta con claim_guest_orders (049).
-- 3) Monedas y XP del juego: siguen exigiendo perfil y tampoco premian compras de invitado.
-- 4) Canjear: exige una cuenta registrada de cliente (no invitada, no del equipo). Ya no exige perfil.

alter table public.orders add column if not exists guest boolean not null default false;
comment on column public.orders.guest is 'Pedido hecho con sesión invitada. Lo fija el servidor al crear el pedido. No acumula puntos.';

create or replace function private.guard_order_customer() returns trigger language plpgsql security definer set search_path='' as $$
declare cfg private.configuration;
begin
 if exists(select 1 from public.memberships m where m.user_id=new.customer_id)
    or exists(select 1 from public.staff_accounts s where s.user_id=new.customer_id) then
  raise exception 'STAFF_CANNOT_ORDER';
 end if;
 -- 051: la marca de invitado la fija el servidor según el JWT de quien compra; el navegador no la envía.
 new.guest:=coalesce((auth.jwt()->>'is_anonymous')::boolean,false);
 select * into cfg from private.configuration where id;
 if cfg.accounts_required then
  if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'ACCOUNT_REQUIRED'; end if;
  if not exists(select 1 from public.profiles p where p.user_id=new.customer_id) then raise exception 'ONBOARDING_REQUIRED'; end if;
 end if;
 return new;
end $$;

create or replace function private.loyalty_award(p_order uuid) returns integer language plpgsql security definer set search_path='' as $$
declare
  o public.orders;
  prog public.loyalty_programs;
  redeemed_points integer;
  cash_base integer;
  granted integer;
begin
  select * into o from public.orders where id=p_order;
  if not found then return 0; end if;
  select * into prog from public.loyalty_programs where venue_id=o.venue_id for update;
  if not found or not prog.enabled then return 0; end if;
  -- 051: acumula toda cuenta registrada (con o sin perfil); una compra hecha como invitado nunca acumula.
  if o.guest then return 0; end if;
  if exists(select 1 from private.loyalty_ledger l where l.order_id=p_order and l.kind='earn') then return 0; end if;
  select coalesce(-sum(l.points),0)::integer into redeemed_points from private.loyalty_ledger l where l.order_id=p_order and l.kind='redeem';
  cash_base:=o.total_minor-redeemed_points*100;
  if o.total_minor<=0 or cash_base<=0 then return 0; end if;

  with lines as (
    select i.line_total_minor, p.category_id, i.product_id
    from public.order_items i join public.products p on p.id=i.product_id
    where i.order_id=p_order
  ), priced as (
    select l.line_total_minor, w.rule_id, w.campaign_id, w.max_points, coalesce(w.percent,prog.base_percent) as pct
    from lines l left join lateral (
      select r.id as rule_id, r.percent, r.campaign_id, r.max_points_per_order as max_points
      from public.loyalty_rules r left join public.loyalty_campaigns c on c.id=r.campaign_id
      where r.venue_id=o.venue_id and r.active
        and (r.kind='all' or (r.kind='category' and r.scope_id=l.category_id) or (r.kind='product' and r.scope_id=l.product_id))
        and (r.valid_from is null or r.valid_from<=o.created_at)
        and (r.valid_until is null or o.created_at<r.valid_until)
        and (r.weekdays is null or extract(isodow from o.created_at at time zone 'America/Costa_Rica')::integer=any(r.weekdays))
        and private.loyalty_hour_ok(r,o.created_at)
        and r.min_amount_minor<=cash_base
        and (r.campaign_id is null or (c.active and c.starts_at<=o.created_at and (c.ends_at is null or o.created_at<c.ends_at)
             and private.loyalty_campaign_issued(c.id)<c.budget_points))
      order by r.percent desc, r.campaign_id nulls last, r.id
      limit 1
    ) w on true
  ), cash_lines as (
    select rule_id, campaign_id, max_points,
      floor(floor(line_total_minor::numeric*cash_base/o.total_minor)*pct/10000)::integer as points
    from priced
  ), rule_totals as (
    select campaign_id, rule_id, max_points, sum(points)::integer as raw
    from cash_lines group by campaign_id, rule_id, max_points
  ), buckets as (
    select campaign_id, sum(case when max_points is null then raw else least(raw,max_points) end)::integer as points
    from rule_totals group by campaign_id
  ), grants as (
    select b.campaign_id,
      case when c.id is null then b.points
           else least(b.points,greatest(c.budget_points-private.loyalty_campaign_issued(c.id),0)) end as points,
      coalesce(c.funder,'venue') as funder
    from buckets b left join public.loyalty_campaigns c on c.id=b.campaign_id
  )
  insert into private.loyalty_ledger(venue_id,customer_id,order_id,kind,points,funder,campaign_id,expires_at,metadata)
  select o.venue_id,o.customer_id,p_order,'earn',g.points,g.funder,g.campaign_id,
    now()+make_interval(days=>prog.points_valid_days),
    jsonb_build_object('cash_base_minor',cash_base,'redeemed_points',redeemed_points)
  from grants g where g.points>0;

  select coalesce(sum(l.points),0)::integer into granted from private.loyalty_ledger l where l.order_id=p_order and l.kind='earn';
  return granted;
end
$$;

create or replace function private.economy_award_order(p_order uuid) returns void language plpgsql security definer set search_path='' as $$
declare o public.orders; s public.economy_settings; today integer; last_at timestamptz; base integer; cm numeric:=1; xm numeric:=1;
 v_coins integer:=0; v_xp integer:=0; new_visit boolean; limited boolean:=false;
begin
 select * into o from public.orders where id=p_order and status='delivered';
 if not found then return; end if;
 if not exists(select 1 from public.profiles where user_id=o.customer_id) then return; end if;
 -- 051: una compra hecha como invitado no da monedas ni XP, aunque después se traslade a una cuenta.
 if o.guest then return; end if;
 if exists(select 1 from private.order_rewards where order_id=p_order) then return; end if;
 select * into s from public.economy_settings;
 new_visit:=not exists(select 1 from private.venue_visits where user_id=o.customer_id and venue_id=o.venue_id);
 insert into private.venue_visits(user_id,venue_id) values(o.customer_id,o.venue_id)
  on conflict(user_id,venue_id) do update set last_visit_at=now(),visit_count=private.venue_visits.visit_count+1;
 select count(*),max(rewarded_at) into today,last_at from private.order_rewards
  where user_id=o.customer_id and reversed_at is null and (coins>0 or xp>0) and (rewarded_at at time zone 'America/Costa_Rica')::date=private.cr_today();
 if today>=s.max_rewarded_orders_per_day or (last_at is not null and last_at>now()-make_interval(mins=>s.min_minutes_between_rewarded)) then
  limited:=true;
  insert into private.economy_flags(user_id,kind,details) values(o.customer_id,'order_reward_limited',jsonb_build_object('order_id',p_order,'rewarded_today',today));
 else
  select coalesce(max(coin_multiplier),1),coalesce(max(xp_multiplier),1) into cm,xm from public.economy_campaigns
   where enabled and now() between starts_at and ends_at and (venue_id is null or venue_id=o.venue_id);
  base:=least(o.total_minor,s.max_order_reward_minor);
  v_coins:=floor((base/100)/s.crc_per_coin::numeric*cm);
  v_xp:=floor(s.xp_per_order*xm);
  v_coins:=private.coin_grant(o.customer_id,v_coins,'earn','Pedido entregado','order',p_order::text,'order:'||p_order::text,o.venue_id,true);
  v_xp:=private.xp_grant(o.customer_id,v_xp,'Pedido entregado','order',p_order::text,'order:'||p_order::text,o.venue_id,true);
 end if;
 insert into private.order_rewards(order_id,user_id,venue_id,coins,xp) values(p_order,o.customer_id,o.venue_id,v_coins,v_xp);
 if new_visit then perform private.economy_event(o.customer_id,'first_visit',o.venue_id::text,o.venue_id); end if;
 perform private.economy_achievements(o.customer_id);
end $$;

-- Quién canjea: cuenta registrada de cliente. A diferencia de economy_user (juego), no exige perfil.
create or replace function private.loyalty_user() returns uuid language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null then raise exception 'SESSION_REQUIRED'; end if;
 if coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'ACCOUNT_REQUIRED'; end if;
 if exists(select 1 from public.memberships m where m.user_id=uid) or exists(select 1 from public.staff_accounts s where s.user_id=uid) then
  raise exception 'STAFF_NOT_PLAYER';
 end if;
 return uid;
end $$;

create or replace function public.loyalty_redeem_preview(p_venue uuid,p_total_minor integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.loyalty_user(); prog public.loyalty_programs; bal integer; cap integer;
begin
 if p_total_minor is null or p_total_minor<=0 or p_total_minor>1000000000 then raise exception 'INVALID_INPUT'; end if;
 select * into prog from public.loyalty_programs where venue_id=p_venue;
 if not found or not prog.enabled or not prog.redeem_enabled or prog.redeem_max_percent=0 then return jsonb_build_object('enabled',false); end if;
 perform private.loyalty_expire(p_venue,uid);
 select coalesce(sum(l.points),0)::integer into bal from private.loyalty_ledger l where l.venue_id=p_venue and l.customer_id=uid;
 cap:=floor(p_total_minor::numeric*prog.redeem_max_percent/100/100)::integer;
 return jsonb_build_object('enabled',true,'balance',greatest(bal,0),'max_points',greatest(least(bal,cap),0),'point_minor',100,'max_percent',prog.redeem_max_percent);
end $$;

create or replace function public.loyalty_redeem_order(p_order uuid,p_points integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.loyalty_user(); o public.orders; p private.payments; prog public.loyalty_programs; bal integer; cap integer; rid uuid; remaining integer; take integer; e record;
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

revoke execute on function private.loyalty_user() from public,anon,authenticated;
revoke execute on function private.guard_order_customer(),private.loyalty_award(uuid),private.economy_award_order(uuid) from public,anon,authenticated;
revoke execute on function public.loyalty_redeem_preview(uuid,integer),public.loyalty_redeem_order(uuid,integer) from public,anon;
grant execute on function public.loyalty_redeem_preview(uuid,integer),public.loyalty_redeem_order(uuid,integer) to authenticated;
