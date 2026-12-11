-- Revierte 070: borra las declaraciones de conciliación y sus RPC. Los cobros de caja no se tocan.
drop function if exists public.pos_reconciliation(jsonb);
drop function if exists public.pos_settlement_record(jsonb);
drop function if exists private.pos_recorded(uuid,date,text);
drop table if exists private.pos_settlements;
