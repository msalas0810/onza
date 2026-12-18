-- Revisión defensiva 2026-12-17 (D-2026-12-17-01). ADITIVA (R4): una función nueva, un reemplazo compatible de
-- `private.accept_order` (la 019 pasa a llamarse `accept_order_base` y queda intacta) y un reemplazo de
-- `platform_venue_assign_org` (046) que además corta el acceso del personal de la empresa anterior.
--
-- Hallazgo 1 (demostrado con datos ficticios, tests/security/venue-deactivation.test.ts): suspender o archivar un local, o
-- suspender o cerrar su empresa, bloqueaba los pedidos NUEVOS (create_order) pero la barra seguía aceptando los pedidos que
-- ya estaban en cola, y la aceptación automática de un local con `auto_accept` también (solo miraba pausa y cierre).
-- Regla nueva: un local que no puede operar (suspendido, no publicado o de una empresa no activa) no ACEPTA trabajo nuevo.
-- Lo que ya se aceptó se puede terminar: preparar, entregar, cobrar, cancelar y devolver siguen permitidos, para que nadie
-- que ya pagó se quede sin su trago ni sin su devolución. Los pedidos en cola vencen solos (5 min) y se anulan.
--
-- Hallazgo 2 (demostrado, tests/security/venue-reassign.test.ts): al reasignar un local a otra empresa el personal de la
-- empresa anterior conservaba su fila en `memberships` y seguía viendo y operando el local (`is_staff` lee esa tabla).

create function private.venue_block_reason(p_venue uuid) returns text language sql stable security definer set search_path='' as $$
 select case
  when v.suspended_at is not null then 'VENUE_SUSPENDED'
  when not private.org_active(v.organization_id) then 'ORGANIZATION_SUSPENDED'
  when v.publication_status<>'published' then 'VENUE_UNAVAILABLE'
 end
 from public.venues v where v.id=p_venue $$;

alter function private.accept_order(uuid,boolean,jsonb) rename to accept_order_base;
create function private.accept_order(target uuid,automatic boolean default false,meta jsonb default '{}') returns text language plpgsql security definer set search_path='' as $$
declare vid uuid; reason text;
begin
 select venue_id into vid from public.orders where id=target;
 if not found then return 'RESOURCE_NOT_FOUND'; end if;
 reason:=private.venue_block_reason(vid);
 if reason is not null then return reason; end if;
 return private.accept_order_base(target,automatic,meta);
end $$;

-- Reasignar el local: el personal de la empresa anterior pierde el acceso de local que esa empresa le había dado.
create or replace function public.platform_venue_assign_org(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); v_id uuid:=private.in_uuid(input,'venueId'); org uuid:=private.in_uuid(input,'organizationId');
 meta jsonb:=coalesce(input->'meta','{}'); prev uuid; dropped integer:=0;
begin
 perform private.require_platform(true);
 if not exists(select 1 from public.organizations where id=org and status<>'closed') then raise exception 'ORGANIZATION_NOT_ACTIVE'; end if;
 select organization_id into prev from public.venues where id=v_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 update public.venues set organization_id=org where id=v_id;
 if prev is not null and prev<>org then
  delete from public.memberships m
   where m.venue_id=v_id and m.role in ('admin','bartender')
     and exists(select 1 from public.org_memberships om where om.organization_id=prev and om.user_id=m.user_id);
  get diagnostics dropped=row_count;
 end if;
 perform private.sync_org_members(org);
 perform private.audit('venue.assign_org','venue',v_id::text,org,v_id,jsonb_build_object('from',prev,'to',org,'access_removed',dropped),meta);
 return jsonb_build_object('venue_id',v_id,'organization_id',org,'previous',prev);
end $$;

revoke execute on function private.venue_block_reason(uuid),private.accept_order(uuid,boolean,jsonb),private.accept_order_base(uuid,boolean,jsonb) from public,anon,authenticated;
