-- Reversión de 044: vuelve la puerta /onza a exigir solo la membresía con rol `onza` (037).
create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and private.auth_is_google()
  and exists(select 1 from public.memberships where user_id=auth.uid() and role='onza') $$;
