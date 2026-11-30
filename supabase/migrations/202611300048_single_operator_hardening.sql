create unique index platform_operators_single on private.platform_operators((true));

create or replace function private.platform_operators_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if coalesce(current_setting('onza.allow_operator_change',true),'')<>'on' then raise exception 'OPERATOR_LIST_LOCKED'; end if;
 if tg_op<>'DELETE' and lower(btrim(new.email))<>'admin.choliempresas@gmail.com'
    and coalesce(current_setting('onza.allow_sandbox_operator',true),'')<>'on' then raise exception 'OPERATOR_EMAIL_FIXED'; end if;
 return coalesce(new,old);
end $$;

create or replace function private.is_onza() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((auth.jwt()->>'is_anonymous')::boolean,false)=false and private.auth_is_google() and private.is_platform_operator() $$;
