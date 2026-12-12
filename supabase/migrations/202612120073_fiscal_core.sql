-- 073 · Núcleo fiscal independiente del proveedor (G01–G04): consecutivos, clave numérica, estados del comprobante, notas de
-- crédito y débito, contingencia, rechazos con reintento y modo de facturación externa sin duplicar comprobantes.
-- ADITIVA (R4): tablas privadas y RPC nuevas; no toca ninguna función existente.
--
-- LO QUE ESTO NO ES: no genera ni firma el XML, no habla con Hacienda y no declara ningún comprobante como válido. Eso exige el
-- certificado del emisor, el esquema XML y el ambiente de pruebas vigentes de Hacienda, que no están disponibles en este proyecto.
-- Hasta entonces un comprobante emitido aquí queda «pendiente de firma» y la cuenta lo dice sin rodeos. Los códigos de tipo y la
-- estructura de la clave siguen el formato publicado por Hacienda (resolución de comprobantes electrónicos) y DEBEN validarse contra
-- la versión vigente antes de producción: docs/operacion/facturacion-electronica.md.
--
-- Decisiones:
-- * Un solo comprobante activo por cuenta (índice único parcial): reintentar, doble toque o dos cajas no duplican.
-- * El consecutivo lo reparte un contador por local y tipo con bloqueo de fila: sin huecos por concurrencia y sin repetirse.
-- * Una vez aceptado por Hacienda no se edita ni se borra: se corrige con nota de crédito. Antes de aceptarse se puede anular.
-- * Los pasos «firmado», «enviado», «aceptado» y «rechazado» solo los puede mover el proceso de envío (función privada): ninguna
--   pantalla ni RPC pública puede marcar un comprobante como aceptado.
-- * Los datos del receptor (cédula, nombre, correo) viven solo en el comprobante; la auditoría guarda ids y montos, nunca esos datos.

create table private.fiscal_settings(
 venue_id uuid primary key references public.venues(id) on delete cascade,
 mode text not null default 'off' check(mode in ('off','external','onza')),
 issuer_id_type text check(issuer_id_type is null or issuer_id_type in ('01','02','03','04')),
 issuer_id text check(issuer_id is null or issuer_id ~ '^[0-9]{9,12}$'),
 issuer_name text check(issuer_name is null or char_length(btrim(issuer_name)) between 1 and 100),
 branch integer not null default 1 check(branch between 1 and 999),
 terminal_no integer not null default 1 check(terminal_no between 1 and 99999),
 environment text not null default 'sandbox' check(environment in ('sandbox','production')),
 contingency boolean not null default false,
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id),
 check(mode<>'onza' or (issuer_id is not null and issuer_id_type is not null and issuer_name is not null))
);
alter table private.fiscal_settings enable row level security;
revoke all on private.fiscal_settings from public,anon,authenticated;

create table private.fiscal_counters(
 venue_id uuid not null references public.venues(id) on delete cascade,
 doc_type text not null check(doc_type in ('factura','nota_debito','nota_credito','tiquete')),
 last_seq bigint not null default 0 check(last_seq between 0 and 9999999999),
 primary key(venue_id,doc_type)
);
alter table private.fiscal_counters enable row level security;
revoke all on private.fiscal_counters from public,anon,authenticated;

create table private.fiscal_documents(
 id uuid primary key default gen_random_uuid(),
 venue_id uuid not null references public.venues(id),
 check_id uuid not null references public.pos_checks(id),
 doc_type text not null check(doc_type in ('tiquete','factura','nota_credito','nota_debito','external')),
 seq bigint,
 consecutive text check(consecutive is null or consecutive ~ '^[0-9]{20}$'),
 clave text check(clave is null or clave ~ '^[0-9]{50}$'),
 status text not null check(status in ('pending_signature','signed','submitted','accepted','rejected','contingency','canceled','external')),
 situation smallint not null default 1 check(situation in (1,2,3)),
 ref_document_id uuid references private.fiscal_documents(id),
 reason text check(reason is null or char_length(reason)<=200),
 total_minor bigint not null default 0 check(total_minor>=0),
 tax_minor bigint not null default 0 check(tax_minor>=0),
 receiver jsonb check(receiver is null or jsonb_typeof(receiver)='object'),
 snapshot jsonb not null default '{}',
 external_ref text check(external_ref is null or char_length(external_ref)<=60),
 attempts integer not null default 0 check(attempts between 0 and 20),
 last_message text check(last_message is null or char_length(last_message)<=300),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((doc_type='external')=(status='external')),
 check(doc_type in ('external','tiquete','factura') or ref_document_id is not null)
);
-- Un comprobante de venta (o la marca de facturado afuera) por cuenta; una anulación libera la cuenta.
create unique index fiscal_one_per_check on private.fiscal_documents(check_id) where doc_type in ('tiquete','factura','external') and status<>'canceled';
create unique index fiscal_consecutive on private.fiscal_documents(venue_id,consecutive) where consecutive is not null;
create index fiscal_by_status on private.fiscal_documents(venue_id,status,created_at desc);
create index fiscal_by_ref on private.fiscal_documents(ref_document_id) where ref_document_id is not null;
alter table private.fiscal_documents enable row level security;
revoke all on private.fiscal_documents from public,anon,authenticated;

-- ---------------------------------------------------------------------------
-- Ayudas
-- ---------------------------------------------------------------------------

create function private.fiscal_type_code(p_type text) returns text language sql immutable set search_path='' as $$
 select case p_type when 'factura' then '01' when 'nota_debito' then '02' when 'nota_credito' then '03' when 'tiquete' then '04' end $$;

-- Siguiente número del local para ese tipo (la fila del contador se bloquea: dos cajas no obtienen el mismo).
create function private.fiscal_next_seq(p_venue uuid,p_type text) returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 insert into private.fiscal_counters(venue_id,doc_type,last_seq) values(p_venue,p_type,1)
  on conflict(venue_id,doc_type) do update set last_seq=private.fiscal_counters.last_seq+1 returning last_seq into n;
 return n;
end $$;

-- Consecutivo de 20 dígitos: sucursal(3) + terminal(5) + tipo(2) + número(10).
create function private.fiscal_consecutive(p_branch integer,p_terminal integer,p_type text,p_seq bigint) returns text language sql immutable set search_path='' as $$
 select lpad(p_branch::text,3,'0')||lpad(p_terminal::text,5,'0')||private.fiscal_type_code(p_type)||lpad(p_seq::text,10,'0') $$;

-- Clave de 50 dígitos: país 506 + día/mes/año + identificación del emisor (12) + consecutivo (20) + situación (1) + código de seguridad (8).
create function private.fiscal_clave(p_at timestamptz,p_issuer text,p_consecutive text,p_situation smallint) returns text language sql volatile set search_path='' as $$
 select '506'||to_char(p_at at time zone 'America/Costa_Rica','DDMMYY')||lpad(p_issuer,12,'0')||p_consecutive||p_situation::text||lpad((floor(random()*100000000))::bigint::text,8,'0') $$;

create function private.fiscal_json(d private.fiscal_documents) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',d.id,'checkId',d.check_id,'docType',d.doc_type,'consecutive',d.consecutive,'clave',d.clave,'status',d.status,'situation',d.situation,
  'refDocumentId',d.ref_document_id,'reason',d.reason,'totalMinor',d.total_minor,'taxMinor',d.tax_minor,'externalRef',d.external_ref,'attempts',d.attempts,
  'lastMessage',d.last_message,'createdAt',d.created_at,'updatedAt',d.updated_at,
  'receiverName',d.receiver->>'name','receiverIdType',d.receiver->>'idType','hasReceiver',d.receiver is not null,
  'canSubmit',false,'submitBlockedReason','Falta el certificado del emisor y el proveedor de envío: el comprobante queda pendiente de firma.') $$;

-- Máquina de estados. SOLO el proceso de envío (rol de servicio) la usa para firmar, enviar, aceptar o rechazar.
create function private.fiscal_transition(p_doc uuid,p_to text,p_message text default null) returns private.fiscal_documents
 language plpgsql security definer set search_path='' as $$
declare d private.fiscal_documents; ok boolean;
begin
 select * into d from private.fiscal_documents where id=p_doc for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 ok:=(d.status,p_to) in (('pending_signature','signed'),('pending_signature','canceled'),('pending_signature','contingency'),('signed','submitted'),
  ('submitted','accepted'),('submitted','rejected'),('rejected','pending_signature'),('rejected','canceled'),('contingency','pending_signature'),('contingency','canceled'));
 if not ok then raise exception 'INVALID_TRANSITION'; end if;
 update private.fiscal_documents set status=p_to,last_message=left(p_message,300),updated_at=now(),
  attempts=case when p_to='pending_signature' then attempts+1 else attempts end where id=p_doc returning * into d;
 return d;
end $$;

-- ---------------------------------------------------------------------------
-- Configuración por local
-- ---------------------------------------------------------------------------

create function private.fiscal_settings_json(s private.fiscal_settings) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('venueId',s.venue_id,'mode',s.mode,'issuerIdType',s.issuer_id_type,'issuerId',s.issuer_id,'issuerName',s.issuer_name,'branch',s.branch,
  'terminalNo',s.terminal_no,'environment',s.environment,'contingency',s.contingency,'updatedAt',s.updated_at,
  'providerReady',false,'providerNote','Envío a Hacienda no configurado: sin certificado del emisor ni proveedor. Los comprobantes quedan pendientes de firma.') $$;

create function public.fiscal_settings_get(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); s private.fiscal_settings;
begin
 perform private.pos_require(v,3,false);
 select * into s from private.fiscal_settings where venue_id=v;
 if not found then s.venue_id:=v; s.mode:='off'; s.branch:=1; s.terminal_no:=1; s.environment:='sandbox'; s.contingency:=false; end if;
 return private.fiscal_settings_json(s);
end $$;

create function public.fiscal_settings_save(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); s private.fiscal_settings; before jsonb; m text:=private.in_text(input,'mode',10,true);
 idt text:=nullif(private.in_text(input,'issuerIdType',2),''); idn text:=nullif(regexp_replace(coalesce(input->>'issuerId',''),'[^0-9]','','g'),'');
begin
 perform private.pos_require(v,4);
 if m not in ('off','external','onza') then raise exception 'INVALID_INPUT'; end if;
 select private.fiscal_settings_json(x) into before from private.fiscal_settings x where x.venue_id=v;
 begin
  insert into private.fiscal_settings(venue_id,mode,issuer_id_type,issuer_id,issuer_name,branch,terminal_no,environment,contingency,updated_by)
  values(v,m,idt,idn,nullif(private.in_text(input,'issuerName',100),''),private.in_int(input,'branch',1,999,1),private.in_int(input,'terminalNo',1,99999,1),
    coalesce(nullif(input->>'environment',''),'sandbox'),coalesce((input->>'contingency')::boolean,false),auth.uid())
  on conflict(venue_id) do update set mode=excluded.mode,issuer_id_type=excluded.issuer_id_type,issuer_id=excluded.issuer_id,issuer_name=excluded.issuer_name,
   branch=excluded.branch,terminal_no=excluded.terminal_no,environment=excluded.environment,contingency=excluded.contingency,updated_at=now(),updated_by=auth.uid()
  returning * into s;
 exception when check_violation or invalid_text_representation then raise exception 'INVALID_INPUT';
 end;
 perform private.pos_audit('fiscal.settings','venue',v,v,jsonb_build_object('before',before,'after',private.fiscal_settings_json(s)),input->'meta');
 return private.fiscal_settings_json(s);
end $$;

-- ---------------------------------------------------------------------------
-- Emisión
-- ---------------------------------------------------------------------------

-- Líneas de la cuenta con su CABYS. Devuelve las que no lo tienen (el catálogo de Hacienda es obligatorio en el comprobante).
create function public.fiscal_readiness(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c public.pos_checks; s private.fiscal_settings; miss jsonb;
begin
 select * into c from public.pos_checks where id=private.in_uuid(input,'checkId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(c.venue_id,3,false);
 select * into s from private.fiscal_settings where venue_id=c.venue_id;
 select coalesce(jsonb_agg(jsonb_build_object('productId',l.product_id,'name',l.name_snapshot)),'[]'::jsonb) into miss
  from (select distinct on (l.product_id) l.product_id,l.name_snapshot from public.pos_check_lines l
        left join private.pos_product_codes pc on pc.product_id=l.product_id
        where l.check_id=c.id and l.status='active' and pc.cabys_code is null) l;
 return jsonb_build_object('checkId',c.id,'mode',coalesce(s.mode,'off'),'checkStatus',c.status,'missingCabys',miss,
  'existing',(select private.fiscal_json(d) from private.fiscal_documents d where d.check_id=c.id and d.doc_type in ('tiquete','factura','external') and d.status<>'canceled'),
  'ready',c.status='paid' and jsonb_array_length(miss)=0 and coalesce(s.mode,'off')='onza');
end $$;

-- Emite el tiquete (sin receptor) o la factura (con receptor) de una cuenta pagada. Idempotente: una cuenta tiene un solo comprobante activo.
create function public.fiscal_issue(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks; s private.fiscal_settings; t text:=private.in_text(input,'docType',10,true); rc jsonb:=input->'receiver'; d private.fiscal_documents; seq_ bigint;
 snap jsonb; sit smallint; cons text; ck jsonb; miss integer;
begin
 select * into c from public.pos_checks where id=private.in_uuid(input,'checkId') for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(c.venue_id,3);
 if t not in ('tiquete','factura') then raise exception 'INVALID_INPUT'; end if;
 select * into s from private.fiscal_settings where venue_id=c.venue_id;
 if not found or s.mode='off' then raise exception 'FISCAL_DISABLED'; end if;
 if s.mode='external' then raise exception 'FISCAL_EXTERNAL'; end if;
 select * into d from private.fiscal_documents where check_id=c.id and doc_type in ('tiquete','factura','external') and status<>'canceled';
 if found then return private.fiscal_json(d)||jsonb_build_object('replayed',true); end if;
 if c.status<>'paid' then raise exception 'CHECK_NOT_PAID'; end if;
 if t='factura' then
  if rc is null or jsonb_typeof(rc)<>'object' or coalesce(rc->>'idType','') not in ('01','02','03','04') or coalesce(rc->>'id','') !~ '^[0-9]{9,12}$'
     or char_length(btrim(coalesce(rc->>'name','')))=0 or char_length(rc->>'name')>100 or (rc->>'email' is not null and rc->>'email' !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
   raise exception 'RECEIVER_REQUIRED';
  end if;
  rc:=jsonb_build_object('idType',rc->>'idType','id',rc->>'id','name',btrim(rc->>'name'),'email',rc->>'email');
 else rc:=null; end if;
 ck:=private.pos_check_json(c.id);
 select count(*) into miss from public.pos_check_lines l left join private.pos_product_codes pc on pc.product_id=l.product_id
  where l.check_id=c.id and l.status='active' and pc.cabys_code is null;
 if miss>0 then raise exception 'CABYS_MISSING'; end if;
 snap:=jsonb_build_object('issuer',jsonb_build_object('idType',s.issuer_id_type,'id',s.issuer_id,'name',s.issuer_name,'branch',s.branch,'terminal',s.terminal_no),
  'environment',s.environment,'currency','CRC','totalMinor',c.total_minor,'taxMinor',c.tax_minor,'subtotalMinor',c.subtotal_minor,'serviceMinor',c.service_minor,'discountMinor',c.discount_minor+c.line_discount_minor,
  'lines',coalesce((select jsonb_agg(jsonb_build_object('productId',l.product_id,'name',l.name_snapshot,'quantity',l.quantity,'grossMinor',l.gross_minor,'discountMinor',l.discount_minor,
      'taxRateBp',l.tax_rate_bp,'cabys',pc.cabys_code,'comp',l.comp) order by l.created_at,l.id)
    from public.pos_check_lines l join private.pos_product_codes pc on pc.product_id=l.product_id where l.check_id=c.id and l.status='active'),'[]'::jsonb),'check',jsonb_build_object('number',c.number,'businessDate',c.business_date));
 sit:=case when s.contingency then 2 else 1 end;
 seq_:=private.fiscal_next_seq(c.venue_id,t);
 cons:=private.fiscal_consecutive(s.branch,s.terminal_no,t,seq_);
 insert into private.fiscal_documents(venue_id,check_id,doc_type,seq,consecutive,clave,status,situation,total_minor,tax_minor,receiver,snapshot,created_by)
 values(c.venue_id,c.id,t,seq_,cons,private.fiscal_clave(now(),s.issuer_id,cons,sit),case when sit=2 then 'contingency' else 'pending_signature' end,sit,c.total_minor,c.tax_minor,rc,snap,auth.uid())
 returning * into d;
 perform private.pos_audit('fiscal.issue','fiscal_document',d.id,c.venue_id,jsonb_build_object('doc_type',t,'consecutive',cons,'total_minor',c.total_minor,'situation',sit,'check',c.number),input->'meta');
 return private.fiscal_json(d)||jsonb_build_object('replayed',false);
exception when unique_violation then
 select * into d from private.fiscal_documents where check_id=c.id and doc_type in ('tiquete','factura','external') and status<>'canceled';
 if found then return private.fiscal_json(d)||jsonb_build_object('replayed',true); end if;
 raise;
end $$;

-- Cuenta que se facturó en otro sistema: se registra la referencia y Onza ya no emite otro comprobante para ella.
create function public.fiscal_mark_external(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare c public.pos_checks; s private.fiscal_settings; d private.fiscal_documents; ref text:=private.pos_safe_reference(private.in_text(input,'reference',60,true));
begin
 select * into c from public.pos_checks where id=private.in_uuid(input,'checkId') for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(c.venue_id,3);
 select * into s from private.fiscal_settings where venue_id=c.venue_id;
 if not found or s.mode<>'external' then raise exception 'FISCAL_NOT_EXTERNAL'; end if;
 if c.status<>'paid' then raise exception 'CHECK_NOT_PAID'; end if;
 select * into d from private.fiscal_documents where check_id=c.id and doc_type in ('tiquete','factura','external') and status<>'canceled';
 if found then return private.fiscal_json(d)||jsonb_build_object('replayed',true); end if;
 insert into private.fiscal_documents(venue_id,check_id,doc_type,status,total_minor,tax_minor,external_ref,created_by)
 values(c.venue_id,c.id,'external','external',c.total_minor,c.tax_minor,ref,auth.uid()) returning * into d;
 perform private.pos_audit('fiscal.external','fiscal_document',d.id,c.venue_id,jsonb_build_object('check',c.number,'total_minor',c.total_minor),input->'meta');
 return private.fiscal_json(d)||jsonb_build_object('replayed',false);
exception when unique_violation then
 select * into d from private.fiscal_documents where check_id=c.id and doc_type in ('tiquete','factura','external') and status<>'canceled';
 if found then return private.fiscal_json(d)||jsonb_build_object('replayed',true); end if;
 raise;
end $$;

-- Nota de crédito (reduce) o débito (aumenta) sobre un comprobante ya aceptado. La suma de créditos nunca supera el total original.
create function private.fiscal_note(p_input jsonb,p_type text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o private.fiscal_documents; s private.fiscal_settings; d private.fiscal_documents; amt bigint; used bigint; why text:=private.in_text(p_input,'reason',200,true);
 seq_ bigint; cons text; sit smallint; key text:=private.in_text(p_input,'idempotencyKey',100,true); prev jsonb;
begin
 select * into o from private.fiscal_documents where id=private.in_uuid(p_input,'documentId') for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(o.venue_id,4);
 select result into prev from private.pos_commands where actor_id=auth.uid() and command_key=key;
 if found then return prev; end if;
 if o.doc_type not in ('tiquete','factura') then raise exception 'NOT_FOUND'; end if;
 if o.status<>'accepted' then raise exception 'DOCUMENT_NOT_ACCEPTED'; end if;
 select * into s from private.fiscal_settings where venue_id=o.venue_id;
 select coalesce(sum(n.total_minor),0) into used from private.fiscal_documents n where n.ref_document_id=o.id and n.doc_type='nota_credito' and n.status<>'canceled';
 amt:=coalesce(private.in_minor(p_input,'amountMinor',1,false),case when p_type='nota_credito' then o.total_minor-used else null end);
 if amt is null or amt<=0 then raise exception 'INVALID_INPUT'; end if;
 if p_type='nota_credito' and amt>o.total_minor-used then raise exception 'CREDIT_EXCEEDS_TOTAL'; end if;
 sit:=case when s.contingency then 2 else 1 end;
 seq_:=private.fiscal_next_seq(o.venue_id,p_type);
 cons:=private.fiscal_consecutive(s.branch,s.terminal_no,p_type,seq_);
 insert into private.fiscal_documents(venue_id,check_id,doc_type,seq,consecutive,clave,status,situation,ref_document_id,reason,total_minor,tax_minor,receiver,snapshot,created_by)
 values(o.venue_id,o.check_id,p_type,seq_,cons,private.fiscal_clave(now(),s.issuer_id,cons,sit),case when sit=2 then 'contingency' else 'pending_signature' end,sit,o.id,why,amt,
   case when o.total_minor>0 then round(o.tax_minor::numeric*amt/o.total_minor)::bigint else 0 end,o.receiver,
   jsonb_build_object('issuer',o.snapshot->'issuer','environment',o.snapshot->>'environment','currency','CRC','reference',jsonb_build_object('consecutive',o.consecutive,'clave',o.clave,'docType',o.doc_type),'totalMinor',amt),auth.uid())
 returning * into d;
 perform private.pos_audit('fiscal.'||p_type,'fiscal_document',d.id,o.venue_id,jsonb_build_object('ref',o.id,'consecutive',cons,'total_minor',amt,'reason',why),p_input->'meta');
 return private.pos_remember(key,o.venue_id,private.fiscal_json(d));
end $$;

create function public.fiscal_credit_note(input jsonb) returns jsonb language sql security definer set search_path='' as $$ select private.fiscal_note(input,'nota_credito') $$;
create function public.fiscal_debit_note(input jsonb) returns jsonb language sql security definer set search_path='' as $$ select private.fiscal_note(input,'nota_debito') $$;

-- Anular un comprobante que todavía no fue aceptado (pendiente, en contingencia o rechazado). Libera la cuenta para emitir de nuevo.
create function public.fiscal_cancel(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare d private.fiscal_documents; why text:=private.in_text(input,'reason',200,true);
begin
 select * into d from private.fiscal_documents where id=private.in_uuid(input,'documentId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(d.venue_id,4);
 if d.status in ('accepted','signed','submitted') then raise exception 'DOCUMENT_LOCKED'; end if;
 if d.status in ('canceled','external') then raise exception 'INVALID_TRANSITION'; end if;
 d:=private.fiscal_transition(d.id,'canceled',why);
 update private.fiscal_documents set reason=why where id=d.id returning * into d;
 perform private.pos_audit('fiscal.cancel','fiscal_document',d.id,d.venue_id,jsonb_build_object('consecutive',d.consecutive,'reason',why),input->'meta');
 return private.fiscal_json(d);
end $$;

-- Reintentar un comprobante rechazado o en contingencia: vuelve a la cola de firma (máximo 5 intentos).
create function public.fiscal_retry(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare d private.fiscal_documents;
begin
 select * into d from private.fiscal_documents where id=private.in_uuid(input,'documentId');
 if not found then raise exception 'NOT_FOUND'; end if;
 perform private.pos_require(d.venue_id,3);
 if d.status not in ('rejected','contingency') then raise exception 'INVALID_TRANSITION'; end if;
 if d.attempts>=5 then raise exception 'RETRY_LIMIT'; end if;
 d:=private.fiscal_transition(d.id,'pending_signature','Reintento manual');
 perform private.pos_audit('fiscal.retry','fiscal_document',d.id,d.venue_id,jsonb_build_object('consecutive',d.consecutive,'attempts',d.attempts),input->'meta');
 return private.fiscal_json(d);
end $$;

create function public.fiscal_documents_list(input jsonb) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v uuid:=private.in_uuid(input,'venueId'); st text:=nullif(private.in_text(input,'status',30),'');
begin
 perform private.pos_require(v,3,false);
 return jsonb_build_object('venueId',v,
  'counts',coalesce((select jsonb_object_agg(x.status,x.n) from (select status,count(*) n from private.fiscal_documents where venue_id=v group by status) x),'{}'::jsonb),
  'documents',coalesce((select jsonb_agg(private.fiscal_json(d)||jsonb_build_object('checkNumber',(select c.number from public.pos_checks c where c.id=d.check_id)) order by d.created_at desc)
    from (select * from private.fiscal_documents where venue_id=v and (st is null or status=st) order by created_at desc limit 200) d),'[]'::jsonb));
end $$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname in ('fiscal_type_code','fiscal_next_seq','fiscal_consecutive','fiscal_clave','fiscal_json','fiscal_transition','fiscal_settings_json','fiscal_note') loop
  execute format('revoke execute on function %s from public,anon,authenticated',f);
 end loop;
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('fiscal_settings_get','fiscal_settings_save','fiscal_readiness','fiscal_issue','fiscal_mark_external','fiscal_credit_note','fiscal_debit_note','fiscal_cancel','fiscal_retry','fiscal_documents_list') loop
  execute format('revoke execute on function %s from public,anon',f);
  execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
