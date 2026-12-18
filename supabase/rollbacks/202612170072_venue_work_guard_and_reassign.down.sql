-- Deshace 202612170072: vuelve la aceptación sin guardia de local y la reasignación de 046 (sin cortar el acceso anterior).
drop function private.accept_order(uuid,boolean,jsonb);
alter function private.accept_order_base(uuid,boolean,jsonb) rename to accept_order;
drop function private.venue_block_reason(uuid);
create or replace function public.platform_venue_assign_org(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); v_id uuid:=private.in_uuid(input,'venueId'); org uuid:=private.in_uuid(input,'organizationId');
 meta jsonb:=coalesce(input->'meta','{}'); prev uuid;
begin
 perform private.require_platform(true);
 if not exists(select 1 from public.organizations where id=org and status<>'closed') then raise exception 'ORGANIZATION_NOT_ACTIVE'; end if;
 select organization_id into prev from public.venues where id=v_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 update public.venues set organization_id=org where id=v_id;
 perform private.sync_org_members(org);
 perform private.audit('venue.assign_org','venue',v_id::text,org,v_id,jsonb_build_object('from',prev,'to',org),meta);
 return jsonb_build_object('venue_id',v_id,'organization_id',org,'previous',prev);
end $$;
