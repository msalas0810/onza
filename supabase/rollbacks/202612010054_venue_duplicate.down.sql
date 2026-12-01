-- Reversión de 054: quita la función de duplicar establecimientos. Los duplicados ya creados se conservan como cualquier otro local.
drop function if exists public.platform_venue_duplicate(jsonb);
