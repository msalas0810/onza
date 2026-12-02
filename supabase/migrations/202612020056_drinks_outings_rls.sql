-- RLS en las tablas de la 055 (contador de drinks y salidas). ADITIVA (R4): solo activa RLS, sin políticas.
-- Nadie fuera del dueño del esquema accede a estas tablas: toda lectura y escritura pasa por las funciones
-- SECURITY DEFINER de la 055, que validan a la persona. Con RLS activo y sin políticas, un acceso directo no ve nada.
alter table private.drink_logs enable row level security;
alter table private.drink_order_exclusions enable row level security;
alter table private.drink_settings enable row level security;
alter table private.outings enable row level security;
alter table private.outing_venues enable row level security;
alter table private.outing_members enable row level security;
alter table private.outing_votes enable row level security;
