-- Costa Rica: ranking nacional de Juego. ADITIVA (R4): solo crea una función de lectura.
-- Privacidad: entra únicamente quien activó «Aparecer en el ranking de cada bar» (avatar_profiles.show_in_rankings,
-- apagado por defecto). Muestra la tarjeta pública del avatar y el valor; nunca pedidos, saldos ni ubicación.
-- Mismo criterio que venue_leaderboard y social_leaderboard_friends; no da XP ni monedas.
create function public.social_leaderboard_national(metric text default 'xp') returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=private.economy_user();
begin
 if metric not in ('xp','venues','achievements') then raise exception 'INVALID_INPUT'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('rank',x.rank,'me',x.user_id=uid,'value',x.value,'avatar',private.avatar_card(x.user_id)) order by x.rank)
  from (select s.user_id,s.value,rank() over(order by s.value desc) as rank from (
    select ap.user_id,
      case metric
        when 'xp' then coalesce((select t.xp from private.xp_totals t where t.user_id=ap.user_id),0)
        when 'venues' then (select count(*) from private.venue_visits v where v.user_id=ap.user_id)
        else (select count(*) from private.user_achievements a where a.user_id=ap.user_id)
      end as value
    from private.avatar_profiles ap where ap.show_in_rankings) s) x
  where x.rank<=50),'[]'::jsonb);
end $$;

revoke execute on function public.social_leaderboard_national(text) from public,anon;
grant execute on function public.social_leaderboard_national(text) to authenticated;
