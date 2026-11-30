-- Mega admin y demo. ADITIVA (R4): una tabla privada, tres funciones nuevas y una redefinida (con reversión).
--  1) `platform_venue_assign_org`: el operador asigna un local existente a una empresa (PEN-029). Sin esto, un local creado
--     antes de las empresas no puede invitar personal. Acción sensible (segundo factor salvo platform_mfa_optional).
--  2) `platform_venue_update` acepta además `latitude`/`longitude` (pin del mapa al dar de alta un bar).
--  3) Actividad de la demo: `private.demo_crowd` dice qué cuentas de la semilla están «en» qué local. `demo_refresh_activity()`
--     renueva sus check-ins por 3 horas (el máximo que admite la tabla), para que el mapa de Actividad muestre calor real
--     en una reunión sin depender de una terminal. Solo con `demo_enabled`, y solo el operador o el servidor (service_role).
--     `demo_crowd_set` lo llena la semilla (solo service_role).

create table private.demo_crowd(
 user_id uuid primary key references auth.users(id) on delete cascade,
 venue_id uuid not null references public.venues(id) on delete cascade,
 share_with_friends boolean not null default false
);
alter table private.demo_crowd enable row level security;
revoke all on private.demo_crowd from public,anon,authenticated;

create function private.demo_caller_allowed() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'role','')='service_role' or private.is_platform_operator() $$;
revoke execute on function private.demo_caller_allowed() from public,anon,authenticated;

create function public.demo_crowd_set(entries jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not (select demo_enabled from private.configuration where id) then raise exception 'DEMO_NOT_ENABLED'; end if;
 if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'NOT_FOUND'; end if;
 if jsonb_typeof(entries) is distinct from 'array' then raise exception 'INVALID_INPUT'; end if;
 delete from private.demo_crowd where true;
 insert into private.demo_crowd(user_id,venue_id,share_with_friends)
 select (e->>'userId')::uuid,(e->>'venueId')::uuid,coalesce((e->>'share')::boolean,false) from jsonb_array_elements(entries) e;
 get diagnostics n=row_count;
 return jsonb_build_object('people',n);
exception when invalid_text_representation or foreign_key_violation or not_null_violation then raise exception 'INVALID_INPUT';
end $$;

create function public.demo_refresh_activity() returns jsonb language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if not (select demo_enabled from private.configuration where id) then raise exception 'DEMO_NOT_ENABLED'; end if;
 if not private.demo_caller_allowed() then raise exception 'NOT_FOUND'; end if;
 update public.venue_checkins c set ended_at=now()
  where c.ended_at is null and c.user_id in (select user_id from private.demo_crowd);
 insert into public.venue_checkins(user_id,venue_id,share_with_friends,expires_at)
 select d.user_id,d.venue_id,d.share_with_friends,now()+interval '3 hours'
   from private.demo_crowd d join public.venues v on v.id=d.venue_id where v.open_state='open';
 get diagnostics n=row_count;
 if private.is_platform_operator() then
  perform private.audit('demo.refresh_activity','venue_checkins','demo',null,null,jsonb_build_object('people',n),'{}');
 end if;
 return jsonb_build_object('people',n,'expiresAt',now()+interval '3 hours');
end $$;

create function public.platform_venue_assign_org(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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

create or replace function public.platform_venue_update(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); v_id uuid:=private.in_uuid(input,'id'); v jsonb:=coalesce(input->'values','{}'); meta jsonb:=coalesce(input->'meta','{}'); ven public.venues;
begin
 perform private.require_platform(true);
 if v ? 'service_modes' and not private.valid_service_modes(v->'service_modes') then raise exception 'INVALID_INPUT'; end if;
 if (v ? 'latitude') <> (v ? 'longitude') then raise exception 'INVALID_INPUT'; end if;
 update public.venues set
  name=coalesce(private.in_text(v,'name',100),name),zone=case when v ? 'zone' then coalesce(private.in_text(v,'zone',100),'') else zone end,
  hours=case when v ? 'hours' then coalesce(private.in_text(v,'hours',300),'Consultar al local') else hours end,
  eta_minutes=case when v ? 'eta_minutes' then private.in_int(v,'eta_minutes',1,120) else eta_minutes end,
  brand_color=case when v ? 'brand_color' then private.in_text(v,'brand_color',7) else brand_color end,
  service_modes=case when v ? 'service_modes' then v->'service_modes' else service_modes end,
  latitude=case when v ? 'latitude' then (v->>'latitude')::double precision else latitude end,
  longitude=case when v ? 'longitude' then (v->>'longitude')::double precision else longitude end,
  demo_listed=coalesce((v->>'directory_visible')::boolean,demo_listed)
 where venues.id=v_id returning * into ven;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.audit('venue.update','venue',v_id::text,ven.organization_id,v_id,jsonb_build_object('fields',(select coalesce(jsonb_agg(k),'[]'::jsonb) from jsonb_object_keys(v) k)),meta);
 return jsonb_build_object('id',v_id,'updated',true);
exception when check_violation or invalid_text_representation or not_null_violation or string_data_right_truncation or numeric_value_out_of_range then raise exception 'INVALID_INPUT';
end $$;

revoke execute on function public.demo_crowd_set(jsonb),public.demo_refresh_activity(),public.platform_venue_assign_org(jsonb) from public,anon;
revoke execute on function public.demo_crowd_set(jsonb) from authenticated;
grant execute on function public.demo_refresh_activity(),public.platform_venue_assign_org(jsonb) to authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function public.demo_crowd_set(jsonb),public.demo_refresh_activity() to service_role;
 end if;
end $$;
