-- 063 · Borrado total de un pedido desde el Mega Admin.
-- Solo el operador de plataforma con segundo factor reciente. Borra el pedido y todo lo que depende de él (artículos, eventos, avisos,
-- ticket de retiro, aceptaciones, pago simulado y sus comisiones/operaciones, premios, comandos). Los puntos del pedido se borran del libro;
-- los movimientos de inventario se conservan sin vínculo al pedido (el stock no se repone). Se rechaza si el pago no
-- es simulado (proveedor distinto de mock): un cobro real nunca se borra desde aquí.

create function private.order_purge(p_order uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 -- Libros inmutables (triggers apagados dentro de esta transacción; el DDL es transaccional y se vuelve a encender al terminar).
 -- Puntos: un asiento «earn» exige pedido (loyalty_ledger_check2), así que se borran los asientos del pedido y las asignaciones que los tocan.
 -- Inventario: los movimientos se conservan, solo pierden el vínculo con el pedido.
 alter table private.loyalty_ledger disable trigger loyalty_ledger_append_only;
 alter table private.loyalty_allocations disable trigger loyalty_allocations_append_only;
 alter table private.stock_movements disable trigger stock_movements_no_change;
 delete from private.loyalty_allocations where earn_id in(select id from private.loyalty_ledger where order_id=p_order) or consumer_id in(select id from private.loyalty_ledger where order_id=p_order);
 delete from private.loyalty_ledger where order_id=p_order;
 update private.stock_movements set order_id=null where order_id=p_order;
 alter table private.loyalty_ledger enable trigger loyalty_ledger_append_only;
 alter table private.loyalty_allocations enable trigger loyalty_allocations_append_only;
 alter table private.stock_movements enable trigger stock_movements_no_change;
 update private.drink_gifts set order_id=null where order_id=p_order;
 update private.referrals set order_id=null where order_id=p_order;
 update private.waitlist set order_id=null where order_id=p_order;
 delete from private.notifications where order_id=p_order;
 delete from private.payment_operations where payment_id in(select id from private.payments where order_id=p_order);
 delete from private.payment_commissions where order_id=p_order;
 delete from private.payments where order_id=p_order;
 delete from private.order_rewards where order_id=p_order;
 delete from private.auto_accept_log where order_id=p_order;
 delete from private.commands where order_id=p_order;
 delete from private.pickup_claims where order_id=p_order;
 delete from private.pickup_tokens where order_id=p_order;
 delete from private.policy_acceptances where order_id=p_order;
 delete from public.order_events where order_id=p_order;
 delete from public.order_items where order_id=p_order;
 delete from public.orders where id=p_order;
end $$;

create function public.platform_order_delete(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); v_id uuid:=private.in_uuid(input,'id'); meta jsonb:=coalesce(input->'meta','{}'); o public.orders; ven public.venues;
begin
 perform private.require_platform(true);
 select * into o from public.orders where orders.id=v_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if input->>'confirmCode' is distinct from o.public_code then raise exception 'CONFIRMATION_REQUIRED'; end if;
 if exists(select 1 from private.payments where order_id=v_id and provider<>'mock') then raise exception 'REAL_PAYMENT_PROTECTED'; end if;
 select * into ven from public.venues where venues.id=o.venue_id;
 perform private.order_purge(v_id);
 perform private.audit('order.delete','order',v_id::text,ven.organization_id,o.venue_id,jsonb_build_object('code',o.public_code,'status',o.status,'total_minor',o.total_minor),meta);
 return jsonb_build_object('id',v_id,'deleted',true);
end $$;

revoke execute on function private.order_purge(uuid) from public,anon,authenticated;
revoke execute on function public.platform_order_delete(jsonb) from public,anon;
grant execute on function public.platform_order_delete(jsonb) to authenticated;
