-- Amigos: contador personal «Mis drinks» y salidas con amistades. ADITIVA (R4): solo crea tablas y funciones nuevas.
--
-- Contador de drinks (registro AUTODECLARADO, nunca una medición de consumo):
-- * Dos fuentes. «Pedido ONZA»: se LEEN los renglones de pedidos ENTREGADOS de la propia persona; esta migración no toca
--   pedidos, pagos ni estados (no hay triggers sobre esas tablas). Pedidos cancelados, vencidos, sin retirar o con pago
--   devuelto no cuentan. «Agregado por mí»: registros manuales sin comprobante ni transacción.
-- * Solo bebidas: la categoría o el nombre del producto decide; lo que parece comida no se cuenta y la persona puede
--   marcar cualquier renglón como «no lo tomé yo» (exclusión propia, sin modificar el pedido).
-- * El día es el de negocio de Costa Rica (corte a las 6 a. m., igual que `orders.business_date`), para que una noche
--   que pasa la medianoche cuente como una sola.
-- * Privacidad: el total del día solo lo ven amistades aceptadas y solo si la persona lo activa (apagado por defecto).
-- * No da XP, monedas ni cashback y no entra en ningún ranking.
--
-- Salidas: la crea quien organiza, invita solo a amistades aceptadas, propone de 1 a 4 locales y cada invitada confirma
-- (voy / tal vez / no voy) y vota un local. Solo las personas de la salida la ven.

create table private.drink_logs(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 kind text not null check(kind in ('beer','wine','cocktail','shot','spirit','zero','other')),
 name text not null default '' check(length(name)<=40),
 qty integer not null check(qty between 1 and 9999),
 venue_id uuid references public.venues(id),
 outing_id uuid,
 note text not null default '' check(length(note)<=80),
 logged_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index drink_logs_user_time on private.drink_logs(user_id,logged_at desc);

create table private.drink_order_exclusions(
 user_id uuid not null references auth.users(id) on delete cascade,
 order_item_id uuid not null references public.order_items(id) on delete cascade,
 created_at timestamptz not null default now(),
 primary key(user_id,order_item_id)
);

create table private.drink_settings(
 user_id uuid primary key references auth.users(id) on delete cascade,
 share_with_friends boolean not null default false,
 updated_at timestamptz not null default now()
);

create table private.outings(
 id uuid primary key default gen_random_uuid(),
 host_id uuid not null references auth.users(id) on delete cascade,
 title text not null check(length(btrim(title)) between 1 and 50),
 starts_at timestamptz not null,
 note text not null default '' check(length(note)<=120),
 created_at timestamptz not null default now()
);
create table private.outing_venues(
 outing_id uuid not null references private.outings(id) on delete cascade,
 venue_id uuid not null references public.venues(id),
 primary key(outing_id,venue_id)
);
create table private.outing_members(
 outing_id uuid not null references private.outings(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'invited' check(status in ('invited','going','maybe','declined')),
 primary key(outing_id,user_id)
);
create index outing_members_user on private.outing_members(user_id);
create table private.outing_votes(
 outing_id uuid not null,
 user_id uuid not null,
 venue_id uuid not null,
 primary key(outing_id,user_id),
 foreign key(outing_id,venue_id) references private.outing_venues(outing_id,venue_id) on delete cascade,
 foreign key(outing_id,user_id) references private.outing_members(outing_id,user_id) on delete cascade
);
alter table private.drink_logs add constraint drink_logs_outing_fk foreign key(outing_id) references private.outings(id) on delete set null;

revoke all on private.drink_logs,private.drink_order_exclusions,private.drink_settings,private.outings,private.outing_venues,
 private.outing_members,private.outing_votes from public,anon,authenticated;

-- ---------------------------------------------------------------------------
-- Clasificación y lectura de pedidos (solo lectura)
-- ---------------------------------------------------------------------------

-- Tipo de bebida según la categoría y el nombre. NULL = no es una bebida (no se cuenta).
create function private.drink_kind_of(p_label text,p_name text) returns text language sql immutable set search_path='' as $$
 select case
  when t ~ '(comida|plato|snack|postre|entrada|tabla|boquita|hamburgues|pizza|acompa|taco|nacho|alita|papas|sandwich|sándwich|ensalada|picadera)' then null
  when t ~ '(sin alcohol|refresco|soda|jugo|limonada|agua|café|cafe|kombucha|batido|virgin|natural|té |te frío|smoothie)' then 'zero'
  when t ~ '(cerveza|beer|ipa|lager|stout|pilsen|artesanal)' then 'beer'
  when t ~ '(vino|wine|espumante|cava|prosecco|champ)' then 'wine'
  when t ~ '(shot|chupito)' then 'shot'
  when t ~ '(cóctel|coctel|cocktail|mojito|margarita|spritz|negroni|gin tonic|martini|daiquiri|sangr|piña colada|cuba libre|paloma)' then 'cocktail'
  when t ~ '(whisk|ron |vodka|tequila|ginebra|licor|guaro|mezcal|brandy|destilad)' then 'spirit'
  else 'other' end
 from (select lower(coalesce(p_label,'')||' '||coalesce(p_name,'')||' ') as t) x $$;

create function private.drink_day(p_at timestamptz) returns date language sql immutable set search_path='' as $$
 select ((p_at at time zone 'America/Costa_Rica') - interval '6 hours')::date $$;

-- Todos los registros de una persona: manuales + renglones de bebidas de sus pedidos entregados y no devueltos.
create function private.drink_rows(p_user uuid) returns table(
 id uuid,source text,kind text,name text,qty integer,venue_id uuid,outing_id uuid,note text,logged_at timestamptz,order_id uuid,excluded boolean
) language sql stable security definer set search_path='' as $$
 select l.id,'manual',l.kind,l.name,l.qty,l.venue_id,l.outing_id,l.note,l.logged_at,null::uuid,false
  from private.drink_logs l where l.user_id=p_user
 union all
 select oi.id,'order',k.kind,oi.name_snapshot,oi.quantity,o.venue_id,null::uuid,'',coalesce(o.delivered_at,o.created_at),o.id,
  exists(select 1 from private.drink_order_exclusions e where e.user_id=p_user and e.order_item_id=oi.id)
  from public.orders o
  join public.order_items oi on oi.order_id=o.id and oi.venue_id=o.venue_id
  join public.products p on p.id=oi.product_id
  left join public.categories c on c.id=p.category_id
  cross join lateral (select private.drink_kind_of(c.label,oi.name_snapshot) as kind) k
  where o.customer_id=p_user and o.status='delivered' and k.kind is not null
   and not exists(select 1 from private.payments x where x.order_id=o.id and x.status in ('refunded','refund_pending','voided'))
$$;

create function private.drink_totals(p_user uuid,p_day date default null,p_outing uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'total',coalesce(sum(r.qty),0),
  'order',coalesce(sum(r.qty) filter (where r.source='order'),0),
  'manual',coalesce(sum(r.qty) filter (where r.source='manual'),0),
  'alcohol',coalesce(sum(r.qty) filter (where r.kind not in ('zero','other')),0),
  'zero',coalesce(sum(r.qty) filter (where r.kind='zero'),0),
  'other',coalesce(sum(r.qty) filter (where r.kind='other'),0),
  'venues',coalesce((select jsonb_agg(distinct v.name) from public.venues v where v.id in (select r2.venue_id from private.drink_rows(p_user) r2
     where not r2.excluded and (p_day is null or private.drink_day(r2.logged_at)=p_day) and (p_outing is null or r2.outing_id=p_outing))),'[]'::jsonb))
 from private.drink_rows(p_user) r
 where not r.excluded and (p_day is null or private.drink_day(r.logged_at)=p_day) and (p_outing is null or r.outing_id=p_outing) $$;

create function private.drink_shares(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select s.share_with_friends from private.drink_settings s where s.user_id=p_user),false) $$;

-- ---------------------------------------------------------------------------
-- Contador: lectura y escritura propias
-- ---------------------------------------------------------------------------

create function public.drinks_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); today date:=private.drink_day(now());
begin
 return jsonb_build_object(
  'day',today,
  'share',private.drink_shares(uid),
  'today',private.drink_totals(uid,today),
  'logs',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'source',r.source,'kind',r.kind,'name',r.name,'qty',r.qty,'venue_id',r.venue_id,
     'venue_name',(select v.name from public.venues v where v.id=r.venue_id),'outing_id',r.outing_id,'note',r.note,'logged_at',r.logged_at,
     'day',private.drink_day(r.logged_at),'order_id',r.order_id,'excluded',r.excluded) order by r.logged_at desc)
    from (select * from private.drink_rows(uid) x order by x.logged_at desc limit 500) r),'[]'::jsonb));
end $$;

create function private.drink_input(input jsonb,uid uuid,out o_kind text,out o_qty integer,out o_name text,out o_note text,out o_venue uuid,out o_outing uuid,out o_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 o_kind:=input->>'kind'; o_name:=btrim(coalesce(input->>'name','')); o_note:=btrim(coalesce(input->>'note',''));
 begin
  o_qty:=(input->>'qty')::integer;
  o_venue:=nullif(input->>'venueId','')::uuid;
  o_outing:=nullif(input->>'outingId','')::uuid;
  o_at:=coalesce(nullif(input->>'loggedAt','')::timestamptz,now());
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if o_kind is null or o_kind not in ('beer','wine','cocktail','shot','spirit','zero','other') or o_qty is null or o_qty<1 or o_qty>9999
  or length(o_name)>40 or length(o_note)>80 or o_at>now()+interval '5 minutes' or o_at<now()-interval '20 years' then raise exception 'INVALID_INPUT'; end if;
 if o_venue is not null and not exists(select 1 from public.venues v where v.id=o_venue) then raise exception 'NOT_FOUND'; end if;
 if o_outing is not null and not exists(select 1 from private.outing_members m where m.outing_id=o_outing and m.user_id=uid) then raise exception 'NOT_FOUND'; end if;
end $$;

create function public.drinks_add(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); i record; new_id uuid;
begin
 if not private.limit_action('drink_add',30) then raise exception 'RATE_LIMITED'; end if;
 select * into i from private.drink_input(input,uid);
 insert into private.drink_logs(user_id,kind,qty,name,note,venue_id,outing_id,logged_at)
  values(uid,i.o_kind,i.o_qty,i.o_name,i.o_note,i.o_venue,i.o_outing,i.o_at) returning id into new_id;
 return jsonb_build_object('id',new_id);
end $$;

create function public.drinks_edit(log uuid,input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); i record;
begin
 if not exists(select 1 from private.drink_logs l where l.id=log and l.user_id=uid) then raise exception 'NOT_FOUND'; end if;
 select * into i from private.drink_input(input,uid);
 update private.drink_logs set kind=i.o_kind,qty=i.o_qty,name=i.o_name,note=i.o_note,venue_id=i.o_venue,outing_id=i.o_outing,logged_at=i.o_at
  where id=log and user_id=uid;
 return jsonb_build_object('id',log);
end $$;

create function public.drinks_delete(log uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 delete from private.drink_logs where id=log and user_id=uid;
 if not found then raise exception 'NOT_FOUND'; end if;
 return jsonb_build_object('id',log);
end $$;

-- «No lo tomé yo»: oculta del contador un renglón de un pedido propio entregado, sin tocar el pedido.
create function public.drinks_exclude(item uuid,excluded boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 if not exists(select 1 from private.drink_rows(uid) r where r.id=item and r.source='order') then raise exception 'NOT_FOUND'; end if;
 if excluded then insert into private.drink_order_exclusions(user_id,order_item_id) values(uid,item) on conflict do nothing;
 else delete from private.drink_order_exclusions where user_id=uid and order_item_id=item; end if;
 return jsonb_build_object('id',item,'excluded',excluded);
end $$;

create function public.drinks_share(share boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 insert into private.drink_settings(user_id,share_with_friends) values(uid,share)
  on conflict(user_id) do update set share_with_friends=excluded.share_with_friends,updated_at=now();
 return jsonb_build_object('share',share);
end $$;

-- Total de hoy de las amistades que lo comparten (solo el total: nunca los registros).
create function public.drinks_friends() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); today date:=private.drink_day(now());
begin
 return coalesce((select jsonb_agg(jsonb_build_object('user_id',f.id,'total',(private.drink_totals(f.id,today)->>'total')::integer))
  from (select case when fr.requester=uid then fr.addressee else fr.requester end as id from public.friendships fr
        where fr.status='accepted' and (fr.requester=uid or fr.addressee=uid)) f where private.drink_shares(f.id)),'[]'::jsonb);
end $$;

-- ---------------------------------------------------------------------------
-- Salidas
-- ---------------------------------------------------------------------------

create function public.outing_create(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user(); t text:=btrim(coalesce(input->>'title','')); n text:=btrim(coalesce(input->>'note','')); s timestamptz;
 vs uuid[]; inv uuid[]; o uuid; x uuid;
begin
 if not private.limit_action('outing_create',10) then raise exception 'RATE_LIMITED'; end if;
 begin
  s:=(input->>'startsAt')::timestamptz;
  vs:=array(select distinct jsonb_array_elements_text(coalesce(input->'venueIds','[]'::jsonb))::uuid);
  inv:=array(select distinct jsonb_array_elements_text(coalesce(input->'invitees','[]'::jsonb))::uuid);
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if length(t) not between 1 and 50 or length(n)>120 or s is null or s<now()-interval '1 hour' or s>now()+interval '1 year'
  or coalesce(array_length(vs,1),0) not between 1 and 4 or coalesce(array_length(inv,1),0) not between 1 and 20 then raise exception 'INVALID_INPUT'; end if;
 if exists(select 1 from unnest(vs) v where not exists(select 1 from public.venues z where z.id=v)) then raise exception 'NOT_FOUND'; end if;
 if exists(select 1 from unnest(inv) i where i=uid or not private.are_friends(uid,i)) then raise exception 'NOT_FRIENDS'; end if;
 insert into private.outings(host_id,title,starts_at,note) values(uid,t,s,n) returning id into o;
 foreach x in array vs loop insert into private.outing_venues(outing_id,venue_id) values(o,x); end loop;
 insert into private.outing_members(outing_id,user_id,status) values(o,uid,'going');
 foreach x in array inv loop insert into private.outing_members(outing_id,user_id) values(o,x); end loop;
 return jsonb_build_object('id',o);
end $$;

create function public.outing_rsvp(outing uuid,status text) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 if status not in ('going','maybe','declined') then raise exception 'INVALID_INPUT'; end if;
 update private.outing_members m set status=outing_rsvp.status where m.outing_id=outing and m.user_id=uid;
 if not found then raise exception 'NOT_FOUND'; end if;
 return jsonb_build_object('id',outing,'status',status);
end $$;

create function public.outing_vote(outing uuid,venue uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 if not exists(select 1 from private.outing_members m where m.outing_id=outing and m.user_id=uid) then raise exception 'NOT_FOUND'; end if;
 if not exists(select 1 from private.outing_venues v where v.outing_id=outing and v.venue_id=venue) then raise exception 'INVALID_INPUT'; end if;
 insert into private.outing_votes(outing_id,user_id,venue_id) values(outing,uid,venue)
  on conflict(outing_id,user_id) do update set venue_id=excluded.venue_id;
 return jsonb_build_object('id',outing,'venue_id',venue);
end $$;

create function public.outings_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 return coalesce((select jsonb_agg(jsonb_build_object(
   'id',o.id,'title',o.title,'starts_at',o.starts_at,'note',o.note,'host',private.avatar_card(o.host_id),'mine',o.host_id=uid,
   'my_status',(select m.status from private.outing_members m where m.outing_id=o.id and m.user_id=uid),
   'my_vote',(select v.venue_id from private.outing_votes v where v.outing_id=o.id and v.user_id=uid),
   'venues',(select jsonb_agg(jsonb_build_object('id',ov.venue_id,'name',z.name,'votes',(select count(*) from private.outing_votes w where w.outing_id=o.id and w.venue_id=ov.venue_id)) order by z.name)
             from private.outing_venues ov join public.venues z on z.id=ov.venue_id where ov.outing_id=o.id),
   'members',(select jsonb_agg(jsonb_build_object('user',private.avatar_card(m.user_id),'status',m.status,
              'drinks',case when m.user_id=uid or private.drink_shares(m.user_id) then (private.drink_totals(m.user_id,null,o.id)->>'total')::integer end)
              order by (m.user_id=o.host_id) desc,m.status) from private.outing_members m where m.outing_id=o.id)
  ) order by o.starts_at desc)
  from private.outings o where exists(select 1 from private.outing_members m where m.outing_id=o.id and m.user_id=uid)
   and o.starts_at>now()-interval '30 days'),'[]'::jsonb);
end $$;

-- Permisos: las funciones públicas, solo para personas con sesión; las privadas, para nadie más que el dueño del esquema.
do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('drinks_overview','drinks_add','drinks_edit','drinks_delete','drinks_exclude','drinks_share','drinks_friends',
   'outing_create','outing_rsvp','outing_vote','outings_list') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('drink_kind_of','drink_day','drink_rows','drink_totals','drink_shares','drink_input') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;
