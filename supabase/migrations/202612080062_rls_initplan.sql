-- 062 · Políticas RLS que evalúan auth.uid()/auth.jwt() una vez por consulta, no una vez por fila.
-- Aviso «auth_rls_initplan» del asesor de rendimiento de Supabase (2026-12-08). Envolver la llamada en un
-- subselect la convierte en un InitPlan: Postgres la calcula una sola vez. El significado de cada política no cambia;
-- solo cambia el plan. Ver https://supabase.com/docs/guides/database/postgres/row-level-security#call-functions-with-select
-- orders_read es la más caliente: la usan la lista de pedidos del cliente y cada evento de Realtime.
-- Aditiva y reversible: ALTER POLICY conserva nombre, comando y roles.

alter policy own_membership on public.memberships
  using (user_id = (select auth.uid()) and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

alter policy orders_read on public.orders
  using (customer_id = (select auth.uid()) or private.is_staff(venue_id));

alter policy own_profile on public.profiles
  using (user_id = (select auth.uid()));

alter policy own_staff_account on public.staff_accounts
  using (user_id = (select auth.uid()));

alter policy org_memberships_read on public.org_memberships
  using (private.is_platform_operator() or user_id = (select auth.uid()) or private.org_has_role(organization_id, array['owner', 'admin']));
