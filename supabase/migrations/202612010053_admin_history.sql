-- 045 · Mega Admin 2.0: historial de versiones, papelera, restauración por campo, borradores, búsqueda global y vistas globales
-- de pedidos y clientes. Todo es ADITIVO (R4): no cambia tablas existentes salvo agregar triggers de registro, y la única función
-- reemplazada (platform_transactions_list) conserva su firma y solo agrega campos a la respuesta.
--
-- Reglas:
--  * Solo se versionan tablas de CONFIGURACIÓN (empresas, locales, catálogo, reglas de puntos y juego, planes y facturación por
--    empresa). Nunca transacciones consolidadas (pedidos, pagos, libros de puntos o monedas): esas ya son de solo inserción y se
--    corrigen con ajustes, no restaurando.
--  * Nunca se versionan perfiles de clientes: una solicitud de borrado de datos debe borrar de verdad.
--  * La restauración es del operador, con segundo factor reciente, motivo obligatorio, detección de conflictos y auditoría. Una
--    restauración es a su vez una versión nueva: se puede deshacer.

-- ---------------------------------------------------------------------------
-- Tablas versionadas (lista cerrada; la usan los triggers y la restauración)
-- ---------------------------------------------------------------------------
create table private.admin_tracked(
 entity text primary key check(entity ~ '^(public|private)\.[a-z_]+$'),
 pk_column text not null check(pk_column ~ '^[a-z_]+$'),
 label text not null check(length(label) between 2 and 60),
 -- false: el historial se ve y se compara, pero se corrige desde su módulo (sus RPC tienen reglas que una restauración genérica
 -- se saltaría: presupuestos ya emitidos, comisiones, alcance de reglas).
 restorable boolean not null default true,
 -- Columnas que solo cambian por su acción dedicada (estado, publicación, empresa dueña): nunca se restauran por aquí.
 frozen text[] not null default '{}'
);
alter table private.admin_tracked enable row level security;
revoke all on private.admin_tracked from public,anon,authenticated;

insert into private.admin_tracked(entity,pk_column,label,restorable,frozen) values
 ('public.organizations','id','Empresa',true,'{status,status_reason,status_changed_at}'),
 ('public.venues','id','Establecimiento',true,'{organization_id,publication_status,suspended_at,suspended_reason}'),
 ('public.categories','id','Categoría',true,'{venue_id}'),
 ('public.products','id','Producto',true,'{venue_id}'),
 ('public.loyalty_programs','venue_id','Programa de puntos',false,'{}'),
 ('public.loyalty_rules','id','Regla de puntos',false,'{}'),
 ('public.loyalty_campaigns','id','Campaña de puntos',false,'{}'),
 ('public.economy_settings','id','Parámetros de la economía',false,'{}'),
 ('public.economy_event_rules','kind','Recompensa por evento',false,'{}'),
 ('public.economy_campaigns','id','Campaña de juego',false,'{}'),
 ('public.levels','level','Nivel',false,'{}'),
 ('public.achievements','id','Insignia',false,'{}'),
 ('private.plans','code','Plan',false,'{}'),
 ('private.org_billing','org_id','Facturación de empresa',false,'{}')
on conflict do nothing;
-- Solo se conservan las filas cuyas tablas existen en esta base.
delete from private.admin_tracked t where to_regclass(t.entity) is null;

-- ---------------------------------------------------------------------------
-- Versiones (solo inserción)
-- ---------------------------------------------------------------------------
create table private.admin_versions(
 id bigint generated always as identity primary key,
 at timestamptz not null default now(),
 entity text not null,
 entity_id text not null,
 op text not null check(op in ('insert','update','delete')),
 old_row jsonb,
 new_row jsonb,
 changed text[] not null default '{}',
 actor_id uuid,
 actor_email text,
 reason text check(reason is null or length(reason)<=300),
 restored_from bigint,
 organization_id uuid,
 venue_id uuid
);
create index admin_versions_entity on private.admin_versions(entity,entity_id,id desc);
create index admin_versions_recent on private.admin_versions(at desc);
create index admin_versions_org on private.admin_versions(organization_id,id desc) where organization_id is not null;
create index admin_versions_deleted on private.admin_versions(entity,id desc) where op='delete';
alter table private.admin_versions enable row level security;
revoke all on private.admin_versions from public,anon,authenticated;
create trigger admin_versions_append_only before update or delete on private.admin_versions for each row execute function private.audit_append_only();

-- Columnas que nunca se restauran (identidad, sellos de tiempo, autoría y control de concurrencia).
create function private.version_frozen(p_col text,p_pk text,p_extra text[] default '{}') returns boolean language sql immutable set search_path='' as $$
 select p_col=p_pk or p_col in ('id','created_at','created_by','updated_at','version') or p_col=any(p_extra) $$;

create function private.track_version() returns trigger language plpgsql security definer set search_path='' as $$
declare pk text:=tg_argv[0]; ent text:=tg_table_schema||'.'||tg_table_name; o jsonb; n jsonb; r jsonb; ch text[]:='{}'; org uuid; ven uuid;
begin
 if tg_op<>'INSERT' then o:=to_jsonb(old); end if;
 if tg_op<>'DELETE' then n:=to_jsonb(new); end if;
 if tg_op='UPDATE' then
  select coalesce(array_agg(k order by k),'{}') into ch from jsonb_object_keys(n) k
   where (o->k) is distinct from (n->k) and k not in ('updated_at','version');
  if cardinality(ch)=0 then return null; end if;
 end if;
 r:=coalesce(n,o);
 ven:=case when ent='public.venues' then (r->>'id')::uuid when r ? 'venue_id' then nullif(r->>'venue_id','')::uuid end;
 org:=case when ent='public.organizations' then (r->>'id')::uuid
  else coalesce(nullif(r->>'organization_id','')::uuid,nullif(r->>'org_id','')::uuid,(select v.organization_id from public.venues v where v.id=ven)) end;
 -- El historial nunca debe frenar una operación del negocio (pedidos, reembolsos, menú): si el registro falla, se avisa y se sigue.
 begin
  insert into private.admin_versions(entity,entity_id,op,old_row,new_row,changed,actor_id,actor_email,reason,restored_from,organization_id,venue_id)
  values(ent,coalesce(r->>pk,'?'),lower(tg_op),o,n,ch,auth.uid(),lower(auth.jwt()->>'email'),
   left(nullif(current_setting('onza.change_reason',true),''),300),nullif(current_setting('onza.restored_from',true),'')::bigint,org,ven);
 exception when others then
  raise warning 'admin_versions: no se registró % sobre % (%)',tg_op,ent,sqlerrm;
 end;
 return null;
end $$;

do $$ declare t record; begin
 for t in select entity,pk_column from private.admin_tracked loop
  execute format('create trigger zz_track_version after insert or update or delete on %s for each row execute function private.track_version(%L)',t.entity,t.pk_column);
 end loop;
end $$;

-- Título legible de una fila (para listas y búsqueda).
create function private.version_title(r jsonb,p_id text) returns text language sql immutable set search_path='' as $$
 select coalesce(r->>'name',r->>'label',r->>'title',r->>'slug',r->>'code',r->>'kind',p_id) $$;

-- ---------------------------------------------------------------------------
-- Lecturas del historial (operador, sin segundo factor)
-- ---------------------------------------------------------------------------
create function public.platform_versions_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); ent text:=nullif(input->>'entity',''); eid text:=private.in_text(input,'entityId',80);
 org uuid:=private.in_uuid(input,'organizationId',false); p_op text:=nullif(input->>'op',''); q text:=private.in_text(input,'q',100);
 before bigint:=nullif(input->>'before','')::bigint; after_id bigint:=nullif(input->>'after','')::bigint; mine boolean:=coalesce((input->>'mine')::boolean,false);
 lim integer:=least(greatest(coalesce(nullif(input->>'limit','')::integer,100),1),500);
begin
 perform private.require_platform(false);
 if p_op is not null and p_op not in ('insert','update','delete') then raise exception 'INVALID_INPUT'; end if;
 if ent is not null and not exists(select 1 from private.admin_tracked where entity=ent) then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object('items',coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
   select jsonb_build_object('id',v.id,'at',v.at,'entity',v.entity,'label',t.label,'entity_id',v.entity_id,'op',v.op,'changed',v.changed,
     'title',private.version_title(coalesce(v.new_row,v.old_row),v.entity_id),'actor_email',v.actor_email,'reason',v.reason,
     'restored_from',v.restored_from,'organization_id',v.organization_id,'venue_id',v.venue_id) x
   from private.admin_versions v join private.admin_tracked t on t.entity=v.entity
   where (ent is null or v.entity=ent) and (eid is null or v.entity_id=eid) and (org is null or v.organization_id=org)
    and (p_op is null or v.op=p_op) and (before is null or v.id<before)
    and (after_id is null or v.id>after_id) and (not mine or v.actor_id=auth.uid())
    and (q is null or private.version_title(coalesce(v.new_row,v.old_row),v.entity_id) ilike '%'||q||'%' or v.actor_email ilike '%'||q||'%' or v.reason ilike '%'||q||'%')
   order by v.id desc limit lim) s),'[]'::jsonb),
  'max_id',(select max(id) from private.admin_versions),
  'entities',(select jsonb_agg(jsonb_build_object('entity',entity,'label',label) order by label) from private.admin_tracked));
end $$;

-- Una versión con la fila actual (para el comparador) y sus vecinas de la misma entidad.
create function public.platform_version_get(p_id bigint) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); v private.admin_versions; t private.admin_tracked; cur jsonb;
begin
 perform private.require_platform(false);
 select * into v from private.admin_versions where id=p_id;
 if not found then raise exception 'NOT_FOUND'; end if;
 select * into t from private.admin_tracked where entity=v.entity;
 execute format('select to_jsonb(x) from %s x where x.%I::text=$1',v.entity,t.pk_column) into cur using v.entity_id;
 return jsonb_build_object('id',v.id,'at',v.at,'entity',v.entity,'label',t.label,'entity_id',v.entity_id,'op',v.op,
  'title',private.version_title(coalesce(v.new_row,v.old_row),v.entity_id),'old_row',v.old_row,'new_row',v.new_row,'current_row',cur,
  'changed',v.changed,'actor_email',v.actor_email,'reason',v.reason,'restored_from',v.restored_from,'organization_id',v.organization_id,
  'restorable',t.restorable,'frozen',(select coalesce(jsonb_agg(k),'[]') from jsonb_object_keys(coalesce(v.new_row,v.old_row)) k where private.version_frozen(k,t.pk_column,t.frozen)),
  'prev_id',(select max(id) from private.admin_versions where entity=v.entity and entity_id=v.entity_id and id<v.id),
  'next_id',(select min(id) from private.admin_versions where entity=v.entity and entity_id=v.entity_id and id>v.id));
end $$;

-- Papelera: entidades cuya última versión es un borrado (siguen borradas).
create function public.platform_trash_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); ent text:=nullif(input->>'entity',''); q text:=private.in_text(input,'q',100);
begin
 perform private.require_platform(false);
 return jsonb_build_object('items',coalesce((select jsonb_agg(x order by (x->>'id')::bigint desc) from (
   select jsonb_build_object('id',l.id,'at',l.at,'entity',l.entity,'label',t.label,'entity_id',l.entity_id,'title',private.version_title(l.old_row,l.entity_id),
     'actor_email',l.actor_email,'reason',l.reason,'organization_id',l.organization_id,'restorable',t.restorable) x
   from (select distinct on (entity,entity_id) * from private.admin_versions where (ent is null or entity=ent) order by entity,entity_id,id desc) l
   join private.admin_tracked t on t.entity=l.entity
   where l.op='delete' and (q is null or private.version_title(l.old_row,l.entity_id) ilike '%'||q||'%')
   order by l.id desc limit 300) s),'[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- Restauración (operador, segundo factor, motivo; detecta conflictos)
--  side='before': vuelve a los valores ANTERIORES a la versión (deshacer). Si la versión es un borrado, recrea la fila.
--  side='after' : vuelve a aplicar los valores POSTERIORES a la versión (rehacer).
--  fields       : restauración parcial (subconjunto de los campos cambiados). Vacío = todos los campos cambiados.
--  force        : aplica aunque un campo haya cambiado después; sin force, responde los conflictos y no cambia nada.
-- ---------------------------------------------------------------------------
create function public.platform_version_restore(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); vid bigint; side text:=coalesce(nullif(input->>'side',''),'before');
 reason text:=private.in_text(input,'reason',300); p_force boolean:=coalesce((input->>'force')::boolean,false); meta jsonb:=coalesce(input->'meta','{}');
 v private.admin_versions; t private.admin_tracked; cur jsonb; src jsonb; expected jsonb; want text[]; cols text[]; conflicts jsonb:='[]'; f text;
 sets text; exists_now boolean; latest bigint;
begin
 perform private.require_platform(true);
 if side not in ('before','after') then raise exception 'INVALID_INPUT'; end if;
 if reason is null or length(reason)<5 then raise exception 'REASON_REQUIRED'; end if;
 begin vid:=(input->>'versionId')::bigint; exception when others then raise exception 'INVALID_INPUT'; end;
 select * into v from private.admin_versions where id=vid;
 if not found then raise exception 'NOT_FOUND'; end if;
 select * into t from private.admin_tracked where entity=v.entity;
 if not t.restorable then raise exception 'NOT_RESTORABLE'; end if;
 perform set_config('onza.change_reason',reason,true);
 perform set_config('onza.restored_from',v.id::text,true);
 execute format('select to_jsonb(x) from %s x where x.%I::text=$1 for update',v.entity,t.pk_column) into cur using v.entity_id;
 exists_now:=cur is not null;

 -- Recrear una fila borrada (papelera).
 if v.op='delete' then
  if side<>'before' then raise exception 'NOT_RESTORABLE'; end if;
  if exists_now then raise exception 'ALREADY_EXISTS'; end if;
  begin
   execute format('insert into %s select * from jsonb_populate_record(null::%s,$1)',v.entity,v.entity) using v.old_row;
  exception when unique_violation then raise exception 'SLUG_TAKEN';
   when foreign_key_violation then raise exception 'PARENT_MISSING';
  end;
  perform private.audit('history.restore_deleted','history',v.id::text,v.organization_id,v.venue_id,
   jsonb_build_object('entity',v.entity,'entity_id',v.entity_id,'reason',reason),meta);
  select max(id) into latest from private.admin_versions where entity=v.entity and entity_id=v.entity_id;
  return jsonb_build_object('ok',true,'versionId',latest,'entity',v.entity,'entityId',v.entity_id);
 end if;

 -- Deshacer una alta no se hace por aquí (pasaría por encima de las reglas de cada módulo: archivar o eliminar desde su pantalla).
 if v.op='insert' then raise exception 'NOT_RESTORABLE'; end if;
 if not exists_now then raise exception 'NOT_FOUND'; end if;

 src:=case side when 'before' then v.old_row else v.new_row end;
 expected:=case side when 'before' then v.new_row else v.old_row end;
 if jsonb_typeof(input->'fields')='array' and jsonb_array_length(input->'fields')>0 then
  select array_agg(x) into want from jsonb_array_elements_text(input->'fields') x;
 else want:=v.changed; end if;
 select coalesce(array_agg(c order by c),'{}') into cols from unnest(want) c
  where c=any(v.changed) and not private.version_frozen(c,t.pk_column,t.frozen) and cur ? c;
 if cardinality(cols)=0 then raise exception 'INVALID_INPUT'; end if;

 foreach f in array cols loop
  if (cur->f) is distinct from (expected->f) and (cur->f) is distinct from (src->f) then
   conflicts:=conflicts||jsonb_build_object('field',f,'current',cur->f,'expected',expected->f,'target',src->f);
  end if;
 end loop;
 if jsonb_array_length(conflicts)>0 and not p_force then
  return jsonb_build_object('ok',false,'error','VERSION_CONFLICT','conflicts',conflicts);
 end if;

 select string_agg(format('%I=r.%I',c,c),',') into sets from unnest(cols) c;
 if cur ? 'version' then sets:=sets||',version=t.version+1'; end if;
 if cur ? 'updated_at' then sets:=sets||',updated_at=now()'; end if;
 begin
  execute format('update %s t set %s from jsonb_populate_record(null::%s,$1) r where t.%I::text=$2',v.entity,sets,v.entity,t.pk_column)
   using src,v.entity_id;
 exception when unique_violation then raise exception 'SLUG_TAKEN';
  when check_violation or not_null_violation or foreign_key_violation then raise exception 'RESTORE_INVALID';
 end;
 perform private.audit('history.restore','history',v.id::text,v.organization_id,v.venue_id,
  jsonb_build_object('entity',v.entity,'entity_id',v.entity_id,'side',side,'fields',to_jsonb(cols),'forced',jsonb_array_length(conflicts)>0,'reason',reason),meta);
 select max(id) into latest from private.admin_versions where entity=v.entity and entity_id=v.entity_id;
 return jsonb_build_object('ok',true,'versionId',latest,'entity',v.entity,'entityId',v.entity_id,'fields',to_jsonb(cols));
end $$;

-- ---------------------------------------------------------------------------
-- Borradores con autoguardado (por cuenta del operador; no cambian la plataforma, así que no exigen segundo factor)
-- ---------------------------------------------------------------------------
create table private.admin_drafts(
 user_id uuid not null,
 key text not null check(key ~ '^[a-z0-9:_-]{2,80}$'),
 title text check(title is null or length(title)<=120),
 payload jsonb not null check(jsonb_typeof(payload)='object' and pg_column_size(payload)<=65536),
 updated_at timestamptz not null default now(),
 primary key(user_id,key)
);
alter table private.admin_drafts enable row level security;
revoke all on private.admin_drafts from public,anon,authenticated;

create function public.platform_draft_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); k text:=private.in_text(input,'key',80,true); ttl text:=private.in_text(input,'title',120);
begin
 perform private.require_platform(false);
 if k !~ '^[a-z0-9:_-]{2,80}$' or jsonb_typeof(input->'payload')<>'object' then raise exception 'INVALID_INPUT'; end if;
 if pg_column_size(input->'payload')>65536 then raise exception 'INVALID_INPUT'; end if;
 insert into private.admin_drafts(user_id,key,title,payload) values(auth.uid(),k,ttl,input->'payload')
 on conflict(user_id,key) do update set title=excluded.title,payload=excluded.payload,updated_at=now();
 return jsonb_build_object('key',k,'updated_at',now());
end $$;

create function public.platform_draft_get(p_key text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false);
begin
 perform private.require_platform(false);
 return (select jsonb_build_object('key',key,'title',title,'payload',payload,'updated_at',updated_at) from private.admin_drafts where user_id=auth.uid() and key=p_key);
end $$;

create function public.platform_draft_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false);
begin
 perform private.require_platform(false);
 return coalesce((select jsonb_agg(jsonb_build_object('key',key,'title',title,'updated_at',updated_at) order by updated_at desc) from private.admin_drafts where user_id=auth.uid()),'[]');
end $$;

create function public.platform_draft_delete(p_key text) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(false);
begin
 perform private.require_platform(false);
 delete from private.admin_drafts where user_id=auth.uid() and key=p_key;
 return jsonb_build_object('deleted',found);
end $$;

-- ---------------------------------------------------------------------------
-- Búsqueda global (empresas, locales, productos, pedidos y cuentas)
-- ---------------------------------------------------------------------------
create function public.platform_search(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); q text:=private.in_text(input,'q',100); pat text;
begin
 perform private.require_platform(false);
 if q is null or length(q)<2 then return jsonb_build_object('q',q,'items','[]'::jsonb); end if;
 pat:='%'||replace(replace(replace(q,'\','\\'),'%','\%'),'_','\_')||'%';
 return jsonb_build_object('q',q,'items',
  coalesce((select jsonb_agg(x) from (select jsonb_build_object('kind','organization','id',o.id,'title',o.name,'subtitle','/'||o.slug||' · '||o.status) x
    from public.organizations o where o.name ilike pat or o.slug ilike pat or o.tax_id ilike pat or o.legal_name ilike pat order by o.name limit 6) s),'[]'::jsonb)
  ||coalesce((select jsonb_agg(x) from (select jsonb_build_object('kind','venue','id',v.id,'title',v.name,'subtitle',coalesce(og.name,'Sin empresa')||' · /'||v.slug) x
    from public.venues v left join public.organizations og on og.id=v.organization_id where v.name ilike pat or v.slug ilike pat order by v.name limit 6) s),'[]'::jsonb)
  ||coalesce((select jsonb_agg(x) from (select jsonb_build_object('kind','order','id',o.id,'title','#'||o.public_code,'subtitle',v.name||' · '||o.status) x
    from public.orders o join public.venues v on v.id=o.venue_id where o.public_code ilike pat order by o.created_at desc limit 6) s),'[]'::jsonb)
  ||coalesce((select jsonb_agg(x) from (select jsonb_build_object('kind','product','id',p.id,'title',p.name,'subtitle',v.name,'venue_id',p.venue_id) x
    from public.products p join public.venues v on v.id=p.venue_id where p.name ilike pat order by p.name limit 6) s),'[]'::jsonb)
  ||coalesce((select jsonb_agg(x) from (select jsonb_build_object('kind','account','id',u.id,'title',u.email,'subtitle',coalesce(p.full_name,'Cuenta')) x
    from auth.users u left join public.profiles p on p.user_id=u.id where u.email ilike pat or p.username ilike pat or p.full_name ilike pat order by u.email limit 6) s),'[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- Pedidos: vista global e individual
-- Canal: «mesa» (entrega en el lugar), «retiro» (en barra) y «anticipado» (con hora programada).
-- ---------------------------------------------------------------------------
create function public.platform_orders_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); d_to date; d_from date; org uuid:=private.in_uuid(input,'organizationId',false); ven uuid:=private.in_uuid(input,'venueId',false);
 cust uuid:=private.in_uuid(input,'customerId',false); st text:=nullif(input->>'status',''); ch text:=nullif(input->>'channel',''); q text:=private.in_text(input,'q',40);
 lim integer:=least(greatest(coalesce(nullif(input->>'limit','')::integer,100),1),500); off integer:=greatest(coalesce(nullif(input->>'offset','')::integer,0),0);
begin
 perform private.require_platform(false);
 d_to:=coalesce(nullif(input->>'to','')::date,(now() at time zone 'America/Costa_Rica')::date);
 d_from:=coalesce(nullif(input->>'from','')::date,d_to-29);
 if d_from>d_to or d_to-d_from>366 then raise exception 'INVALID_INPUT'; end if;
 if ch is not null and ch not in ('mesa','retiro','anticipado') then raise exception 'INVALID_INPUT'; end if;
 return (with base as (
   select o.id,o.public_code,o.status,o.created_at,o.total_minor,o.redeemed_minor,o.fulfillment,o.spot_label,o.scheduled_for,o.customer_id,
    v.id venue_id,v.name venue,og.id organization_id,og.name organization,p.status payment_status,p.provider,coalesce(p.captured_minor,0) captured_minor,coalesce(p.refunded_minor,0) refunded_minor
   from public.orders o join public.venues v on v.id=o.venue_id left join public.organizations og on og.id=v.organization_id left join private.payments p on p.order_id=o.id
   where (o.created_at at time zone 'America/Costa_Rica')::date between d_from and d_to and (org is null or v.organization_id=org) and (ven is null or o.venue_id=ven)
    and (cust is null or o.customer_id=cust) and (st is null or o.status=st) and (q is null or o.public_code ilike '%'||q||'%')
    and (ch is null or (ch='anticipado' and o.scheduled_for is not null) or (ch='mesa' and o.fulfillment='location' and o.scheduled_for is null) or (ch='retiro' and o.fulfillment='bar' and o.scheduled_for is null)))
  select jsonb_build_object('from',d_from,'to',d_to,'total',(select count(*) from base),
   'sum_total_minor',(select coalesce(sum(total_minor),0) from base),
   'items',coalesce((select jsonb_agg(jsonb_build_object('id',b.id,'code',b.public_code,'status',b.status,'created_at',b.created_at,'total_minor',b.total_minor,'redeemed_minor',b.redeemed_minor,
     'channel',case when b.scheduled_for is not null then 'anticipado' when b.fulfillment='location' then 'mesa' else 'retiro' end,'spot',b.spot_label,'scheduled_for',b.scheduled_for,
     'venue_id',b.venue_id,'venue',b.venue,'organization_id',b.organization_id,'organization',b.organization,'customer_id',b.customer_id,
     'payment_status',b.payment_status,'origin',case when b.provider is null then 'sin_pago' when b.provider='mock' then 'simulado' else 'real' end,
     'captured_minor',b.captured_minor,'refunded_minor',b.refunded_minor) order by b.created_at desc)
    from (select * from base order by created_at desc limit lim offset off) b),'[]'::jsonb)));
end $$;

create function public.platform_order_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); o public.orders; out jsonb;
begin
 perform private.require_platform(false);
 select * into o from public.orders where id=p_id;
 if not found then raise exception 'NOT_FOUND'; end if;
 select jsonb_build_object(
  'order',to_jsonb(o)-'customer_id'||jsonb_build_object('customer_id',o.customer_id,
    'channel',case when o.scheduled_for is not null then 'anticipado' when o.fulfillment='location' then 'mesa' else 'retiro' end),
  'venue',(select jsonb_build_object('id',v.id,'name',v.name,'slug',v.slug,'organization_id',v.organization_id,'organization',og.name)
    from public.venues v left join public.organizations og on og.id=v.organization_id where v.id=o.venue_id),
  'customer',(select jsonb_build_object('id',u.id,'email',u.email,'name',p.full_name,'username',p.username) from auth.users u left join public.profiles p on p.user_id=u.id where u.id=o.customer_id),
  'items',coalesce((select jsonb_agg(jsonb_build_object('name',i.name_snapshot,'unit_minor',i.unit_price_minor_snapshot,'quantity',i.quantity,'line_minor',i.line_total_minor,'product_id',i.product_id) order by i.name_snapshot)
    from public.order_items i where i.order_id=o.id),'[]'),
  'events',coalesce((select jsonb_agg(jsonb_build_object('at',e.created_at,'type',e.type,'from',e.from_status,'to',e.to_status,'actor_id',e.actor_id) order by e.created_at)
    from public.order_events e where e.order_id=o.id),'[]'),
  'payment',(select jsonb_build_object('id',p.id,'provider',p.provider,'origin',case when p.provider='mock' then 'simulado' else 'real' end,'status',p.status,
     'authorized_minor',p.authorized_minor,'captured_minor',p.captured_minor,'refunded_minor',p.refunded_minor,
     'operations',coalesce((select jsonb_agg(jsonb_build_object('type',op.type,'status',op.status,'amount_minor',op.amount_minor,'at',op.created_at) order by op.created_at)
       from private.payment_operations op where op.payment_id=p.id),'[]'),
     'commission',(select jsonb_build_object('bps',c.commission_bps,'minor',c.commission_minor,'refunded_minor',c.refunded_commission_minor) from private.payment_commissions c where c.payment_id=p.id))
    from private.payments p where p.order_id=o.id)) into out;
 return out;
end $$;

-- ---------------------------------------------------------------------------
-- Clientes: ficha individual (perfil, compras, puntos y XP). Solo lectura; la suspensión y el borrado siguen por la acción «user».
-- ---------------------------------------------------------------------------
create function public.platform_customer_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); out jsonb;
begin
 perform private.require_platform(false);
 if not exists(select 1 from auth.users where id=p_id) then raise exception 'NOT_FOUND'; end if;
 select jsonb_build_object(
  'account',(select jsonb_build_object('id',u.id,'email',u.email,'verified',u.email_confirmed_at is not null) from auth.users u where u.id=p_id),
  'profile',(select to_jsonb(p)-'phone_e164'||jsonb_build_object('phone_masked',case when p.phone_e164 is null then null else left(p.phone_e164,4)||'••••'||right(p.phone_e164,2) end)
    from public.profiles p where p.user_id=p_id),
  'orders',(select jsonb_build_object('count',count(*),'delivered',count(*) filter(where status='delivered'),'total_minor',coalesce(sum(total_minor) filter(where status='delivered'),0),
     'first_at',min(created_at),'last_at',max(created_at)) from public.orders where customer_id=p_id),
  'venues',coalesce((select jsonb_agg(jsonb_build_object('venue',v.name,'orders',x.n) order by x.n desc) from (select venue_id,count(*) n from public.orders where customer_id=p_id group by venue_id order by n desc limit 10) x join public.venues v on v.id=x.venue_id),'[]'),
  'xp',(select xp from private.xp_totals where user_id=p_id),
  'coins',(select balance from private.coin_balances where user_id=p_id),
  'memberships',coalesce((select jsonb_agg(jsonb_build_object('organization',o.name,'role',m.role,'status',m.status)) from public.org_memberships m join public.organizations o on o.id=m.organization_id where m.user_id=p_id),'[]')
 ) into out;
 return out;
end $$;

-- ---------------------------------------------------------------------------
-- Finanzas: transacciones con enlace al pedido de origen y su origen (simulado / real). Misma firma; solo agrega campos.
-- ---------------------------------------------------------------------------
create or replace function public.platform_transactions_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); d_to date; d_from date; org uuid:=private.in_uuid(input,'organizationId',false); ven uuid:=private.in_uuid(input,'venueId',false); st text:=nullif(input->>'status','');
 lim integer:=least(greatest(coalesce(nullif(input->>'limit','')::integer,50),1),200); off integer:=greatest(coalesce(nullif(input->>'offset','')::integer,0),0);
begin
 perform private.require_platform(false);
 d_to:=coalesce(nullif(input->>'to','')::date,(now() at time zone 'America/Costa_Rica')::date);
 d_from:=coalesce(nullif(input->>'from','')::date,d_to-29);
 if d_from>d_to or d_to-d_from>366 then raise exception 'INVALID_INPUT'; end if;
 if st is not null and st not in ('authorized','captured','refunded','voided','unknown','pending') then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object(
  'total',(select count(*) from private.payments p join public.orders o on o.id=p.order_id join public.venues v on v.id=o.venue_id
     where (o.created_at at time zone 'America/Costa_Rica')::date between d_from and d_to and (org is null or v.organization_id=org) and (ven is null or o.venue_id=ven) and (st is null or p.status=st)),
  'items',coalesce((select jsonb_agg(r order by r->>'created_at' desc) from (
   select jsonb_build_object('payment_id',p.id,'order_id',o.id,'order_code',o.public_code,'created_at',o.created_at,'venue_id',v.id,'venue',v.name,'organization_id',og.id,'organization',og.name,
     'order_status',o.status,'payment_status',p.status,'provider',p.provider,'origin',case when p.provider='mock' then 'simulado' else 'real' end,
     'authorized_minor',p.authorized_minor,'captured_minor',p.captured_minor,'refunded_minor',p.refunded_minor,'commission_bps',c.commission_bps,
     'commission_minor',c.commission_minor-coalesce(c.refunded_commission_minor,0)) r
   from private.payments p join public.orders o on o.id=p.order_id join public.venues v on v.id=o.venue_id left join public.organizations og on og.id=v.organization_id
   left join private.payment_commissions c on c.payment_id=p.id
   where (o.created_at at time zone 'America/Costa_Rica')::date between d_from and d_to and (org is null or v.organization_id=org) and (ven is null or o.venue_id=ven) and (st is null or p.status=st)
   order by o.created_at desc limit lim offset off) x),'[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- Permisos: nada para el rol público; las funciones públicas nuevas solo para authenticated (y se cierran con NOT_FOUND
-- para todo el que no sea el operador). Las privadas no se ejecutan desde la aplicación.
-- ---------------------------------------------------------------------------
do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('platform_versions_list','platform_version_get','platform_trash_list','platform_version_restore',
   'platform_draft_save','platform_draft_get','platform_draft_list','platform_draft_delete','platform_search','platform_orders_list','platform_order_get',
   'platform_customer_get','platform_transactions_list') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('track_version','version_frozen','version_title') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;
