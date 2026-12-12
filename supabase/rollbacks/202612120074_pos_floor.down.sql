-- Revierte 074: borra el plano (posiciones, capacidad, mesero asignado y consumo mínimo). Las mesas (delivery_spots) no se tocan.
drop function if exists public.pos_spot_assign(jsonb);
drop function if exists public.pos_floor_save(jsonb);
drop function if exists public.pos_floor_get(jsonb);
drop table if exists private.pos_spot_plan;
