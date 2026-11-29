-- Reversión de 039: quita el control de stock. Los productos conservan su disponibilidad actual (los que el sistema apagó por
-- agotarse quedan no disponibles hasta que el equipo los habilite).
drop trigger if exists orders_release_stock on public.orders;
drop trigger if exists order_items_stock on public.order_items;
drop function if exists public.stock_set(jsonb);
drop function if exists public.stock_adjust(jsonb);
drop function if exists public.stock_overview(uuid);
drop function if exists private.stock_on_order_release();
drop function if exists private.stock_on_item();
drop trigger if exists stock_movements_no_change on private.stock_movements;
drop function if exists private.stock_movements_append_only();
drop table if exists private.stock_movements;
drop table if exists private.product_stock;
