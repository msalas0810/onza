-- Datos de la demo «Onza Demo»: TODO es ficticio (locales, empresas, menús, precios y coordenadas).
-- Se aplica DESPUÉS de supabase/seed.sql, con `npm run demo:reset` (base alojada de demo) o el simulador local.
-- No lo cargan las pruebas ni la CI: allí manda seed.sql. Idempotente.

-- Locales: barrios de San José con coordenadas aproximadas (inventadas para la demo, no son direcciones reales).
update public.venues set zone='Barrio Escalante', latitude=9.9356, longitude=-84.0641, demo_listed=true, open_state='open',
  hours='Mié a sáb · 17:00–01:00', eta_minutes=8, publication_status='published' where id='20000000-0000-4000-8000-000000000004';
update public.venues set zone='Barrio Amón', latitude=9.9391, longitude=-84.0746, demo_listed=true, open_state='open',
  hours='Jue a sáb · 19:00–02:00', eta_minutes=10, publication_status='published' where id='20000000-0000-4000-8000-000000000001';
update public.venues set zone='San Pedro', latitude=9.9331, longitude=-84.0508, demo_listed=true, open_state='open',
  hours='Todos los días · 16:00–00:00', eta_minutes=6, publication_status='published' where id='20000000-0000-4000-8000-000000000002';
update public.venues set zone='Los Yoses', latitude=9.9319, longitude=-84.0579, demo_listed=true, open_state='closed',
  hours='Vie y sáb · 22:00–03:00', eta_minutes=12, publication_status='published' where id='20000000-0000-4000-8000-000000000003';

-- Empresas: una con un local y otra con tres, para mostrar el panel multi-local.
insert into public.organizations(id,name,slug,legal_name,country,currency,contact_name,plan,is_demo,status)
values ('70000000-0000-4000-8000-000000000001','Grupo Picnic','grupo-picnic','Grupo Picnic (ficticio)','CR','CRC','Dueño de Picnic','premium',true,'active'),
       ('70000000-0000-4000-8000-000000000002','Norte Hospitality','norte-hospitality','Norte Hospitality (ficticio)','CR','CRC','Dueña de Norte','premium',true,'active')
on conflict(id) do nothing;
insert into private.organization_secrets(organization_id)
select id from public.organizations where id in ('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002')
on conflict do nothing;
update public.venues set organization_id='70000000-0000-4000-8000-000000000001' where id='20000000-0000-4000-8000-000000000004';
update public.venues set organization_id='70000000-0000-4000-8000-000000000002'
 where id in ('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003');

-- Ilustraciones de los productos existentes (archivos del repo en public/demo-products).
update public.products set image_url='/demo-products/cocktail.png' where name in ('Paloma','Margarita','Mojito','Spritz','Negroni') and venue_id in
 ('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000004') and image_url is null;
update public.products set image_url='/demo-products/highball.png' where name='Gin tonic' and image_url is null;
update public.products set image_url='/demo-products/beer.png' where name='Cerveza' and image_url is null;
update public.products set image_url='/demo-products/soft.png' where name in ('Soda cítrica','Limonada') and image_url is null;

-- Menú ampliado (ids fijos para que la semilla sea idempotente).
insert into public.categories(id,venue_id,label,position) values
 ('40000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000004','Shots',12),
 ('40000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000001','Vinos',13),
 ('40000000-0000-4000-8000-000000000012','20000000-0000-4000-8000-000000000003','Cocteles',14)
on conflict(id) do nothing;
insert into public.products(id,venue_id,category_id,name,description,price_minor,available,image_url) values
 ('30000000-0000-4000-8000-000000000101','20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000001','Margarita de maracuyá','Tequila, maracuyá y limón.',550000,true,'/demo-products/cocktail.png'),
 ('30000000-0000-4000-8000-000000000102','20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000001','Cacique sour','Guaro, limón y clara.',450000,true,'/demo-products/cocktail.png'),
 ('30000000-0000-4000-8000-000000000103','20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000002','Michelada','Cerveza, limón, sal y salsa.',350000,true,'/demo-products/beer.png'),
 ('30000000-0000-4000-8000-000000000104','20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000002','Cerveza artesanal','Pale ale de la casa.',400000,true,'/demo-products/beer.png'),
 ('30000000-0000-4000-8000-000000000105','20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000010','Shot de guaro','Con limón y sal.',200000,true,'/demo-products/shot.png'),
 ('30000000-0000-4000-8000-000000000106','20000000-0000-4000-8000-000000000004','40000000-0000-4000-8000-000000000003','Agua con gas','Botella de 500 ml.',150000,true,'/demo-products/soft.png'),
 ('30000000-0000-4000-8000-000000000107','20000000-0000-4000-8000-000000000001','c66615b8-674b-5d7a-bf13-c8d75ffeb0ca','Old fashioned','Bourbon, azúcar y bitters.',600000,true,'/demo-products/cocktail.png'),
 ('30000000-0000-4000-8000-000000000108','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000011','Copa de vino tinto','Malbec.',450000,true,'/demo-products/wine.png'),
 ('30000000-0000-4000-8000-000000000109','20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000011','Copa de vino blanco','Sauvignon blanc.',450000,true,'/demo-products/wine.png'),
 ('30000000-0000-4000-8000-000000000110','20000000-0000-4000-8000-000000000003','40000000-0000-4000-8000-000000000012','Espresso martini','Vodka, café y licor de café.',600000,true,'/demo-products/cocktail.png')
on conflict(id) do nothing;
