-- Revierte 073: borra el núcleo fiscal (comprobantes, contadores y configuración). ATENCIÓN: elimina los comprobantes emitidos en
-- este proyecto; solo para ambientes de prueba. En producción, con comprobantes aceptados, no se revierte: se corrige hacia adelante.
drop function if exists public.fiscal_documents_list(jsonb);
drop function if exists public.fiscal_retry(jsonb);
drop function if exists public.fiscal_cancel(jsonb);
drop function if exists public.fiscal_debit_note(jsonb);
drop function if exists public.fiscal_credit_note(jsonb);
drop function if exists private.fiscal_note(jsonb,text);
drop function if exists public.fiscal_mark_external(jsonb);
drop function if exists public.fiscal_issue(jsonb);
drop function if exists public.fiscal_readiness(jsonb);
drop function if exists public.fiscal_settings_save(jsonb);
drop function if exists public.fiscal_settings_get(jsonb);
drop function if exists private.fiscal_settings_json(private.fiscal_settings);
drop function if exists private.fiscal_transition(uuid,text,text);
drop function if exists private.fiscal_json(private.fiscal_documents);
drop function if exists private.fiscal_clave(timestamptz,text,text,smallint);
drop function if exists private.fiscal_consecutive(integer,integer,text,bigint);
drop function if exists private.fiscal_next_seq(uuid,text);
drop function if exists private.fiscal_type_code(text);
drop table if exists private.fiscal_documents;
drop table if exists private.fiscal_counters;
drop table if exists private.fiscal_settings;
