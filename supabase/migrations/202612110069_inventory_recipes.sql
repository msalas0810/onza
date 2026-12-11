-- 069 · Insumos, recetas y costeo (fase 4). Un solo motor: private.stock_take/stock_give_back (066) siguen descontando el stock
-- por producto y ahora, además, descuentan los insumos de la receta. Lo usan igual el pedido digital y la caja.
-- ADITIVA (R4): tablas y RPC nuevas; private.stock_take y private.stock_give_back se reemplazan con la misma firma.
--
-- Decisiones (D-2026-12-11-03):
-- * Cantidades en la unidad base del insumo (ml, g o unidad) con tres decimales; costo por unidad base con cuatro decimales.
--   Los montos de los informes se redondean a céntimos.
-- * Un insumo sin existencias NO bloquea la venta (los conteos tienen error y el bar no puede frenar en plena noche): queda en
--   negativo y aparece en «Para revisar». El bloqueo de venta sigue siendo el stock por producto de 039, que el local elige.
-- * Costo promedio ponderado al recibir mercadería. Merma y diferencias de conteo quedan valoradas al costo vigente.
-- * Los movimientos son append-only y citan la línea de caja o el pedido que los originó (trazabilidad para investigar, sin acusar).

create table private.inventory_items(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 name text not null check(char_length(name) between 1 and 80),
 unit text not null check(unit in ('ml','g','unit')),
 on_hand numeric(14,3) not null default 0,
 unit_cost numeric(14,4) not null default 0 check(unit_cost>=0),
 reorder_level numeric(14,3) not null default 0 check(reorder_level>=0),
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,venue_id)
);
create unique index inventory_items_name on private.inventory_items(venue_id,lower(name)) where not archived;
alter table private.inventory_items enable row level security;
revoke all on private.inventory_items from public,anon,authenticated;

create table private.recipes(
 product_id uuid not null references public.products(id) on delete cascade,
 item_id uuid not null references private.inventory_items(id),
 venue_id uuid not null references public.venues(id),
 quantity numeric(12,3) not null check(quantity>0 and quantity<=100000),
 primary key(product_id,item_id)
);
create index recipes_item on private.recipes(item_id);
alter table private.recipes enable row level security;
revoke all on private.recipes from public,anon,authenticated;

create table private.inventory_movements(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 item_id uuid not null references private.inventory_items(id),
 kind text not null check(kind in ('receive','adjust','waste','sale','return','count')),
 qty_delta numeric(14,3) not null,
 qty_after numeric(14,3) not null,
 unit_cost numeric(14,4) not null default 0,
 check_line_id uuid references public.pos_check_lines(id),
 order_id uuid references public.orders(id),
 product_id uuid references public.products(id),
 supplier text check(supplier is null or char_length(supplier)<=80),
 reference text check(reference is null or char_length(reference)<=60),
 reason text check(reason is null or char_length(reason)<=200),
 actor_id uuid references auth.users(id),
 business_date date not null default private.pos_business_date(),
 created_at timestamptz not null default clock_timestamp()
);
create index inventory_movements_item on private.inventory_movements(item_id,created_at desc);
create index inventory_movements_venue on private.inventory_movements(venue_id,business_date);
create index inventory_movements_order on private.inventory_movements(order_id) where order_id is not null;
alter table private.inventory_movements enable row level security;
revoke all on private.inventory_movements from public,anon,authenticated;
create trigger inventory_movements_append_only before update or delete on private.inventory_movements for each row execute function private.audit_append_only();

-- ---------------------------------------------------------------------------
-- Motor: descontar y devolver insumos de la receta
-- ---------------------------------------------------------------------------

create function private.recipe_take(p_product uuid,p_qty integer,p_kind text,p_order uuid,p_line uuid,p_reason text default null) returns void
 language plpgsql security definer set search_path='' as $$
declare r record; i private.inventory_items; d numeric;
begin
 -- Orden fijo por id: dos ventas simultáneas toman los mismos insumos en el mismo orden (sin interbloqueo).
 for r in select rc.item_id,rc.quantity from private.recipes rc where rc.product_id=p_product order by rc.item_id loop
  d:=r.quantity*p_qty*case when p_kind='sale' then -1 else 1 end;
  update private.inventory_items set on_hand=on_hand+d,updated_at=now() where id=r.item_id returning * into i;
  insert into private.inventory_movements(venue_id,item_id,kind,qty_delta,qty_after,unit_cost,check_line_id,order_id,product_id,reason,actor_id)
  values(i.venue_id,i.id,p_kind,d,i.on_hand,i.unit_cost,p_line,p_order,p_product,left(p_reason,200),auth.uid());
 end loop;
end $$;

create or replace function private.stock_take(p_product uuid,p_qty integer,p_kind text,p_order uuid,p_line uuid) returns void language plpgsql security definer set search_path='' as $$
declare s private.product_stock; left_qty integer; was_available boolean;
begin
 select * into s from private.product_stock where product_id=p_product for update;
 if found then
  if s.qty<p_qty then raise exception 'OUT_OF_STOCK'; end if;
  left_qty:=s.qty-p_qty;
  update private.product_stock set qty=left_qty,updated_at=now() where product_id=p_product;
  insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,order_id,check_line_id,actor_id) values(p_product,s.venue_id,p_kind,-p_qty,left_qty,p_order,p_line,auth.uid());
  if left_qty=0 then
   update public.products set available=false,version=version+1 where id=p_product and available returning true into was_available;
   if coalesce(was_available,false) then update private.product_stock set auto_off=true where product_id=p_product; end if;
  end if;
 end if;
 perform private.recipe_take(p_product,p_qty,'sale',p_order,p_line);
end $$;

create or replace function private.stock_give_back(p_product uuid,p_qty integer,p_line uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare s private.product_stock;
begin
 update private.product_stock set qty=qty+p_qty,updated_at=now() where product_id=p_product returning * into s;
 if found then
  insert into private.stock_movements(product_id,venue_id,kind,qty_delta,qty_after,check_line_id,actor_id,reason) values(p_product,s.venue_id,'pos_return',p_qty,s.qty,p_line,auth.uid(),left(p_reason,200));
  if s.auto_off and s.qty>0 then
   update public.products set available=true,version=version+1 where id=p_product and not archived and not available;
   update private.product_stock set auto_off=false where product_id=p_product;
  end if;
 end if;
 perform private.recipe_take(p_product,p_qty,'return',null,p_line,p_reason);
end $$;

-- Pedido digital anulado o vencido antes de prepararse: devuelve los insumos una sola vez (como 039 hace con el stock).
create function private.recipe_on_order_release() returns trigger language plpgsql security definer set search_path='' as $$
declare r record; i private.inventory_items;
begin
 for r in select m.item_id,m.product_id,-sum(m.qty_delta) qty from private.inventory_movements m where m.order_id=new.id and m.kind='sale'
   group by m.item_id,m.product_id order by m.item_id loop
  if r.qty<=0 or exists(select 1 from private.inventory_movements x where x.order_id=new.id and x.item_id=r.item_id and x.product_id is not distinct from r.product_id and x.kind='return') then continue; end if;
  update private.inventory_items set on_hand=on_hand+r.qty,updated_at=now() where id=r.item_id returning * into i;
  insert into private.inventory_movements(venue_id,item_id,kind,qty_delta,qty_after,unit_cost,order_id,product_id,reason)
  values(i.venue_id,i.id,'return',r.qty,i.on_hand,i.unit_cost,new.id,r.product_id,'Pedido '||new.status);
 end loop;
 return new;
end $$;
create trigger orders_release_recipe after update of status on public.orders for each row
 when (old.status in ('pending_authorization','queued') and new.status in ('canceled','expired'))
 execute function private.recipe_on_order_release();

-- ---------------------------------------------------------------------------
-- RPC
-- ---------------------------------------------------------------------------

create function private.inventory_reader(p_venue uuid) returns integer language plpgsql stable security definer set search_path='' as $$
declare lvl integer:=private.pos_require(p_venue,1,false);
begin
 -- Costos y márgenes: gerencia o analista de la empresa.
 if lvl<4 and not private.org_venue_access(p_venue,array['analyst']) then raise exception 'NOT_AUTHORIZED'; end if;
 return lvl;
end $$;

create function private.inventory_item_json(i private.inventory_items) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',i.id,'name',i.name,'unit',i.unit,'onHand',i.on_hand,'unitCost',i.unit_cost,'reorderLevel',i.reorder_level,
  'valueMinor',round(greatest(i.on_hand,0)*i.unit_cost)::bigint,'low',i.on_hand<=i.reorder_level,'negative',i.on_hand<0,'archived',i.archived) $$;

create function public.inventory_item_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); iid uuid:=private.in_uuid(input,'itemId',false); i private.inventory_items; before jsonb;
 u text:=private.in_text(input,'unit',10,true); rl numeric;
begin
 perform private.pos_require(v,4);
 if u not in ('ml','g','unit') then raise exception 'INVALID_INPUT'; end if;
 begin rl:=coalesce((input->>'reorderLevel')::numeric,0); exception when others then raise exception 'INVALID_INPUT'; end;
 if rl<0 or rl>1000000000 then raise exception 'INVALID_INPUT'; end if;
 begin
  if iid is null then
   insert into private.inventory_items(venue_id,name,unit,reorder_level) values(v,private.in_text(input,'name',80,true),u,rl) returning * into i;
  else
   select to_jsonb(x) into before from private.inventory_items x where id=iid and venue_id=v;
   if before is null then raise exception 'NOT_FOUND'; end if;
   -- Cambiar la unidad de un insumo con movimientos falsearía el historial.
   if before->>'unit'<>u and exists(select 1 from private.inventory_movements where item_id=iid) then raise exception 'UNIT_LOCKED'; end if;
   update private.inventory_items set name=private.in_text(input,'name',80,true),unit=u,reorder_level=rl,
    archived=coalesce((input->>'archived')::boolean,false),updated_at=now() where id=iid returning * into i;
  end if;
 exception when unique_violation then raise exception 'NAME_TAKEN';
 end;
 perform private.pos_audit('inventory.item_save','inventory_item',i.id,v,jsonb_build_object('before',before,'after',private.inventory_item_json(i)),input->'meta');
 return private.inventory_item_json(i);
end $$;

-- Receta completa de un producto (reemplaza la anterior). Lista vacía = sin receta.
create function public.recipe_set(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.products; c jsonb; q numeric; iid uuid; before jsonb;
begin
 select * into p from public.products where id=private.in_uuid(input,'productId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(p.venue_id,4);
 if jsonb_typeof(input->'components')<>'array' or jsonb_array_length(input->'components')>30 then raise exception 'INVALID_INPUT'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('itemId',item_id,'quantity',quantity)),'[]'::jsonb) into before from private.recipes where product_id=p.id;
 delete from private.recipes where product_id=p.id;
 for c in select * from jsonb_array_elements(input->'components') loop
  iid:=private.in_uuid(c,'itemId');
  begin q:=(c->>'quantity')::numeric; exception when others then raise exception 'INVALID_INPUT'; end;
  if q is null or q<=0 or q>100000 then raise exception 'INVALID_INPUT'; end if;
  if not exists(select 1 from private.inventory_items where id=iid and venue_id=p.venue_id and not archived) then raise exception 'NOT_FOUND'; end if;
  insert into private.recipes(product_id,item_id,venue_id,quantity) values(p.id,iid,p.venue_id,round(q,3))
   on conflict(product_id,item_id) do update set quantity=private.recipes.quantity+excluded.quantity;
 end loop;
 perform private.pos_audit('inventory.recipe_set','product',p.id,p.venue_id,jsonb_build_object('before',before,'after',input->'components'),input->'meta');
 return jsonb_build_object('productId',p.id,'components',(select coalesce(jsonb_agg(jsonb_build_object('itemId',item_id,'quantity',quantity) order by item_id),'[]'::jsonb) from private.recipes where product_id=p.id));
end $$;

-- Recepción de mercadería: suma existencias y recalcula el costo promedio ponderado.
create function public.inventory_receive(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare i private.inventory_items; q numeric; total integer:=private.in_minor(input,'totalCostMinor',0,true); key text:=private.in_text(input,'idempotencyKey',100,true);
 prev jsonb; base numeric; newcost numeric;
begin
 select * into i from private.inventory_items where id=private.in_uuid(input,'itemId') for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(i.venue_id,4);
 select result into prev from private.pos_commands where actor_id=auth.uid() and command_key=key;
 if found then return prev; end if;
 begin q:=(input->>'quantity')::numeric; exception when others then raise exception 'INVALID_INPUT'; end;
 if q is null or q<=0 or q>1000000000 then raise exception 'INVALID_INPUT'; end if;
 -- Si las existencias están en negativo, el promedio se calcula solo con lo que entra.
 base:=greatest(i.on_hand,0);
 newcost:=round((base*i.unit_cost+total)/(base+q),4);
 update private.inventory_items set on_hand=on_hand+q,unit_cost=newcost,updated_at=now() where id=i.id returning * into i;
 insert into private.inventory_movements(venue_id,item_id,kind,qty_delta,qty_after,unit_cost,supplier,reference,reason,actor_id)
 values(i.venue_id,i.id,'receive',q,i.on_hand,round(total::numeric/q,4),private.in_text(input,'supplier',80),private.pos_safe_reference(private.in_text(input,'reference',60)),private.in_text(input,'note',200),auth.uid());
 perform private.pos_audit('inventory.receive','inventory_item',i.id,i.venue_id,jsonb_build_object('quantity',q,'total_minor',total,'unit_cost',newcost,'supplier',input->>'supplier'),input->'meta');
 return private.pos_remember(key,i.venue_id,private.inventory_item_json(i));
end $$;

-- Merma (rotura, vencimiento, derrame, cortesía de la casa fuera de caja). Caja o gerencia.
create function public.inventory_waste(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare i private.inventory_items; q numeric; reason text:=private.in_text(input,'reason',200,true);
begin
 select * into i from private.inventory_items where id=private.in_uuid(input,'itemId') for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(i.venue_id,3);
 begin q:=(input->>'quantity')::numeric; exception when others then raise exception 'INVALID_INPUT'; end;
 if q is null or q<=0 or q>1000000000 then raise exception 'INVALID_INPUT'; end if;
 update private.inventory_items set on_hand=on_hand-q,updated_at=now() where id=i.id returning * into i;
 insert into private.inventory_movements(venue_id,item_id,kind,qty_delta,qty_after,unit_cost,reason,actor_id) values(i.venue_id,i.id,'waste',-q,i.on_hand,i.unit_cost,reason,auth.uid());
 perform private.pos_audit('inventory.waste','inventory_item',i.id,i.venue_id,jsonb_build_object('quantity',q,'cost_minor',round(q*i.unit_cost),'reason',reason),input->'meta');
 return private.inventory_item_json(i);
end $$;

-- Conteo físico: fija las existencias y registra la diferencia (valorizada) para revisar.
create function public.inventory_count(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); c jsonb; i private.inventory_items; counted numeric; d numeric; out jsonb:='[]'::jsonb; total numeric:=0;
begin
 perform private.pos_require(v,4);
 if jsonb_typeof(input->'counts')<>'array' or jsonb_array_length(input->'counts') not between 1 and 500 then raise exception 'INVALID_INPUT'; end if;
 for c in select x from jsonb_array_elements(input->'counts') x order by x->>'itemId' loop
  select * into i from private.inventory_items where id=private.in_uuid(c,'itemId') and venue_id=v for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  begin counted:=(c->>'counted')::numeric; exception when others then raise exception 'INVALID_INPUT'; end;
  if counted is null or counted<0 or counted>1000000000 then raise exception 'INVALID_INPUT'; end if;
  d:=round(counted,3)-i.on_hand;
  if d<>0 then
   update private.inventory_items set on_hand=round(counted,3),updated_at=now() where id=i.id returning * into i;
   insert into private.inventory_movements(venue_id,item_id,kind,qty_delta,qty_after,unit_cost,reason,actor_id) values(v,i.id,'count',d,i.on_hand,i.unit_cost,private.in_text(input,'note',200),auth.uid());
  end if;
  total:=total+d*i.unit_cost;
  out:=out||jsonb_build_object('itemId',i.id,'name',i.name,'deltaQty',d,'deltaMinor',round(d*i.unit_cost)::bigint);
 end loop;
 perform private.pos_audit('inventory.count','venue',v,v,jsonb_build_object('items',jsonb_array_length(out),'variance_minor',round(total)),input->'meta');
 return jsonb_build_object('items',out,'varianceMinor',round(total)::bigint);
end $$;

-- Panorama: insumos (existencias, valor, alertas), costo teórico y margen por producto, y consumo/merma del período.
create function public.inventory_overview(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); d_from date; d_to date; st private.pos_settings;
begin
 perform private.inventory_reader(v);
 begin
  d_from:=coalesce(nullif(input->>'from','')::date,private.pos_business_date());
  d_to:=coalesce(nullif(input->>'to','')::date,d_from);
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if d_to<d_from or d_to-d_from>92 then raise exception 'INVALID_INPUT'; end if;
 st:=private.pos_settings_row(v);
 return jsonb_build_object('from',d_from,'to',d_to,
  'items',coalesce((select jsonb_agg(private.inventory_item_json(i) order by i.name) from private.inventory_items i where i.venue_id=v and not i.archived),'[]'::jsonb),
  'products',coalesce((select jsonb_agg(x.j order by x.name) from (
    select p.name,jsonb_build_object('id',p.id,'name',p.name,'size',p.size,'priceMinor',p.price_minor,
     'netPriceMinor',round(p.price_minor*10000.0/(10000+coalesce(p.tax_rate_bp,st.tax_rate_bp)))::bigint,
     'costMinor',round(coalesce(sum(r.quantity*i.unit_cost),0))::bigint,
     'marginBp',case when p.price_minor>0 and count(r.item_id)>0 then round(10000*(1-coalesce(sum(r.quantity*i.unit_cost),0)/(p.price_minor*10000.0/(10000+coalesce(p.tax_rate_bp,st.tax_rate_bp)))))::int end,
     'components',coalesce(jsonb_agg(jsonb_build_object('itemId',r.item_id,'name',i.name,'unit',i.unit,'quantity',r.quantity)) filter (where r.item_id is not null),'[]'::jsonb)) j
    from public.products p left join private.recipes r on r.product_id=p.id left join private.inventory_items i on i.id=r.item_id
    where p.venue_id=v and not p.archived group by p.id) x),'[]'::jsonb),
  'period',coalesce((select jsonb_object_agg(k.kind,jsonb_build_object('qtyItems',k.n,'costMinor',k.cost)) from (
    select m.kind,count(*) n,round(sum(abs(m.qty_delta)*m.unit_cost))::bigint cost from private.inventory_movements m
    where m.venue_id=v and m.business_date between d_from and d_to group by m.kind) k),'{}'::jsonb),
  'movements',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'at',m.created_at,'kind',m.kind,'item',i.name,'unit',i.unit,'qtyDelta',m.qty_delta,'qtyAfter',m.qty_after,
     'costMinor',round(abs(m.qty_delta)*m.unit_cost)::bigint,'reason',m.reason,'supplier',m.supplier,'product',(select p.name from public.products p where p.id=m.product_id)) order by m.created_at desc)
    from (select * from private.inventory_movements where venue_id=v and business_date between d_from and d_to and kind<>'sale' order by created_at desc limit 200) m
    join private.inventory_items i on i.id=m.item_id),'[]'::jsonb));
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('recipe_take','recipe_on_order_release','inventory_reader','inventory_item_json','stock_take','stock_give_back') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('inventory_item_save','recipe_set','inventory_receive','inventory_waste','inventory_count','inventory_overview') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
