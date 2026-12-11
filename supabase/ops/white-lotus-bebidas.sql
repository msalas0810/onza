-- Menú de bebidas de «White Lotus» (slug white-lotus-67, zona Tamarindo), base onza-dev.
-- Operación puntual, idempotente: se puede correr dos veces sin duplicar nada.
-- ATENCIÓN: los precios son de PRUEBA (₡, en céntimos: 250000 = ₡2.500). Los confirma el dueño
-- del local antes de cobrar de verdad (PEN-016). No son precios acordados con el local.

do $$
declare
  v uuid := '1f9e8a1d-40f1-414a-8f8b-1cf6a76d9711';
begin
  if not exists (select 1 from public.venues where id = v and slug = 'white-lotus-67') then
    raise exception 'VENUE_NOT_FOUND: white-lotus-67 no existe con ese id';
  end if;

  insert into public.categories(id, venue_id, label, position) values
    ('41000000-0000-4000-8000-000000000001', v, 'Cervezas', 1),
    ('41000000-0000-4000-8000-000000000002', v, 'Vinos', 2),
    ('41000000-0000-4000-8000-000000000003', v, 'Cócteles', 3),
    ('41000000-0000-4000-8000-000000000004', v, 'Sin alcohol', 4)
  on conflict (id) do nothing;

  insert into public.products(id, venue_id, category_id, name, description, price_minor, available, archived, version) values
    -- Cervezas
    ('42000000-0000-4000-8000-000000000001', v, '41000000-0000-4000-8000-000000000001', 'Cerveza nacional', 'Botella individual.', 250000, true, false, 1),
    ('42000000-0000-4000-8000-000000000002', v, '41000000-0000-4000-8000-000000000001', 'Cerveza importada', 'Botella individual.', 350000, true, false, 1),
    -- Vinos
    ('42000000-0000-4000-8000-000000000003', v, '41000000-0000-4000-8000-000000000002', 'Copa de vino tinto', 'Copa de la casa.', 380000, true, false, 1),
    ('42000000-0000-4000-8000-000000000004', v, '41000000-0000-4000-8000-000000000002', 'Copa de vino blanco', 'Copa de la casa.', 380000, true, false, 1),
    ('42000000-0000-4000-8000-000000000005', v, '41000000-0000-4000-8000-000000000002', 'Copa de espumoso', 'Copa de la casa.', 420000, true, false, 1),
    -- Cócteles
    ('42000000-0000-4000-8000-000000000006', v, '41000000-0000-4000-8000-000000000003', 'Mojito', 'Ron, menta, lima y soda.', 450000, true, false, 1),
    ('42000000-0000-4000-8000-000000000007', v, '41000000-0000-4000-8000-000000000003', 'Margarita', 'Tequila, cítricos y licor de naranja.', 450000, true, false, 1),
    ('42000000-0000-4000-8000-000000000008', v, '41000000-0000-4000-8000-000000000003', 'Piña colada', 'Ron, piña y coco.', 480000, true, false, 1),
    ('42000000-0000-4000-8000-000000000009', v, '41000000-0000-4000-8000-000000000003', 'Cuba libre', 'Ron, cola y lima.', 400000, true, false, 1),
    ('42000000-0000-4000-8000-000000000010', v, '41000000-0000-4000-8000-000000000003', 'Gin tonic', 'Gin y agua tónica.', 500000, true, false, 1),
    -- Sin alcohol
    ('42000000-0000-4000-8000-000000000011', v, '41000000-0000-4000-8000-000000000004', 'Agua mineral', 'Botella individual.', 150000, true, false, 1),
    ('42000000-0000-4000-8000-000000000012', v, '41000000-0000-4000-8000-000000000004', 'Refresco', 'Lata.', 180000, true, false, 1),
    ('42000000-0000-4000-8000-000000000013', v, '41000000-0000-4000-8000-000000000004', 'Limonada', 'Natural, con hierbabuena.', 200000, true, false, 1),
    ('42000000-0000-4000-8000-000000000014', v, '41000000-0000-4000-8000-000000000004', 'Jugo natural', 'Fruta de temporada.', 220000, true, false, 1),
    ('42000000-0000-4000-8000-000000000015', v, '41000000-0000-4000-8000-000000000004', 'Café espresso', 'Taza.', 160000, true, false, 1)
  on conflict (id) do nothing;
end $$;
