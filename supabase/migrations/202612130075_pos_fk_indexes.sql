-- 075 · Índices para las llaves foráneas de la caja que no tenían uno (aviso `unindexed_foreign_keys` de get_advisors).
-- Aditiva (R4): solo crea índices, no cambia datos ni funciones. Sin ellos, borrar o actualizar la fila referenciada
-- (un usuario, un local, una cuenta, un cobro) recorre la tabla hija entera.
-- Las columnas que casi siempre son nulas (autor, mesero, cuenta unida, cliente) llevan índice parcial para que sea pequeño
-- y no encarezca las altas de las tablas calientes (pos_checks, pos_check_lines).

create index if not exists pos_check_lines_product_idx on public.pos_check_lines(product_id,venue_id);
create index if not exists pos_check_lines_kds_by_idx on public.pos_check_lines(kds_updated_by) where kds_updated_by is not null;
create index if not exists pos_checks_customer_idx on public.pos_checks(customer_id) where customer_id is not null;
create index if not exists pos_checks_merged_into_idx on public.pos_checks(merged_into) where merged_into is not null;
create index if not exists pos_checks_server_idx on public.pos_checks(server_id) where server_id is not null;
create index if not exists price_rules_created_by_idx on public.price_rules(created_by) where created_by is not null;
create index if not exists product_modifier_groups_venue_idx on public.product_modifier_groups(venue_id);

create index if not exists cash_movements_venue_idx on private.cash_movements(venue_id);
create index if not exists fiscal_documents_created_by_idx on private.fiscal_documents(created_by) where created_by is not null;
create index if not exists fiscal_settings_updated_by_idx on private.fiscal_settings(updated_by) where updated_by is not null;
create index if not exists inventory_movements_actor_idx on private.inventory_movements(actor_id) where actor_id is not null;
create index if not exists inventory_movements_check_line_idx on private.inventory_movements(check_line_id) where check_line_id is not null;
create index if not exists inventory_movements_product_idx on private.inventory_movements(product_id) where product_id is not null;
create index if not exists pos_category_settings_venue_idx on private.pos_category_settings(venue_id);
create index if not exists pos_refunds_session_idx on private.pos_refunds(session_id) where session_id is not null;
create index if not exists pos_refunds_tender_idx on private.pos_refunds(tender_id);
create index if not exists pos_settlements_created_by_idx on private.pos_settlements(created_by) where created_by is not null;
create index if not exists recipes_venue_idx on private.recipes(venue_id);
create index if not exists time_entries_user_idx on private.time_entries(user_id);
