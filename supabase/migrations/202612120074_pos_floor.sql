-- 074 · Plano de mesas funcional: posición y forma de cada mesa, capacidad, mesero asignado, consumo mínimo y ocupación real.
-- ADITIVA (R4): tabla privada y RPC nuevas. Las mesas siguen siendo los «lugares» (delivery_spots); su QR individual ya existe en el
-- panel de entrega y no se duplica aquí.
--
-- Decisiones:
-- * El plano vive aparte de delivery_spots (que se lee sin sesión para el QR del cliente): el mesero asignado y el consumo mínimo
--   son datos de operación y no se exponen al público.
-- * Coordenadas en un lienzo de 1000 × 1000 (enteros) para que el plano escale a cualquier pantalla. Una mesa sin posición se
--   acomoda sola en una cuadrícula al leerla; guardar fija las posiciones.
-- * La ocupación sale de las cuentas abiertas (no de una marca manual que pueda quedar vieja).
-- * Consumo mínimo: se muestra el faltante de cada mesa ocupada. NO bloquea el cobro (queda como aviso a la persona de caja).

create table private.pos_spot_plan(
 spot_id uuid primary key references public.delivery_spots(id) on delete cascade,
 venue_id uuid not null references public.venues(id),
 x integer not null default 0 check(x between 0 and 1000),
 y integer not null default 0 check(y between 0 and 1000),
 w integer not null default 90 check(w between 30 and 400),
 h integer not null default 90 check(h between 30 and 400),
 shape text not null default 'square' check(shape in ('square','round','rect')),
 seats integer not null default 4 check(seats between 1 and 50),
 server_id uuid references auth.users(id),
 min_spend_minor integer not null default 0 check(min_spend_minor between 0 and 100000000),
 placed boolean not null default false,
 updated_at timestamptz not null default now()
);
create index pos_spot_plan_venue on private.pos_spot_plan(venue_id);
create index pos_spot_plan_server on private.pos_spot_plan(server_id) where server_id is not null;
alter table private.pos_spot_plan enable row level security;
revoke all on private.pos_spot_plan from public,anon,authenticated;

-- Plano completo con la ocupación de cada mesa.
create function public.pos_floor_get(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); lvl integer:=private.pos_require(v,1,false);
begin
 return jsonb_build_object('venueId',v,'canEdit',lvl>=4,'canAssign',lvl>=3,
  'areas',coalesce((select jsonb_agg(distinct s.area order by s.area) from public.delivery_spots s where s.venue_id=v and s.enabled),'[]'::jsonb),
  'servers',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(nullif(p.full_name,''),p.username,'Sin nombre')) order by coalesce(nullif(p.full_name,''),p.username))
    from (select distinct user_id from public.memberships where venue_id=v and private.pos_role_level(role)>=2) m left join public.profiles p on p.user_id=m.user_id),'[]'::jsonb),
  'spots',coalesce((select jsonb_agg(j.o order by j.pos,j.label) from (
    select s.position pos,s.label,jsonb_build_object('id',s.id,'label',s.label,'area',s.area,'position',s.position,
     'x',coalesce(pl.x,0),'y',coalesce(pl.y,0),'w',coalesce(pl.w,90),'h',coalesce(pl.h,90),'shape',coalesce(pl.shape,'square'),'seats',coalesce(pl.seats,4),
     'placed',coalesce(pl.placed,false),'serverId',pl.server_id,
     'serverName',case when pl.server_id is null then null else coalesce((select coalesce(nullif(p.full_name,''),p.username) from public.profiles p where p.user_id=pl.server_id),'Sin nombre') end,
     'minSpendMinor',coalesce(pl.min_spend_minor,0),
     'occupied',oc.id is not null,
     'check',case when oc.id is null then null else jsonb_build_object('id',oc.id,'number',oc.number,'guests',oc.guests,'totalMinor',oc.total_minor,'subtotalMinor',oc.subtotal_minor,
        'openedAt',oc.opened_at,'minutesOpen',floor(extract(epoch from now()-oc.opened_at)/60)::int,
        'shortfallMinor',greatest(coalesce(pl.min_spend_minor,0)-oc.subtotal_minor,0)) end) o
    from public.delivery_spots s left join private.pos_spot_plan pl on pl.spot_id=s.id
    left join lateral (select c.* from public.pos_checks c where c.spot_id=s.id and c.status='open' order by c.opened_at limit 1) oc on true
    where s.venue_id=v and s.enabled) j),'[]'::jsonb));
end $$;

-- Guarda la disposición (gerencia). Un solo comando para todas las mesas editadas: o se guarda todo o nada.
create function public.pos_floor_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); it jsonb; sid uuid; srv uuid; n integer:=0;
begin
 perform private.pos_require(v,4);
 if jsonb_typeof(input->'spots')<>'array' or jsonb_array_length(input->'spots') not between 1 and 300 then raise exception 'INVALID_INPUT'; end if;
 for it in select * from jsonb_array_elements(input->'spots') loop
  sid:=private.in_uuid(it,'spotId');
  if not exists(select 1 from public.delivery_spots s where s.id=sid and s.venue_id=v) then raise exception 'NOT_FOUND'; end if;
  srv:=private.in_uuid(it,'serverId',false);
  if srv is not null and private.pos_user_level(v,srv)<2 then raise exception 'INVALID_SERVER'; end if;
  begin
   insert into private.pos_spot_plan(spot_id,venue_id,x,y,w,h,shape,seats,server_id,min_spend_minor,placed)
   values(sid,v,private.in_int(it,'x',0,1000,0),private.in_int(it,'y',0,1000,0),private.in_int(it,'w',30,400,90),private.in_int(it,'h',30,400,90),
     coalesce(nullif(it->>'shape',''),'square'),private.in_int(it,'seats',1,50,4),srv,coalesce(private.in_minor(it,'minSpendMinor',0,false),0),true)
   on conflict(spot_id) do update set x=excluded.x,y=excluded.y,w=excluded.w,h=excluded.h,shape=excluded.shape,seats=excluded.seats,server_id=excluded.server_id,
    min_spend_minor=excluded.min_spend_minor,placed=true,updated_at=now();
  exception when check_violation then raise exception 'INVALID_INPUT';
  end;
  n:=n+1;
 end loop;
 perform private.pos_audit('pos.floor_save','venue',v,v,jsonb_build_object('spots',n),input->'meta');
 return jsonb_build_object('saved',n);
end $$;

-- Asignar mesero a una mesa (caja o gerencia). null = sin asignar.
create function public.pos_spot_assign(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s public.delivery_spots; srv uuid:=private.in_uuid(input,'serverId',false);
begin
 select * into s from public.delivery_spots where id=private.in_uuid(input,'spotId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(s.venue_id,3);
 if srv is not null and private.pos_user_level(s.venue_id,srv)<2 then raise exception 'INVALID_SERVER'; end if;
 insert into private.pos_spot_plan(spot_id,venue_id,server_id) values(s.id,s.venue_id,srv)
  on conflict(spot_id) do update set server_id=excluded.server_id,updated_at=now();
 perform private.pos_audit('pos.spot_assign','delivery_spot',s.id,s.venue_id,jsonb_build_object('label',s.label,'server_id',srv),input->'meta');
 return jsonb_build_object('spotId',s.id,'serverId',srv);
end $$;

do $$ declare f text; begin
 foreach f in array array['public.pos_floor_get(jsonb)','public.pos_floor_save(jsonb)','public.pos_spot_assign(jsonb)'] loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
