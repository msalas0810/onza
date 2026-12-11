-- Revierte 068: vuelve pos_check_add a la versión de 066 y borra modificadores, códigos, estaciones y RPC de cocina.
begin;
create or replace function public.pos_check_add(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); key text:=private.in_text(input,'idempotencyKey',100,true);
 prev jsonb; it jsonb; p public.products; q integer; st private.pos_settings; lid uuid; seat integer; expected integer;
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
  insert into public.pos_check_lines(check_id,venue_id,product_id,name_snapshot,unit_price_minor,quantity,gross_minor,tax_rate_bp,note,seat,created_by)
  values(c.id,c.venue_id,p.id,p.name||case when p.size<>'' then ' · '||p.size else '' end,p.price_minor,q,p.price_minor*q,coalesce(p.tax_rate_bp,st.tax_rate_bp),
         private.in_text(it,'note',200),nullif(seat,0),auth.uid())
  returning id into lid;
  perform private.stock_take(p.id,q,'pos_sale',null,lid);
 end loop;
 perform private.pos_recalc(c.id);
 return private.pos_remember(key,c.venue_id,private.pos_check_json(c.id));
end $$;
drop function if exists public.pos_catalog_extras(jsonb);
drop function if exists public.pos_modifier_group_save(jsonb);
drop function if exists public.pos_modifier_group_archive(jsonb);
drop function if exists public.pos_product_modifiers_set(jsonb);
drop function if exists public.pos_product_codes_save(jsonb);
drop function if exists public.pos_category_station_save(jsonb);
drop function if exists public.pos_kds_board(jsonb);
drop function if exists public.pos_kds_bump(jsonb);
drop function if exists private.pos_modifiers_for(uuid,jsonb);
drop function if exists private.pos_station_for(uuid);
drop table if exists public.product_modifier_groups, public.modifier_options, public.modifier_groups, private.pos_category_settings, private.pos_product_codes;
alter table public.pos_check_lines drop column if exists kds_updated_by;
commit;
