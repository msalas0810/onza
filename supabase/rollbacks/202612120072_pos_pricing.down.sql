-- Revierte 072: quita las reglas de precio y vuelve a la versión de 068 de pos_check_add (precio de lista).
-- Las columnas list_price_minor y price_rule de pos_check_lines se conservan (aditivas) para no perder la foto de lo ya vendido.
create or replace function public.pos_check_add(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); key text:=private.in_text(input,'idempotencyKey',100,true);
 prev jsonb; it jsonb; p public.products; q integer; st private.pos_settings; lid uuid; seat integer; expected integer; m jsonb;
begin
 select result into prev from private.pos_commands where actor_id=auth.uid() and command_key=key;
 if found then return prev; end if;
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if jsonb_typeof(input->'items')<>'array' or jsonb_array_length(input->'items') not between 1 and 50 then raise exception 'INVALID_INPUT'; end if;
 st:=private.pos_settings_row(c.venue_id);
 for it in select * from jsonb_array_elements(input->'items') loop
  select * into p from public.products where id=private.in_uuid(it,'productId') and venue_id=c.venue_id;
  if not found or p.archived then raise exception 'PRODUCT_NOT_FOUND'; end if;
  if not p.available then raise exception 'PRODUCT_UNAVAILABLE'; end if;
  q:=private.in_int(it,'quantity',1,999);
  expected:=private.in_minor(it,'expectedPriceMinor',0,false);
  if expected is not null and expected<>p.price_minor then raise exception 'PRICE_CHANGED'; end if;
  seat:=private.in_int(it,'seat',1,50,0);
  m:=private.pos_modifiers_for(p.id,it->'modifierIds');
  insert into public.pos_check_lines(check_id,venue_id,product_id,name_snapshot,unit_price_minor,modifiers,modifiers_minor,quantity,gross_minor,tax_rate_bp,note,seat,station,created_by)
  values(c.id,c.venue_id,p.id,p.name||case when p.size<>'' then ' · '||p.size else '' end,p.price_minor,m->'modifiers',(m->>'deltaMinor')::integer,q,
         (p.price_minor+(m->>'deltaMinor')::integer)*q,coalesce(p.tax_rate_bp,st.tax_rate_bp),private.in_text(it,'note',200),nullif(seat,0),private.pos_station_for(p.id),auth.uid())
  returning id into lid;
  perform private.stock_take(p.id,q,'pos_sale',null,lid);
 end loop;
 perform private.pos_recalc(c.id);
 return private.pos_remember(key,c.venue_id,private.pos_check_json(c.id));
end $$;
drop function if exists public.pos_price_quote(jsonb);
drop function if exists public.pos_price_rules_list(jsonb);
drop function if exists public.pos_price_rule_archive(jsonb);
drop function if exists public.pos_price_rule_save(jsonb);
drop function if exists private.price_rule_json(public.price_rules);
drop function if exists private.pos_price_for(uuid,integer,timestamptz);
drop function if exists private.price_rule_apply(public.price_rules,integer);
drop function if exists private.price_rule_applies(public.price_rules,uuid,uuid,integer,timestamptz);
-- pos_check_add vuelve a la versión de 068 (precio de lista), antes de borrar el motor del que depende la versión de 072.

drop table if exists public.price_rules;
