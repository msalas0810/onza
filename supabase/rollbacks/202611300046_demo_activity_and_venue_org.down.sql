-- Reversión de 046: quita la actividad de la demo y la asignación de local a empresa, y devuelve platform_venue_update a la
-- versión de 035 (sin latitud ni longitud). Los check-ins ya renovados se conservan: son datos, no estructura.
drop function if exists public.demo_crowd_set(jsonb);
drop function if exists public.demo_refresh_activity();
drop function if exists public.platform_venue_assign_org(jsonb);
drop function if exists private.demo_caller_allowed();
drop table if exists private.demo_crowd;

create or replace function public.platform_venue_update(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); v_id uuid:=private.in_uuid(input,'id'); v jsonb:=coalesce(input->'values','{}'); meta jsonb:=coalesce(input->'meta','{}'); ven public.venues;
begin
 perform private.require_platform(true);
 if v ? 'service_modes' and not private.valid_service_modes(v->'service_modes') then raise exception 'INVALID_INPUT'; end if;
 update public.venues set
  name=coalesce(private.in_text(v,'name',100),name),zone=case when v ? 'zone' then coalesce(private.in_text(v,'zone',100),'') else zone end,
  hours=case when v ? 'hours' then coalesce(private.in_text(v,'hours',300),'Consultar al local') else hours end,
  eta_minutes=case when v ? 'eta_minutes' then private.in_int(v,'eta_minutes',1,120) else eta_minutes end,
  brand_color=case when v ? 'brand_color' then private.in_text(v,'brand_color',7) else brand_color end,
  service_modes=case when v ? 'service_modes' then v->'service_modes' else service_modes end,
  demo_listed=coalesce((v->>'directory_visible')::boolean,demo_listed)
 where venues.id=v_id returning * into ven;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.audit('venue.update','venue',v_id::text,ven.organization_id,v_id,jsonb_build_object('fields',(select coalesce(jsonb_agg(k),'[]'::jsonb) from jsonb_object_keys(v) k)),meta);
 return jsonb_build_object('id',v_id,'updated',true);
exception when check_violation or invalid_text_representation or not_null_violation or string_data_right_truncation then raise exception 'INVALID_INPUT';
end $$;
