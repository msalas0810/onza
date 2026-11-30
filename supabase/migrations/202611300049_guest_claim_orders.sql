create function public.claim_guest_orders(p_guest uuid,p_user uuid) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_guest is null or p_user is null or p_guest=p_user then return 0; end if;
 if not exists(select 1 from auth.users g where g.id=p_guest and coalesce(g.is_anonymous,false)) then raise exception 'NOT_AUTHORIZED'; end if;
 if not exists(select 1 from auth.users u where u.id=p_user and not coalesce(u.is_anonymous,false)) then raise exception 'NOT_AUTHORIZED'; end if;
 if exists(select 1 from public.memberships where user_id=p_user)
    or exists(select 1 from public.staff_accounts where user_id=p_user)
    or exists(select 1 from public.org_memberships where user_id=p_user) then raise exception 'NOT_AUTHORIZED'; end if;
 update public.orders set customer_id=p_user where customer_id=p_guest;
 get diagnostics n=row_count;
 return n;
end $$;
revoke execute on function public.claim_guest_orders(uuid,uuid) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function public.claim_guest_orders(uuid,uuid) to service_role;
 end if;
end $$;
