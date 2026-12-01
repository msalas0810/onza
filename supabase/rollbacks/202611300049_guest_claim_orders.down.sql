-- Reversión de 049. Los pedidos ya trasladados se quedan con la cuenta identificada.
drop function if exists public.claim_guest_orders(uuid,uuid);
