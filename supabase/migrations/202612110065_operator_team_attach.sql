-- 065 · El operador de plataforma puede dar de alta personal en cualquier local (paridad con el administrador del local).
-- La ruta /api/team ya autoriza a la persona con has_venue_access (que incluye al operador verificado); acá la defensa en profundidad
-- reconoce al operador por su cuenta registrada. Nadie más gana permisos: la condición nueva exige estar en private.platform_operators.
create or replace function public.team_attach(venue uuid, member uuid, member_name text, member_role text, actor uuid, fresh boolean)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare is_member boolean;marker boolean;
begin
  if member_role not in ('bartender','admin') then raise exception 'INVALID_ROLE'; end if;
  -- Defensa en profundidad: el actor debe ser administrador de este local, acceso interno de Onza o el operador de plataforma.
  if not exists(select 1 from public.memberships m where m.user_id=actor and (m.role='onza' or (m.venue_id=venue and m.role='admin')))
     and not exists(select 1 from private.platform_operators o join auth.users u on lower(u.email)=o.email where u.id=actor and o.role='super_admin')
  then raise exception 'NOT_AUTHORIZED'; end if;
  marker:=exists(select 1 from public.memberships m where m.user_id=member) or exists(select 1 from public.staff_accounts s where s.user_id=member);
  -- Un correo que ya es de una cuenta personal nunca se convierte ni se vincula (regla R1).
  if not fresh and not marker then raise exception 'CUSTOMER_EMAIL'; end if;
  is_member:=exists(select 1 from public.memberships where user_id=member and venue_id=venue);
  if is_member then raise exception 'ALREADY_MEMBER'; end if;
  insert into public.staff_accounts(user_id,display_name,must_change_password,created_by)
    values(member,btrim(member_name),fresh,actor) on conflict (user_id) do nothing;
  insert into public.memberships(user_id,venue_id,role) values(member,venue,member_role);
  insert into private.platform_events(actor_id,action,venue_id,metadata)
    values(actor,'team_attach',venue,jsonb_build_object('member',member,'role',member_role,'fresh',fresh));
  return jsonb_build_object('ok',true,'fresh',fresh);
end $$;
