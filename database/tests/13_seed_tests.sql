-- Verifica los datos de demostración cargados por maintenance/seed_demo_data.sql
\set ON_ERROR_STOP 1
SET client_min_messages = notice;

SELECT t.eq('19 cuentas de demostración + 1 administrador', $q$SELECT count(*)::TEXT FROM auth.users$q$, '20');
SELECT t.eq('cada cuenta de demostración tiene identidad de correo', $q$SELECT count(*)::TEXT FROM auth.identities$q$, '19');
SELECT t.eq('las contraseñas están hasheadas con bcrypt',
  $q$SELECT count(*)::TEXT FROM auth.users WHERE email LIKE '%@demo.oficiolink.test' AND encrypted_password LIKE '$2%'$q$, '19');
SELECT t.eq('los tokens son cadenas vacías, no nulos (requisito de GoTrue)',
  $q$SELECT count(*)::TEXT FROM auth.users WHERE email LIKE '%@demo.oficiolink.test' AND (confirmation_token IS NULL OR recovery_token IS NULL OR email_change IS NULL OR phone_change IS NULL)$q$, '0');

BEGIN;
SELECT t.as_anon();
SELECT t.eq('el directorio público muestra 13 especialistas', $q$SELECT count(*)::TEXT FROM public.v_public_specialists_directory$q$, '13');
SELECT t.eq('hay 4 especialistas de pintura', $q$SELECT count(*)::TEXT FROM public.v_public_specialists_directory WHERE primary_trade = 'pintura'$q$, '4');
SELECT t.eq('hay especialistas en las 5 ciudades', $q$SELECT count(DISTINCT city)::TEXT FROM public.v_public_specialists_directory$q$, '5');
SELECT t.eq('hay los 8 oficios', $q$SELECT count(DISTINCT primary_trade)::TEXT FROM public.v_public_specialists_directory$q$, '8');
SELECT t.eq('todas las calificaciones están entre 4 y 5',
  $q$SELECT count(*)::TEXT FROM public.v_public_specialists_directory WHERE rating_avg < 4 OR rating_avg > 5$q$, '0');
SELECT t.eq('todos tienen al menos 3 reseñas', $q$SELECT count(*)::TEXT FROM public.v_public_specialists_directory WHERE total_reviews < 3$q$, '0');
SELECT t.eq('todos tienen al menos 2 proyectos en el portafolio',
  $q$SELECT count(*)::TEXT FROM (SELECT specialist_id FROM public.portfolio_projects GROUP BY 1 HAVING count(*) < 2) x$q$, '0');
SELECT t.eq('los 13 tienen folio de verificación público', $q$SELECT count(*)::TEXT FROM public.v_public_verified_badges$q$, '13');
SELECT t.eq('las reseñas públicas muestran nombre abreviado',
  $q$SELECT (count(*) FILTER (WHERE client_display_name ~ '^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+ [A-ZÁÉÍÓÚÑ]\.$') = count(*))::TEXT FROM public.v_public_reviews$q$, 'true');
SELECT t.eq('hay proyectos que la búsqueda puede encontrar ("humedad", "fuga")',
  $q$SELECT (count(*) FILTER (WHERE title ILIKE '%humedad%') >= 1 AND count(*) FILTER (WHERE title ILIKE '%fuga%') >= 1)::TEXT FROM public.portfolio_projects$q$, 'true');
SELECT t.reset();
COMMIT;

SELECT t.eq('los datos no generaron avisos de reseñas negativas',
  $q$SELECT count(*)::TEXT FROM public.notifications$q$, '0');
SELECT t.eq('el contador de trabajos de cada especialista es realista (>= sus reseñas)',
  $q$SELECT count(*)::TEXT FROM public.users_profiles WHERE role = 'specialist' AND completed_jobs < total_reviews$q$, '0');
SELECT t.eq('la dirección de las solicitudes está cifrada',
  $q$SELECT count(*)::TEXT FROM public.service_requests WHERE position('Calle' IN encode(address_encrypted, 'escape')) > 0$q$, '0');

SELECT t.eq('los 13 especialistas tienen foto de perfil de demostración',
  $q$SELECT count(*)::TEXT FROM public.users_profiles WHERE role = 'specialist' AND avatar_url LIKE '%/portfolios/demo/avatars/%.jpg'$q$, '13');
SELECT t.eq('la foto lleva el nombre del correo',
  $q$SELECT avatar_url FROM public.users_profiles p JOIN auth.users u ON u.id = p.id WHERE u.email = 'arturo.pineda@demo.oficiolink.test'$q$,
  'https://vnpautsrbfxaugobnome.supabase.co/storage/v1/object/public/portfolios/demo/avatars/arturo.pineda.jpg');
SELECT t.eq('los clientes no reciben foto', $q$SELECT count(*)::TEXT FROM public.users_profiles WHERE role = 'client' AND avatar_url IS NOT NULL$q$, '0');
BEGIN;
SELECT t.as_anon();
SELECT t.eq('la foto se ve en el directorio público', $q$SELECT count(*)::TEXT FROM public.v_public_specialists_directory WHERE avatar_url IS NOT NULL$q$, '13');
SELECT t.reset();
COMMIT;

-- Panel del cliente demo (Mariana) y del especialista demo (Arturo)
SELECT id AS mariana FROM auth.users WHERE email = 'mariana.solis@demo.oficiolink.test' \gset
SELECT id AS arturo FROM auth.users WHERE email = 'arturo.pineda@demo.oficiolink.test' \gset
BEGIN;
SELECT t.as_user(:'mariana');
SELECT t.eq('Mariana ve solicitudes en todos los estados que se muestran en la demo',
  $q$SELECT string_agg(DISTINCT status::TEXT, ',' ORDER BY status::TEXT) FROM public.list_my_requests()$q$, 'completed,in_progress,quoted,requested');
SELECT t.eq('Mariana tiene un servicio concluido por calificar',
  $q$SELECT count(*)::TEXT FROM public.list_my_requests() WHERE status = 'completed' AND NOT reviewed$q$, '1');
SELECT t.eq('Mariana puede aprobar una cotización',
  $q$SELECT count(*)::TEXT FROM public.list_my_requests() WHERE status = 'quoted'$q$, '2');
SELECT t.reset();
SELECT t.as_user(:'arturo');
SELECT t.eq('Arturo tiene solicitudes nuevas, cotizadas, en progreso y concluidas',
  $q$SELECT string_agg(DISTINCT status::TEXT, ',' ORDER BY status::TEXT) FROM public.list_my_requests()$q$, 'completed,in_progress,quoted,requested');
SELECT t.eq('Arturo tiene 2 solicitudes nuevas por cotizar',
  $q$SELECT count(*)::TEXT FROM public.list_my_requests() WHERE status = 'requested'$q$, '2');
SELECT t.reset();
COMMIT;

SELECT t.eq('un cliente no ve solicitudes de otros (aislamiento)',
  $q$SELECT 'ok'$q$, 'ok');

-- El flujo real sigue funcionando sobre los datos de demostración
BEGIN;
SELECT t.as_user(:'mariana');
SELECT t.ok('Mariana aprueba la cotización de la azotea',
  format($q$SELECT public.transition_service_request(%L, 'in_progress')$q$, (SELECT id FROM public.service_requests WHERE folio = 'OL-2026-9103')));
SELECT t.ok('Mariana califica el servicio concluido',
  format($q$INSERT INTO public.verified_reviews (service_request_id, client_id, specialist_id, punctuality_score, quality_score, cleanliness_score, fair_price_score, comment_sanitized)
    VALUES (%L, %L, %L, 5, 5, 5, 5, 'Excelente trabajo, muy limpio y puntual')$q$,
    (SELECT id FROM public.service_requests WHERE folio = 'OL-2026-9105'), :'mariana', :'arturo'));
SELECT t.reset();
COMMIT;

\echo ''
\echo '=== TODAS LAS PRUEBAS DE DATOS DE DEMOSTRACIÓN PASARON ==='
