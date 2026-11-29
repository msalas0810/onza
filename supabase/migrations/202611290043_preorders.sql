-- 043: pedidos anticipados. Aditivo (R4): columnas nuevas con valores que dejan todo como estaba (el local no los ofrece),
-- un envoltorio de private.create_order (el de 026 pasa a llamarse create_order_delivery y queda intacto), un disparador de
-- orders y reemplazos mínimos de auto_accept_venue y active_order_count. onza_command no cambia.
--   * El cliente elige una hora de retiro entre «ahora + anticipación» y «ahora + ventana máxima» del local.
--   * El pedido nace con el mismo flujo (pago autorizado, pasa a la cola) pero la cola lo trata como «Programado»:
--     entra a la cola del equipo (queued_at) a la hora de retiro menos la anticipación, y recién ahí corre su plazo de
--     aceptación; la aceptación automática y el cupo del local lo ignoran antes de esa hora.
alter table public.venues
  add column preorder_enabled boolean not null default false,
  add column preorder_lead_minutes integer not null default 15 check (preorder_lead_minutes between 5 and 120),
  add column preorder_max_hours integer not null default 24 check (preorder_max_hours between 1 and 72);
alter table public.orders add column scheduled_for timestamptz;
create index orders_scheduled_idx on public.orders(venue_id,scheduled_for) where scheduled_for is not null;

-- Envoltorio: valida scheduledFor y lo pasa al disparador por una variable local de la transacción.
alter function private.create_order(jsonb) rename to create_order_delivery;
create function private.create_order(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); key text:=input->>'idempotencyKey'; vid uuid; v public.venues; at timestamptz; result jsonb;
begin
 if not (input ? 'scheduledFor') or input->'scheduledFor'='null'::jsonb then return private.create_order_delivery(input); end if;
 if jsonb_typeof(input->'scheduledFor')<>'string' then raise exception 'INVALID_INPUT'; end if;
 -- Un reintento con la misma clave lo resuelve el pedido original, sin revalidar la hora.
 if key is not null and exists(select 1 from private.commands where actor_id=uid and command_key=key) then
  return private.create_order_delivery(input);
 end if;
 begin at:=(input->>'scheduledFor')::timestamptz; exception when others then raise exception 'INVALID_INPUT'; end;
 begin vid:=(input->>'venueId')::uuid; exception when others then vid:=null; end;
 select * into v from public.venues where id=vid;
 if not found then return private.create_order_delivery(input); end if;
 if not v.preorder_enabled then raise exception 'PREORDER_UNAVAILABLE'; end if;
 if at<now()+make_interval(mins=>v.preorder_lead_minutes) or at>now()+make_interval(hours=>v.preorder_max_hours) then raise exception 'SCHEDULE_INVALID'; end if;
 perform set_config('onza.scheduled_for',at::text,true);
 begin
  result:=private.create_order_delivery(input);
 exception when others then
  perform set_config('onza.scheduled_for','',true);
  raise;
 end;
 perform set_config('onza.scheduled_for','',true);
 return result;
end $$;

revoke execute on function private.create_order(jsonb) from public,anon,authenticated;

create function private.orders_apply_schedule() returns trigger language plpgsql security definer set search_path='' as $$
declare at timestamptz; lead integer;
begin
 begin at:=nullif(current_setting('onza.scheduled_for',true),'')::timestamptz; exception when others then at:=null; end;
 if at is null then return new; end if;
 select preorder_lead_minutes into lead from public.venues where id=new.venue_id;
 new.scheduled_for:=at;
 if new.status='queued' then
  new.queued_at:=at-make_interval(mins=>coalesce(lead,15));
  new.deadline:=new.queued_at+private.accept_window();
 end if;
 return new;
end $$;
create trigger orders_apply_schedule before insert on public.orders for each row execute function private.orders_apply_schedule();
revoke execute on function private.orders_apply_schedule() from public,anon,authenticated;

-- Aceptación automática: igual que 019 pero sin adelantar pedidos programados que todavía no entran a la cola.
create or replace function private.auto_accept_venue(venue uuid) returns integer language plpgsql security definer set search_path='' as $$
declare v public.venues; o public.orders; preparing integer; accepted integer:=0; reason text; outcome text;
begin
 select * into v from public.venues where id=venue;
 if not found or not v.auto_accept then return 0; end if;
 perform pg_advisory_xact_lock(hashtextextended('auto-accept:'||venue::text,0));
 for o in select x.* from public.orders x join private.payments p on p.order_id=x.id
  where x.venue_id=venue and x.status='queued' and coalesce(x.queued_at,x.created_at)<=now() order by coalesce(x.queued_at,x.created_at),x.id limit 50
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

-- El cupo del local no cuenta un pedido programado hasta que entra a la cola.
create or replace function private.active_order_count(venue uuid) returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from public.orders
 where venue_id=venue and ((status='queued' and coalesce(queued_at,created_at)<=now()) or status in ('preparing','ready') or (status='pending_authorization' and deadline>now()))
$$;

-- Administración: el gerente del local enciende los pedidos anticipados y fija anticipación y ventana.
create function public.org_venue_preorder_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare ven uuid:=private.in_uuid(input,'venueId'); meta jsonb:=coalesce(input->'meta','{}'); org uuid; en boolean; lead integer; hrs integer; v public.venues;
begin
 select organization_id into org from public.venues where id=ven;
 if org is null or not private.org_venue_access(ven,array['owner','admin','venue_manager','ops_manager']) then raise exception 'NOT_FOUND'; end if;
 if not private.org_active(org) then raise exception 'ORGANIZATION_NOT_ACTIVE'; end if;
 if jsonb_typeof(input->'enabled')<>'boolean' then raise exception 'INVALID_INPUT'; end if;
 en:=(input->>'enabled')::boolean;
 lead:=private.in_int(input,'leadMinutes',5,120);
 hrs:=private.in_int(input,'maxHours',1,72);
 update public.venues set preorder_enabled=en,preorder_lead_minutes=lead,preorder_max_hours=hrs where id=ven returning * into v;
 perform private.audit('venue.preorder','venue',ven::text,org,ven,jsonb_build_object('enabled',en,'lead',lead,'hours',hrs),meta);
 return jsonb_build_object('enabled',v.preorder_enabled,'leadMinutes',v.preorder_lead_minutes,'maxHours',v.preorder_max_hours);
exception when check_violation or invalid_text_representation then raise exception 'INVALID_INPUT';
end $$;
revoke execute on function public.org_venue_preorder_save(jsonb) from public,anon;
grant execute on function public.org_venue_preorder_save(jsonb) to authenticated;
