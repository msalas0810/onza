-- 066 · Onza POS (núcleo): módulos por local, terminales, turnos de caja, cuentas abiertas, pagos mixtos y parciales,
-- propinas, cargo de servicio, impuestos incluidos, descuentos, cortesías, anulaciones, devoluciones y PIN de autorización.
-- ADITIVA (R4): tablas y RPC nuevas. Lo único que se reemplaza es private.stock_on_item, con la MISMA conducta, para que el pedido
-- digital y la venta en caja usen un solo motor de inventario (private.stock_take). La restricción de `stock_movements.kind` se
-- ensancha (acepta dos tipos nuevos) y se agrega una columna nullable.
--
-- Modelo (decisión D-2026-12-11-02):
-- * El pedido digital (orders/onza_command) sigue siendo el pedido prepagado del cliente. La VENTA PRESENCIAL vive en
--   `pos_checks` (cuenta): una cuenta rápida de mostrador, una pestaña con nombre o una mesa. No se crea otro motor de pedidos
--   prepagados ni otro inventario: catálogo, precios, stock, auditoría, roles y fecha de negocio son los existentes.
-- * Los cobros de caja son registros de lo que pasó en el local: efectivo, datáfono EXTERNO (la tarjeta la procesa el datáfono del
--   banco; aquí solo se anota el monto y una referencia que nunca puede parecer un número de tarjeta), SINPE Móvil, transferencia,
--   vale u otro. Nada aquí procesa tarjetas ni habla con un banco. La pasarela integrada sigue bloqueada (PAYMENT_PROVIDER=mock).
-- * Precios con IVA incluido (como el menú de Costa Rica). El cargo de servicio (10 % por defecto) se calcula sobre la base sin IVA.
-- * Todo cambio de dinero o de cuenta: bloqueo de fila, clave de idempotencia y auditoría (private.audit → platform_audit).
-- * Los turnos de caja tienen fecha de negocio con corte a las 06:00 de Costa Rica (igual que `orders.business_date`): un turno de
--   20:00 a 03:00 es una sola jornada.
--
-- Niveles (private.pos_level): 0 nada · 1 cocina/analista (lectura) · 2 vender (mesero/empleado) · 3 caja (cajero, bartender
-- de la membresía histórica) · 4 gerencia (dueño, administrador, gerente de local u operaciones, operador de plataforma).

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------

create function private.pos_business_date(ts timestamptz default now()) returns date language sql stable set search_path='' as $$
 select ((ts at time zone 'America/Costa_Rica') - interval '6 hours')::date $$;

create function private.pos_role_level(p_role text) returns integer language sql immutable set search_path='' as $$
 select case p_role
  when 'owner' then 4 when 'admin' then 4 when 'venue_manager' then 4 when 'ops_manager' then 4 when 'onza' then 4
  when 'cashier' then 3 when 'bartender' then 3
  when 'staff' then 2
  when 'kitchen' then 1 when 'analyst' then 1
  else 0 end $$;

-- Nivel de una persona en un local sin mirar su sesión (para validar a quien autoriza con PIN en un terminal compartido).
create function private.pos_user_level(p_venue uuid,p_user uuid) returns integer language sql stable security definer set search_path='' as $$
 select greatest(
  coalesce((select max(private.pos_role_level(m.role)) from public.memberships m where m.user_id=p_user and m.venue_id=p_venue),0),
  coalesce((select max(private.pos_role_level(om.role)) from public.org_memberships om join public.venues v on v.organization_id=om.organization_id
            where v.id=p_venue and om.user_id=p_user and om.status='active' and (om.venue_ids is null or p_venue=any(om.venue_ids))),0),
  case when exists(select 1 from private.platform_operators po join auth.users u on lower(u.email)=po.email where u.id=p_user) then 4 else 0 end) $$;

-- Nivel de la sesión actual: exige cuenta laboral real (no invitado; Google o la contraseña de demo cuando está encendida).
create function private.pos_level(p_venue uuid) returns integer language sql stable security definer set search_path='' as $$
 select case
  when auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then 0
  when private.is_platform_operator() then 4
  else greatest(
   case when private.is_staff(p_venue) then coalesce((select max(private.pos_role_level(m.role)) from public.memberships m where m.user_id=auth.uid() and m.venue_id=p_venue),0) else 0 end,
   case when private.auth_is_google() then coalesce((select max(private.pos_role_level(om.role)) from public.org_memberships om join public.venues v on v.organization_id=om.organization_id
            where v.id=p_venue and om.user_id=auth.uid() and om.status='active' and (om.venue_ids is null or p_venue=any(om.venue_ids))),0) else 0 end)
 end $$;

-- Exige un nivel y que el local admita escritura (no suspendido, empresa activa). Devuelve el nivel.
create function private.pos_require(p_venue uuid,p_min integer,p_write boolean default true) returns integer language plpgsql stable security definer set search_path='' as $$
declare lvl integer:=private.pos_level(p_venue); v public.venues;
begin
 if p_venue is null then raise exception 'INVALID_INPUT'; end if;
 select * into v from public.venues where id=p_venue;
 if not found or lvl=0 then raise exception 'NOT_FOUND'; end if;
 if lvl<p_min then raise exception 'NOT_AUTHORIZED'; end if;
 if p_write then
  if v.suspended_at is not null then raise exception 'VENUE_SUSPENDED'; end if;
  if v.organization_id is not null and exists(select 1 from public.organizations o where o.id=v.organization_id and o.status<>'active') and not private.is_platform_operator() then
   raise exception 'ORGANIZATION_SUSPENDED';
  end if;
 end if;
 return lvl;
end $$;

create function private.pos_audit(p_action text,p_entity text,p_id uuid,p_venue uuid,p_details jsonb default '{}',p_meta jsonb default '{}') returns void
 language plpgsql security definer set search_path='' as $$
begin
 perform private.audit(p_action,p_entity,p_id::text,(select organization_id from public.venues where id=p_venue),p_venue,coalesce(p_details,'{}'),coalesce(p_meta,'{}'));
end $$;

create function private.in_minor(j jsonb,k text,p_min integer default 0,p_required boolean default true) returns integer language plpgsql immutable set search_path='' as $$
declare v numeric;
begin
 if j->k is null or jsonb_typeof(j->k)='null' then
  if p_required then raise exception 'INVALID_INPUT'; end if;
  return null;
 end if;
 if jsonb_typeof(j->k)<>'number' then raise exception 'INVALID_INPUT'; end if;
 v:=(j->>k)::numeric;
 if v<>trunc(v) or v<p_min or v>100000000 then raise exception 'INVALID_INPUT'; end if;
 return v::integer;
end $$;

-- Referencia libre de un cobro externo: nunca un número de tarjeta (13–19 cifras seguidas, con o sin espacios o guiones).
create function private.pos_safe_reference(p text) returns text language plpgsql immutable set search_path='' as $$
declare v text:=nullif(btrim(coalesce(p,'')),'');
begin
 if v is null then return null; end if;
 if length(v)>60 then raise exception 'INVALID_INPUT'; end if;
 if regexp_replace(v,'[\s-]','','g') ~ '\d{13,19}' then raise exception 'CARD_DATA_FORBIDDEN'; end if;
 return v;
end $$;

-- ---------------------------------------------------------------------------
-- Módulos por local, ajustes de caja y terminales
-- ---------------------------------------------------------------------------

create table public.venue_modules(
 venue_id uuid not null references public.venues(id) on delete cascade,
 module text not null check(module in ('pos','tables','kds','inventory','recipes','purchasing','invoicing','connect','events','loyalty','offline','devices','ai')),
 enabled boolean not null default false,
 config jsonb not null default '{}' check(jsonb_typeof(config)='object'),
 updated_at timestamptz not null default now(),
 updated_by uuid,
 primary key(venue_id,module)
);
alter table public.venue_modules enable row level security;
revoke all on public.venue_modules from public,anon,authenticated;
grant select on public.venue_modules to authenticated;
create policy venue_modules_read on public.venue_modules for select to authenticated using (private.pos_level(venue_id)>=1);

create table private.pos_settings(
 venue_id uuid primary key references public.venues(id) on delete cascade,
 tax_rate_bp integer not null default 1300 check(tax_rate_bp between 0 and 10000),
 service_rate_bp integer not null default 1000 check(service_rate_bp between 0 and 3000),
 discount_without_approval_bp integer not null default 1000 check(discount_without_approval_bp between 0 and 10000),
 cash_out_without_approval_minor integer not null default 20000 check(cash_out_without_approval_minor>=0),
 close_difference_tolerance_minor integer not null default 1000 check(close_difference_tolerance_minor>=0),
 receipt_footer text not null default '' check(length(receipt_footer)<=300),
 updated_at timestamptz not null default now(),
 updated_by uuid
);
alter table private.pos_settings enable row level security;
revoke all on private.pos_settings from public,anon,authenticated;

-- Impuesto por producto (opcional; sin valor usa el del local).
alter table public.products add column if not exists tax_rate_bp integer check(tax_rate_bp is null or tax_rate_bp between 0 and 10000);

create table public.pos_terminals(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 1 and 40),
 kind text not null default 'register' check(kind in ('register','handheld','kds','printer','display','scanner','drawer','scale','payment_terminal','sensor')),
 status text not null default 'active' check(status in ('active','retired')),
 -- Compatibilidad declarada: teórica (por especificación), simulada (probada contra un simulador) o verificada con el equipo físico.
 verification text not null default 'theoretical' check(verification in ('theoretical','simulated','verified')),
 config jsonb not null default '{}' check(jsonb_typeof(config)='object'),
 last_seen_at timestamptz,
 last_status jsonb check(last_status is null or jsonb_typeof(last_status)='object'),
 created_by uuid,
 created_at timestamptz not null default now(),
 unique(id,venue_id)
);
create unique index pos_terminals_name on public.pos_terminals(venue_id,lower(name)) where status='active';
alter table public.pos_terminals enable row level security;
revoke all on public.pos_terminals from public,anon,authenticated;
grant select on public.pos_terminals to authenticated;
create policy pos_terminals_read on public.pos_terminals for select to authenticated using (private.pos_level(venue_id)>=1);

-- PIN personal (4 a 8 cifras) para autorizar en un terminal compartido. Se guarda con sal y 2.000 rondas de SHA-256; tras 5 fallos
-- seguidos queda bloqueado 15 minutos. No reemplaza al inicio de sesión: solo identifica a quien autoriza una acción sensible.
create table private.staff_pins(
 user_id uuid primary key references auth.users(id) on delete cascade,
 salt text not null,
 pin_hash text not null,
 failed integer not null default 0,
 locked_until timestamptz,
 updated_at timestamptz not null default now()
);
alter table private.staff_pins enable row level security;
revoke all on private.staff_pins from public,anon,authenticated;

create function private.pin_digest(p_salt text,p_pin text) returns text language plpgsql immutable set search_path='' as $$
declare h bytea:=convert_to(p_salt||':'||p_pin,'UTF8'); i integer;
begin
 for i in 1..2000 loop h:=sha256(h||convert_to(p_salt,'UTF8')); end loop;
 return encode(h,'hex');
end $$;

-- ---------------------------------------------------------------------------
-- Turnos de caja y movimientos de efectivo
-- ---------------------------------------------------------------------------

create table private.cash_sessions(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 terminal_id uuid not null,
 status text not null default 'open' check(status in ('open','closed')),
 business_date date not null,
 opened_by uuid not null,
 opened_at timestamptz not null default now(),
 opening_float_minor integer not null check(opening_float_minor between 0 and 100000000),
 closed_by uuid,
 closed_at timestamptz,
 counted_cash_minor integer check(counted_cash_minor is null or counted_cash_minor between 0 and 100000000),
 expected_cash_minor integer,
 difference_minor integer,
 denominations jsonb check(denominations is null or jsonb_typeof(denominations)='object'),
 close_note text check(close_note is null or length(close_note)<=500),
 close_approved_by uuid,
 report jsonb,
 foreign key(terminal_id,venue_id) references public.pos_terminals(id,venue_id),
 unique(id,venue_id),
 check((status='open' and closed_at is null) or (status='closed' and closed_at is not null and counted_cash_minor is not null))
);
create unique index cash_sessions_one_open on private.cash_sessions(terminal_id) where status='open';
create index cash_sessions_venue on private.cash_sessions(venue_id,opened_at desc);
alter table private.cash_sessions enable row level security;
revoke all on private.cash_sessions from public,anon,authenticated;

create table private.cash_movements(
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references private.cash_sessions(id),
 venue_id uuid not null references public.venues(id),
 kind text not null check(kind in ('float','sale','cash_in','cash_out','refund','adjust')),
 amount_minor integer not null check(amount_minor<>0),
 reason text check(reason is null or length(reason)<=200),
 tender_id uuid,
 refund_id uuid,
 actor_id uuid,
 approved_by uuid,
 created_at timestamptz not null default now()
);
create index cash_movements_session on private.cash_movements(session_id,created_at);
alter table private.cash_movements enable row level security;
revoke all on private.cash_movements from public,anon,authenticated;
create trigger cash_movements_append_only before update or delete on private.cash_movements for each row execute function private.audit_append_only();

-- ---------------------------------------------------------------------------
-- Cuentas, líneas, cobros y devoluciones
-- ---------------------------------------------------------------------------

create table private.pos_counters(venue_id uuid not null references public.venues(id) on delete cascade,business_date date not null,last integer not null default 0,primary key(venue_id,business_date));
alter table private.pos_counters enable row level security;
revoke all on private.pos_counters from public,anon,authenticated;

create table public.pos_checks(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 number integer not null check(number>0),
 business_date date not null,
 kind text not null default 'quick' check(kind in ('quick','tab','table')),
 status text not null default 'open' check(status in ('open','paid','voided','merged')),
 name text check(name is null or char_length(name) between 1 and 60),
 spot_id uuid,
 guests integer check(guests is null or guests between 1 and 200),
 server_id uuid references auth.users(id),
 customer_id uuid references auth.users(id),
 opened_by uuid not null,
 opened_at timestamptz not null default now(),
 opened_session_id uuid,
 subtotal_minor integer not null default 0 check(subtotal_minor>=0),
 line_discount_minor integer not null default 0 check(line_discount_minor>=0),
 discount_minor integer not null default 0 check(discount_minor>=0),
 discount jsonb check(discount is null or jsonb_typeof(discount)='object'),
 service_rate_bp integer not null default 0 check(service_rate_bp between 0 and 3000),
 service_waived boolean not null default false,
 service_minor integer not null default 0 check(service_minor>=0),
 tax_minor integer not null default 0 check(tax_minor>=0),
 total_minor integer not null default 0 check(total_minor>=0),
 paid_minor integer not null default 0 check(paid_minor>=0),
 tip_minor integer not null default 0 check(tip_minor>=0),
 refunded_minor integer not null default 0 check(refunded_minor>=0),
 merged_into uuid references public.pos_checks(id),
 closed_at timestamptz,
 closed_by uuid,
 void_reason text check(void_reason is null or length(void_reason)<=200),
 version integer not null default 1,
 updated_at timestamptz not null default now(),
 unique(venue_id,business_date,number),
 unique(id,venue_id),
 foreign key(spot_id,venue_id) references public.delivery_spots(id,venue_id),
 check(status<>'paid' or paid_minor>=total_minor)
);
create index pos_checks_open on public.pos_checks(venue_id,status,opened_at desc);
create index pos_checks_day on public.pos_checks(venue_id,business_date);
create unique index pos_checks_spot_open on public.pos_checks(spot_id) where status='open' and spot_id is not null;
alter table public.pos_checks enable row level security;
revoke all on public.pos_checks from public,anon,authenticated;
grant select on public.pos_checks to authenticated;
create policy pos_checks_read on public.pos_checks for select to authenticated using (private.pos_level(venue_id)>=1);

create table public.pos_check_lines(
 id uuid primary key default gen_random_uuid(),
 check_id uuid not null,
 venue_id uuid not null,
 product_id uuid not null,
 name_snapshot text not null,
 unit_price_minor integer not null check(unit_price_minor between 0 and 100000000),
 modifiers jsonb not null default '[]' check(jsonb_typeof(modifiers)='array'),
 modifiers_minor integer not null default 0 check(modifiers_minor between 0 and 100000000),
 quantity integer not null check(quantity between 1 and 999),
 gross_minor integer not null,
 discount_minor integer not null default 0,
 tax_rate_bp integer not null check(tax_rate_bp between 0 and 10000),
 comp boolean not null default false,
 comp_reason text check(comp_reason is null or length(comp_reason)<=200),
 note text check(note is null or length(note)<=200),
 seat integer check(seat is null or seat between 1 and 50),
 station text not null default 'bar' check(char_length(station) between 1 and 30),
 status text not null default 'active' check(status in ('active','voided')),
 sent_at timestamptz,
 kds_status text not null default 'new' check(kds_status in ('new','preparing','ready','served')),
 kds_updated_at timestamptz,
 created_by uuid not null,
 -- clock_timestamp: varias líneas del mismo comando conservan el orden en que se agregaron.
 created_at timestamptz not null default clock_timestamp(),
 voided_by uuid,
 voided_at timestamptz,
 void_reason text check(void_reason is null or length(void_reason)<=200),
 void_restocked boolean,
 approved_by uuid,
 moved_from uuid,
 foreign key(check_id,venue_id) references public.pos_checks(id,venue_id),
 foreign key(product_id,venue_id) references public.products(id,venue_id),
 check(gross_minor=(unit_price_minor+modifiers_minor)*quantity),
 check(discount_minor between 0 and gross_minor),
 check(not comp or discount_minor=gross_minor)
);
create index pos_lines_check on public.pos_check_lines(check_id,created_at);
create index pos_lines_kds on public.pos_check_lines(venue_id,station,kds_status) where status='active' and sent_at is not null;
alter table public.pos_check_lines enable row level security;
revoke all on public.pos_check_lines from public,anon,authenticated;
grant select on public.pos_check_lines to authenticated;
create policy pos_lines_read on public.pos_check_lines for select to authenticated using (private.pos_level(venue_id)>=1);

create table private.pos_tenders(
 id uuid primary key default gen_random_uuid(),
 check_id uuid not null references public.pos_checks(id),
 venue_id uuid not null references public.venues(id),
 session_id uuid not null references private.cash_sessions(id),
 method text not null check(method in ('cash','card_external','sinpe','transfer','voucher','other')),
 amount_minor integer not null check(amount_minor>0),
 tip_minor integer not null default 0 check(tip_minor>=0),
 tendered_minor integer check(tendered_minor is null or tendered_minor>=0),
 change_minor integer not null default 0 check(change_minor>=0),
 reference text check(reference is null or length(reference)<=60),
 status text not null default 'captured' check(status in ('captured','voided')),
 refunded_minor integer not null default 0,
 idempotency_key text not null check(length(idempotency_key) between 8 and 100),
 created_by uuid not null,
 created_at timestamptz not null default now(),
 voided_by uuid,
 voided_at timestamptz,
 void_reason text check(void_reason is null or length(void_reason)<=200),
 approved_by uuid,
 check(refunded_minor between 0 and amount_minor+tip_minor),
 check(method='cash' or (tendered_minor is null and change_minor=0)),
 check(method<>'cash' or tendered_minor=amount_minor+tip_minor+change_minor),
 unique(venue_id,idempotency_key)
);
create index pos_tenders_check on private.pos_tenders(check_id);
create index pos_tenders_session on private.pos_tenders(session_id);
alter table private.pos_tenders enable row level security;
revoke all on private.pos_tenders from public,anon,authenticated;

create table private.pos_refunds(
 id uuid primary key default gen_random_uuid(),
 check_id uuid not null references public.pos_checks(id),
 venue_id uuid not null references public.venues(id),
 tender_id uuid not null references private.pos_tenders(id),
 session_id uuid references private.cash_sessions(id),
 amount_minor integer not null check(amount_minor>0),
 reason text not null check(char_length(reason) between 3 and 200),
 restocked jsonb not null default '[]',
 idempotency_key text not null check(length(idempotency_key) between 8 and 100),
 created_by uuid not null,
 approved_by uuid not null,
 created_at timestamptz not null default now(),
 unique(venue_id,idempotency_key)
);
create index pos_refunds_check on private.pos_refunds(check_id);
alter table private.pos_refunds enable row level security;
revoke all on private.pos_refunds from public,anon,authenticated;
create trigger pos_refunds_append_only before update or delete on private.pos_refunds for each row execute function private.audit_append_only();

-- Idempotencia genérica de comandos de caja (abrir cuenta, agregar líneas): misma clave = misma respuesta.
create table private.pos_commands(actor_id uuid not null,command_key text not null check(length(command_key) between 8 and 100),venue_id uuid not null,result jsonb not null,created_at timestamptz not null default now(),primary key(actor_id,command_key));
alter table private.pos_commands enable row level security;
revoke all on private.pos_commands from public,anon,authenticated;

-- ---------------------------------------------------------------------------
-- Un solo motor de inventario para el pedido digital y la caja
-- ---------------------------------------------------------------------------

alter table private.stock_movements add column if not exists check_line_id uuid references public.pos_check_lines(id);
do $$ declare c text; begin
 select conname into c from pg_constraint where conrelid='private.stock_movements'::regclass and contype='c' and pg_get_constraintdef(oid) like '%kind%';
 if c is not null then execute format('alter table private.stock_movements drop constraint %I',c); end if;
end $$;
alter table private.stock_movements add constraint stock_movements_kind_check check(kind in ('initial','adjust','sale','restock','pos_sale','pos_return'));
create index stock_movements_line on private.stock_movements(check_line_id) where check_line_id is not null;

-- Descuenta unidades con bloqueo de fila (sin sobreventa). Sin fila de stock = ilimitado. Al llegar a 0 apaga el producto.
create function private.stock_take(p_product uuid,p_qty integer,p_kind text,p_order uuid,p_line uuid) returns void language plpgsql security definer set search_path='' as $$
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

-- Devuelve unidades (anulación antes de preparar o devolución con reposición). Vuelve a encender lo que apagó el sistema.
create function private.stock_give_back(p_product uuid,p_qty integer,p_line uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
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

-- Misma conducta que en 039, ahora a través del motor compartido.
create or replace function private.stock_on_item() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform private.stock_take(new.product_id,new.quantity,'sale',new.order_id,null);
 return new;
end $$;

-- ---------------------------------------------------------------------------
-- Cálculo de la cuenta (siempre en el servidor)
-- ---------------------------------------------------------------------------

-- Precios con IVA incluido. El descuento de la cuenta se reparte entre las líneas en proporción a su neto; el IVA incluido y la
-- base sin IVA se calculan por línea con su tasa. El servicio se calcula sobre la base sin IVA. Sin decimales (montos enteros).
create function private.pos_recalc(p_check uuid) returns public.pos_checks language plpgsql security definer set search_path='' as $$
declare c public.pos_checks; sub integer; ldisc integer; net integer; cdisc integer; base numeric; tax numeric; svc integer;
begin
 select * into c from public.pos_checks where id=p_check for update;
 select coalesce(sum(gross_minor),0),coalesce(sum(discount_minor),0) into sub,ldisc from public.pos_check_lines where check_id=p_check and status='active';
 net:=sub-ldisc;
 cdisc:=case when c.discount is null then 0
  when c.discount->>'kind'='percent' then round(net*(c.discount->>'value')::numeric/10000)::integer
  else least(net,(c.discount->>'value')::integer) end;
 cdisc:=least(greatest(cdisc,0),net);
 select coalesce(sum(x.alloc*10000.0/(10000+x.tax_rate_bp)),0),coalesce(sum(x.alloc-x.alloc*10000.0/(10000+x.tax_rate_bp)),0) into base,tax
  from (select l.tax_rate_bp,(l.gross_minor-l.discount_minor)-case when net>0 then (l.gross_minor-l.discount_minor)::numeric*cdisc/net else 0 end as alloc
        from public.pos_check_lines l where l.check_id=p_check and l.status='active') x;
 svc:=case when c.service_waived then 0 else round(base*c.service_rate_bp/10000)::integer end;
 update public.pos_checks set subtotal_minor=sub,line_discount_minor=ldisc,discount_minor=cdisc,service_minor=svc,tax_minor=round(tax)::integer,
  total_minor=net-cdisc+svc,version=version+1,updated_at=now()
  where id=p_check returning * into c;
 return c;
end $$;

create function private.pos_check_json(p_check uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'id',c.id,'venueId',c.venue_id,'number',c.number,'businessDate',c.business_date,'kind',c.kind,'status',c.status,'name',c.name,
  'spotId',c.spot_id,'spotLabel',(select s.label from public.delivery_spots s where s.id=c.spot_id),'guests',c.guests,
  'serverId',c.server_id,'serverName',(select coalesce(nullif(p.full_name,''),p.username) from public.profiles p where p.user_id=c.server_id),
  'openedAt',c.opened_at,'closedAt',c.closed_at,
  'subtotalMinor',c.subtotal_minor,'lineDiscountMinor',c.line_discount_minor,'discountMinor',c.discount_minor,'discount',c.discount,
  'serviceRateBp',c.service_rate_bp,'serviceWaived',c.service_waived,'serviceMinor',c.service_minor,'taxMinor',c.tax_minor,
  'totalMinor',c.total_minor,'paidMinor',c.paid_minor,'dueMinor',greatest(c.total_minor-c.paid_minor,0),'tipMinor',c.tip_minor,'refundedMinor',c.refunded_minor,
  'version',c.version,'mergedInto',c.merged_into,
  'lines',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'productId',l.product_id,'name',l.name_snapshot,'unitPriceMinor',l.unit_price_minor,
     'modifiers',l.modifiers,'modifiersMinor',l.modifiers_minor,'quantity',l.quantity,'grossMinor',l.gross_minor,'discountMinor',l.discount_minor,
     'taxRateBp',l.tax_rate_bp,'comp',l.comp,'compReason',l.comp_reason,'note',l.note,'seat',l.seat,'station',l.station,'status',l.status,
     'sentAt',l.sent_at,'kdsStatus',l.kds_status,'voidReason',l.void_reason,'createdAt',l.created_at) order by l.created_at,l.id)
    from public.pos_check_lines l where l.check_id=c.id),'[]'::jsonb),
  'tenders',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'method',t.method,'amountMinor',t.amount_minor,'tipMinor',t.tip_minor,
     'tenderedMinor',t.tendered_minor,'changeMinor',t.change_minor,'reference',t.reference,'status',t.status,'refundedMinor',t.refunded_minor,'createdAt',t.created_at) order by t.created_at)
    from private.pos_tenders t where t.check_id=c.id),'[]'::jsonb),
  'refunds',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'tenderId',r.tender_id,'amountMinor',r.amount_minor,'reason',r.reason,'createdAt',r.created_at) order by r.created_at)
    from private.pos_refunds r where r.check_id=c.id),'[]'::jsonb))
 from public.pos_checks c where c.id=p_check $$;

-- ---------------------------------------------------------------------------
-- Autorizaciones con PIN
-- ---------------------------------------------------------------------------

-- Quién autoriza una acción que exige `p_min`. Sin `approval`, la persona en sesión (si alcanza el nivel). Con `approval`
-- ({userId,pin}), otra persona del local con ese nivel y PIN correcto. Devuelve el id de quien autoriza o NULL si el PIN falla
-- (el contador de fallos se guarda: por eso no se lanza excepción, el llamador responde APPROVAL_INVALID sin otros cambios).
create function private.pos_approver(p_venue uuid,p_approval jsonb,p_min integer) returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid; pin text; s private.staff_pins;
begin
 if p_approval is null or jsonb_typeof(p_approval)<>'object' then
  if private.pos_level(p_venue)>=p_min then return auth.uid(); end if;
  raise exception 'APPROVAL_REQUIRED';
 end if;
 uid:=private.in_uuid(p_approval,'userId');
 pin:=coalesce(p_approval->>'pin','');
 if pin !~ '^\d{4,8}$' then raise exception 'INVALID_INPUT'; end if;
 select * into s from private.staff_pins where user_id=uid for update;
 if not found then return null; end if;
 if s.locked_until is not null and s.locked_until>now() then raise exception 'PIN_LOCKED'; end if;
 if private.pin_digest(s.salt,pin)<>s.pin_hash then
  update private.staff_pins set failed=failed+1,locked_until=case when failed+1>=5 then now()+interval '15 minutes' else null end where user_id=uid;
  return null;
 end if;
 update private.staff_pins set failed=0,locked_until=null where user_id=uid;
 if private.pos_user_level(p_venue,uid)<p_min then raise exception 'APPROVER_NOT_AUTHORIZED'; end if;
 return uid;
end $$;

create function public.pos_pin_set(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare pin text:=coalesce(input->>'pin',''); salt text;
begin
 if auth.uid() is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'SESSION_REQUIRED'; end if;
 if not exists(select 1 from public.memberships where user_id=auth.uid()) and not exists(select 1 from public.org_memberships where user_id=auth.uid() and status='active')
    and not private.is_platform_operator() then raise exception 'NOT_AUTHORIZED'; end if;
 if pin !~ '^\d{4,8}$' then raise exception 'INVALID_INPUT'; end if;
 -- Rechaza PIN triviales: todas las cifras iguales o una escalera ascendente/descendente.
 if pin ~ '^(\d)\1+$' or position(pin in '0123456789012')>0 or position(pin in '9876543210987')>0 then raise exception 'PIN_TOO_SIMPLE'; end if;
 salt:=encode(sha256(convert_to(gen_random_uuid()::text||clock_timestamp()::text,'UTF8')),'hex');
 insert into private.staff_pins(user_id,salt,pin_hash) values(auth.uid(),salt,private.pin_digest(salt,pin))
  on conflict(user_id) do update set salt=excluded.salt,pin_hash=excluded.pin_hash,failed=0,locked_until=null,updated_at=now();
 return jsonb_build_object('ok',true);
end $$;

-- ---------------------------------------------------------------------------
-- Configuración: módulos, ajustes y terminales
-- ---------------------------------------------------------------------------

create function public.venue_module_set(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); m text:=private.in_text(input,'module',30,true); en boolean;
begin
 perform private.pos_require(v,4);
 if jsonb_typeof(input->'enabled')<>'boolean' then raise exception 'INVALID_INPUT'; end if;
 en:=(input->>'enabled')::boolean;
 insert into public.venue_modules(venue_id,module,enabled,config,updated_by) values(v,m,en,coalesce(input->'config','{}'),auth.uid())
  on conflict(venue_id,module) do update set enabled=excluded.enabled,config=case when input ? 'config' then excluded.config else public.venue_modules.config end,updated_at=now(),updated_by=auth.uid();
 perform private.pos_audit('venue.module_set','venue',v,v,jsonb_build_object('module',m,'enabled',en),input->'meta');
 return jsonb_build_object('venueId',v,'module',m,'enabled',en);
exception when check_violation then raise exception 'INVALID_INPUT';
end $$;

create function private.pos_settings_row(p_venue uuid) returns private.pos_settings language plpgsql security definer set search_path='' as $$
declare s private.pos_settings;
begin
 select * into s from private.pos_settings where venue_id=p_venue;
 if not found then insert into private.pos_settings(venue_id) values(p_venue) on conflict do nothing; select * into s from private.pos_settings where venue_id=p_venue; end if;
 return s;
end $$;

create function public.pos_settings_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); s private.pos_settings;
begin
 perform private.pos_require(v,4);
 s:=private.pos_settings_row(v);
 update private.pos_settings set
  tax_rate_bp=case when input ? 'taxRateBp' then private.in_int(input,'taxRateBp',0,10000) else tax_rate_bp end,
  service_rate_bp=case when input ? 'serviceRateBp' then private.in_int(input,'serviceRateBp',0,3000) else service_rate_bp end,
  discount_without_approval_bp=case when input ? 'discountWithoutApprovalBp' then private.in_int(input,'discountWithoutApprovalBp',0,10000) else discount_without_approval_bp end,
  cash_out_without_approval_minor=case when input ? 'cashOutWithoutApprovalMinor' then private.in_minor(input,'cashOutWithoutApprovalMinor') else cash_out_without_approval_minor end,
  close_difference_tolerance_minor=case when input ? 'closeDifferenceToleranceMinor' then private.in_minor(input,'closeDifferenceToleranceMinor') else close_difference_tolerance_minor end,
  receipt_footer=case when input ? 'receiptFooter' then coalesce(private.in_text(input,'receiptFooter',300),'') else receipt_footer end,
  updated_at=now(),updated_by=auth.uid()
 where venue_id=v returning * into s;
 perform private.pos_audit('pos.settings_save','venue',v,v,to_jsonb(s)-'venue_id'-'updated_by',input->'meta');
 return to_jsonb(s);
end $$;

create function public.pos_terminal_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); tid uuid:=private.in_uuid(input,'id',false); t public.pos_terminals;
begin
 perform private.pos_require(v,4);
 if tid is null then
  insert into public.pos_terminals(venue_id,name,kind,verification,config,created_by)
  values(v,private.in_text(input,'name',40,true),coalesce(private.in_text(input,'kind',30),'register'),coalesce(private.in_text(input,'verification',20),'theoretical'),coalesce(input->'config','{}'),auth.uid())
  returning * into t;
 else
  update public.pos_terminals set
   name=coalesce(private.in_text(input,'name',40),name),kind=coalesce(private.in_text(input,'kind',30),kind),
   verification=coalesce(private.in_text(input,'verification',20),verification),
   status=coalesce(private.in_text(input,'status',20),status),config=case when input ? 'config' then input->'config' else config end
  where id=tid and venue_id=v returning * into t;
  if not found then raise exception 'NOT_FOUND'; end if;
  if t.status='retired' and exists(select 1 from private.cash_sessions where terminal_id=tid and status='open') then raise exception 'SESSION_OPEN'; end if;
 end if;
 perform private.pos_audit('pos.terminal_save','pos_terminal',t.id,v,jsonb_build_object('name',t.name,'kind',t.kind,'status',t.status,'verification',t.verification),input->'meta');
 return to_jsonb(t);
exception
 when unique_violation then raise exception 'NAME_TAKEN';
 when check_violation then raise exception 'INVALID_INPUT';
end $$;

-- Latido del dispositivo: estado declarado (papel, gaveta, batería) para diagnóstico y monitoreo.
create function public.pos_terminal_heartbeat(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare tid uuid:=private.in_uuid(input,'id'); t public.pos_terminals;
begin
 select * into t from public.pos_terminals where id=tid;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(t.venue_id,1,false);
 if input ? 'status' and jsonb_typeof(input->'status')<>'object' then raise exception 'INVALID_INPUT'; end if;
 if length(coalesce(input->>'status',''))>2000 then raise exception 'INVALID_INPUT'; end if;
 update public.pos_terminals set last_seen_at=now(),last_status=coalesce(input->'status',last_status) where id=tid;
 return jsonb_build_object('id',tid,'lastSeenAt',now());
end $$;

-- ---------------------------------------------------------------------------
-- Turnos de caja
-- ---------------------------------------------------------------------------

create function private.pos_session_expected(p_session uuid) returns integer language sql stable security definer set search_path='' as $$
 select coalesce(sum(amount_minor),0)::integer from private.cash_movements where session_id=p_session $$;

create function public.pos_session_open(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare tid uuid:=private.in_uuid(input,'terminalId'); t public.pos_terminals; f integer:=private.in_minor(input,'openingFloatMinor'); s private.cash_sessions;
begin
 select * into t from public.pos_terminals where id=tid;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(t.venue_id,3);
 if t.status<>'active' or t.kind not in ('register','handheld') then raise exception 'TERMINAL_NOT_REGISTER'; end if;
 insert into private.cash_sessions(venue_id,terminal_id,business_date,opened_by,opening_float_minor)
 values(t.venue_id,tid,private.pos_business_date(now()),auth.uid(),f) returning * into s;
 if f>0 then insert into private.cash_movements(session_id,venue_id,kind,amount_minor,reason,actor_id) values(s.id,s.venue_id,'float',f,'Fondo inicial',auth.uid()); end if;
 perform private.pos_audit('pos.session_open','cash_session',s.id,s.venue_id,jsonb_build_object('terminal',t.name,'float_minor',f,'business_date',s.business_date),input->'meta');
 return jsonb_build_object('id',s.id,'terminalId',tid,'businessDate',s.business_date,'openingFloatMinor',f,'openedAt',s.opened_at);
exception when unique_violation then raise exception 'SESSION_ALREADY_OPEN';
end $$;

create function public.pos_cash_move(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid:=private.in_uuid(input,'sessionId'); s private.cash_sessions; k text:=private.in_text(input,'kind',20,true);
 amt integer:=private.in_minor(input,'amountMinor',1); reason text:=private.in_text(input,'reason',200,true); st private.pos_settings; appr uuid; mv private.cash_movements;
begin
 select * into s from private.cash_sessions where id=sid for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(s.venue_id,3);
 if s.status<>'open' then raise exception 'SESSION_CLOSED'; end if;
 if k not in ('cash_in','cash_out') then raise exception 'INVALID_INPUT'; end if;
 st:=private.pos_settings_row(s.venue_id);
 if k='cash_out' then
  if amt>private.pos_session_expected(sid) then raise exception 'INSUFFICIENT_CASH'; end if;
  if amt>st.cash_out_without_approval_minor then
   appr:=private.pos_approver(s.venue_id,input->'approval',4);
   if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
  end if;
 end if;
 insert into private.cash_movements(session_id,venue_id,kind,amount_minor,reason,actor_id,approved_by)
 values(sid,s.venue_id,k,case when k='cash_out' then -amt else amt end,reason,auth.uid(),appr) returning * into mv;
 perform private.pos_audit('pos.cash_'||case when k='cash_out' then 'out' else 'in' end,'cash_session',sid,s.venue_id,jsonb_build_object('amount_minor',amt,'reason',reason,'approved_by',appr),input->'meta');
 return jsonb_build_object('id',mv.id,'expectedCashMinor',private.pos_session_expected(sid));
end $$;

-- Resumen del turno (X sin cerrar, Z al cerrar). Separa ventas, IVA incluido, servicio, propinas, descuentos, cortesías,
-- anulaciones y devoluciones; el efectivo esperado sale solo de los movimientos de la gaveta.
create function private.pos_session_summary(p_session uuid) returns jsonb language sql stable security definer set search_path='' as $$
 with s as (select * from private.cash_sessions where id=p_session),
 t as (select * from private.pos_tenders where session_id=p_session and status='captured'),
 rf as (select * from private.pos_refunds where session_id=p_session)
 select jsonb_build_object(
  'sessionId',s.id,'venueId',s.venue_id,'terminalId',s.terminal_id,'terminal',(select name from public.pos_terminals where id=s.terminal_id),
  'status',s.status,'businessDate',s.business_date,'openedAt',s.opened_at,'closedAt',s.closed_at,
  'openedBy',s.opened_by,'closedBy',s.closed_by,
  'openingFloatMinor',s.opening_float_minor,
  'byMethod',coalesce((select jsonb_object_agg(method,jsonb_build_object('count',n,'amountMinor',amt,'tipMinor',tip)) from (select method,count(*) n,sum(amount_minor) amt,sum(tip_minor) tip from t group by method) x),'{}'::jsonb),
  'paymentsMinor',(select coalesce(sum(amount_minor),0) from t),
  'tipsMinor',(select coalesce(sum(tip_minor),0) from t),
  'refundsMinor',(select coalesce(sum(amount_minor),0) from rf),
  'cashInMinor',(select coalesce(sum(amount_minor),0) from private.cash_movements where session_id=s.id and kind='cash_in'),
  'cashOutMinor',(select coalesce(-sum(amount_minor),0) from private.cash_movements where session_id=s.id and kind='cash_out'),
  'cashSalesMinor',(select coalesce(sum(amount_minor),0) from private.cash_movements where session_id=s.id and kind='sale'),
  'cashRefundsMinor',(select coalesce(-sum(amount_minor),0) from private.cash_movements where session_id=s.id and kind='refund'),
  'expectedCashMinor',private.pos_session_expected(s.id),
  'countedCashMinor',s.counted_cash_minor,'differenceMinor',s.difference_minor,
  'checksPaid',(select count(*) from public.pos_checks c where c.status='paid' and exists(select 1 from t where t.check_id=c.id)),
  'voidedTenders',(select count(*) from private.pos_tenders where session_id=p_session and status='voided'))
 from s $$;

create function public.pos_session_close(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare sid uuid:=private.in_uuid(input,'sessionId'); s private.cash_sessions; counted integer:=private.in_minor(input,'countedCashMinor');
 note text:=private.in_text(input,'note',500); st private.pos_settings; expected integer; diff integer; appr uuid; rep jsonb;
begin
 select * into s from private.cash_sessions where id=sid for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(s.venue_id,3);
 if s.status<>'open' then raise exception 'SESSION_CLOSED'; end if;
 if input ? 'denominations' and jsonb_typeof(input->'denominations')<>'object' then raise exception 'INVALID_INPUT'; end if;
 st:=private.pos_settings_row(s.venue_id);
 expected:=private.pos_session_expected(sid);
 diff:=counted-expected;
 if abs(diff)>st.close_difference_tolerance_minor then
  if note is null then raise exception 'NOTE_REQUIRED'; end if;
  appr:=private.pos_approver(s.venue_id,input->'approval',4);
  if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
 end if;
 update private.cash_sessions set status='closed',closed_by=auth.uid(),closed_at=now(),counted_cash_minor=counted,expected_cash_minor=expected,
  difference_minor=diff,denominations=input->'denominations',close_note=note,close_approved_by=appr where id=sid;
 rep:=private.pos_session_summary(sid);
 update private.cash_sessions set report=rep where id=sid;
 perform private.pos_audit('pos.session_close','cash_session',sid,s.venue_id,jsonb_build_object('expected_minor',expected,'counted_minor',counted,'difference_minor',diff,'approved_by',appr),input->'meta');
 return rep;
end $$;

create function public.pos_session_report(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare sid uuid:=private.in_uuid(input,'sessionId'); s private.cash_sessions;
begin
 select * into s from private.cash_sessions where id=sid;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(s.venue_id,3,false);
 return private.pos_session_summary(sid);
end $$;

-- ---------------------------------------------------------------------------
-- Cuentas
-- ---------------------------------------------------------------------------

create function private.pos_lock_check(p_check uuid,p_min integer default 2) returns public.pos_checks language plpgsql security definer set search_path='' as $$
declare c public.pos_checks;
begin
 select * into c from public.pos_checks where id=p_check for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(c.venue_id,p_min);
 return c;
end $$;

create function private.pos_open_session_for(p_venue uuid,p_session uuid) returns private.cash_sessions language plpgsql security definer set search_path='' as $$
declare s private.cash_sessions;
begin
 select * into s from private.cash_sessions where id=p_session;
 if not found or s.venue_id<>p_venue then raise exception 'SESSION_REQUIRED'; end if;
 if s.status<>'open' then raise exception 'SESSION_CLOSED'; end if;
 return s;
end $$;

create function private.pos_remember(p_key text,p_venue uuid,p_result jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 insert into private.pos_commands(actor_id,command_key,venue_id,result) values(auth.uid(),p_key,p_venue,p_result);
 return p_result;
end $$;

create function public.pos_check_open(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); k text:=coalesce(private.in_text(input,'kind',10),'quick'); key text:=private.in_text(input,'idempotencyKey',100,true);
 spot uuid:=private.in_uuid(input,'spotId',false); server uuid:=private.in_uuid(input,'serverId',false); sid uuid:=private.in_uuid(input,'sessionId',false);
 prev jsonb; n integer; bd date; c public.pos_checks; st private.pos_settings; s private.cash_sessions;
begin
 perform private.pos_require(v,2);
 select result into prev from private.pos_commands where actor_id=auth.uid() and command_key=key;
 if found then return prev; end if;
 if k not in ('quick','tab','table') then raise exception 'INVALID_INPUT'; end if;
 if k='table' and spot is null then raise exception 'SPOT_REQUIRED'; end if;
 if spot is not null and not exists(select 1 from public.delivery_spots where id=spot and venue_id=v) then raise exception 'NOT_FOUND'; end if;
 if spot is not null and exists(select 1 from public.pos_checks where spot_id=spot and status='open') then raise exception 'SPOT_OCCUPIED'; end if;
 if server is not null and private.pos_user_level(v,server)<2 then raise exception 'INVALID_SERVER'; end if;
 if sid is not null then s:=private.pos_open_session_for(v,sid); bd:=s.business_date; else bd:=private.pos_business_date(now()); end if;
 st:=private.pos_settings_row(v);
 insert into private.pos_counters(venue_id,business_date,last) values(v,bd,1)
  on conflict(venue_id,business_date) do update set last=private.pos_counters.last+1 returning last into n;
 insert into public.pos_checks(venue_id,number,business_date,kind,name,spot_id,guests,server_id,opened_by,opened_session_id,service_rate_bp)
 values(v,n,bd,k,private.in_text(input,'name',60),spot,private.in_int(input,'guests',1,200,0),coalesce(server,auth.uid()),auth.uid(),sid,
        case when k='quick' and coalesce((input->>'service')::boolean,false)=false then 0 else st.service_rate_bp end)
 returning * into c;
 perform private.pos_audit('pos.check_open','pos_check',c.id,v,jsonb_build_object('number',n,'kind',k),input->'meta');
 return private.pos_remember(key,v,private.pos_check_json(c.id));
exception when unique_violation then
 if exists(select 1 from private.pos_commands where actor_id=auth.uid() and command_key=key) then return (select result from private.pos_commands where actor_id=auth.uid() and command_key=key); end if;
 raise exception 'SPOT_OCCUPIED';
end $$;
-- guests=0 viene del valor por defecto de in_int: se guarda NULL.
create function private.pos_null_guests() returns trigger language plpgsql set search_path='' as $$ begin if new.guests=0 then new.guests:=null; end if; return new; end $$;
create trigger pos_checks_guests before insert or update of guests on public.pos_checks for each row execute function private.pos_null_guests();

create function public.pos_check_update(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); spot uuid; server uuid;
begin
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if input ? 'spotId' then
  spot:=private.in_uuid(input,'spotId',false);
  if spot is not null and not exists(select 1 from public.delivery_spots where id=spot and venue_id=c.venue_id) then raise exception 'NOT_FOUND'; end if;
  if spot is not null and exists(select 1 from public.pos_checks where spot_id=spot and status='open' and id<>c.id) then raise exception 'SPOT_OCCUPIED'; end if;
 end if;
 if input ? 'serverId' then
  server:=private.in_uuid(input,'serverId',false);
  if server is not null and private.pos_user_level(c.venue_id,server)<2 then raise exception 'INVALID_SERVER'; end if;
 end if;
 update public.pos_checks set
  name=case when input ? 'name' then private.in_text(input,'name',60) else name end,
  guests=case when input ? 'guests' then private.in_int(input,'guests',1,200,0) else guests end,
  spot_id=case when input ? 'spotId' then spot else spot_id end,
  kind=case when input ? 'spotId' then case when spot is not null then 'table' when kind='table' then 'tab' else kind end else kind end,
  server_id=case when input ? 'serverId' then coalesce(server,server_id) else server_id end,
  version=version+1,updated_at=now()
 where id=c.id;
 if input ? 'spotId' or input ? 'serverId' then
  perform private.pos_audit('pos.check_transfer','pos_check',c.id,c.venue_id,jsonb_build_object('from_spot',c.spot_id,'to_spot',spot,'from_server',c.server_id,'to_server',server),input->'meta');
 end if;
 return private.pos_check_json(c.id);
exception when unique_violation then raise exception 'SPOT_OCCUPIED';
end $$;

-- Agrega productos: el precio, el impuesto y la disponibilidad salen de la base. Si el navegador mandó un precio esperado distinto,
-- se rechaza (PRICE_CHANGED) para que la pantalla muestre el precio actual. Descuenta stock en la misma transacción.
create function public.pos_check_add(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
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

-- Envía a barra/cocina lo que aún no salió (comanda). Las líneas enviadas ya no se anulan sin autorización.
create function public.pos_check_send(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); n integer;
begin
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 update public.pos_check_lines set sent_at=now(),kds_updated_at=now() where check_id=c.id and status='active' and sent_at is null;
 get diagnostics n=row_count;
 return jsonb_build_object('sent',n,'check',private.pos_check_json(c.id));
end $$;

-- Anular una línea. Sin enviar: quien vende la anula y las unidades vuelven. Enviada: exige gerencia (o PIN) y por defecto se da por
-- consumida (merma); `restock=true` la devuelve al stock.
create function public.pos_line_void(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.pos_check_lines; c public.pos_checks; reason text:=private.in_text(input,'reason',200,true); appr uuid; restock boolean;
begin
 select * into l from public.pos_check_lines where id=private.in_uuid(input,'lineId');
 if not found then raise exception 'NOT_FOUND'; end if;
 c:=private.pos_lock_check(l.check_id);
 select * into l from public.pos_check_lines where id=l.id for update;
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if l.status<>'active' then raise exception 'ALREADY_VOIDED'; end if;
 if l.sent_at is not null then
  appr:=private.pos_approver(c.venue_id,input->'approval',4);
  if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
  restock:=coalesce((input->>'restock')::boolean,false);
 else
  restock:=true;
 end if;
 update public.pos_check_lines set status='voided',voided_by=auth.uid(),voided_at=now(),void_reason=reason,void_restocked=restock,approved_by=appr where id=l.id;
 if restock then perform private.stock_give_back(l.product_id,l.quantity,l.id,'Anulación: '||reason); end if;
 perform private.pos_recalc(c.id);
 if (select paid_minor>total_minor from public.pos_checks where id=c.id) then raise exception 'WOULD_UNDERPAY_PAID'; end if;
 perform private.pos_audit('pos.line_void','pos_check',c.id,c.venue_id,jsonb_build_object('line',l.id,'product',l.name_snapshot,'quantity',l.quantity,'gross_minor',l.gross_minor,'sent',l.sent_at is not null,'restock',restock,'reason',reason,'approved_by',appr),input->'meta');
 return private.pos_check_json(c.id);
end $$;

-- Cortesía (la línea queda en cero): siempre con gerencia o PIN, y con motivo.
create function public.pos_line_comp(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare l public.pos_check_lines; c public.pos_checks; reason text:=private.in_text(input,'reason',200,true); appr uuid; on_ boolean:=coalesce((input->>'comp')::boolean,true);
begin
 select * into l from public.pos_check_lines where id=private.in_uuid(input,'lineId');
 if not found then raise exception 'NOT_FOUND'; end if;
 c:=private.pos_lock_check(l.check_id);
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if l.status<>'active' then raise exception 'ALREADY_VOIDED'; end if;
 appr:=private.pos_approver(c.venue_id,input->'approval',4);
 if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
 update public.pos_check_lines set comp=on_,discount_minor=case when on_ then gross_minor else 0 end,comp_reason=case when on_ then reason end,approved_by=appr where id=l.id;
 perform private.pos_recalc(c.id);
 if (select paid_minor>total_minor from public.pos_checks where id=c.id) then raise exception 'WOULD_UNDERPAY_PAID'; end if;
 perform private.pos_audit(case when on_ then 'pos.line_comp' else 'pos.line_uncomp' end,'pos_check',c.id,c.venue_id,jsonb_build_object('line',l.id,'product',l.name_snapshot,'gross_minor',l.gross_minor,'reason',reason,'approved_by',appr),input->'meta');
 return private.pos_check_json(c.id);
end $$;

-- Descuento de la cuenta (porcentaje en puntos básicos o monto). Por encima del tope del local exige gerencia o PIN.
create function public.pos_check_discount(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); k text:=private.in_text(input,'kind',10); val integer;
 reason text; st private.pos_settings; appr uuid; eff integer; net integer;
begin
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 st:=private.pos_settings_row(c.venue_id);
 if k is null then
  update public.pos_checks set discount=null where id=c.id;
 else
  reason:=private.in_text(input,'reason',200,true);
  if k='percent' then val:=private.in_int(input,'value',1,10000);
  elsif k='amount' then val:=private.in_minor(input,'value',1);
  else raise exception 'INVALID_INPUT'; end if;
  net:=c.subtotal_minor-c.line_discount_minor;
  eff:=case when k='percent' then val else case when net>0 then ceil(val*10000.0/net)::integer else 10000 end end;
  if eff>st.discount_without_approval_bp then
   appr:=private.pos_approver(c.venue_id,input->'approval',4);
   if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
  else
   appr:=auth.uid();
  end if;
  update public.pos_checks set discount=jsonb_build_object('kind',k,'value',val,'reason',reason,'by',auth.uid(),'approvedBy',appr) where id=c.id;
 end if;
 perform private.pos_recalc(c.id);
 if (select paid_minor>total_minor from public.pos_checks where id=c.id) then raise exception 'WOULD_UNDERPAY_PAID'; end if;
 perform private.pos_audit('pos.check_discount','pos_check',c.id,c.venue_id,jsonb_build_object('kind',k,'value',val,'reason',reason,'approved_by',appr),input->'meta');
 return private.pos_check_json(c.id);
end $$;

create function public.pos_check_service(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); waive boolean; appr uuid; st private.pos_settings;
begin
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if jsonb_typeof(input->'waived')<>'boolean' then raise exception 'INVALID_INPUT'; end if;
 waive:=(input->>'waived')::boolean;
 if waive then
  appr:=private.pos_approver(c.venue_id,input->'approval',4);
  if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
 end if;
 st:=private.pos_settings_row(c.venue_id);
 update public.pos_checks set service_waived=waive,service_rate_bp=case when not waive and service_rate_bp=0 then st.service_rate_bp else service_rate_bp end where id=c.id;
 perform private.pos_recalc(c.id);
 if (select paid_minor>total_minor from public.pos_checks where id=c.id) then raise exception 'WOULD_UNDERPAY_PAID'; end if;
 perform private.pos_audit('pos.check_service','pos_check',c.id,c.venue_id,jsonb_build_object('waived',waive,'approved_by',appr),input->'meta');
 return private.pos_check_json(c.id);
end $$;

-- Mover líneas (dividir por producto o por persona, transferir a otra cuenta). `toCheckId` vacío crea una cuenta nueva.
-- Cada elemento: {lineId, quantity?}; una cantidad menor divide la línea. Ninguna cuenta puede quedar con más pagado que su total.
create function public.pos_check_move_lines(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare src public.pos_checks; dst public.pos_checks; it jsonb; l public.pos_check_lines; q integer; dst_id uuid:=private.in_uuid(input,'toCheckId',false);
 key text:=private.in_text(input,'idempotencyKey',100,true); prev jsonb; n integer; newline uuid;
begin
 select result into prev from private.pos_commands where actor_id=auth.uid() and command_key=key;
 if found then return prev; end if;
 -- Bloqueo en orden de id para evitar interbloqueos entre dos movimientos cruzados.
 if dst_id is not null and dst_id<private.in_uuid(input,'fromCheckId') then dst:=private.pos_lock_check(dst_id); end if;
 src:=private.pos_lock_check(private.in_uuid(input,'fromCheckId'));
 if dst_id is not null and dst.id is null then dst:=private.pos_lock_check(dst_id); end if;
 if src.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if dst_id is null then
  insert into private.pos_counters(venue_id,business_date,last) values(src.venue_id,src.business_date,1)
   on conflict(venue_id,business_date) do update set last=private.pos_counters.last+1 returning last into n;
  insert into public.pos_checks(venue_id,number,business_date,kind,name,server_id,opened_by,opened_session_id,service_rate_bp,service_waived)
  values(src.venue_id,n,src.business_date,case when src.kind='table' then 'tab' else src.kind end,
         coalesce(private.in_text(input,'name',60),left(coalesce(src.name,'Cuenta '||src.number)||' · parte',60)),src.server_id,auth.uid(),src.opened_session_id,src.service_rate_bp,src.service_waived)
  returning * into dst;
 else
  if dst.venue_id<>src.venue_id or dst.id=src.id then raise exception 'INVALID_INPUT'; end if;
  if dst.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 end if;
 if jsonb_typeof(input->'lines')<>'array' or jsonb_array_length(input->'lines') not between 1 and 100 then raise exception 'INVALID_INPUT'; end if;
 for it in select * from jsonb_array_elements(input->'lines') loop
  select * into l from public.pos_check_lines where id=private.in_uuid(it,'lineId') and check_id=src.id for update;
  if not found or l.status<>'active' then raise exception 'NOT_FOUND'; end if;
  q:=private.in_int(it,'quantity',1,999,l.quantity);
  if q>l.quantity then raise exception 'INVALID_INPUT'; end if;
  if q=l.quantity then
   update public.pos_check_lines set check_id=dst.id,moved_from=src.id where id=l.id;
  else
   -- Divide la línea: el descuento de línea se reparte en proporción (lo que sobra queda en la original).
   update public.pos_check_lines set quantity=l.quantity-q,gross_minor=(l.unit_price_minor+l.modifiers_minor)*(l.quantity-q),
    discount_minor=l.discount_minor-(l.discount_minor*q/l.quantity) where id=l.id;
   insert into public.pos_check_lines(check_id,venue_id,product_id,name_snapshot,unit_price_minor,modifiers,modifiers_minor,quantity,gross_minor,discount_minor,tax_rate_bp,comp,comp_reason,note,seat,station,sent_at,kds_status,created_by,moved_from,approved_by)
   values(dst.id,l.venue_id,l.product_id,l.name_snapshot,l.unit_price_minor,l.modifiers,l.modifiers_minor,q,(l.unit_price_minor+l.modifiers_minor)*q,l.discount_minor*q/l.quantity,l.tax_rate_bp,l.comp,l.comp_reason,l.note,l.seat,l.station,l.sent_at,l.kds_status,auth.uid(),src.id,l.approved_by)
   returning id into newline;
   if l.comp then update public.pos_check_lines set discount_minor=gross_minor where id in (l.id,newline); end if;
  end if;
 end loop;
 perform private.pos_recalc(src.id);
 perform private.pos_recalc(dst.id);
 if (select paid_minor>total_minor from public.pos_checks where id=src.id) then raise exception 'WOULD_UNDERPAY_PAID'; end if;
 perform private.pos_audit('pos.check_move_lines','pos_check',src.id,src.venue_id,jsonb_build_object('to',dst.id,'lines',input->'lines'),input->'meta');
 return private.pos_remember(key,src.venue_id,jsonb_build_object('from',private.pos_check_json(src.id),'to',private.pos_check_json(dst.id)));
end $$;

-- Unir cuentas: todas las líneas pasan a la cuenta destino; la de origen queda «unida». El origen no puede tener cobros.
create function public.pos_check_merge(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=private.in_uuid(input,'fromCheckId'); b uuid:=private.in_uuid(input,'toCheckId'); src public.pos_checks; dst public.pos_checks;
begin
 if a=b then raise exception 'INVALID_INPUT'; end if;
 if a<b then src:=private.pos_lock_check(a); dst:=private.pos_lock_check(b); else dst:=private.pos_lock_check(b); src:=private.pos_lock_check(a); end if;
 if src.venue_id<>dst.venue_id then raise exception 'INVALID_INPUT'; end if;
 if src.status<>'open' or dst.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if exists(select 1 from private.pos_tenders where check_id=src.id and status='captured') then raise exception 'CHECK_HAS_PAYMENTS'; end if;
 update public.pos_check_lines set check_id=dst.id,moved_from=src.id where check_id=src.id;
 update public.pos_checks set status='merged',merged_into=dst.id,closed_at=now(),closed_by=auth.uid(),spot_id=null where id=src.id;
 perform private.pos_recalc(src.id);
 perform private.pos_recalc(dst.id);
 perform private.pos_audit('pos.check_merge','pos_check',src.id,src.venue_id,jsonb_build_object('into',dst.id),input->'meta');
 return private.pos_check_json(dst.id);
end $$;

-- Anular una cuenta completa: sin cobros vigentes, con gerencia o PIN. Las líneas sin enviar vuelven al stock.
create function public.pos_check_void(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); reason text:=private.in_text(input,'reason',200,true); appr uuid; l public.pos_check_lines; has_lines boolean;
begin
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 if exists(select 1 from private.pos_tenders where check_id=c.id and status='captured') then raise exception 'CHECK_HAS_PAYMENTS'; end if;
 has_lines:=exists(select 1 from public.pos_check_lines where check_id=c.id and status='active' and sent_at is not null);
 if has_lines then
  appr:=private.pos_approver(c.venue_id,input->'approval',4);
  if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
 end if;
 for l in select * from public.pos_check_lines where check_id=c.id and status='active' loop
  update public.pos_check_lines set status='voided',voided_by=auth.uid(),voided_at=now(),void_reason=reason,void_restocked=(l.sent_at is null),approved_by=appr where id=l.id;
  if l.sent_at is null then perform private.stock_give_back(l.product_id,l.quantity,l.id,'Cuenta anulada: '||reason); end if;
 end loop;
 perform private.pos_recalc(c.id);
 update public.pos_checks set status='voided',void_reason=reason,closed_at=now(),closed_by=auth.uid(),spot_id=null where id=c.id;
 perform private.pos_audit('pos.check_void','pos_check',c.id,c.venue_id,jsonb_build_object('number',c.number,'total_minor',c.total_minor,'reason',reason,'approved_by',appr),input->'meta');
 return private.pos_check_json(c.id);
end $$;

-- Cobrar (uno o varios medios en la misma llamada: pago mixto; menos que el saldo: pago parcial). Exige un turno de caja abierto.
-- Efectivo: `tenderedMinor` es lo que entrega el cliente; el vuelto se calcula aquí. Ningún cobro supera el saldo pendiente
-- (la propina va aparte). Misma clave de idempotencia = misma respuesta, sin cobrar dos veces.
create function public.pos_check_pay(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId'),2); key text:=private.in_text(input,'idempotencyKey',100,true);
 s private.cash_sessions; it jsonb; m text; amt integer; tip integer; tendered integer; chg integer; due integer; i integer:=0; tkey text; tid uuid; ref text;
 total_tip integer:=0; total_amt integer:=0;
begin
 if exists(select 1 from private.pos_tenders where venue_id=c.venue_id and idempotency_key=key||':0') then
  return jsonb_build_object('replayed',true,'check',private.pos_check_json(c.id));
 end if;
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 s:=private.pos_open_session_for(c.venue_id,private.in_uuid(input,'sessionId'));
 if jsonb_typeof(input->'tenders')<>'array' or jsonb_array_length(input->'tenders') not between 1 and 10 then raise exception 'INVALID_INPUT'; end if;
 due:=c.total_minor-c.paid_minor;
 if due<=0 then raise exception 'NOTHING_DUE'; end if;
 for it in select * from jsonb_array_elements(input->'tenders') loop
  m:=private.in_text(it,'method',20,true);
  if m not in ('cash','card_external','sinpe','transfer','voucher','other') then raise exception 'METHOD_NOT_AVAILABLE'; end if;
  amt:=private.in_minor(it,'amountMinor',1);
  tip:=coalesce(private.in_minor(it,'tipMinor',0,false),0);
  ref:=private.pos_safe_reference(it->>'reference');
  if m in ('sinpe','transfer','voucher') and ref is null then raise exception 'REFERENCE_REQUIRED'; end if;
  if amt>due then raise exception 'AMOUNT_EXCEEDS_DUE'; end if;
  if m='cash' then
   tendered:=coalesce(private.in_minor(it,'tenderedMinor',0,false),amt+tip);
   if tendered<amt+tip then raise exception 'TENDERED_TOO_LOW'; end if;
   chg:=tendered-amt-tip;
  else tendered:=null; chg:=0; end if;
  tkey:=key||':'||i;
  insert into private.pos_tenders(check_id,venue_id,session_id,method,amount_minor,tip_minor,tendered_minor,change_minor,reference,idempotency_key,created_by)
  values(c.id,c.venue_id,s.id,m,amt,tip,tendered,chg,ref,tkey,auth.uid()) returning id into tid;
  if m='cash' then insert into private.cash_movements(session_id,venue_id,kind,amount_minor,reason,tender_id,actor_id) values(s.id,c.venue_id,'sale',amt+tip,'Cuenta '||c.number,tid,auth.uid()); end if;
  due:=due-amt; total_amt:=total_amt+amt; total_tip:=total_tip+tip; i:=i+1;
 end loop;
 update public.pos_checks set paid_minor=paid_minor+total_amt,tip_minor=tip_minor+total_tip,
  status=case when paid_minor+total_amt>=total_minor then 'paid' else status end,
  closed_at=case when paid_minor+total_amt>=total_minor then now() else closed_at end,
  closed_by=case when paid_minor+total_amt>=total_minor then auth.uid() else closed_by end,
  spot_id=case when paid_minor+total_amt>=total_minor then null else spot_id end,
  version=version+1,updated_at=now()
 where id=c.id;
 perform private.pos_audit('pos.check_pay','pos_check',c.id,c.venue_id,jsonb_build_object('amount_minor',total_amt,'tip_minor',total_tip,'tenders',jsonb_array_length(input->'tenders'),'session',s.id),input->'meta');
 return jsonb_build_object('replayed',false,'check',private.pos_check_json(c.id));
exception when unique_violation then
 return jsonb_build_object('replayed',true,'check',private.pos_check_json(c.id));
end $$;

-- Anular un cobro registrado por error mientras la cuenta sigue abierta (por ejemplo, se marcó SINPE y era efectivo).
create function public.pos_tender_void(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.pos_tenders; c public.pos_checks; reason text:=private.in_text(input,'reason',200,true); appr uuid; s private.cash_sessions;
begin
 select * into t from private.pos_tenders where id=private.in_uuid(input,'tenderId');
 if not found then raise exception 'NOT_FOUND'; end if;
 c:=private.pos_lock_check(t.check_id,3);
 select * into t from private.pos_tenders where id=t.id for update;
 if t.status<>'captured' then raise exception 'ALREADY_VOIDED'; end if;
 if c.status<>'open' then raise exception 'CHECK_CLOSED'; end if;
 select * into s from private.cash_sessions where id=t.session_id;
 if s.status<>'open' then raise exception 'SESSION_CLOSED'; end if;
 appr:=private.pos_approver(c.venue_id,input->'approval',4);
 if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
 update private.pos_tenders set status='voided',voided_by=auth.uid(),voided_at=now(),void_reason=reason,approved_by=appr where id=t.id;
 if t.method='cash' then insert into private.cash_movements(session_id,venue_id,kind,amount_minor,reason,tender_id,actor_id,approved_by) values(t.session_id,t.venue_id,'adjust',-(t.amount_minor+t.tip_minor),'Cobro anulado: '||reason,t.id,auth.uid(),appr); end if;
 update public.pos_checks set paid_minor=paid_minor-t.amount_minor,tip_minor=tip_minor-t.tip_minor,version=version+1,updated_at=now() where id=c.id;
 perform private.pos_audit('pos.tender_void','pos_check',c.id,c.venue_id,jsonb_build_object('tender',t.id,'method',t.method,'amount_minor',t.amount_minor,'tip_minor',t.tip_minor,'reason',reason,'approved_by',appr),input->'meta');
 return private.pos_check_json(c.id);
end $$;

-- Devolución sobre una cuenta pagada: siempre con gerencia o PIN. Se devuelve por el mismo medio del cobro; en efectivo exige un
-- turno abierto (sale de esa gaveta). Las líneas indicadas pueden volver al stock. Nunca más que lo cobrado en ese medio.
create function public.pos_refund(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.pos_tenders; c public.pos_checks; key text:=private.in_text(input,'idempotencyKey',100,true); amt integer:=private.in_minor(input,'amountMinor',1);
 reason text:=private.in_text(input,'reason',200,true); appr uuid; s private.cash_sessions; rid uuid; it jsonb; l public.pos_check_lines; rq integer; restocked jsonb:='[]';
begin
 select * into t from private.pos_tenders where id=private.in_uuid(input,'tenderId');
 if not found then raise exception 'NOT_FOUND'; end if;
 c:=private.pos_lock_check(t.check_id,3);
 if exists(select 1 from private.pos_refunds where venue_id=c.venue_id and idempotency_key=key) then
  return jsonb_build_object('replayed',true,'check',private.pos_check_json(c.id));
 end if;
 select * into t from private.pos_tenders where id=t.id for update;
 if c.status<>'paid' then raise exception 'CHECK_NOT_PAID'; end if;
 if t.status<>'captured' then raise exception 'ALREADY_VOIDED'; end if;
 if length(reason)<3 then raise exception 'INVALID_INPUT'; end if;
 if amt>t.amount_minor+t.tip_minor-t.refunded_minor then raise exception 'REFUND_EXCEEDS_PAYMENT'; end if;
 appr:=private.pos_approver(c.venue_id,input->'approval',4);
 if appr is null then return jsonb_build_object('error','APPROVAL_INVALID'); end if;
 if t.method='cash' then
  s:=private.pos_open_session_for(c.venue_id,private.in_uuid(input,'sessionId'));
  if amt>private.pos_session_expected(s.id) then raise exception 'INSUFFICIENT_CASH'; end if;
 elsif input ? 'sessionId' and private.in_uuid(input,'sessionId',false) is not null then
  s:=private.pos_open_session_for(c.venue_id,private.in_uuid(input,'sessionId'));
 end if;
 if jsonb_typeof(input->'restock')='array' then
  for it in select * from jsonb_array_elements(input->'restock') loop
   select * into l from public.pos_check_lines where id=private.in_uuid(it,'lineId') and check_id=c.id and status='active';
   if not found then raise exception 'NOT_FOUND'; end if;
   rq:=private.in_int(it,'quantity',1,l.quantity,l.quantity);
   perform private.stock_give_back(l.product_id,rq,l.id,'Devolución: '||reason);
   restocked:=restocked||jsonb_build_object('lineId',l.id,'quantity',rq);
  end loop;
 end if;
 insert into private.pos_refunds(check_id,venue_id,tender_id,session_id,amount_minor,reason,restocked,idempotency_key,created_by,approved_by)
 values(c.id,c.venue_id,t.id,s.id,amt,reason,restocked,key,auth.uid(),appr) returning id into rid;
 update private.pos_tenders set refunded_minor=refunded_minor+amt where id=t.id;
 if t.method='cash' then insert into private.cash_movements(session_id,venue_id,kind,amount_minor,reason,tender_id,refund_id,actor_id,approved_by) values(s.id,c.venue_id,'refund',-amt,'Devolución cuenta '||c.number,t.id,rid,auth.uid(),appr); end if;
 update public.pos_checks set refunded_minor=refunded_minor+amt,version=version+1,updated_at=now() where id=c.id;
 perform private.pos_audit('pos.refund','pos_check',c.id,c.venue_id,jsonb_build_object('refund',rid,'tender',t.id,'method',t.method,'amount_minor',amt,'reason',reason,'restocked',restocked,'approved_by',appr),input->'meta');
 return jsonb_build_object('replayed',false,'refundId',rid,'check',private.pos_check_json(c.id));
end $$;

-- ---------------------------------------------------------------------------
-- Lecturas
-- ---------------------------------------------------------------------------

create function public.pos_check_get(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.pos_checks;
begin
 select * into c from public.pos_checks where id=private.in_uuid(input,'checkId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(c.venue_id,2,false);
 return private.pos_check_json(c.id);
end $$;

-- Tablero de caja: ajustes, terminales con su turno abierto, mesas y su ocupación, cuentas abiertas y catálogo vendible.
create function public.pos_board(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); lvl integer; st private.pos_settings; ven public.venues;
begin
 lvl:=private.pos_require(v,2,false);
 st:=private.pos_settings_row(v);
 select * into ven from public.venues where id=v;
 return jsonb_build_object(
  'venue',jsonb_build_object('id',ven.id,'name',ven.name,'slug',ven.slug),
  'level',lvl,'me',auth.uid(),
  'hasPin',exists(select 1 from private.staff_pins where user_id=auth.uid()),
  'modules',coalesce((select jsonb_object_agg(module,enabled) from public.venue_modules where venue_id=v),'{}'::jsonb),
  'settings',to_jsonb(st)-'venue_id'-'updated_by',
  'businessDate',private.pos_business_date(now()),
  'terminals',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'kind',t.kind,'verification',t.verification,'lastSeenAt',t.last_seen_at,
     'session',(select jsonb_build_object('id',s.id,'openedAt',s.opened_at,'openedBy',s.opened_by,'businessDate',s.business_date,'openingFloatMinor',s.opening_float_minor,
        'expectedCashMinor',case when lvl>=3 then private.pos_session_expected(s.id) end)
       from private.cash_sessions s where s.terminal_id=t.id and s.status='open')) order by t.name)
    from public.pos_terminals t where t.venue_id=v and t.status='active'),'[]'::jsonb),
  'spots',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'label',s.label,'area',s.area,
     'checkId',(select c.id from public.pos_checks c where c.spot_id=s.id and c.status='open')) order by s.position,s.label)
    from public.delivery_spots s where s.venue_id=v and s.enabled),'[]'::jsonb),
  'openChecks',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'number',c.number,'kind',c.kind,'name',c.name,'spotId',c.spot_id,
     'spotLabel',(select s.label from public.delivery_spots s where s.id=c.spot_id),'guests',c.guests,'serverId',c.server_id,
     'totalMinor',c.total_minor,'paidMinor',c.paid_minor,'openedAt',c.opened_at,
     'unsent',(select count(*) from public.pos_check_lines l where l.check_id=c.id and l.status='active' and l.sent_at is null)) order by c.opened_at)
    from public.pos_checks c where c.venue_id=v and c.status='open'),'[]'::jsonb),
  'staff',coalesce((select jsonb_agg(distinct jsonb_build_object('id',x.user_id,'name',coalesce(nullif(p.full_name,''),p.username,'Equipo'),'hasPin',exists(select 1 from private.staff_pins sp where sp.user_id=x.user_id)))
    from (select m.user_id from public.memberships m where m.venue_id=v
          union select om.user_id from public.org_memberships om where om.organization_id=ven.organization_id and om.status='active' and (om.venue_ids is null or v=any(om.venue_ids))) x
    left join public.profiles p on p.user_id=x.user_id),'[]'::jsonb),
  'catalog',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'label',c.label,'products',coalesce((select jsonb_agg(jsonb_build_object(
        'id',p.id,'name',p.name,'size',p.size,'priceMinor',p.price_minor,'available',p.available,'taxRateBp',coalesce(p.tax_rate_bp,st.tax_rate_bp)) order by p.name)
      from public.products p where p.category_id=c.id and not p.archived),'[]'::jsonb)) order by c.position,c.label)
    from public.categories c where c.venue_id=v),'[]'::jsonb));
end $$;

create function public.pos_sessions_list(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); lim integer:=private.in_int(input,'limit',1,100,30);
begin
 perform private.pos_require(v,3,false);
 return coalesce((select jsonb_agg(x.j order by x.opened_at desc) from (
  select s.opened_at,jsonb_build_object('id',s.id,'terminal',(select name from public.pos_terminals where id=s.terminal_id),'status',s.status,'businessDate',s.business_date,
   'openedAt',s.opened_at,'closedAt',s.closed_at,'openingFloatMinor',s.opening_float_minor,'expectedCashMinor',coalesce(s.expected_cash_minor,private.pos_session_expected(s.id)),
   'countedCashMinor',s.counted_cash_minor,'differenceMinor',s.difference_minor,'closeNote',s.close_note) j
  from private.cash_sessions s where s.venue_id=v order by s.opened_at desc limit lim) x),'[]'::jsonb);
end $$;

-- Ventas de caja por fecha de negocio: separa ventas netas, IVA incluido, servicio, propinas, descuentos, cortesías, anulaciones y
-- devoluciones; por medio, por hora, por producto y por persona. Incluye el total del canal digital (pedidos entregados) aparte.
create function public.pos_sales_report(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); d1 date; d2 date;
begin
 -- Caja, gerencia o analista de la empresa (la cocina no ve finanzas).
 if private.pos_require(v,1,false)<3 and not private.org_venue_access(v,array['analyst']) then raise exception 'NOT_AUTHORIZED'; end if;
 begin d1:=(input->>'from')::date; d2:=(input->>'to')::date; exception when others then raise exception 'INVALID_INPUT'; end;
 if d1 is null or d2 is null or d2<d1 or d2-d1>92 then raise exception 'INVALID_INPUT'; end if;
 return (with ch as (select * from public.pos_checks where venue_id=v and business_date between d1 and d2),
  paid as (select * from ch where status='paid'),
  li as (select l.* from public.pos_check_lines l join paid on paid.id=l.check_id),
  te as (select t.* from private.pos_tenders t join ch on ch.id=t.check_id where t.status='captured'),
  rf as (select r.* from private.pos_refunds r join ch on ch.id=r.check_id)
 select jsonb_build_object(
  'from',d1,'to',d2,
  'checksPaid',(select count(*) from paid),
  'checksOpen',(select count(*) from ch where status='open'),
  'checksVoided',(select count(*) from ch where status='voided'),
  'grossMinor',(select coalesce(sum(subtotal_minor),0) from paid),
  'discountsMinor',(select coalesce(sum(line_discount_minor+discount_minor),0) from paid),
  'compsMinor',(select coalesce(sum(gross_minor),0) from li where comp and status='active'),
  'netSalesMinor',(select coalesce(sum(total_minor-service_minor),0) from paid),
  'taxIncludedMinor',(select coalesce(sum(tax_minor),0) from paid),
  'serviceMinor',(select coalesce(sum(service_minor),0) from paid),
  'tipsMinor',(select coalesce(sum(tip_minor),0) from te),
  'refundsMinor',(select coalesce(sum(amount_minor),0) from rf),
  'averageTicketMinor',(select coalesce(round(avg(total_minor)),0) from paid),
  'voidedLines',(select count(*) from public.pos_check_lines l join ch on ch.id=l.check_id where l.status='voided'),
  'voidedLinesMinor',(select coalesce(sum(l.gross_minor),0) from public.pos_check_lines l join ch on ch.id=l.check_id where l.status='voided'),
  'byMethod',coalesce((select jsonb_object_agg(method,jsonb_build_object('count',n,'amountMinor',a,'tipMinor',tp)) from (select method,count(*) n,sum(amount_minor) a,sum(tip_minor) tp from te group by method) x),'{}'::jsonb),
  'byHour',coalesce((select jsonb_agg(jsonb_build_object('hour',h,'checks',n,'totalMinor',a) order by h) from (select extract(hour from closed_at at time zone 'America/Costa_Rica')::int h,count(*) n,sum(total_minor) a from paid group by 1) x),'[]'::jsonb),
  'byProduct',coalesce((select jsonb_agg(jsonb_build_object('productId',product_id,'name',name,'quantity',q,'netMinor',a) order by a desc) from (select product_id,max(name_snapshot) name,sum(quantity) q,sum(gross_minor-discount_minor) a from li where status='active' group by product_id order by 4 desc limit 50) x),'[]'::jsonb),
  'byEmployee',coalesce((select jsonb_agg(jsonb_build_object('userId',server_id,'name',(select coalesce(nullif(p.full_name,''),p.username) from public.profiles p where p.user_id=server_id),'checks',n,'totalMinor',a,'tipMinor',tp) order by a desc) from (select server_id,count(*) n,sum(total_minor) a,sum(tip_minor) tp from paid group by server_id) x),'[]'::jsonb),
  'digitalChannel',(select jsonb_build_object('orders',count(*),'totalMinor',coalesce(sum(o.total_minor),0)) from public.orders o where o.venue_id=v and o.business_date between d1 and d2 and o.status='delivered')));
end $$;

-- Bitácora de acciones sensibles de caja del local (para gerencia): anulaciones, cortesías, descuentos, devoluciones, retiros, cierres.
create function public.pos_audit_list(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); lim integer:=private.in_int(input,'limit',1,200,100);
begin
 perform private.pos_require(v,4,false);
 return coalesce((select jsonb_agg(x.j order by x.at desc) from (
  select a.at,jsonb_build_object('id',a.id,'at',a.at,'action',a.action,'actorId',a.actor_id,'actorEmail',a.actor_email,'entity',a.entity,'entityId',a.entity_id,'details',a.details) j
  from public.platform_audit a where a.venue_id=v and a.action like 'pos.%' order by a.at desc limit lim) x),'[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Permisos y tiempo real
-- ---------------------------------------------------------------------------

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('pos_business_date','pos_role_level','pos_user_level','pos_require','pos_audit','in_minor','pos_safe_reference','pin_digest',
   'pos_session_expected','pos_session_summary','pos_lock_check','pos_open_session_for','pos_remember','pos_recalc','pos_check_json','pos_approver','pos_settings_row',
   'stock_take','stock_give_back','pos_null_guests') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and (p.proname like 'pos\_%' or p.proname='venue_module_set') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
-- Los predicados de RLS los evalúa la sesión que consulta: solo con sesión (las tablas POS no se leen como anon).
revoke execute on function private.pos_level(uuid) from public,anon;
grant execute on function private.pos_level(uuid) to authenticated;

do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  alter publication supabase_realtime add table public.pos_checks, public.pos_check_lines;
 end if;
end $$;
