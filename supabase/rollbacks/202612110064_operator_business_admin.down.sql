do $$ declare t text; begin
 foreach t in array array['public.memberships','public.delivery_spots','public.venue_maps','public.venue_social_settings','private.product_stock'] loop
  execute format('drop trigger if exists zz_operator_audit on %s',t);
 end loop;
end $$;
drop function if exists private.operator_change_audit();
-- org_role, org_scope, org_venue_access y org_my: restaurar las definiciones de 202611280035 / 202611280037 / 202611300048 si hiciera falta.
