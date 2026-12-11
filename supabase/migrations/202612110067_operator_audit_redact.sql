-- 067 · La auditoría automática de cambios del operador (065) copiaba la fila completa en platform_audit,
-- incluido token_hash de las invitaciones. Se redactan las columnas sensibles (token, secret, hash, pin, password)
-- antes de escribir. Aditiva: misma firma y mismos disparadores; solo cambia el cuerpo de la función.
create or replace function private.audit_redact(p jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when p is null or jsonb_typeof(p)<>'object' then p
  else p - coalesce((select array_agg(k) from jsonb_object_keys(p) k where k ~* '(token|secret|hash|pin|password)'),'{}'::text[]) end
$$;
revoke execute on function private.audit_redact(jsonb) from public,anon,authenticated;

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
  jsonb_build_object('before',private.audit_redact(o),'after',case when tg_op<>'DELETE' then private.audit_redact(to_jsonb(new)) end),'{}'::jsonb);
 return coalesce(new,old);
end $$;
revoke execute on function private.operator_change_audit() from public,anon,authenticated;
