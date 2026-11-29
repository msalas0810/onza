-- Reversión de 036: vuelve las cuatro funciones a su definición de 033/034 y elimina private.auth_is_google().
create or replace function private.is_platform_operator() returns boolean language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); token_email text; account_email text; confirmed timestamptz;
begin
 if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then return false; end if;
 token_email:=lower(btrim(coalesce(auth.jwt()->>'email','')));
 if token_email='' then return false; end if;
 select lower(btrim(u.email)),u.email_confirmed_at into account_email,confirmed from auth.users u where u.id=uid;
 if account_email is null or confirmed is null or account_email<>token_email then return false; end if;
 return exists(select 1 from private.platform_operators o where o.email=account_email and o.role='super_admin');
end $$;

create or replace function private.org_role(p_org uuid) returns text language sql stable security definer set search_path='' as $$
 select m.role from public.org_memberships m
 where m.organization_id=p_org and m.user_id=auth.uid() and m.status='active' and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false) $$;

create or replace function private.org_venue_access(p_venue uuid,p_roles text[]) returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.venues v join public.org_memberships m on m.organization_id=v.organization_id
  where v.id=p_venue and m.user_id=auth.uid() and m.status='active' and m.role=any(p_roles)
   and (m.venue_ids is null or p_venue=any(m.venue_ids))
   and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false)) $$;

drop function if exists private.auth_is_google();
