-- 071 · Personal y prevención de pérdidas (fase 8): marcas de entrada y salida con jornada nocturna, correcciones auditadas
-- de gerencia y señales por persona para revisar (anulaciones, cortesías, descuentos, devoluciones, retiros).
-- ADITIVA (R4).
--
-- Decisiones:
-- * La jornada de una marca es la de su entrada (corte 06:00 de Costa Rica): 20:00 a 04:00 cuenta en una sola jornada.
-- * La persona marca solo por sí misma; gerencia corrige con motivo y queda auditado (antes y después).
-- * Las señales no acusan: muestran cantidades y montos junto al volumen de ventas de la persona, para conversar y revisar.

create table private.time_entries(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 user_id uuid not null references auth.users(id),
 clock_in timestamptz not null default now(),
 clock_out timestamptz,
 business_date date not null,
 adjusted boolean not null default false,
 check(clock_out is null or clock_out>clock_in),
 check(clock_out is null or clock_out-clock_in<=interval '24 hours')
);
create unique index time_entries_open on private.time_entries(venue_id,user_id) where clock_out is null;
create index time_entries_day on private.time_entries(venue_id,business_date);
alter table private.time_entries enable row level security;
revoke all on private.time_entries from public,anon,authenticated;

create function private.time_entry_json(t private.time_entries) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',t.id,'userId',t.user_id,'name',coalesce((select p.full_name from public.profiles p where p.user_id=t.user_id),(select u.email from auth.users u where u.id=t.user_id)),
  'clockIn',t.clock_in,'clockOut',t.clock_out,'businessDate',t.business_date,'adjusted',t.adjusted,
  'minutes',case when t.clock_out is null then null else floor(extract(epoch from t.clock_out-t.clock_in)/60)::int end) $$;

-- Marcar entrada o salida (cualquier nivel del local, para sí mismo).
create function public.pos_clock(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); a text:=private.in_text(input,'action',10,true); t private.time_entries;
begin
 perform private.pos_require(v,1);
 if a='in' then
  begin
   insert into private.time_entries(venue_id,user_id,business_date) values(v,auth.uid(),private.pos_business_date()) returning * into t;
  exception when unique_violation then raise exception 'ALREADY_CLOCKED_IN';
  end;
 elsif a='out' then
  update private.time_entries set clock_out=greatest(now(),clock_in+interval '1 second') where venue_id=v and user_id=auth.uid() and clock_out is null returning * into t;
  if not found then raise exception 'NOT_CLOCKED_IN'; end if;
  if t.clock_out-t.clock_in>interval '24 hours' then raise exception 'SHIFT_TOO_LONG'; end if;
 else raise exception 'INVALID_INPUT';
 end if;
 perform private.pos_audit('staff.clock_'||a,'time_entry',t.id,v,jsonb_build_object('at',coalesce(t.clock_out,t.clock_in)),input->'meta');
 return private.time_entry_json(t);
end $$;

create function public.pos_clock_status(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); t private.time_entries;
begin
 perform private.pos_require(v,1,false);
 select * into t from private.time_entries where venue_id=v and user_id=auth.uid() and clock_out is null;
 return jsonb_build_object('open',case when found then private.time_entry_json(t) end);
end $$;

-- Corrección de gerencia (olvido de marca, hora equivocada). Siempre con motivo.
create function public.pos_time_adjust(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare t private.time_entries; before jsonb; ci timestamptz; co timestamptz; reason text:=private.in_text(input,'reason',200,true);
begin
 select * into t from private.time_entries where id=private.in_uuid(input,'entryId') for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(t.venue_id,4);
 before:=private.time_entry_json(t);
 begin
  ci:=coalesce(nullif(input->>'clockIn','')::timestamptz,t.clock_in);
  co:=case when input ? 'clockOut' then nullif(input->>'clockOut','')::timestamptz else t.clock_out end;
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if co is not null and (co<=ci or co-ci>interval '24 hours') then raise exception 'INVALID_INPUT'; end if;
 if ci>now()+interval '5 minutes' then raise exception 'INVALID_INPUT'; end if;
 update private.time_entries set clock_in=ci,clock_out=co,business_date=private.pos_business_date(ci),adjusted=true where id=t.id returning * into t;
 perform private.pos_audit('staff.time_adjust','time_entry',t.id,t.venue_id,jsonb_build_object('before',before,'after',private.time_entry_json(t),'reason',reason),input->'meta');
 return private.time_entry_json(t);
end $$;

-- Horas por persona y marcas del período (gerencia o analista).
create function public.pos_timesheet(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); d_from date; d_to date;
begin
 if private.pos_require(v,1,false)<4 and not private.org_venue_access(v,array['analyst']) then raise exception 'NOT_AUTHORIZED'; end if;
 begin
  d_to:=coalesce(nullif(input->>'to','')::date,private.pos_business_date());
  d_from:=coalesce(nullif(input->>'from','')::date,d_to-6);
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if d_to<d_from or d_to-d_from>92 then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object('from',d_from,'to',d_to,
  'people',coalesce((select jsonb_agg(jsonb_build_object('userId',g.user_id,'name',n.name,'minutes',g.minutes,'shifts',g.shifts,'open',g.open,'adjusted',g.adjusted) order by n.name)
    from (select t.user_id,coalesce(sum(floor(extract(epoch from t.clock_out-t.clock_in)/60)) filter (where t.clock_out is not null),0)::int minutes,
           count(*) shifts,count(*) filter (where t.clock_out is null) open,count(*) filter (where t.adjusted) adjusted
          from private.time_entries t where t.venue_id=v and t.business_date between d_from and d_to group by t.user_id) g
    cross join lateral (select coalesce((select p.full_name from public.profiles p where p.user_id=g.user_id),(select u.email from auth.users u where u.id=g.user_id)) name) n),'[]'::jsonb),
  'entries',coalesce((select jsonb_agg(x.j order by x.ci desc) from (select private.time_entry_json(t) j,t.clock_in ci from private.time_entries t
    where t.venue_id=v and t.business_date between d_from and d_to order by t.clock_in desc limit 300) x),'[]'::jsonb));
end $$;

-- Señales por persona para revisar. Se cuentan las acciones de la persona que las hizo y, cuando hubo autorización, quién autorizó.
create function public.pos_loss_signals(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); d_from date; d_to date;
begin
 if private.pos_require(v,1,false)<4 and not private.org_venue_access(v,array['analyst']) then raise exception 'NOT_AUTHORIZED'; end if;
 begin
  d_to:=coalesce(nullif(input->>'to','')::date,private.pos_business_date());
  d_from:=coalesce(nullif(input->>'from','')::date,d_to-6);
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if d_to<d_from or d_to-d_from>92 then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object('from',d_from,'to',d_to,'people',coalesce((select jsonb_agg(jsonb_build_object('userId',u.uid,
   'name',coalesce((select p.full_name from public.profiles p where p.user_id=u.uid),(select au.email from auth.users au where au.id=u.uid)),
   'salesCount',u.sales,'salesMinor',u.sales_minor,'voids',u.voids,'voidsMinor',u.voids_minor,'comps',u.comps,'compsMinor',u.comps_minor,
   'discounts',u.discounts,'discountsMinor',u.discounts_minor,'refunds',u.refunds,'refundsMinor',u.refunds_minor,'tenderVoids',u.tender_voids,
   'cashOuts',u.cash_outs,'cashOutsMinor',u.cash_outs_minor,'approvedForOthers',u.approved) order by u.voids_minor+u.comps_minor+u.discounts_minor+u.refunds_minor desc)
  from (
   select a.uid,
    coalesce((select count(*) from private.pos_tenders t join private.cash_sessions s on s.id=t.session_id where t.venue_id=v and t.created_by=a.uid and t.status='captured' and s.business_date between d_from and d_to),0) sales,
    coalesce((select sum(t.amount_minor) from private.pos_tenders t join private.cash_sessions s on s.id=t.session_id where t.venue_id=v and t.created_by=a.uid and t.status='captured' and s.business_date between d_from and d_to),0) sales_minor,
    coalesce((select count(*) from public.pos_check_lines l join public.pos_checks c on c.id=l.check_id where l.venue_id=v and l.voided_by=a.uid and c.business_date between d_from and d_to),0) voids,
    coalesce((select sum(l.gross_minor) from public.pos_check_lines l join public.pos_checks c on c.id=l.check_id where l.venue_id=v and l.voided_by=a.uid and c.business_date between d_from and d_to),0) voids_minor,
    coalesce((select count(*) from public.pos_check_lines l join public.pos_checks c on c.id=l.check_id where l.venue_id=v and l.comp and l.status='active' and l.created_by=a.uid and c.business_date between d_from and d_to),0) comps,
    coalesce((select sum(l.gross_minor) from public.pos_check_lines l join public.pos_checks c on c.id=l.check_id where l.venue_id=v and l.comp and l.status='active' and l.created_by=a.uid and c.business_date between d_from and d_to),0) comps_minor,
    coalesce((select count(*) from public.pos_checks c where c.venue_id=v and c.discount_minor>0 and c.status='paid' and c.opened_by=a.uid and c.business_date between d_from and d_to),0) discounts,
    coalesce((select sum(c.discount_minor) from public.pos_checks c where c.venue_id=v and c.discount_minor>0 and c.status='paid' and c.opened_by=a.uid and c.business_date between d_from and d_to),0) discounts_minor,
    coalesce((select count(*) from private.pos_refunds r where r.venue_id=v and r.created_by=a.uid and private.pos_business_date(r.created_at) between d_from and d_to),0) refunds,
    coalesce((select sum(r.amount_minor) from private.pos_refunds r where r.venue_id=v and r.created_by=a.uid and private.pos_business_date(r.created_at) between d_from and d_to),0) refunds_minor,
    coalesce((select count(*) from private.pos_tenders t where t.venue_id=v and t.voided_by=a.uid and private.pos_business_date(t.voided_at) between d_from and d_to),0) tender_voids,
    coalesce((select count(*) from private.cash_movements m join private.cash_sessions s on s.id=m.session_id where m.venue_id=v and m.kind='cash_out' and m.actor_id=a.uid and s.business_date between d_from and d_to),0) cash_outs,
    coalesce((select sum(abs(m.amount_minor)) from private.cash_movements m join private.cash_sessions s on s.id=m.session_id where m.venue_id=v and m.kind='cash_out' and m.actor_id=a.uid and s.business_date between d_from and d_to),0) cash_outs_minor,
    coalesce((select count(*) from public.platform_audit pa where pa.venue_id=v and pa.action like 'pos.%' and pa.details->>'approved_by'=a.uid::text and pa.actor_id<>a.uid and private.pos_business_date(pa.at) between d_from and d_to),0) approved
   from (select distinct x.uid from (
     select t.created_by uid from private.pos_tenders t where t.venue_id=v
     union select l.voided_by from public.pos_check_lines l where l.venue_id=v and l.voided_by is not null
     union select l.created_by from public.pos_check_lines l where l.venue_id=v and l.comp
     union select r.created_by from private.pos_refunds r where r.venue_id=v
     union select m.actor_id from private.cash_movements m where m.venue_id=v) x where x.uid is not null) a
  ) u where u.sales+u.voids+u.comps+u.discounts+u.refunds+u.tender_voids+u.cash_outs+u.approved>0),'[]'::jsonb));
end $$;

revoke execute on function private.time_entry_json(private.time_entries) from public,anon,authenticated;
do $$ declare f text; begin
 foreach f in array array['public.pos_clock(jsonb)','public.pos_clock_status(jsonb)','public.pos_time_adjust(jsonb)','public.pos_timesheet(jsonb)','public.pos_loss_signals(jsonb)'] loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
