-- Rentabilidad: planes, comisión por venta, suscripciones, facturas e informes financieros de la plataforma. ADITIVA (R4).
--
-- * Todo vive en `private` y se opera por funciones: el operador (Mega Admin, con segundo factor para escribir) administra
--   planes, tarifas y facturas; cada empresa solo lee su propio estado de cuenta (propietario y administrador).
-- * Planes con comisión (puntos base) y cuota mensual. Una empresa puede tener tarifas propias que reemplazan a las del plan.
-- * La comisión se calcula al CAPTURAR el pago, con la tarifa vigente en ese momento (queda fijada en la fila), y se ajusta en
--   proporción si el pago se reembolsa. Los locales sin empresa no generan comisión.
-- * Las facturas se generan por mes (hora de Costa Rica): cuota del plan + comisiones netas del mes. Solo hay estados internos
--   (borrador, emitida, pagada, anulada): no cobra tarjetas ni emite comprobantes fiscales. Los importes van en unidades menores.

create table private.plans(
 code text primary key check(code in ('free','standard','premium')),
 name text not null check(length(btrim(name)) between 2 and 60),
 monthly_minor integer not null default 0 check(monthly_minor between 0 and 100000000),
 commission_bps integer not null default 0 check(commission_bps between 0 and 3000),
 active boolean not null default true,
 sort integer not null default 0,
 updated_at timestamptz not null default now()
);
-- Valores iniciales de referencia (el operador los ajusta): ₡0 + 6 %, ₡15 000 + 3 %, ₡45 000 + 1,5 %.
insert into private.plans(code,name,monthly_minor,commission_bps,sort) values
 ('free','Gratis',0,600,1),('standard','Estándar',1500000,300,2),('premium','Premium',4500000,150,3);

create table private.org_billing(
 org_id uuid primary key references public.organizations(id) on delete cascade,
 commission_bps integer check(commission_bps is null or commission_bps between 0 and 3000),
 subscription_minor integer check(subscription_minor is null or subscription_minor between 0 and 100000000),
 status text not null default 'active' check(status in ('trial','active','past_due','canceled')),
 trial_ends_at timestamptz,
 notes text check(notes is null or length(notes)<=500),
 updated_at timestamptz not null default now(),
 updated_by uuid
);
insert into private.org_billing(org_id) select id from public.organizations on conflict do nothing;
create function private.org_billing_init() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into private.org_billing(org_id) values(new.id) on conflict do nothing; return new; end $$;
create trigger organizations_billing_init after insert on public.organizations for each row execute function private.org_billing_init();

create function private.org_rates(p_org uuid,out commission_bps integer,out subscription_minor integer) language sql stable security definer set search_path='' as $$
 select coalesce(b.commission_bps,p.commission_bps),coalesce(b.subscription_minor,p.monthly_minor)
 from public.organizations o join private.plans p on p.code=o.plan left join private.org_billing b on b.org_id=o.id where o.id=p_org $$;

create table private.payment_commissions(
 payment_id uuid primary key references private.payments(id),
 order_id uuid not null references public.orders(id),
 org_id uuid not null references public.organizations(id),
 venue_id uuid not null references public.venues(id),
 captured_minor integer not null check(captured_minor>0),
 commission_bps integer not null check(commission_bps between 0 and 3000),
 commission_minor integer not null check(commission_minor>=0),
 refunded_minor integer not null default 0 check(refunded_minor>=0),
 refunded_commission_minor integer not null default 0 check(refunded_commission_minor>=0),
 captured_at timestamptz not null default now(),
 refunded_at timestamptz
);
create index payment_commissions_org on private.payment_commissions(org_id,captured_at);
create index payment_commissions_venue on private.payment_commissions(venue_id,captured_at);

create table private.invoices(
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null references public.organizations(id),
 period date not null check(period=date_trunc('month',period)::date),
 subscription_minor integer not null default 0 check(subscription_minor>=0),
 commission_minor integer not null default 0 check(commission_minor>=0),
 sales_minor integer not null default 0,
 orders_count integer not null default 0,
 total_minor integer not null check(total_minor>=0),
 status text not null default 'draft' check(status in ('draft','issued','paid','void')),
 notes text check(notes is null or length(notes)<=500),
 issued_at timestamptz,
 paid_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(org_id,period)
);
create index invoices_status on private.invoices(status,period desc);

alter table private.plans enable row level security;
alter table private.org_billing enable row level security;
alter table private.payment_commissions enable row level security;
alter table private.invoices enable row level security;
revoke all on private.plans,private.org_billing,private.payment_commissions,private.invoices from public,anon,authenticated;

-- Comisión al capturar y ajuste al reembolsar.
create function private.payment_commission_sync() returns trigger language plpgsql security definer set search_path='' as $$
declare o record; pc private.payment_commissions; r record; comm integer; rc integer;
begin
 select ord.venue_id,v.organization_id into o from public.orders ord join public.venues v on v.id=ord.venue_id where ord.id=new.order_id;
 if o.organization_id is null then return new; end if;
 select * into pc from private.payment_commissions where payment_id=new.id for update;
 if not found then
  if new.captured_minor<=0 then return new; end if;
  select * into r from private.org_rates(o.organization_id);
  comm:=round(new.captured_minor::numeric*coalesce(r.commission_bps,0)/10000)::integer;
  insert into private.payment_commissions(payment_id,order_id,org_id,venue_id,captured_minor,commission_bps,commission_minor,refunded_minor,refunded_commission_minor,refunded_at)
  values(new.id,new.order_id,o.organization_id,o.venue_id,new.captured_minor,coalesce(r.commission_bps,0),comm,least(new.refunded_minor,new.captured_minor),
    case when new.refunded_minor>0 then round(comm::numeric*least(new.refunded_minor,new.captured_minor)/new.captured_minor)::integer else 0 end,
    case when new.refunded_minor>0 then now() end);
  return new;
 end if;
 if new.captured_minor>0 and new.captured_minor<>pc.captured_minor and pc.refunded_minor=0 then
  update private.payment_commissions set captured_minor=new.captured_minor,commission_minor=round(new.captured_minor::numeric*pc.commission_bps/10000)::integer where payment_id=new.id;
  select * into pc from private.payment_commissions where payment_id=new.id;
 end if;
 if new.refunded_minor is distinct from pc.refunded_minor then
  rc:=round(pc.commission_minor::numeric*least(new.refunded_minor,pc.captured_minor)/pc.captured_minor)::integer;
  update private.payment_commissions set refunded_minor=least(new.refunded_minor,pc.captured_minor),refunded_commission_minor=rc,refunded_at=case when new.refunded_minor>0 then now() end where payment_id=new.id;
 end if;
 return new;
end $$;
create trigger payments_commission after update of captured_minor,refunded_minor on private.payments for each row
 when (new.captured_minor is distinct from old.captured_minor or new.refunded_minor is distinct from old.refunded_minor)
 execute function private.payment_commission_sync();

-- ---------------------------------------------------------------------------
-- PLATAFORMA (operador): lecturas
-- ---------------------------------------------------------------------------

create function public.platform_plans_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false);
begin
 perform private.require_platform(false);
 return coalesce((select jsonb_agg(jsonb_build_object('code',p.code,'name',p.name,'monthly_minor',p.monthly_minor,'commission_bps',p.commission_bps,'active',p.active,
   'orgs',(select count(*) from public.organizations o where o.plan=p.code)) order by p.sort) from private.plans p),'[]'::jsonb);
end $$;

create function public.platform_billing_overview(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); d_to date; d_from date;
begin
 perform private.require_platform(false);
 d_to:=coalesce(nullif(input->>'to','')::date,(now() at time zone 'America/Costa_Rica')::date);
 d_from:=coalesce(nullif(input->>'from','')::date,d_to-29);
 if d_from>d_to or d_to-d_from>366 then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object(
  'from',d_from,'to',d_to,
  'sales_minor',coalesce((select sum(c.captured_minor) from private.payment_commissions c where (c.captured_at at time zone 'America/Costa_Rica')::date between d_from and d_to),0),
  'refunded_minor',coalesce((select sum(c.refunded_minor) from private.payment_commissions c where (c.captured_at at time zone 'America/Costa_Rica')::date between d_from and d_to),0),
  'commission_minor',coalesce((select sum(c.commission_minor-c.refunded_commission_minor) from private.payment_commissions c where (c.captured_at at time zone 'America/Costa_Rica')::date between d_from and d_to),0),
  'paid_orders',coalesce((select count(*) from private.payment_commissions c where (c.captured_at at time zone 'America/Costa_Rica')::date between d_from and d_to),0),
  'mrr_minor',coalesce((select sum(coalesce(b.subscription_minor,p.monthly_minor)) from public.organizations o join private.plans p on p.code=o.plan join private.org_billing b on b.org_id=o.id
      where o.status='active' and b.status in ('active','past_due')),0),
  'invoiced_minor',coalesce((select sum(i.total_minor) from private.invoices i where i.status in ('issued','paid') and i.period between date_trunc('month',d_from)::date and d_to),0),
  'collected_minor',coalesce((select sum(i.total_minor) from private.invoices i where i.status='paid' and i.period between date_trunc('month',d_from)::date and d_to),0),
  'outstanding_minor',coalesce((select sum(i.total_minor) from private.invoices i where i.status='issued'),0),
  'orgs_by_plan',coalesce((select jsonb_agg(jsonb_build_object('plan',x.plan,'orgs',x.n) order by x.plan) from (select o.plan,count(*) n from public.organizations o group by o.plan) x),'[]'::jsonb),
  'orgs_by_billing',coalesce((select jsonb_agg(jsonb_build_object('status',x.status,'orgs',x.n) order by x.status) from (select b.status,count(*) n from private.org_billing b group by b.status) x),'[]'::jsonb),
  'top_orgs',coalesce((select jsonb_agg(r order by (r->>'sales_minor')::bigint desc) from (
     select jsonb_build_object('org_id',o.id,'name',o.name,'sales_minor',sum(c.captured_minor-c.refunded_minor),'commission_minor',sum(c.commission_minor-c.refunded_commission_minor),'orders',count(*)) r
     from private.payment_commissions c join public.organizations o on o.id=c.org_id
     where (c.captured_at at time zone 'America/Costa_Rica')::date between d_from and d_to group by o.id,o.name order by sum(c.captured_minor-c.refunded_minor) desc limit 10) q),'[]'::jsonb),
  'by_day',coalesce((select jsonb_agg(jsonb_build_object('day',x.day,'sales_minor',x.sales,'commission_minor',x.comm,'orders',x.n) order by x.day) from (
     select (c.captured_at at time zone 'America/Costa_Rica')::date as day,sum(c.captured_minor-c.refunded_minor) as sales,sum(c.commission_minor-c.refunded_commission_minor) as comm,count(*) as n
     from private.payment_commissions c where (c.captured_at at time zone 'America/Costa_Rica')::date between d_from and d_to group by 1) x),'[]'::jsonb));
end $$;

create function public.platform_org_billing_get(p_org uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); o public.organizations; b private.org_billing; r record;
begin
 perform private.require_platform(false);
 select * into o from public.organizations where id=p_org;
 if not found then raise exception 'NOT_FOUND'; end if;
 select * into b from private.org_billing where org_id=p_org;
 select * into r from private.org_rates(p_org);
 return jsonb_build_object('organization_id',o.id,'name',o.name,'plan',o.plan,'status',coalesce(b.status,'active'),'trial_ends_at',b.trial_ends_at,'notes',b.notes,
  'commission_bps_override',b.commission_bps,'subscription_minor_override',b.subscription_minor,
  'effective_commission_bps',r.commission_bps,'effective_subscription_minor',r.subscription_minor,
  'month',(select jsonb_build_object('sales_minor',coalesce(sum(c.captured_minor-c.refunded_minor),0),'commission_minor',coalesce(sum(c.commission_minor-c.refunded_commission_minor),0),'orders',count(*))
     from private.payment_commissions c where c.org_id=p_org and date_trunc('month',c.captured_at at time zone 'America/Costa_Rica')=date_trunc('month',now() at time zone 'America/Costa_Rica')),
  'invoices',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'period',i.period,'subscription_minor',i.subscription_minor,'commission_minor',i.commission_minor,'total_minor',i.total_minor,'status',i.status,'issued_at',i.issued_at,'paid_at',i.paid_at) order by i.period desc)
     from (select * from private.invoices where org_id=p_org order by period desc limit 24) i),'[]'::jsonb));
end $$;

create function public.platform_invoices_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare _gate boolean:=private.gate(false); st text:=nullif(input->>'status',''); org uuid:=private.in_uuid(input,'organizationId',false); per text:=nullif(input->>'period','');
 lim integer:=least(greatest(coalesce(nullif(input->>'limit','')::integer,50),1),200); off integer:=greatest(coalesce(nullif(input->>'offset','')::integer,0),0);
begin
 perform private.require_platform(false);
 if st is not null and st not in ('draft','issued','paid','void') then raise exception 'INVALID_INPUT'; end if;
 if per is not null and per !~ '^\d{4}-\d{2}$' then raise exception 'INVALID_INPUT'; end if;
 return jsonb_build_object('total',(select count(*) from private.invoices i where (st is null or i.status=st) and (org is null or i.org_id=org) and (per is null or to_char(i.period,'YYYY-MM')=per)),
  'items',coalesce((select jsonb_agg(r order by r->>'period' desc,r->>'name') from (
   select jsonb_build_object('id',i.id,'organization_id',i.org_id,'name',o.name,'period',i.period,'subscription_minor',i.subscription_minor,'commission_minor',i.commission_minor,
     'sales_minor',i.sales_minor,'orders_count',i.orders_count,'total_minor',i.total_minor,'status',i.status,'issued_at',i.issued_at,'paid_at',i.paid_at,'notes',i.notes) r
   from private.invoices i join public.organizations o on o.id=i.org_id
   where (st is null or i.status=st) and (org is null or i.org_id=org) and (per is null or to_char(i.period,'YYYY-MM')=per)
   order by i.period desc,o.name limit lim offset off) x),'[]'::jsonb));
end $$;

create function public.platform_transactions_list(input jsonb default '{}') returns jsonb language plpgsql stable security definer set search_path='' as $$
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
   select jsonb_build_object('payment_id',p.id,'order_code',o.public_code,'created_at',o.created_at,'venue',v.name,'organization',og.name,'order_status',o.status,'payment_status',p.status,
     'authorized_minor',p.authorized_minor,'captured_minor',p.captured_minor,'refunded_minor',p.refunded_minor,'commission_bps',c.commission_bps,
     'commission_minor',c.commission_minor-coalesce(c.refunded_commission_minor,0)) r
   from private.payments p join public.orders o on o.id=p.order_id join public.venues v on v.id=o.venue_id left join public.organizations og on og.id=v.organization_id
   left join private.payment_commissions c on c.payment_id=p.id
   where (o.created_at at time zone 'America/Costa_Rica')::date between d_from and d_to and (org is null or v.organization_id=org) and (ven is null or o.venue_id=ven) and (st is null or p.status=st)
   order by o.created_at desc limit lim offset off) x),'[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- PLATAFORMA (operador): escritura, con segundo factor y auditoría
-- ---------------------------------------------------------------------------

create function public.platform_plan_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); c text:=input->>'code'; meta jsonb:=coalesce(input->'meta','{}'); before private.plans; nm text:=private.in_text(input,'name',60);
begin
 perform private.require_platform(true);
 select * into before from private.plans where code=c for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 update private.plans set name=coalesce(nm,name),monthly_minor=private.in_int(input,'monthlyMinor',0,100000000,before.monthly_minor),
  commission_bps=private.in_int(input,'commissionBps',0,3000,before.commission_bps),
  active=case when jsonb_typeof(input->'active')='boolean' then (input->>'active')::boolean else active end,updated_at=now() where code=c;
 perform private.audit('plan.save','plan',c,null,null,jsonb_build_object('before',jsonb_build_object('monthly_minor',before.monthly_minor,'commission_bps',before.commission_bps),
   'after',(select jsonb_build_object('monthly_minor',monthly_minor,'commission_bps',commission_bps) from private.plans where code=c)),meta);
 return jsonb_build_object('code',c);
end $$;

create function public.platform_org_billing_set(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); org uuid:=private.in_uuid(input,'organizationId'); meta jsonb:=coalesce(input->'meta','{}'); o public.organizations; b private.org_billing;
 pl text:=nullif(input->>'plan',''); st text:=nullif(input->>'status',''); bps integer; sub integer; trial timestamptz;
begin
 perform private.require_platform(true);
 select * into o from public.organizations where id=org for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 insert into private.org_billing(org_id) values(org) on conflict do nothing;
 select * into b from private.org_billing where org_id=org for update;
 if pl is not null and pl not in ('free','standard','premium') then raise exception 'INVALID_INPUT'; end if;
 if st is not null and st not in ('trial','active','past_due','canceled') then raise exception 'INVALID_INPUT'; end if;
 -- Las tarifas propias aceptan null (vuelven a las del plan); si la clave no viene, no se tocan.
 bps:=case when input ? 'commissionBps' then (case when jsonb_typeof(input->'commissionBps')='null' then null else private.in_int(input,'commissionBps',0,3000) end) else b.commission_bps end;
 sub:=case when input ? 'subscriptionMinor' then (case when jsonb_typeof(input->'subscriptionMinor')='null' then null else private.in_int(input,'subscriptionMinor',0,100000000) end) else b.subscription_minor end;
 trial:=case when input ? 'trialEndsAt' then nullif(input->>'trialEndsAt','')::timestamptz else b.trial_ends_at end;
 if pl is not null then update public.organizations set plan=pl,updated_at=now() where id=org; end if;
 update private.org_billing set commission_bps=bps,subscription_minor=sub,status=coalesce(st,status),trial_ends_at=trial,
  notes=case when input ? 'notes' then private.in_text(input,'notes',500) else notes end,updated_at=now(),updated_by=auth.uid() where org_id=org;
 perform private.audit('billing.org_set','organization',org::text,org,null,jsonb_build_object('plan',coalesce(pl,o.plan),'commission_bps',bps,'subscription_minor',sub,'status',coalesce(st,b.status)),meta);
 return jsonb_build_object('organization_id',org);
exception when invalid_datetime_format or datetime_field_overflow then raise exception 'INVALID_INPUT';
end $$;

create function public.platform_invoices_generate(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); per text:=input->>'period'; meta jsonb:=coalesce(input->'meta','{}'); d_start date; d_end date; r record; sub integer; comm integer; sales bigint; n integer;
 created integer:=0; updated integer:=0; skipped integer:=0; kept integer:=0; ex private.invoices;
begin
 perform private.require_platform(true);
 if per is null or per !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'INVALID_INPUT'; end if;
 d_start:=(per||'-01')::date; d_end:=(d_start+interval '1 month')::date;
 if d_start>(date_trunc('month',now() at time zone 'America/Costa_Rica'))::date then raise exception 'INVALID_INPUT'; end if;
 for r in select o.id,o.status as org_status,b.status as bill_status,b.trial_ends_at,coalesce(b.subscription_minor,p.monthly_minor) as fee
   from public.organizations o join private.plans p on p.code=o.plan join private.org_billing b on b.org_id=o.id where b.status<>'canceled' and o.status<>'closed' loop
  select coalesce(sum(c.commission_minor-c.refunded_commission_minor),0),coalesce(sum(c.captured_minor-c.refunded_minor),0),count(*) into comm,sales,n
   from private.payment_commissions c where c.org_id=r.id and (c.captured_at at time zone 'America/Costa_Rica')::date>=d_start and (c.captured_at at time zone 'America/Costa_Rica')::date<d_end;
  sub:=case when r.bill_status='trial' and r.trial_ends_at is not null and r.trial_ends_at>=d_end::timestamptz then 0 else r.fee end;
  if sub=0 and comm=0 then skipped:=skipped+1; continue; end if;
  select * into ex from private.invoices where org_id=r.id and period=d_start for update;
  if found and ex.status<>'draft' then kept:=kept+1; continue; end if;
  if found then
   update private.invoices set subscription_minor=sub,commission_minor=comm,sales_minor=sales,orders_count=n,total_minor=sub+comm,updated_at=now() where id=ex.id; updated:=updated+1;
  else
   insert into private.invoices(org_id,period,subscription_minor,commission_minor,sales_minor,orders_count,total_minor) values(r.id,d_start,sub,comm,sales,n,sub+comm); created:=created+1;
  end if;
 end loop;
 perform private.audit('invoice.generate','invoice',per,null,null,jsonb_build_object('created',created,'updated',updated,'kept',kept,'skipped',skipped),meta);
 return jsonb_build_object('period',per,'created',created,'updated',updated,'kept',kept,'skipped',skipped);
end $$;

create function public.platform_invoice_set_status(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare _gate boolean:=private.gate(true); inv_id uuid:=private.in_uuid(input,'id'); act text:=input->>'action'; meta jsonb:=coalesce(input->'meta','{}'); i private.invoices;
begin
 perform private.require_platform(true);
 select * into i from private.invoices where private.invoices.id=inv_id for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if act='issue' and i.status='draft' then update private.invoices set status='issued',issued_at=now(),updated_at=now() where private.invoices.id=inv_id;
 elsif act='pay' and i.status='issued' then update private.invoices set status='paid',paid_at=now(),updated_at=now() where private.invoices.id=inv_id;
 elsif act='void' and i.status in ('draft','issued') then update private.invoices set status='void',updated_at=now() where private.invoices.id=inv_id;
 else raise exception 'INVALID_TRANSITION'; end if;
 perform private.audit('invoice.'||act,'invoice',inv_id::text,i.org_id,null,jsonb_build_object('period',i.period,'total_minor',i.total_minor,'from',i.status),meta);
 return jsonb_build_object('id',inv_id,'action',act);
end $$;

-- ---------------------------------------------------------------------------
-- EMPRESA: estado de cuenta de solo lectura (propietario y administrador)
-- ---------------------------------------------------------------------------

create function public.org_billing_get(p_org uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare o public.organizations; b private.org_billing; r record;
begin
 perform private.org_scope(p_org,array['owner','admin']);
 select * into o from public.organizations where id=p_org;
 select * into b from private.org_billing where org_id=p_org;
 select * into r from private.org_rates(p_org);
 return jsonb_build_object('plan',o.plan,'status',coalesce(b.status,'active'),'trial_ends_at',b.trial_ends_at,
  'commission_bps',r.commission_bps,'subscription_minor',r.subscription_minor,
  'month',(select jsonb_build_object('sales_minor',coalesce(sum(c.captured_minor-c.refunded_minor),0),'commission_minor',coalesce(sum(c.commission_minor-c.refunded_commission_minor),0),'orders',count(*))
     from private.payment_commissions c where c.org_id=p_org and date_trunc('month',c.captured_at at time zone 'America/Costa_Rica')=date_trunc('month',now() at time zone 'America/Costa_Rica')),
  'invoices',coalesce((select jsonb_agg(jsonb_build_object('period',i.period,'subscription_minor',i.subscription_minor,'commission_minor',i.commission_minor,'total_minor',i.total_minor,'status',i.status,'issued_at',i.issued_at,'paid_at',i.paid_at) order by i.period desc)
     from (select * from private.invoices where org_id=p_org and status<>'draft' order by period desc limit 24) i),'[]'::jsonb));
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('platform_plans_list','platform_billing_overview','platform_org_billing_get','platform_invoices_list','platform_transactions_list',
   'platform_plan_save','platform_org_billing_set','platform_invoices_generate','platform_invoice_set_status','org_billing_get') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('org_billing_init','org_rates','payment_commission_sync') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
end $$;
