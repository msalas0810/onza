-- Finanzas del negocio y conciliación. ADITIVA (R4): solo funciones de lectura.
--
-- Reutiliza lo que ya existe (pagos simulados, comisiones de la 040, libro de puntos) y agrega lo que faltaba para operar:
-- el cierre por noche operativa y la lista de DISCREPANCIAS entre pedidos y pagos, para que el negocio concilie.
--   * entregado_sin_cobro:   pedido entregado cuyo pago no está cobrado (ni reembolsado).
--   * cobrado_sin_entrega:   pago cobrado de un pedido cancelado, vencido o no retirado (candidato a reembolso o a revisión).
--   * cobro_por_confirmar:   el proveedor no confirmó el cobro (estado «unknown»): consultar el estado, no cobrar de nuevo.
--   * monto_distinto:        lo cobrado difiere del total del pedido menos los puntos canjeados.
-- La noche operativa es la de `orders.business_date` (corte a las 06:00, hora de Costa Rica), igual que el resumen del local.
-- Es de solo lectura: no mueve dinero. Los importes van en unidades menores.

-- Valor en dinero de los puntos canjeados en un pedido (1 punto = 100 unidades menores, como en la fidelización base).
create function private.order_redeemed_minor(p_order uuid) returns integer language sql stable security definer set search_path='' as $$
 select coalesce(-sum(l.points),0)::integer*100 from private.loyalty_ledger l where l.order_id=p_order and l.kind='redeem' $$;

create function private.finance_report(p_venues uuid[],p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb;
begin
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>366 then raise exception 'INVALID_INPUT'; end if;
 with o as (
  select x.id,x.venue_id,x.public_code,x.status,x.total_minor,x.created_at,
    coalesce(x.business_date,((x.created_at at time zone 'America/Costa_Rica')-interval '6 hours')::date) as day,
    p.status as pay_status,p.captured_minor,p.refunded_minor,
    coalesce(c.commission_minor-c.refunded_commission_minor,0) as commission_minor,
    private.order_redeemed_minor(x.id) as redeemed_minor
  from public.orders x join private.payments p on p.order_id=x.id left join private.payment_commissions c on c.payment_id=p.id
  where x.venue_id=any(p_venues) and p.status<>'failed'
 ), f as (select * from o where day between p_from and p_to)
 select jsonb_build_object(
  'from',p_from,'to',p_to,'cutoff','06:00',
  'orders',(select count(*) from f),
  'delivered_orders',(select count(*) from f where status='delivered'),
  'canceled_orders',(select count(*) from f where status in ('canceled','expired','uncollected')),
  'captured_minor',coalesce((select sum(captured_minor) from f),0),
  'refunded_minor',coalesce((select sum(refunded_minor) from f),0),
  'net_minor',coalesce((select sum(captured_minor-refunded_minor) from f),0),
  'commission_minor',coalesce((select sum(commission_minor) from f),0),
  'redeemed_minor',coalesce((select sum(redeemed_minor) from f where status='delivered'),0),
  'average_ticket_minor',coalesce((select (sum(captured_minor-refunded_minor)/nullif(count(*) filter (where status='delivered'),0))::integer from f where pay_status in ('captured','refunded')),0),
  'discrepancies',(select count(*) from f where
      (status='delivered' and pay_status not in ('captured','refunded')) or (pay_status='captured' and status in ('canceled','expired','uncollected'))
      or pay_status='unknown' or (pay_status='captured' and captured_minor<>total_minor-redeemed_minor)),
  'issues',coalesce((select jsonb_agg(jsonb_build_object('kind',k,'order_code',public_code,'order_status',status,'payment_status',pay_status,'total_minor',total_minor,'captured_minor',captured_minor,
      'refunded_minor',refunded_minor,'day',day,'venue',(select name from public.venues v where v.id=venue_id)) order by day desc,public_code) from (
     select f.*,case
       when status='delivered' and pay_status not in ('captured','refunded') then 'entregado_sin_cobro'
       when pay_status='captured' and status in ('canceled','expired','uncollected') then 'cobrado_sin_entrega'
       when pay_status='unknown' then 'cobro_por_confirmar'
       when pay_status='captured' and captured_minor<>total_minor-redeemed_minor then 'monto_distinto' end as k from f) q where k is not null),'[]'::jsonb),
  'by_day',coalesce((select jsonb_agg(jsonb_build_object('day',day,'orders',n,'delivered',d,'captured_minor',cap,'refunded_minor',ref,'net_minor',cap-ref,'commission_minor',com) order by day) from (
     select day,count(*) n,count(*) filter (where status='delivered') d,sum(captured_minor) cap,sum(refunded_minor) ref,sum(commission_minor) com from f group by day) x),'[]'::jsonb),
  'by_venue',coalesce((select jsonb_agg(jsonb_build_object('venue_id',venue_id,'venue',(select name from public.venues v where v.id=x.venue_id),'orders',n,'net_minor',cap-ref,'commission_minor',com) order by cap-ref desc) from (
     select venue_id,count(*) n,sum(captured_minor) cap,sum(refunded_minor) ref,sum(commission_minor) com from f group by venue_id) x),'[]'::jsonb),
  'products',coalesce((select jsonb_agg(jsonb_build_object('name',name,'units',units,'total_minor',total) order by units desc,name) from (
     select i.name_snapshot as name,sum(i.quantity)::integer units,sum(i.line_total_minor)::integer total from public.order_items i join f on f.id=i.order_id where f.status='delivered' group by i.name_snapshot order by sum(i.quantity) desc limit 15) q),'[]'::jsonb),
  'loyalty',(select jsonb_build_object('earned',coalesce(sum(l.points) filter (where l.kind='earn'),0),'redeemed',coalesce(-sum(l.points) filter (where l.kind='redeem'),0),
      'reversed',coalesce(-sum(l.points) filter (where l.kind='reversal'),0),'expired',coalesce(-sum(l.points) filter (where l.kind='expire'),0))
     from private.loyalty_ledger l where l.venue_id=any(p_venues)
      and ((l.created_at at time zone 'America/Costa_Rica')-interval '6 hours')::date between p_from and p_to)
 ) into r;
 return r;
end $$;

-- Local (administración del local; funciona también para locales sin empresa).
create function public.venue_finance_report(p_venue uuid,p_from date,p_to date) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_staff(p_venue,true) then raise exception 'NOT_AUTHORIZED'; end if;
 return private.finance_report(array[p_venue],p_from,p_to);
end $$;

-- Empresa (propietario, administrador, operaciones, gerente de local y analista, con el alcance de locales de su membresía).
create function public.org_finance_report(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare org uuid:=private.in_uuid(input,'organizationId'); ven uuid:=private.in_uuid(input,'venueId',false); scope uuid[]; venues uuid[]; rep jsonb; role text:=private.org_role(org);
begin
 scope:=private.org_scope(org,array['owner','admin','ops_manager','analyst','venue_manager']);
 select array_agg(v.id) into venues from public.venues v where v.organization_id=org and (scope is null or v.id=any(scope)) and (ven is null or v.id=ven);
 if venues is null then raise exception 'NOT_FOUND'; end if;
 rep:=private.finance_report(venues,coalesce(nullif(input->>'from','')::date,(now() at time zone 'America/Costa_Rica')::date-29),coalesce(nullif(input->>'to','')::date,(now() at time zone 'America/Costa_Rica')::date));
 return rep||jsonb_build_object('role',role);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'INVALID_INPUT';
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('venue_finance_report','org_finance_report') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('finance_report','order_redeemed_minor') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;
