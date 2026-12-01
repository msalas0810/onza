-- 054 · Mega Admin: duplicar un establecimiento. ADITIVA (R4): una función nueva, ninguna tabla cambia.
--
-- Copia la configuración del local (horarios, modalidades de servicio, marca, ubicación, capacidad), sus categorías y sus
-- productos activos. NO copia pedidos, pagos, puntos, personal ni planos/lugares de entrega: el duplicado es un borrador limpio
-- que nace cerrado, fuera del directorio y sin personal. Exige segundo factor reciente y deja auditoría. Los inserts los registra
-- el historial de versiones (053), así que la copia también aparece en la línea de tiempo.

create function public.platform_venue_duplicate(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); v_id uuid:=private.in_uuid(input,'id'); meta jsonb:=coalesce(input->'meta','{}');
 src public.venues; c public.categories; p public.products; new_id uuid:=gen_random_uuid(); new_name text; new_slug text; base text; n integer:=1;
 cat_map jsonb:='{}'; ncat integer:=0; nprod integer:=0;
begin
 perform private.require_platform(true);
 select * into src from public.venues where venues.id=v_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if src.organization_id is not null and not exists(select 1 from public.organizations o where o.id=src.organization_id and o.status<>'closed') then
  raise exception 'ORGANIZATION_NOT_ACTIVE';
 end if;
 new_name:=left(coalesce(private.in_text(input,'name',100),'Copia de '||src.name),100);
 base:=left(coalesce(private.in_text(input,'slug',100),regexp_replace(src.slug,'-copia(-[0-9]+)?$','')||'-copia'),90);
 if base !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'INVALID_INPUT'; end if;
 new_slug:=base;
 while exists(select 1 from public.venues where slug=new_slug) loop
  n:=n+1;
  new_slug:=base||'-'||n;
  if n>200 then raise exception 'SLUG_TAKEN'; end if;
 end loop;

 -- El duplicado nace como borrador cerrado, sin suspensión y fuera del directorio público.
 insert into public.venues
  select (jsonb_populate_record(null::public.venues, to_jsonb(src) || jsonb_build_object(
    'id',new_id,'slug',new_slug,'name',new_name,'publication_status','draft','open_state','closed','paused',false,
    'suspended_at',null,'suspended_reason',null,'suspended_by',null,'demo_listed',false))).*;

 for c in select * from public.categories where venue_id=v_id order by position loop
  cat_map:=cat_map||jsonb_build_object(c.id::text,gen_random_uuid());
  insert into public.categories
   select (jsonb_populate_record(null::public.categories, to_jsonb(c) || jsonb_build_object('id',cat_map->>c.id::text,'venue_id',new_id))).*;
  ncat:=ncat+1;
 end loop;
 for p in select * from public.products where venue_id=v_id and not archived order by name loop
  insert into public.products
   select (jsonb_populate_record(null::public.products, to_jsonb(p) || jsonb_build_object(
     'id',gen_random_uuid(),'venue_id',new_id,'category_id',cat_map->>p.category_id::text,'version',1))).*;
  nprod:=nprod+1;
 end loop;

 perform private.audit('venue.duplicate','venue',new_id::text,src.organization_id,new_id,
  jsonb_build_object('from',v_id,'slug',new_slug,'categories',ncat,'products',nprod),meta);
 return jsonb_build_object('venue_id',new_id,'slug',new_slug,'name',new_name,'categories',ncat,'products',nprod);
exception when unique_violation then raise exception 'SLUG_TAKEN';
end $$;

revoke execute on function public.platform_venue_duplicate(jsonb) from public,anon;
grant execute on function public.platform_venue_duplicate(jsonb) to authenticated;
