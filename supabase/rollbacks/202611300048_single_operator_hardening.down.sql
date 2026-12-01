-- Reversión de 048: vuelve a permitir varias filas de operador y la membresía heredada `onza`. No es recomendable: solo para poder deshacer.
drop index if exists private.platform_operators_single;
create or replace function private.platform_operators_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(current_setting('onza.allow_operator_change',true),'')<>'on' then raise exception 'OPERATOR_LIST_LOCKED'; end if;
 return coalesce(new,old);
end $$;
create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and private.auth_is_google()
  and (private.is_platform_operator() or exists(select 1 from public.memberships where user_id=auth.uid() and role='onza')) $$;
