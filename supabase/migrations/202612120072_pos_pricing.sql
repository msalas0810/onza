-- 072 · Onza POS, precios por regla: happy hour, precio por horario o evento, descuento por cantidad y promociones.
-- ADITIVA (R4): tabla y RPC nuevas, dos columnas nuevas en pos_check_lines y reemplazo de public.pos_check_add (misma firma) para
-- usar el motor. Sin reglas el comportamiento es idéntico al de 068.
--
-- Decisiones:
-- * Un solo motor en la base (private.pos_price_for). El navegador solo muestra; nunca fija el precio.
-- * Las reglas no se acumulan: gana la que deja el precio unitario más bajo para el cliente (empate: mayor prioridad, luego id).
-- * Una regla solo baja el precio de lista; nunca lo sube. Los modificadores se suman aparte y no se descuentan.
-- * La ventana horaria usa la hora de Costa Rica. Si cruza la medianoche (22:00–02:00) cuenta como del día en que empezó.
-- * Las reglas se archivan, no se borran: las líneas ya vendidas guardan una foto de la regla aplicada (nombre, tipo y efecto).
-- * Alcance: caja. El pedido digital sigue con el precio de lista hasta que se migre su creación (queda en PEN).

create table public.price_rules(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 name text not null check(char_length(btrim(name)) between 1 and 60),
 kind text not null check(kind in ('happy_hour','schedule','event','quantity','promo')),
 product_ids uuid[] check(product_ids is null or cardinality(product_ids) between 1 and 100),
 category_ids uuid[] check(category_ids is null or cardinality(category_ids) between 1 and 50),
 days smallint[] not null default '{0,1,2,3,4,5,6}' check(cardinality(days) between 1 and 7 and days<@array[0,1,2,3,4,5,6]::smallint[]),
 starts_at time,
 ends_at time,
 valid_from date,
 valid_to date,
 min_qty integer not null default 1 check(min_qty between 1 and 999),
 effect text not null check(effect in ('percent','amount_off','fixed_price')),
 value integer not null check(value between 0 and 100000000),
 priority integer not null default 0 check(priority between 0 and 1000),
 active boolean not null default true,
 archived boolean not null default false,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((starts_at is null)=(ends_at is null)),
 check(starts_at is null or starts_at<>ends_at),
 check(valid_from is null or valid_to is null or valid_from<=valid_to),
 check(effect<>'percent' or value<=10000)
);
create index price_rules_venue on public.price_rules(venue_id) where not archived;
alter table public.price_rules enable row level security;
revoke all on public.price_rules from public,anon,authenticated;
grant select on public.price_rules to authenticated;
create policy price_rules_read on public.price_rules for select to authenticated using (private.pos_level(venue_id)>=1);

alter table public.pos_check_lines add column if not exists list_price_minor integer check(list_price_minor is null or list_price_minor between 0 and 100000000);
alter table public.pos_check_lines add column if not exists price_rule jsonb check(price_rule is null or jsonb_typeof(price_rule)='object');

-- ---------------------------------------------------------------------------
-- Motor
-- ---------------------------------------------------------------------------

-- ¿La regla aplica en el instante p_at para este producto y esta cantidad? (sin tocar el precio)
create function private.price_rule_applies(r public.price_rules,p_product uuid,p_category uuid,p_qty integer,p_at timestamptz) returns boolean
 language plpgsql stable set search_path='' as $$
declare loc timestamp:=p_at at time zone 'America/Costa_Rica'; t time:=(p_at at time zone 'America/Costa_Rica')::time; ref date; spans boolean;
begin
 if r.archived or not r.active or p_qty<r.min_qty then return false; end if;
 if r.product_ids is not null or r.category_ids is not null then
  if not (p_product=any(coalesce(r.product_ids,'{}')) or (p_category is not null and p_category=any(coalesce(r.category_ids,'{}')))) then return false; end if;
 end if;
 ref:=loc::date;
 if r.starts_at is not null then
  spans:=r.starts_at>r.ends_at;
  if not spans then
   if t<r.starts_at or t>=r.ends_at then return false; end if;
  elsif t>=r.starts_at then ref:=loc::date;
  elsif t<r.ends_at then ref:=loc::date-1;
  else return false;
  end if;
 end if;
 if not (extract(dow from ref)::smallint=any(r.days)) then return false; end if;
 if r.valid_from is not null and ref<r.valid_from then return false; end if;
 if r.valid_to is not null and ref>r.valid_to then return false; end if;
 return true;
end $$;

create function private.price_rule_apply(r public.price_rules,p_list integer) returns integer language sql immutable set search_path='' as $$
 select greatest(0,least(p_list,case r.effect
  when 'percent' then p_list-(p_list::bigint*r.value/10000)::integer
  when 'amount_off' then p_list-r.value
  else r.value end)) $$;

-- Precio unitario efectivo y la regla que lo produjo. {listMinor, unitMinor, rule: null | {id,name,kind,effect,value}}
create function private.pos_price_for(p_product uuid,p_qty integer,p_at timestamptz default now()) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
declare p public.products; best public.price_rules; best_price integer; r public.price_rules; px integer;
begin
 select * into p from public.products where id=p_product;
 if not found then raise exception 'PRODUCT_NOT_FOUND'; end if;
 best_price:=p.price_minor;
 for r in select * from public.price_rules x where x.venue_id=p.venue_id and not x.archived and x.active order by x.priority desc,x.id loop
  if not private.price_rule_applies(r,p.id,p.category_id,p_qty,p_at) then continue; end if;
  px:=private.price_rule_apply(r,p.price_minor);
  if px<best_price then best:=r; best_price:=px; end if;
 end loop;
 return jsonb_build_object('listMinor',p.price_minor,'unitMinor',best_price,
  'rule',case when best.id is null then null else jsonb_build_object('id',best.id,'name',best.name,'kind',best.kind,'effect',best.effect,'value',best.value) end);
end $$;

-- ---------------------------------------------------------------------------
-- Agregar a la cuenta (reemplaza 068: precio por regla)
-- ---------------------------------------------------------------------------

create or replace function public.pos_check_add(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks:=private.pos_lock_check(private.in_uuid(input,'checkId')); key text:=private.in_text(input,'idempotencyKey',100,true);
 prev jsonb; it jsonb; p public.products; q integer; st private.pos_settings; lid uuid; seat integer; expected integer; m jsonb; px jsonb; unit integer;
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
  px:=private.pos_price_for(p.id,q,now());
  unit:=(px->>'unitMinor')::integer;
  expected:=private.in_minor(it,'expectedPriceMinor',0,false);
  -- La pantalla puede mostrar el precio de lista o el ya rebajado; cualquier otro valor es un precio viejo.
  if expected is not null and expected<>unit and expected<>p.price_minor then raise exception 'PRICE_CHANGED'; end if;
  seat:=private.in_int(it,'seat',1,50,0);
  m:=private.pos_modifiers_for(p.id,it->'modifierIds');
  insert into public.pos_check_lines(check_id,venue_id,product_id,name_snapshot,unit_price_minor,list_price_minor,price_rule,modifiers,modifiers_minor,quantity,gross_minor,tax_rate_bp,note,seat,station,created_by)
  values(c.id,c.venue_id,p.id,p.name||case when p.size<>'' then ' · '||p.size else '' end,unit,p.price_minor,nullif(px->'rule','null'::jsonb),m->'modifiers',(m->>'deltaMinor')::integer,q,
         (unit+(m->>'deltaMinor')::integer)*q,coalesce(p.tax_rate_bp,st.tax_rate_bp),private.in_text(it,'note',200),nullif(seat,0),private.pos_station_for(p.id),auth.uid())
  returning id into lid;
  perform private.stock_take(p.id,q,'pos_sale',null,lid);
 end loop;
 perform private.pos_recalc(c.id);
 return private.pos_remember(key,c.venue_id,private.pos_check_json(c.id));
end $$;

-- ---------------------------------------------------------------------------
-- Administración (gerencia) y consulta (cualquier nivel del local)
-- ---------------------------------------------------------------------------

create function private.price_rule_json(r public.price_rules) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'venueId',r.venue_id,'name',r.name,'kind',r.kind,'productIds',to_jsonb(r.product_ids),'categoryIds',to_jsonb(r.category_ids),
  'days',to_jsonb(r.days),'startsAt',to_char(r.starts_at,'HH24:MI'),'endsAt',to_char(r.ends_at,'HH24:MI'),'validFrom',r.valid_from,'validTo',r.valid_to,
  'minQty',r.min_qty,'effect',r.effect,'value',r.value,'priority',r.priority,'active',r.active,'archived',r.archived) $$;

-- Crea o edita una regla. Los productos y categorías tienen que ser del local.
create function public.pos_price_rule_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); rid uuid:=private.in_uuid(input,'ruleId',false); r public.price_rules; before jsonb;
 pids uuid[]:=private.in_uuids(input,'productIds'); cids uuid[]:=private.in_uuids(input,'categoryIds'); dys smallint[]; st time; en time; vf date; vt date;
 kind_ text:=private.in_text(input,'kind',20,true); eff text:=private.in_text(input,'effect',20,true); val integer:=private.in_int(input,'value',0,100000000);
 pos_ integer;
begin
 perform private.pos_require(v,4);
 if kind_ not in ('happy_hour','schedule','event','quantity','promo') or eff not in ('percent','amount_off','fixed_price') then raise exception 'INVALID_INPUT'; end if;
 if val is null or (eff='percent' and val>10000) then raise exception 'INVALID_INPUT'; end if;
 if cardinality(coalesce(pids,'{}'))=0 then pids:=null; end if;
 if cardinality(coalesce(cids,'{}'))=0 then cids:=null; end if;
 if pids is not null and exists(select 1 from unnest(pids) x where not exists(select 1 from public.products p where p.id=x and p.venue_id=v)) then raise exception 'NOT_FOUND'; end if;
 if cids is not null and exists(select 1 from unnest(cids) x where not exists(select 1 from public.categories c where c.id=x and c.venue_id=v)) then raise exception 'NOT_FOUND'; end if;
 begin
  select coalesce(array_agg(x::smallint order by x::smallint),'{0,1,2,3,4,5,6}') into dys from (select distinct (e#>>'{}')::int x from jsonb_array_elements(coalesce(input->'days','[0,1,2,3,4,5,6]'::jsonb)) e) d;
  st:=nullif(input->>'startsAt','')::time; en:=nullif(input->>'endsAt','')::time; vf:=nullif(input->>'validFrom','')::date; vt:=nullif(input->>'validTo','')::date;
 exception when others then raise exception 'INVALID_INPUT';
 end;
 pos_:=private.in_int(input,'priority',0,1000,0);
 begin
  if rid is null then
   insert into public.price_rules(venue_id,name,kind,product_ids,category_ids,days,starts_at,ends_at,valid_from,valid_to,min_qty,effect,value,priority,active,created_by)
   values(v,private.in_text(input,'name',60,true),kind_,pids,cids,dys,st,en,vf,vt,private.in_int(input,'minQty',1,999,1),eff,val,pos_,coalesce((input->>'active')::boolean,true),auth.uid()) returning * into r;
  else
   select private.price_rule_json(x) into before from public.price_rules x where x.id=rid and x.venue_id=v;
   if before is null then raise exception 'NOT_FOUND'; end if;
   update public.price_rules set name=private.in_text(input,'name',60,true),kind=kind_,product_ids=pids,category_ids=cids,days=dys,starts_at=st,ends_at=en,valid_from=vf,valid_to=vt,
    min_qty=private.in_int(input,'minQty',1,999,1),effect=eff,value=val,priority=pos_,active=coalesce((input->>'active')::boolean,active),updated_at=now() where id=rid returning * into r;
  end if;
 exception when check_violation or invalid_text_representation then raise exception 'INVALID_INPUT';
 end;
 perform private.pos_audit('pos.price_rule_save','price_rule',r.id,v,jsonb_build_object('before',before,'after',private.price_rule_json(r)),input->'meta');
 return private.price_rule_json(r);
end $$;

-- Archiva o restaura (deshacer). Las líneas vendidas conservan su foto.
create function public.pos_price_rule_archive(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.price_rules; a boolean:=coalesce((input->>'archived')::boolean,true);
begin
 select * into r from public.price_rules where id=private.in_uuid(input,'ruleId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(r.venue_id,4);
 update public.price_rules set archived=a,updated_at=now() where id=r.id returning * into r;
 perform private.pos_audit(case when a then 'pos.price_rule_archive' else 'pos.price_rule_restore' end,'price_rule',r.id,r.venue_id,jsonb_build_object('name',r.name),input->'meta');
 return private.price_rule_json(r);
end $$;

create function public.pos_price_rules_list(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId');
begin
 perform private.pos_require(v,1,false);
 return jsonb_build_object('now',now(),'rules',coalesce((select jsonb_agg(private.price_rule_json(r) order by r.archived,r.priority desc,r.name)
   from public.price_rules r where r.venue_id=v),'[]'::jsonb));
end $$;

-- Cotización: lo que cobraría la caja ahora (o en p_at) por una cantidad de un producto, para mostrar el precio antes de agregarlo.
create function public.pos_price_quote(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.products; at_ timestamptz;
begin
 select * into p from public.products where id=private.in_uuid(input,'productId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(p.venue_id,1,false);
 begin at_:=coalesce(nullif(input->>'at','')::timestamptz,now()); exception when others then raise exception 'INVALID_INPUT'; end;
 return private.pos_price_for(p.id,private.in_int(input,'quantity',1,999,1),at_)||jsonb_build_object('productId',p.id);
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('price_rule_applies','price_rule_apply','pos_price_for','price_rule_json') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('pos_check_add','pos_price_rule_save','pos_price_rule_archive','pos_price_rules_list','pos_price_quote') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
