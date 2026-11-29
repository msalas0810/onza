-- Inventario: control de stock, descuento automático al pedir y prevención de sobreventa. ADITIVA (R4).
--
-- * El stock vive en una tabla PRIVADA (el cliente no puede leer cuántas unidades quedan): `products.available` sigue siendo lo
--   único que ve el público. Un producto SIN fila de stock es ilimitado (comportamiento actual).
-- * El descuento ocurre en un disparador sobre `order_items` (misma transacción que el pedido, con bloqueo de la fila): dos
--   pedidos simultáneos no pueden vender la misma última unidad. Si no alcanza, el pedido completo se revierte con OUT_OF_STOCK.
-- * Al llegar a 0 el producto se marca no disponible (y se recuerda que lo apagó el sistema); al reponer vuelve solo.
-- * Un pedido anulado o vencido ANTES de prepararse devuelve sus unidades (una sola vez). Si ya se estaba preparando, las unidades
--   se dan por consumidas y el equipo ajusta a mano.
-- * Cada cambio queda en un libro de movimientos de solo inserción.

create table private.product_stock(
 product_id uuid primary key references public.products(id) on delete cascade,
 venue_id uuid not null references public.venues(id),
 qty integer not null check(qty>=0),
 alert_at integer check(alert_at is null or alert_at>=0),
 auto_off boolean not null default false,
 updated_at timestamptz not null default now()
);
create index product_stock_venue on private.product_stock(venue_id);

create table private.stock_movements(
 id uuid primary key default gen_random_uuid(),
 product_id uuid not null references public.products(id),
 venue_id uuid not null references public.venues(id),
 kind text not null check(kind in ('initial','adjust','sale','restock')),
 qty_delta integer not null check(qty_delta<>0),
 qty_after integer not null check(qty_after>=0),
 order_id uuid references public.orders(id),
 actor_id uuid,
 reason text check(reason is null or length(reason)<=200),
 created_at timestamptz not null default now()
);
create index stock_movements_product on private.stock_movements(product_id,created_at desc);
create index stock_movements_venue on private.stock_movements(venue_id,created_at desc);
create index stock_movements_order on private.stock_movements(order_id) where order_id is not null;
create unique index stock_one_restock on private.stock_movements(order_id,product_id) where kind='restock';
alter table private.product_stock enable row level security;
alter table private.stock_movements enable row level security;
revoke all on private.product_stock,private.stock_movements from public,anon,authenticated;

create function private.stock_movements_append_only() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'APPEND_ONLY'; end $$;
create trigger stock_movements_no_change before update or delete on private.stock_movements for each row execute function private.stock_movements_append_only();

-- Descuento al crear cada línea del pedido (bloquea la fila: sin sobreventa por concurrencia).
create function private.stock_on_item() returns trigger language plpgsql security definer set search_path='' as $$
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
create trigger order_items_stock before insert on public.order_items for each row execute function private.stock_on_item();

-- Devolución de unidades de un pedido anulado o vencido antes de prepararse (una sola vez por producto y pedido).
create function private.stock_on_order_release() returns trigger language plpgsql security definer set search_path='' as $$
declare r record; s private.product_stock;
begin
 for r in select m.product_id,m.venue_id,-sum(m.qty_delta)::integer as qty from private.stock_movements m where m.order_id=new.id and m.kind='sale' group by m.product_id,m.venue_id loop
  if r.qty<=0 or exists(select 1 from private.stock_movements x where x.order_id=new.id and x.product_id=r.product_id and x.kind='restock') then continue; end if;
  update private.product_stock set qty=qty+r.qty,updated_at=now() where product_id=r.product_id returning * into s;
  if not found then continue; end if;
  insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,order_id) values(r.product_id,r.venue_id,'restock',r.qty,s.qty,new.id);
  if s.auto_off and s.qty>0 then
   update public.products set available=true,version=version+1 where id=r.product_id and not archived and not available;
   update private.product_stock set auto_off=false where product_id=r.product_id;
  end if;
 end loop;
 return new;
end $$;
create trigger orders_release_stock after update of status on public.orders for each row
 when (old.status in ('pending_authorization','queued') and new.status in ('canceled','expired'))
 execute function private.stock_on_order_release();

-- ---------------------------------------------------------------------------
-- Operaciones del equipo (administración del local; la lectura también para empleados)
-- ---------------------------------------------------------------------------

create function public.stock_set(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid; p public.products; s private.product_stock; qty integer; alert integer; delta integer; had boolean;
begin
 begin pid:=(input->>'productId')::uuid; exception when others then raise exception 'INVALID_INPUT'; end;
 select * into p from public.products where id=pid;
 if not found then raise exception 'RESOURCE_NOT_FOUND'; end if;
 if not private.is_staff(p.venue_id,true) then raise exception 'NOT_AUTHORIZED'; end if;
 if input->'stockQty' is null or jsonb_typeof(input->'stockQty')='null' then
  -- Sin control de stock: el producto vuelve a ser ilimitado.
  select * into s from private.product_stock where product_id=pid for update;
  if found then
   if s.auto_off and not p.archived then update public.products set available=true,version=version+1 where id=pid; end if;
   delete from private.product_stock where product_id=pid;
  end if;
  return jsonb_build_object('productId',pid,'tracked',false);
 end if;
 if jsonb_typeof(input->'stockQty')<>'number' or (input->>'stockQty')::numeric<>trunc((input->>'stockQty')::numeric) then raise exception 'INVALID_INPUT'; end if;
 qty:=(input->>'stockQty')::integer;
 if qty<0 or qty>100000 then raise exception 'INVALID_INPUT'; end if;
 if input ? 'alertAt' and jsonb_typeof(input->'alertAt')='number' then
  alert:=(input->>'alertAt')::integer;
  if alert<0 or alert>100000 then raise exception 'INVALID_INPUT'; end if;
 end if;
 select * into s from private.product_stock where product_id=pid for update;
 had:=found;
 delta:=qty-coalesce(s.qty,0);
 insert into private.product_stock(product_id,venue_id,qty,alert_at) values(pid,p.venue_id,qty,alert)
  on conflict(product_id) do update set qty=excluded.qty,alert_at=case when input ? 'alertAt' then excluded.alert_at else private.product_stock.alert_at end,updated_at=now();
 if delta<>0 then
  insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,actor_id,reason)
  values(pid,p.venue_id,case when had then 'adjust' else 'initial' end,delta,qty,auth.uid(),left(nullif(btrim(coalesce(input->>'reason','')),''),200));
 end if;
 if qty=0 and p.available and not p.archived then
  update public.products set available=false,version=version+1 where id=pid;
  update private.product_stock set auto_off=true where product_id=pid;
 elsif qty>0 and coalesce(s.auto_off,false) and not p.archived then
  update public.products set available=true,version=version+1 where id=pid;
  update private.product_stock set auto_off=false where product_id=pid;
 end if;
 return jsonb_build_object('productId',pid,'tracked',true,'qty',qty);
end $$;

create function public.stock_adjust(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare pid uuid; p public.products; s private.product_stock; d integer; q integer;
begin
 begin pid:=(input->>'productId')::uuid; exception when others then raise exception 'INVALID_INPUT'; end;
 select * into p from public.products where id=pid;
 if not found then raise exception 'RESOURCE_NOT_FOUND'; end if;
 if not private.is_staff(p.venue_id,true) then raise exception 'NOT_AUTHORIZED'; end if;
 if jsonb_typeof(input->'delta')<>'number' or (input->>'delta')::numeric<>trunc((input->>'delta')::numeric) then raise exception 'INVALID_INPUT'; end if;
 d:=(input->>'delta')::integer;
 if d=0 or abs(d)>100000 then raise exception 'INVALID_INPUT'; end if;
 select * into s from private.product_stock where product_id=pid for update;
 if not found then raise exception 'NOT_TRACKED'; end if;
 q:=s.qty+d;
 if q<0 then raise exception 'INVALID_INPUT'; end if;
 update private.product_stock set qty=q,updated_at=now() where product_id=pid;
 insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,actor_id,reason)
 values(pid,p.venue_id,'adjust',d,q,auth.uid(),left(nullif(btrim(coalesce(input->>'reason','')),''),200));
 if q=0 and p.available and not p.archived then
  update public.products set available=false,version=version+1 where id=pid;
  update private.product_stock set auto_off=true where product_id=pid;
 elsif q>0 and s.auto_off and not p.archived then
  update public.products set available=true,version=version+1 where id=pid;
  update private.product_stock set auto_off=false where product_id=pid;
 end if;
 return jsonb_build_object('productId',pid,'qty',q);
end $$;

create function public.stock_overview(p_venue uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_staff(p_venue) then raise exception 'NOT_AUTHORIZED'; end if;
 return jsonb_build_object(
  'products',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'category_id',p.category_id,'available',p.available,
     'qty',s.qty,'alert_at',s.alert_at,'tracked',s.product_id is not null,'auto_off',coalesce(s.auto_off,false),
     'low',s.product_id is not null and s.qty>0 and s.alert_at is not null and s.qty<=s.alert_at) order by p.name)
    from public.products p left join private.product_stock s on s.product_id=p.id where p.venue_id=p_venue and not p.archived),'[]'::jsonb),
  'movements',coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object('id',m.id,'product',p.name,'kind',m.kind,'delta',m.qty_delta,'after',m.qty_after,'reason',m.reason,'created_at',m.created_at,'order',o.public_code) x
    from private.stock_movements m join public.products p on p.id=m.product_id left join public.orders o on o.id=m.order_id
    where m.venue_id=p_venue order by m.created_at desc limit 40) q),'[]'::jsonb));
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('stock_set','stock_adjust','stock_overview') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('stock_on_item','stock_on_order_release','stock_movements_append_only') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;
