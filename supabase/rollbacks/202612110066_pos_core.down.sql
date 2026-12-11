-- Revierte 066 (núcleo POS). DESTRUCTIVO: borra cuentas, turnos, cobros y movimientos de caja. Solo para un entorno sin ventas
-- reales o tras exportar los datos. Restaura private.stock_on_item de 039 y la restricción original de stock_movements.kind.
begin;
do $$ begin
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='pos_check_lines') then
  alter publication supabase_realtime drop table public.pos_check_lines; end if;
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='pos_checks') then
  alter publication supabase_realtime drop table public.pos_checks; end if;
end $$;
create or replace function private.stock_on_item() returns trigger language plpgsql security definer set search_path='' as $$
declare s private.product_stock; left_qty integer; was_available boolean;
begin
 select * into s from private.product_stock where product_id=new.product_id for update;
 if not found then return new; end if;
 if s.qty<new.quantity then raise exception 'OUT_OF_STOCK'; end if;
 left_qty:=s.qty-new.quantity;
 update private.product_stock set qty=left_qty,updated_at=now() where product_id=new.product_id;
 insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,order_id) values(new.product_id,s.venue_id,'sale',-new.quantity,left_qty,new.order_id);
 if left_qty=0 then
  update public.products set available=false,version=version+1 where id=new.product_id and available returning true into was_available;
  if coalesce(was_available,false) then update private.product_stock set auto_off=true where product_id=new.product_id; end if;
 end if;
 return new;
end $$;
do $$ begin
 if exists(select 1 from information_schema.columns where table_schema='private' and table_name='stock_movements' and column_name='check_line_id') then
  delete from private.stock_movements where kind in ('pos_sale','pos_return') or check_line_id is not null;
 end if;
end $$;
alter table private.stock_movements drop constraint if exists stock_movements_kind_check;
alter table private.stock_movements add constraint stock_movements_kind_check check(kind in ('initial','adjust','sale','restock'));
alter table private.stock_movements drop column if exists check_line_id;
drop function if exists public.pos_pin_set(jsonb);
drop function if exists public.venue_module_set(jsonb);
drop function if exists public.pos_settings_save(jsonb);
drop function if exists public.pos_terminal_save(jsonb);
drop function if exists public.pos_terminal_heartbeat(jsonb);
drop function if exists public.pos_session_open(jsonb);
drop function if exists public.pos_cash_move(jsonb);
drop function if exists public.pos_session_close(jsonb);
drop function if exists public.pos_session_report(jsonb);
drop function if exists public.pos_check_open(jsonb);
drop function if exists public.pos_check_update(jsonb);
drop function if exists public.pos_check_add(jsonb);
drop function if exists public.pos_check_send(jsonb);
drop function if exists public.pos_line_void(jsonb);
drop function if exists public.pos_line_comp(jsonb);
drop function if exists public.pos_check_discount(jsonb);
drop function if exists public.pos_check_service(jsonb);
drop function if exists public.pos_check_move_lines(jsonb);
drop function if exists public.pos_check_merge(jsonb);
drop function if exists public.pos_check_void(jsonb);
drop function if exists public.pos_check_pay(jsonb);
drop function if exists public.pos_tender_void(jsonb);
drop function if exists public.pos_refund(jsonb);
drop function if exists public.pos_check_get(jsonb);
drop function if exists public.pos_board(jsonb);
drop function if exists public.pos_sessions_list(jsonb);
drop function if exists public.pos_sales_report(jsonb);
drop function if exists public.pos_audit_list(jsonb);
drop table if exists private.pos_commands, private.pos_refunds, private.pos_tenders, public.pos_check_lines, public.pos_checks,
 private.pos_counters, private.cash_movements, private.cash_sessions, private.staff_pins, public.pos_terminals, private.pos_settings,
 public.venue_modules cascade;
do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('pos_business_date','pos_role_level','pos_user_level','pos_level','pos_require','pos_audit','in_minor',
   'pos_safe_reference','pin_digest','pos_session_expected','pos_session_summary','pos_lock_check','pos_open_session_for','pos_remember','pos_recalc',
   'pos_check_json','pos_approver','pos_settings_row','stock_take','stock_give_back','pos_null_guests') loop
  execute format('drop function if exists %s cascade',f);
 end loop;
end $$;
alter table public.products drop column if exists tax_rate_bp;
commit;
