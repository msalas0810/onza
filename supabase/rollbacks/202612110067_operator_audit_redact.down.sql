-- Vuelve al cuerpo de 065 (sin redacción). Solo para revertir 067; deja de ocultar token_hash en la auditoría.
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
drop function if exists private.audit_redact(jsonb);
