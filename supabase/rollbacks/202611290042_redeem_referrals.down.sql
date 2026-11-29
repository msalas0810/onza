-- Reversión de 042. Los puntos canjeados y los premios de referidos ya registrados en los libros (de solo inserción) no se borran:
-- el cobro de los pedidos ya capturados no cambia. Si existen abonos «restore», se conserva el índice único relajado (recrear el
-- original fallaría con esos datos).
drop trigger if exists zz_referral_refund on private.payments;
drop trigger if exists referral_order_delivered on public.orders;
drop trigger if exists a_payment_ops_net_of_redeem on private.payment_operations;
drop trigger if exists a_payments_net_of_redeem on private.payments;
drop trigger if exists zz_loyalty_redeem_refund on private.payments;
drop trigger if exists zz_loyalty_redeem_release on public.orders;
drop function if exists public.economy_referral_settings_save(jsonb);
drop function if exists public.referral_apply(text);
drop function if exists public.referral_my();
drop function if exists public.loyalty_redeem_settings_save(jsonb);
drop function if exists public.loyalty_redeem_order(uuid,integer);
drop function if exists public.loyalty_redeem_preview(uuid,integer);
drop function if exists private.referral_on_refund();
drop function if exists private.referral_on_delivered();
drop function if exists private.payment_op_net_of_redeem();
drop function if exists private.payment_net_of_redeem();
drop function if exists private.loyalty_on_payment_refund();
drop function if exists private.loyalty_on_order_release();
drop function if exists private.loyalty_restore_redeem(uuid);
drop table if exists private.referrals;
drop table if exists private.referral_codes;
alter table public.economy_settings drop column if exists referral_referrer_coins,drop column if exists referral_referred_coins,
 drop column if exists referral_min_order_minor,drop column if exists referral_monthly_cap;
create or replace function private.order_redeemed_minor(p_order uuid) returns integer language sql stable security definer set search_path='' as $$
 select coalesce(-sum(l.points),0)::integer*100 from private.loyalty_ledger l where l.order_id=p_order and l.kind='redeem' $$;
alter table public.orders drop column if exists redeemed_minor;
alter table public.loyalty_programs drop column if exists redeem_enabled,drop column if exists redeem_max_percent;
drop index if exists private.loyalty_one_restore;
do $$ begin
 if not exists(select 1 from private.loyalty_ledger where kind='earn' and metadata ? 'restore') then
  drop index if exists private.loyalty_one_earn_per_bucket;
  create unique index loyalty_one_earn_per_bucket on private.loyalty_ledger(order_id,coalesce(campaign_id,'00000000-0000-0000-0000-000000000000'::uuid)) where kind='earn';
 end if;
end $$;
