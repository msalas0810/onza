-- Reversión de 056: vuelve a dejar sin RLS las tablas de la 055 (los permisos revocados de la 055 siguen igual).
alter table if exists private.drink_logs disable row level security;
alter table if exists private.drink_order_exclusions disable row level security;
alter table if exists private.drink_settings disable row level security;
alter table if exists private.outings disable row level security;
alter table if exists private.outing_venues disable row level security;
alter table if exists private.outing_members disable row level security;
alter table if exists private.outing_votes disable row level security;
