-- 068 · Onza POS, fase 3: códigos de catálogo (SKU, código de barras, CABYS), estación de preparación, modificadores con
-- precio validado en el servidor y pantalla de cocina (KDS) con estados por línea.
-- ADITIVA (R4): tablas y RPC nuevas. Se reemplaza public.pos_check_add (misma firma jsonb → jsonb) para aceptar modificadores y
-- elegir la estación; sin modificadores se comporta igual que en 066.
--
-- Decisiones:
-- * Los códigos internos viven en private.pos_product_codes y no en public.products: la tabla de productos se lee sin sesión
--   (menú público) y el SKU, el código de barras y el CABYS son datos de operación, no del cliente.
-- * El precio del modificador lo pone la base (nunca el navegador). Se guarda una foto en la línea (nombre, grupo y precio) para
--   que el recibo y los informes no cambien si el local edita el modificador después.
-- * Estación: la del producto; si no tiene, la de su categoría; si tampoco, 'bar'. La cocina ve solo las líneas enviadas.

-- ---------------------------------------------------------------------------
-- Códigos y estación
-- ---------------------------------------------------------------------------

create table private.pos_product_codes(
 product_id uuid primary key references public.products(id) on delete cascade,
 venue_id uuid not null references public.venues(id),
 sku text check(sku is null or sku ~ '^[A-Za-z0-9._-]{1,40}$'),
 barcode text check(barcode is null or barcode ~ '^[0-9A-Za-z-]{4,40}$'),
 cabys_code text check(cabys_code is null or cabys_code ~ '^[0-9]{13}$'),
 station text check(station is null or char_length(station) between 1 and 30),
 updated_at timestamptz not null default now()
);
create unique index pos_codes_sku on private.pos_product_codes(venue_id,lower(sku)) where sku is not null;
create unique index pos_codes_barcode on private.pos_product_codes(venue_id,barcode) where barcode is not null;
alter table private.pos_product_codes enable row level security;
revoke all on private.pos_product_codes from public,anon,authenticated;

create table private.pos_category_settings(
 category_id uuid primary key references public.categories(id) on delete cascade,
 venue_id uuid not null references public.venues(id),
 station text not null check(char_length(station) between 1 and 30),
 updated_at timestamptz not null default now()
);
alter table private.pos_category_settings enable row level security;
revoke all on private.pos_category_settings from public,anon,authenticated;

-- ---------------------------------------------------------------------------
-- Modificadores
-- ---------------------------------------------------------------------------

create table public.modifier_groups(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 name text not null check(char_length(name) between 1 and 60),
 min_select integer not null default 0 check(min_select between 0 and 20),
 max_select integer not null default 1 check(max_select between 1 and 20),
 position integer not null default 0,
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 check(min_select<=max_select),
 unique(id,venue_id)
);
create index modifier_groups_venue on public.modifier_groups(venue_id) where not archived;
alter table public.modifier_groups enable row level security;
revoke all on public.modifier_groups from public,anon,authenticated;
grant select on public.modifier_groups to authenticated;
create policy modifier_groups_read on public.modifier_groups for select to authenticated using (private.pos_level(venue_id)>=1);

create table public.modifier_options(
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null,
 venue_id uuid not null,
 name text not null check(char_length(name) between 1 and 60),
 price_delta_minor integer not null default 0 check(price_delta_minor between 0 and 10000000),
 available boolean not null default true,
 archived boolean not null default false,
 position integer not null default 0,
 foreign key(group_id,venue_id) references public.modifier_groups(id,venue_id)
);
create index modifier_options_group on public.modifier_options(group_id) where not archived;
alter table public.modifier_options enable row level security;
revoke all on public.modifier_options from public,anon,authenticated;
grant select on public.modifier_options to authenticated;
create policy modifier_options_read on public.modifier_options for select to authenticated using (private.pos_level(venue_id)>=1);

create table public.product_modifier_groups(
 product_id uuid not null references public.products(id) on delete cascade,
 group_id uuid not null references public.modifier_groups(id) on delete cascade,
 venue_id uuid not null references public.venues(id),
 position integer not null default 0,
 primary key(product_id,group_id)
);
create index product_modifier_groups_group on public.product_modifier_groups(group_id);
alter table public.product_modifier_groups enable row level security;
revoke all on public.product_modifier_groups from public,anon,authenticated;
grant select on public.product_modifier_groups to authenticated;
create policy product_modifier_groups_read on public.product_modifier_groups for select to authenticated using (private.pos_level(venue_id)>=1);

alter table public.pos_check_lines add column if not exists kds_updated_by uuid references auth.users(id);

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------

create function private.pos_station_for(p_product uuid) returns text language sql stable security definer set search_path='' as $$
 select coalesce((select c.station from private.pos_product_codes c where c.product_id=p_product),
  (select s.station from public.products p join private.pos_category_settings s on s.category_id=p.category_id where p.id=p_product),'bar') $$;

-- Valida la selección de modificadores de un producto y devuelve {modifiers:[...], deltaMinor}. Errores:
-- MODIFIER_NOT_FOUND (no pertenece al producto), MODIFIER_UNAVAILABLE, MODIFIER_REQUIRED (falta el mínimo de un grupo),
-- MODIFIER_TOO_MANY (supera el máximo).
create function private.pos_modifiers_for(p_product uuid,p_ids jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare ids uuid[]; g record; n integer; snap jsonb:='[]'::jsonb; delta integer:=0; o record;
begin
 if p_ids is null or p_ids='null'::jsonb then p_ids:='[]'::jsonb; end if;
 if jsonb_typeof(p_ids)<>'array' or jsonb_array_length(p_ids)>40 then raise exception 'INVALID_INPUT'; end if;
 begin
  select coalesce(array_agg(distinct (x#>>'{}')::uuid),'{}') into ids from jsonb_array_elements(p_ids) x;
 exception when invalid_text_representation then raise exception 'INVALID_INPUT';
 end;
 -- Toda opción elegida tiene que ser de un grupo asignado al producto.
 if exists(select 1 from unnest(ids) i where not exists(
   select 1 from public.modifier_options mo join public.product_modifier_groups pg on pg.group_id=mo.group_id
   join public.modifier_groups mg on mg.id=mo.group_id
   where mo.id=i and pg.product_id=p_product and not mo.archived and not mg.archived)) then
  raise exception 'MODIFIER_NOT_FOUND';
 end if;
 if exists(select 1 from public.modifier_options mo where mo.id=any(ids) and not mo.available) then raise exception 'MODIFIER_UNAVAILABLE'; end if;
 for g in select mg.* from public.product_modifier_groups pg join public.modifier_groups mg on mg.id=pg.group_id
   where pg.product_id=p_product and not mg.archived order by pg.position,mg.position,mg.name loop
  select count(*) into n from public.modifier_options mo where mo.group_id=g.id and mo.id=any(ids);
  if n<g.min_select then raise exception 'MODIFIER_REQUIRED'; end if;
  if n>g.max_select then raise exception 'MODIFIER_TOO_MANY'; end if;
  for o in select mo.* from public.modifier_options mo where mo.group_id=g.id and mo.id=any(ids) order by mo.position,mo.name loop
   snap:=snap||jsonb_build_object('id',o.id,'name',o.name,'group',g.name,'priceDeltaMinor',o.price_delta_minor);
   delta:=delta+o.price_delta_minor;
  end loop;
 end loop;
 return jsonb_build_object('modifiers',snap,'deltaMinor',delta);
end $$;

-- ---------------------------------------------------------------------------
-- Agregar a la cuenta (reemplaza 066: modificadores y estación)
-- ---------------------------------------------------------------------------

create or replace function public.pos_check_add(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); key text:=private.in_text(input,'idempotencyKey',100,true);
 prev jsonb; it jsonb; p public.products; q integer; st private.pos_settings; lid uuid; seat integer; expected integer; m jsonb;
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
  m:=private.pos_modifiers_for(p.id,it->'modifierIds');
  insert into public.pos_check_lines(check_id,venue_id,product_id,name_snapshot,unit_price_minor,modifiers,modifiers_minor,quantity,gross_minor,tax_rate_bp,note,seat,station,created_by)
  values(c.id,c.venue_id,p.id,p.name||case when p.size<>'' then ' · '||p.size else '' end,p.price_minor,m->'modifiers',(m->>'deltaMinor')::integer,q,
         (p.price_minor+(m->>'deltaMinor')::integer)*q,coalesce(p.tax_rate_bp,st.tax_rate_bp),private.in_text(it,'note',200),nullif(seat,0),private.pos_station_for(p.id),auth.uid())
  returning id into lid;
  perform private.stock_take(p.id,q,'pos_sale',null,lid);
 end loop;
 perform private.pos_recalc(c.id);
 return private.pos_remember(key,c.venue_id,private.pos_check_json(c.id));
end $$;

-- ---------------------------------------------------------------------------
-- Catálogo de caja: lectura y administración
-- ---------------------------------------------------------------------------

-- Lo que la caja necesita además del tablero: grupos de modificadores por producto y códigos para el lector de barras.
create function public.pos_catalog_extras(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId');
begin
 perform private.pos_require(v,1,false);
 return jsonb_build_object(
  'groups',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'minSelect',g.min_select,'maxSelect',g.max_select,'position',g.position,
     'options',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'priceDeltaMinor',o.price_delta_minor,'available',o.available) order by o.position,o.name)
       from public.modifier_options o where o.group_id=g.id and not o.archived),'[]'::jsonb)) order by g.position,g.name)
    from public.modifier_groups g where g.venue_id=v and not g.archived),'[]'::jsonb),
  'productGroups',coalesce((select jsonb_object_agg(x.product_id,x.groups) from (
     select pg.product_id,jsonb_agg(pg.group_id order by pg.position) groups from public.product_modifier_groups pg
     join public.modifier_groups g on g.id=pg.group_id and not g.archived where pg.venue_id=v group by pg.product_id) x),'{}'::jsonb),
  'codes',coalesce((select jsonb_object_agg(c.product_id,jsonb_build_object('sku',c.sku,'barcode',c.barcode,'cabysCode',c.cabys_code,'station',c.station))
    from private.pos_product_codes c where c.venue_id=v),'{}'::jsonb),
  'categoryStations',coalesce((select jsonb_object_agg(s.category_id,s.station) from private.pos_category_settings s where s.venue_id=v),'{}'::jsonb));
end $$;

-- Crea o edita un grupo con sus opciones (las que no vienen quedan archivadas: nunca se borran porque hay líneas que las citan).
create function public.pos_modifier_group_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); gid uuid:=private.in_uuid(input,'groupId',false); g public.modifier_groups; o jsonb; oid_ uuid; kept uuid[]:='{}'; pos integer:=0;
 mn integer:=private.in_int(input,'minSelect',0,20,0); mx integer:=private.in_int(input,'maxSelect',1,20,1);
begin
 perform private.pos_require(v,4);
 if mn>mx then raise exception 'INVALID_INPUT'; end if;
 if jsonb_typeof(input->'options')<>'array' or jsonb_array_length(input->'options') not between 1 and 40 then raise exception 'INVALID_INPUT'; end if;
 if gid is null then
  insert into public.modifier_groups(venue_id,name,min_select,max_select,position) values(v,private.in_text(input,'name',60,true),mn,mx,private.in_int(input,'position',0,1000,0)) returning * into g;
 else
  update public.modifier_groups set name=private.in_text(input,'name',60,true),min_select=mn,max_select=mx,position=private.in_int(input,'position',0,1000,0),archived=false
   where id=gid and venue_id=v returning * into g;
  if not found then raise exception 'NOT_FOUND'; end if;
 end if;
 for o in select * from jsonb_array_elements(input->'options') loop
  oid_:=private.in_uuid(o,'id',false);
  if oid_ is null then
   insert into public.modifier_options(group_id,venue_id,name,price_delta_minor,available,position)
   values(g.id,v,private.in_text(o,'name',60,true),coalesce(private.in_minor(o,'priceDeltaMinor',0,false),0),coalesce((o->>'available')::boolean,true),pos) returning id into oid_;
  else
   update public.modifier_options set name=private.in_text(o,'name',60,true),price_delta_minor=coalesce(private.in_minor(o,'priceDeltaMinor',0,false),0),
    available=coalesce((o->>'available')::boolean,true),archived=false,position=pos where id=oid_ and group_id=g.id;
   if not found then raise exception 'NOT_FOUND'; end if;
  end if;
  kept:=kept||oid_; pos:=pos+1;
 end loop;
 update public.modifier_options set archived=true where group_id=g.id and not (id=any(kept)) and not archived;
 if mx>pos then update public.modifier_groups set max_select=greatest(pos,1),min_select=least(min_select,pos) where id=g.id; end if;
 perform private.pos_audit('pos.modifier_group_save','modifier_group',g.id,v,jsonb_build_object('name',g.name,'min',mn,'max',mx,'options',jsonb_array_length(input->'options')),input->'meta');
 return jsonb_build_object('groupId',g.id);
end $$;

create function public.pos_modifier_group_archive(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare g public.modifier_groups;
begin
 select * into g from public.modifier_groups where id=private.in_uuid(input,'groupId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(g.venue_id,4);
 update public.modifier_groups set archived=true where id=g.id;
 delete from public.product_modifier_groups where group_id=g.id;
 perform private.pos_audit('pos.modifier_group_archive','modifier_group',g.id,g.venue_id,jsonb_build_object('name',g.name),input->'meta');
 return jsonb_build_object('groupId',g.id);
end $$;

-- Asigna los grupos de un producto (lista completa y ordenada).
create function public.pos_product_modifiers_set(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.products; ids uuid[]:=coalesce(private.in_uuids(input,'groupIds'),'{}'); i integer;
begin
 select * into p from public.products where id=private.in_uuid(input,'productId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(p.venue_id,4);
 if exists(select 1 from unnest(ids) x where not exists(select 1 from public.modifier_groups g where g.id=x and g.venue_id=p.venue_id and not g.archived)) then
  raise exception 'NOT_FOUND';
 end if;
 delete from public.product_modifier_groups where product_id=p.id;
 for i in 1..coalesce(array_length(ids,1),0) loop
  insert into public.product_modifier_groups(product_id,group_id,venue_id,position) values(p.id,ids[i],p.venue_id,i);
 end loop;
 perform private.pos_audit('pos.product_modifiers','product',p.id,p.venue_id,jsonb_build_object('groups',to_jsonb(ids)),input->'meta');
 return jsonb_build_object('productId',p.id,'groupIds',to_jsonb(ids));
end $$;

-- Códigos del producto: SKU, código de barras, CABYS (13 dígitos, catálogo de Hacienda), estación e IVA propio.
create function public.pos_product_codes_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.products; before jsonb; tax integer;
begin
 select * into p from public.products where id=private.in_uuid(input,'productId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(p.venue_id,4);
 select to_jsonb(c) into before from private.pos_product_codes c where c.product_id=p.id;
 begin
  insert into private.pos_product_codes(product_id,venue_id,sku,barcode,cabys_code,station)
  values(p.id,p.venue_id,nullif(private.in_text(input,'sku',40),''),nullif(private.in_text(input,'barcode',40),''),nullif(private.in_text(input,'cabysCode',13),''),nullif(private.in_text(input,'station',30),''))
  on conflict(product_id) do update set sku=excluded.sku,barcode=excluded.barcode,cabys_code=excluded.cabys_code,station=excluded.station,updated_at=now();
 exception
  when unique_violation then raise exception 'CODE_TAKEN';
  when check_violation then raise exception 'INVALID_CODE';
 end;
 if input ? 'taxRateBp' then
  tax:=private.in_int(input,'taxRateBp',0,10000,-1);
  update public.products set tax_rate_bp=nullif(tax,-1) where id=p.id;
 end if;
 perform private.pos_audit('pos.product_codes','product',p.id,p.venue_id,jsonb_build_object('before',before,'after',(select to_jsonb(c) from private.pos_product_codes c where c.product_id=p.id),'taxRateBp',tax),input->'meta');
 return jsonb_build_object('productId',p.id);
end $$;

create function public.pos_category_station_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.categories; st text:=nullif(private.in_text(input,'station',30),'');
begin
 select * into c from public.categories where id=private.in_uuid(input,'categoryId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(c.venue_id,4);
 if st is null then delete from private.pos_category_settings where category_id=c.id;
 else insert into private.pos_category_settings(category_id,venue_id,station) values(c.id,c.venue_id,st)
  on conflict(category_id) do update set station=excluded.station,updated_at=now();
 end if;
 perform private.pos_audit('pos.category_station','category',c.id,c.venue_id,jsonb_build_object('station',st),input->'meta');
 return jsonb_build_object('categoryId',c.id,'station',st);
end $$;

-- ---------------------------------------------------------------------------
-- Pantalla de cocina (KDS)
-- ---------------------------------------------------------------------------

-- Comandas enviadas y no servidas, agrupadas por cuenta, de la más antigua a la más nueva. Las servidas de los últimos 15 minutos
-- se devuelven aparte para poder recuperarlas si se marcaron por error.
create function public.pos_kds_board(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); st text:=nullif(private.in_text(input,'station',30),'');
begin
 perform private.pos_require(v,1,false);
 return jsonb_build_object(
  'venueId',v,'now',now(),
  'stations',coalesce((select jsonb_agg(distinct l.station) from public.pos_check_lines l where l.venue_id=v and l.status='active' and l.sent_at is not null
     and (l.kds_status<>'served' or l.kds_updated_at>now()-interval '15 minutes')),'[]'::jsonb),
  'tickets',coalesce((select jsonb_agg(t.j order by t.first_sent) from (
    select min(l.sent_at) first_sent,jsonb_build_object('checkId',c.id,'number',c.number,'kind',c.kind,'name',c.name,
      'table',(select d.label from public.delivery_spots d where d.id=c.spot_id),'guests',c.guests,'firstSentAt',min(l.sent_at),
      'lines',jsonb_agg(jsonb_build_object('id',l.id,'name',l.name_snapshot,'quantity',l.quantity,'modifiers',l.modifiers,'note',l.note,'seat',l.seat,
        'station',l.station,'status',l.kds_status,'sentAt',l.sent_at,'updatedAt',l.kds_updated_at) order by l.sent_at,l.created_at)) j
    from public.pos_check_lines l join public.pos_checks c on c.id=l.check_id
    where l.venue_id=v and l.status='active' and l.sent_at is not null and l.kds_status<>'served' and (st is null or l.station=st)
    group by c.id) t),'[]'::jsonb),
  'recent',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'checkNumber',c.number,'name',l.name_snapshot,'quantity',l.quantity,'station',l.station,'servedAt',l.kds_updated_at) order by l.kds_updated_at desc)
    from public.pos_check_lines l join public.pos_checks c on c.id=l.check_id
    where l.venue_id=v and l.status='active' and l.kds_status='served' and l.kds_updated_at>now()-interval '15 minutes' and (st is null or l.station=st)),'[]'::jsonb));
end $$;

-- Cambia el estado de preparación de una o varias líneas del mismo local. Cocina (nivel 1) puede hacerlo.
create function public.pos_kds_bump(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare ids uuid[]:=private.in_uuids(input,'lineIds'); s text:=private.in_text(input,'status',20,true); v uuid; n integer;
begin
 if s not in ('new','preparing','ready','served') then raise exception 'INVALID_INPUT'; end if;
 if coalesce(array_length(ids,1),0)=0 then raise exception 'INVALID_INPUT'; end if;
 select min(venue_id::text)::uuid into v from public.pos_check_lines where id=any(ids);
 if v is null then raise exception 'NOT_FOUND'; end if;
 if exists(select 1 from public.pos_check_lines where id=any(ids) and venue_id<>v) then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(v,1);
 update public.pos_check_lines set kds_status=s,kds_updated_at=now(),kds_updated_by=auth.uid()
  where id=any(ids) and status='active' and sent_at is not null and kds_status<>s;
 get diagnostics n=row_count;
 return jsonb_build_object('updated',n,'status',s);
end $$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('pos_station_for','pos_modifiers_for') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('pos_check_add','pos_catalog_extras','pos_modifier_group_save','pos_modifier_group_archive','pos_product_modifiers_set',
   'pos_product_codes_save','pos_category_station_save','pos_kds_board','pos_kds_bump') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
