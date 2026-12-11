-- 064 · Administración integral de negocios desde el Mega Admin.
-- El operador de plataforma (private.is_platform_operator(): Google/aal2, super_admin) obtiene en las reglas de la EMPRESA el mismo alcance que
-- un propietario, sin cambiar de cuenta ni usar credenciales ajenas. A nivel de local ya lo cubre private.is_staff (vía is_onza).
-- No se amplía ningún permiso de propietarios, empleados ni otros roles: todas las ramas nuevas exigen is_platform_operator().

create or replace function private.org_role(p_org uuid) returns text language sql stable security definer set search_path='' as $$
 select case when private.is_platform_operator() and exists(select 1 from public.organizations o where o.id=p_org) then 'owner'
  else (select m.role from public.org_memberships m
        where m.organization_id=p_org and m.user_id=auth.uid() and m.status='active' and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
          and private.auth_is_google()) end $$;

create or replace function private.org_scope(p_org uuid,p_roles text[]) returns uuid[] language plpgsql stable security definer set search_path='' as $$
declare m public.org_memberships;
begin
 if private.is_platform_operator() then
  if not exists(select 1 from public.organizations where id=p_org) then raise exception 'NOT_FOUND'; end if;
  return null; -- null = toda la empresa
 end if;
 select * into m from public.org_memberships where organization_id=p_org and user_id=auth.uid() and status='active' and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
   and private.auth_is_google();
 if m.id is null or not (m.role=any(p_roles)) then raise exception 'NOT_FOUND'; end if;
 return m.venue_ids;
end $$;

create or replace function private.org_venue_access(p_venue uuid,p_roles text[]) returns boolean language sql stable security definer set search_path='' as $$
 select (private.is_platform_operator() and exists(select 1 from public.venues v where v.id=p_venue))
  or exists(
  select 1 from public.venues v join public.org_memberships m on m.organization_id=v.organization_id
  where v.id=p_venue and m.user_id=auth.uid() and m.status='active' and m.role=any(p_roles)
   and (m.venue_ids is null or p_venue=any(m.venue_ids))
   and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
   and private.auth_is_google()) $$;

-- Las empresas del panel: el operador ve todas como propietario (operator=true); los demás, solo sus membresías, igual que antes.
create or replace function public.org_my() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'SESSION_REQUIRED'; end if;
 if private.is_platform_operator() then
  return coalesce((select jsonb_agg(jsonb_build_object('organization_id',o.id,'name',o.name,'slug',o.slug,'status',o.status,'role','owner','venue_ids',null,'operator',true,
    'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'publication_status',v.publication_status,'suspended',v.suspended_at is not null) order by v.name)
      from public.venues v where v.organization_id=o.id),'[]'::jsonb)) order by o.name)
   from public.organizations o where o.status<>'closed'),'[]'::jsonb);
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('organization_id',o.id,'name',o.name,'slug',o.slug,'status',o.status,'role',m.role,'venue_ids',m.venue_ids,
   'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'publication_status',v.publication_status,'suspended',v.suspended_at is not null) order by v.name)
     from public.venues v where v.organization_id=o.id and (m.venue_ids is null or v.id=any(m.venue_ids))),'[]'::jsonb)) order by o.name)
  from public.org_memberships m join public.organizations o on o.id=m.organization_id
  where m.user_id=auth.uid() and m.status='active' and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)
    and private.auth_is_google()),'[]'::jsonb);
end $$;

-- Bitácora de cambios hechos por el operador en tablas de configuración que no tienen historial de versiones (zz_track_version cubre
-- venues, categories, products, loyalty_*, economy_*, org_billing; las RPC org_* y platform_* de personal e invitaciones ya se auditan solas). Guarda quién, qué negocio, cuándo y valores anterior/posterior.
create or replace function private.operator_change_audit() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb; o jsonb; v_org uuid; v_venue uuid; pk text;
begin
 if not private.is_platform_operator() then return coalesce(new,old); end if;
 r:=to_jsonb(coalesce(new,old)); o:=case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
 v_venue:=nullif(r->>'venue_id','')::uuid;
 v_org:=nullif(r->>'organization_id','')::uuid;
 if v_org is null and v_venue is not null then select organization_id into v_org from public.venues where id=v_venue; end if;
 pk:=coalesce(r->>'id',r->>'product_id',r->>'user_id',r->>'venue_id');
 perform private.audit('operator.'||lower(tg_op),tg_table_name,pk,v_org,v_venue,
  jsonb_build_object('before',o,'after',case when tg_op<>'DELETE' then to_jsonb(new) end),'{}'::jsonb);
 return coalesce(new,old);
end $$;
revoke execute on function private.operator_change_audit() from public,anon,authenticated;

do $$ declare t text; begin
 foreach t in array array['public.memberships','public.delivery_spots','public.venue_maps','public.venue_social_settings','private.product_stock'] loop
  execute format('drop trigger if exists zz_operator_audit on %s',t);
  execute format('create trigger zz_operator_audit after insert or update or delete on %s for each row execute function private.operator_change_audit()',t);
 end loop;
end $$;
