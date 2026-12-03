-- La barra puede marcar un producto como agotado (o devolverlo) durante el servicio. ADITIVA (R4): una función nueva; no cambia
-- tablas, políticas ni firmas existentes, y el frontend desplegado antes de esto sigue igual.
--
-- Alcance a propósito mínimo: solo `available`. Precios, nombres, fotos y archivado siguen siendo de administración
-- (`onza_command`). Cualquier miembro del local puede (empleado o administrador), igual que ya puede pausar los pedidos.
-- Cada cambio queda en el historial de versiones del producto (disparador de la 053) con quién lo hizo.
create function public.bar_availability(input jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v uuid:=(input->>'venueId')::uuid;
 product public.products;
begin
 if v is null or not private.is_staff(v) then raise exception 'NOT_AUTHORIZED'; end if;
 if jsonb_typeof(input->'available') is distinct from 'boolean' then raise exception 'INVALID_INPUT'; end if;
 select * into product from public.products where id=(input->>'productId')::uuid and venue_id=v for update;
 if not found then raise exception 'RESOURCE_NOT_FOUND'; end if;
 if product.archived then raise exception 'PRODUCT_ARCHIVED'; end if;
 update public.products set available=(input->>'available')::boolean where id=product.id returning * into product;
 return to_jsonb(product);
end $$;

revoke execute on function public.bar_availability(jsonb) from public,anon;
grant execute on function public.bar_availability(jsonb) to authenticated;
