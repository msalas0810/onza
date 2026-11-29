-- Reversión de 043: quita los pedidos anticipados. Los pedidos ya creados conservan su hora (se borra la columna) y quedan en
-- la cola con sus plazos actuales.
drop function if exists public.org_venue_preorder_save(jsonb);
drop trigger if exists orders_apply_schedule on public.orders;
drop function if exists private.orders_apply_schedule();
do $$ begin
 if to_regprocedure('private.create_order_delivery(jsonb)') is not null then
  drop function if exists private.create_order(jsonb);
  alter function private.create_order_delivery(jsonb) rename to create_order;
 end if;
end $$;
create or replace function private.auto_accept_venue(venue uuid) returns integer language plpgsql security definer set search_path='' as $$
declare v public.venues; o public.orders; preparing integer; accepted integer:=0; reason text; outcome text;
begin
 select * into v from public.venues where id=venue;
 if not found or not v.auto_accept then return 0; end if;
 perform pg_advisory_xact_lock(hashtextextended('auto-accept:'||venue::text,0));
 for o in select x.* from public.orders x join private.payments p on p.order_id=x.id
  where x.venue_id=venue and x.status='queued' order by coalesce(x.queued_at,x.created_at),x.id limit 50
 loop
  reason:=null;
  select * into v from public.venues where id=venue;
  select count(*) into preparing from public.orders where venue_id=venue and status='preparing';
  if not v.auto_accept then exit;
  elsif v.open_state<>'open' or v.paused then exit;
  elsif o.deadline<=now() then reason:='expired';
  elsif not exists(select 1 from private.payments where order_id=o.id and status='authorized') then reason:='payment_not_authorized';
  elsif exists(select 1 from public.order_items i join public.products pr on pr.id=i.product_id where i.order_id=o.id and (not pr.available or pr.archived)) then reason:='out_of_stock';
  elsif preparing>=v.auto_accept_max_preparing then reason:='preparing_full';
  end if;
  if reason is not null then
   insert into private.auto_accept_log(order_id,venue_id,outcome,reason) values(o.id,venue,'held',reason) on conflict do nothing;
   if reason='preparing_full' then exit; end if;
   continue;
  end if;
  outcome:=private.accept_order(o.id,true,jsonb_build_object('reason','auto_accept','max_preparing',v.auto_accept_max_preparing));
  if outcome='ok' then
   accepted:=accepted+1;
   insert into private.auto_accept_log(order_id,venue_id,outcome,reason) values(o.id,venue,'accepted','eligible') on conflict do nothing;
  else
   insert into private.auto_accept_log(order_id,venue_id,outcome,reason) values(o.id,venue,'held',lower(outcome)) on conflict do nothing;
  end if;
 end loop;
 return accepted;
end $$;

create or replace function private.active_order_count(venue uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.orders
 where venue_id=venue and (status in ('queued','preparing','ready') or (status='pending_authorization' and deadline>now()))
$$;
drop index if exists public.orders_scheduled_idx;
alter table public.orders drop column if exists scheduled_for;
alter table public.venues drop column if exists preorder_enabled, drop column if exists preorder_lead_minutes, drop column if exists preorder_max_hours;
