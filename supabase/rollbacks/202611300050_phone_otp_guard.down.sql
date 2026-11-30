-- Reversión de 050.
drop function if exists public.otp_guard(text,text,text);
drop table if exists private.otp_requests;
