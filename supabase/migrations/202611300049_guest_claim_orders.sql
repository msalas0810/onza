-- 049 · Invitados que se registran. ADITIVA: una función solo de servidor.
-- Quien pide como invitado (sesión anónima de Supabase) y después entra con Google no pierde sus pedidos: el servidor, que ve a la vez
-- la sesión anónima vigente del navegador y la identidad de Google recién verificada, traslada esos pedidos a la cuenta identificada.
-- Los premios (monedas, XP, cashback) se calculan al entregar y exigen perfil, así que un pedido trasladado antes de entregarse
-- premia a la cuenta nueva y nunca a la sesión anónima.
-- Solo el rol de servicio la ejecuta. Defensas propias: el origen debe ser anónimo, el destino una cuenta personal (ni anónima ni del
-- equipo ni de una empresa) y nunca se mueve nada entre dos cuentas identificadas.
create function public.claim_guest_orders(p_guest uuid,p_user uuid) returns integer language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_guest is null or p_user is null or p_guest=p_user then return 0; end if;
 if not exists(select 1 from auth.users g where g.id=p_guest and coalesce(g.is_anonymous,false)) then raise exception 'NOT_AUTHORIZED'; end if;
 if not exists(select 1 from auth.users u where u.id=p_user and not coalesce(u.is_anonymous,false)) then raise exception 'NOT_AUTHORIZED'; end if;
 if exists(select 1 from public.memberships where user_id=p_user)
    or exists(select 1 from public.staff_accounts where user_id=p_user)
    or exists(select 1 from public.org_memberships where user_id=p_user) then raise exception 'NOT_AUTHORIZED'; end if;
 update public.orders set customer_id=p_user where customer_id=p_guest;
 get diagnostics n=row_count;
 return n;
end $$;
revoke execute on function public.claim_guest_orders(uuid,uuid) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant execute on function public.claim_guest_orders(uuid,uuid) to service_role;
 end if;
end $$;
