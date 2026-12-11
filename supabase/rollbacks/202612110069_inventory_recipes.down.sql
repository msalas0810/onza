-- Revierte 069: vuelve stock_take/stock_give_back a 066 y borra insumos, recetas y movimientos de insumos.
begin;
drop trigger if exists orders_release_recipe on public.orders;
create or replace function private.stock_take(p_product uuid,p_qty integer,p_kind text,p_order uuid,p_line uuid) returns void language plpgsql security definer set search_path='' as $$
declare s private.product_stock; left_qty integer; was_available boolean;
begin
 select * into s from private.product_stock where product_id=p_product for update;
 if not found then return; end if;
 if s.qty<p_qty then raise exception 'OUT_OF_STOCK'; end if;
 left_qty:=s.qty-p_qty;
 update private.product_stock set qty=left_qty,updated_at=now() where product_id=p_product;
 insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,order_id,check_line_id,actor_id) values(p_product,s.venue_id,p_kind,-p_qty,left_qty,p_order,p_line,auth.uid());
 if left_qty=0 then
  update public.products set available=false,version=version+1 where id=p_product and available returning true into was_available;
  if coalesce(was_available,false) then update private.product_stock set auto_off=true where product_id=p_product; end if;
 end if;
end $$;
create or replace function private.stock_give_back(p_product uuid,p_qty integer,p_line uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare s private.product_stock;
begin
 update private.product_stock set qty=qty+p_qty,updated_at=now() where product_id=p_product returning * into s;
 if not found then return; end if;
 insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,check_line_id,actor_id,reason) values(p_product,s.venue_id,'pos_return',p_qty,s.qty,p_line,auth.uid(),left(p_reason,200));
 if s.auto_off and s.qty>0 then
  update public.products set available=true,version=version+1 where id=p_product and not archived and not available;
  update private.product_stock set auto_off=false where product_id=p_product;
 end if;
end $$;
drop function if exists public.inventory_overview(jsonb);
drop function if exists public.inventory_count(jsonb);
drop function if exists public.inventory_waste(jsonb);
drop function if exists public.inventory_receive(jsonb);
drop function if exists public.recipe_set(jsonb);
drop function if exists public.inventory_item_save(jsonb);
drop function if exists private.inventory_item_json(private.inventory_items);
drop function if exists private.inventory_reader(uuid);
drop function if exists private.recipe_on_order_release();
drop function if exists private.recipe_take(uuid,integer,text,uuid,uuid,text);
drop table if exists private.inventory_movements, private.recipes, private.inventory_items;
commit;
