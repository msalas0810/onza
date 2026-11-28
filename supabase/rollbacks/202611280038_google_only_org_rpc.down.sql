-- Reversión de 038: vuelve org_my y org_scope a la definición de 035.
create or replace function public.org_my() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'SESSION_REQUIRED'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('organization_id',o.id,'name',o.name,'slug',o.slug,'status',o.status,'role',m.role,'venue_ids',m.venue_ids,
   'venues',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'publication_status',v.publication_status,'suspended',v.suspended_at is not null) order by v.name)
     from public.venues v where v.organization_id=o.id and (m.venue_ids is null or v.id=any(m.venue_ids))),'[]'::jsonb)) order by o.name)
  from public.org_memberships m join public.organizations o on o.id=m.organization_id
  where m.user_id=auth.uid() and m.status='active' and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)),'[]'::jsonb);
end $$;

create or replace function private.org_scope(p_org uuid,p_roles text[]) returns uuid[] language plpgsql stable security definer set search_path='' as $$
declare m public.org_memberships;
begin
 select * into m from public.org_memberships where organization_id=p_org and user_id=auth.uid() and status='active' and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false);
 if m.id is null or not (m.role=any(p_roles)) then raise exception 'NOT_FOUND'; end if;
 return m.venue_ids;
end $$;
