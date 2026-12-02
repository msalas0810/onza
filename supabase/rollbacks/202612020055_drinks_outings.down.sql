-- Reversión de 055: quita el contador de drinks y las salidas (borra sus registros). No toca pedidos ni pagos.
drop function if exists public.outings_list(),public.outing_vote(uuid,uuid),public.outing_rsvp(uuid,text),public.outing_create(jsonb),
 public.drinks_friends(),public.drinks_share(boolean),public.drinks_exclude(uuid,boolean),public.drinks_delete(uuid),public.drinks_edit(uuid,jsonb),
 public.drinks_add(jsonb),public.drinks_overview();
drop function if exists private.drink_input(jsonb,uuid),private.drink_shares(uuid),private.drink_totals(uuid,date,uuid),private.drink_rows(uuid),
 private.drink_day(timestamptz),private.drink_kind_of(text,text);
drop table if exists private.outing_votes,private.outing_members,private.outing_venues,private.drink_logs,private.outings,
 private.drink_settings,private.drink_order_exclusions;
