-- «Nadie» también oculta ante las amistades. ADITIVA (R4): reemplaza una función con la misma firma y la misma forma de respuesta.
--
-- La privacidad «Quién ve tu avatar en un bar: Nadie» (030) ya ocultaba a la persona en la ficha del bar (venue_presence, 031),
-- pero social_overview (027) seguía diciendo a sus amistades en qué local estaba si el check-in era compartido. Desde aquí
-- las dos lecturas respetan lo mismo. Los permisos de la función no cambian (create or replace los conserva).

create or replace function public.social_overview() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=private.social_user();
begin
 return jsonb_build_object(
  'me',(select jsonb_build_object('username',p.username,'name',p.full_name) from public.profiles p where p.user_id=uid),
  'checkin',(select jsonb_build_object('venueId',v.id,'venueName',v.name,'venueSlug',v.slug,'expiresAt',c.expires_at,'share',c.share_with_friends)
     from public.venue_checkins c join public.venues v on v.id=c.venue_id
     where c.user_id=uid and c.ended_at is null and c.expires_at>now() order by c.created_at desc limit 1),
  'friends',coalesce((select jsonb_agg(jsonb_build_object(
      'id',o.user_id,'username',o.username,'name',split_part(o.full_name,' ',1),
      'venue',(select jsonb_build_object('name',v.name,'slug',v.slug,'expiresAt',c.expires_at)
         from public.venue_checkins c join public.venues v on v.id=c.venue_id
         where c.user_id=o.user_id and c.share_with_friends and c.ended_at is null and c.expires_at>now()
           and not exists(select 1 from private.avatar_profiles ap where ap.user_id=o.user_id and ap.presence='nobody')
         order by c.created_at desc limit 1)) order by o.username)
     from public.friendships f join public.profiles o on o.user_id=case when f.requester=uid then f.addressee else f.requester end
     where f.status='accepted' and uid in (f.requester,f.addressee)),'[]'::jsonb),
  'incoming',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'username',o.username,'name',split_part(o.full_name,' ',1)) order by f.created_at)
     from public.friendships f join public.profiles o on o.user_id=f.requester where f.addressee=uid and f.status='pending'),'[]'::jsonb),
  'outgoing',coalesce((select jsonb_agg(jsonb_build_object('id',o.user_id,'username',o.username) order by f.created_at)
     from public.friendships f join public.profiles o on o.user_id=f.addressee where f.requester=uid and f.status='pending'),'[]'::jsonb)
 );
end $$;
