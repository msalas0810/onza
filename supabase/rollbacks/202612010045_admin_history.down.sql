-- Reversión de 045: quita el historial, la papelera, los borradores, la búsqueda y las vistas globales; restaura
-- platform_transactions_list de 040. Las versiones registradas se pierden (respaldar private.admin_versions antes si importan).
do $$ declare t record; begin
 if to_regclass('private.admin_tracked') is null then return; end if;
 for t in select entity from private.admin_tracked loop
  execute format('drop trigger if exists zz_track_version on %s',t.entity);
 end loop;
end $$;
drop function if exists public.platform_versions_list(jsonb);
drop function if exists public.platform_version_get(bigint);
drop function if exists public.platform_trash_list(jsonb);
drop function if exists public.platform_version_restore(jsonb);
drop function if exists public.platform_draft_save(jsonb);
drop function if exists public.platform_draft_get(text);
drop function if exists public.platform_draft_list();
drop function if exists public.platform_draft_delete(text);
drop function if exists public.platform_search(jsonb);
drop function if exists public.platform_orders_list(jsonb);
drop function if exists public.platform_order_get(uuid);
drop function if exists public.platform_customer_get(uuid);
drop function if exists private.track_version();
drop function if exists private.version_frozen(text,text,text[]);
drop function if exists private.version_title(jsonb,text);
drop table if exists private.admin_drafts;
drop table if exists private.admin_versions;
drop table if exists private.admin_tracked;

create or replace function public.platform_transactions_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); d_to date; d_from date; org uuid:=private.in_uuid(input,'organizationId',false); ven uuid:=private.in_uuid(input,'venueId',false); st text:=nullif(input->>'status','');
 lim integer:=least(greatest(coalesce(nullif(input->>'limit','')::integer,50),1),200); off integer:=greatest(coalesce(nullif(input->>'offset','')::integer,0),0);
begin
 perform private.require_platform(false);
 d_to:=coalesce(nullif(input->>'to','')::date,(now() at time zone 'America/Costa_Rica')::date);
 d_from:=coalesce(nullif(input->>'from','')::date,d_to-29);
 if d_from>d_to or d_to-d_from>366 then raise exception 'INVALID_INPUT'; end if;
 if st is not null and st not in ('authorized','captured','refunded','voided','unknown','pending') then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object(
  'total',(select count(*) from private.payments p join public.orders o on o.id=p.order_id join public.venues v on v.id=o.venue_id
     where (o.created_at at time zone 'America/Costa_Rica')::date between d_from and d_to and (org is null or v.organization_id=org) and (ven is null or o.venue_id=ven) and (st is null or p.status=st)),
  'items',coalesce((select jsonb_agg(r order by r->>'created_at' desc) from (
   select jsonb_build_object('payment_id',p.id,'order_code',o.public_code,'created_at',o.created_at,'venue',v.name,'organization',og.name,'order_status',o.status,'payment_status',p.status,
     'authorized_minor',p.authorized_minor,'captured_minor',p.captured_minor,'refunded_minor',p.refunded_minor,'commission_bps',c.commission_bps,
     'commission_minor',c.commission_minor-coalesce(c.refunded_commission_minor,0)) r
   from private.payments p join public.orders o on o.id=p.order_id join public.venues v on v.id=o.venue_id left join public.organizations og on og.id=v.organization_id
   left join private.payment_commissions c on c.payment_id=p.id
   where (o.created_at at time zone 'America/Costa_Rica')::date between d_from and d_to and (org is null or v.organization_id=org) and (ven is null or o.venue_id=ven) and (st is null or p.status=st)
   order by o.created_at desc limit lim offset off) x),'[]'::jsonb));
end $$;
