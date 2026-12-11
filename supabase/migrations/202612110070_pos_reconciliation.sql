-- 070 · Conciliación de cobros de caja (fase 5). Compara lo registrado en Onza por jornada y método (datáfono externo, SINPE
-- Móvil, transferencia) con lo que declara el cierre del datáfono o el estado de cuenta. No habla con ningún banco: la cifra
-- declarada la anota gerencia. ADITIVA (R4).
--
-- Decisiones:
-- * Append-only: una corrección es una nueva declaración que reemplaza a la anterior para esa jornada y método; las previas se
--   conservan (quién, cuándo, cuánto) para auditoría. Nunca se edita un cobro confirmado: se corrige con anulación/devolución.
-- * Registrado = cobros capturados (monto + propina) de los turnos de esa jornada − devoluciones de esa jornada del mismo método.

create table private.pos_settlements(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 business_date date not null,
 method text not null check(method in ('card_external','sinpe','transfer')),
 declared_minor bigint not null check(declared_minor between 0 and 100000000000),
 reference text check(reference is null or char_length(reference)<=60),
 note text check(note is null or char_length(note)<=300),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp()
);
create index pos_settlements_day on private.pos_settlements(venue_id,business_date,method,created_at desc);
alter table private.pos_settlements enable row level security;
revoke all on private.pos_settlements from public,anon,authenticated;
create trigger pos_settlements_append_only before update or delete on private.pos_settlements for each row execute function private.audit_append_only();

create function private.pos_recorded(p_venue uuid,p_day date,p_method text) returns bigint language sql stable security definer set search_path='' as $$
 select coalesce((select sum(t.amount_minor+t.tip_minor) from private.pos_tenders t join private.cash_sessions s on s.id=t.session_id
   where t.venue_id=p_venue and t.method=p_method and t.status='captured' and s.business_date=p_day),0)
  - coalesce((select sum(r.amount_minor) from private.pos_refunds r join private.pos_tenders t on t.id=r.tender_id
   where r.venue_id=p_venue and t.method=p_method and private.pos_business_date(r.created_at)=p_day),0) $$;

create function public.pos_settlement_record(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); d date; m text:=private.in_text(input,'method',20,true); amt bigint; s private.pos_settlements; rec bigint;
begin
 perform private.pos_require(v,4);
 if m not in ('card_external','sinpe','transfer') then raise exception 'INVALID_INPUT'; end if;
 begin d:=(input->>'businessDate')::date; exception when others then raise exception 'INVALID_INPUT'; end;
 if d is null or d>private.pos_business_date() or d<private.pos_business_date()-400 then raise exception 'INVALID_INPUT'; end if;
 amt:=private.in_minor(input,'declaredMinor',0,true);
 insert into private.pos_settlements(venue_id,business_date,method,declared_minor,reference,note,created_by)
 values(v,d,m,amt,private.pos_safe_reference(private.in_text(input,'reference',60)),private.in_text(input,'note',300),auth.uid()) returning * into s;
 rec:=private.pos_recorded(v,d,m);
 perform private.pos_audit('pos.settlement','venue',v,v,jsonb_build_object('business_date',d,'method',m,'declared_minor',amt,'recorded_minor',rec,'difference_minor',amt-rec),input->'meta');
 return jsonb_build_object('id',s.id,'businessDate',d,'method',m,'declaredMinor',amt,'recordedMinor',rec,'differenceMinor',amt-rec);
end $$;

-- Conciliación por jornada y método: registrado, declarado (la última declaración), diferencia y estado.
create function public.pos_reconciliation(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); d_from date; d_to date; tol bigint;
begin
 if private.pos_require(v,1,false)<4 and not private.org_venue_access(v,array['analyst']) then raise exception 'NOT_AUTHORIZED'; end if;
 begin
  d_to:=coalesce(nullif(input->>'to','')::date,private.pos_business_date());
  d_from:=coalesce(nullif(input->>'from','')::date,d_to-6);
 exception when others then raise exception 'INVALID_INPUT';
 end;
 if d_to<d_from or d_to-d_from>92 then raise exception 'INVALID_INPUT'; end if;
 tol:=(private.pos_settings_row(v)).close_difference_tolerance_minor;
 return jsonb_build_object('from',d_from,'to',d_to,'toleranceMinor',tol,'rows',coalesce((select jsonb_agg(x.j order by x.d desc,x.m) from (
  select g.d,g.m,jsonb_build_object('businessDate',g.d,'method',g.m,'recordedMinor',rec,'declaredMinor',ds.declared_minor,
   'differenceMinor',case when ds.declared_minor is null then null else ds.declared_minor-rec end,
   'status',case when ds.declared_minor is null then (case when rec=0 then 'empty' else 'pending' end)
                 when abs(ds.declared_minor-rec)<=tol then 'matched' else 'difference' end,
   'reference',ds.reference,'note',ds.note,'declaredAt',ds.created_at,'corrections',(select count(*)-1 from private.pos_settlements z where z.venue_id=v and z.business_date=g.d and z.method=g.m)) j
  from (select d::date d,m from generate_series(d_from,d_to,interval '1 day') d cross join unnest(array['card_external','sinpe','transfer']) m) g
  cross join lateral (select private.pos_recorded(v,g.d,g.m) rec) r
  left join lateral (select * from private.pos_settlements s where s.venue_id=v and s.business_date=g.d and s.method=g.m order by s.created_at desc limit 1) ds on true
  where r.rec<>0 or ds.id is not null) x),'[]'::jsonb));
end $$;

revoke execute on function private.pos_recorded(uuid,date,text) from public,anon,authenticated;
do $$ declare f text; begin
 foreach f in array array['public.pos_settlement_record(jsonb)','public.pos_reconciliation(jsonb)'] loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
