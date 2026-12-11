-- Revierte 071: borra marcas de asistencia y las RPC de asistencia y señales.
drop function if exists public.pos_loss_signals(jsonb);
drop function if exists public.pos_timesheet(jsonb);
drop function if exists public.pos_time_adjust(jsonb);
drop function if exists public.pos_clock_status(jsonb);
drop function if exists public.pos_clock(jsonb);
drop function if exists private.time_entry_json(private.time_entries);
drop table if exists private.time_entries;
