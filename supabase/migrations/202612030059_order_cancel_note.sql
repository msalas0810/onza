-- El motivo con el que el local rechaza o cancela un pedido llega a quien lo hizo. La barra ya lo escribía («El cliente ve el
-- motivo»), pero los eventos no son legibles directamente (021) y `order_view` no lo trae. ADITIVA (R4): una función nueva de solo
-- lectura; no cambia tablas, políticas ni firmas, y el frontend desplegado antes de esto sigue igual.
--
-- Alcance mínimo: solo el texto, solo de cancelaciones hechas por el equipo, y solo para quien ya puede leer ese pedido.
create function public.order_cancel_note(target uuid) returns text language sql stable security definer set search_path='' as $$
 select e.metadata->>'reason' from public.order_events e
 where e.order_id=target and e.type='cancel' and e.metadata->>'by'='staff' and private.can_read_order(target)
 order by e.created_at desc limit 1
$$;

revoke execute on function public.order_cancel_note(uuid) from public,anon;
grant execute on function public.order_cancel_note(uuid) to authenticated;
