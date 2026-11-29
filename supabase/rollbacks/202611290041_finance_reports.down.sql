-- Reversión de 041: quita los informes de finanzas (solo lectura; no hay datos propios).
drop function if exists public.org_finance_report(jsonb);
drop function if exists public.venue_finance_report(uuid,date,date);
drop function if exists private.finance_report(uuid[],date,date);
drop function if exists private.order_redeemed_minor(uuid);
