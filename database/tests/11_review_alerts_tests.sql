-- Avisos por reseñas negativas (3 = advertencia, 5 = aviso de eliminación + caso para admin).
-- Se ejecuta después de 10_security_tests.sql (reutiliza sus usuarios y funciones auxiliares t.*).
\set ON_ERROR_STOP 1
SET client_min_messages = notice;

\set c1  '''11111111-1111-1111-1111-111111111111'''
\set c2  '''22222222-2222-2222-2222-222222222222'''
\set s1  '''33333333-3333-3333-3333-333333333333'''
\set s2  '''44444444-4444-4444-4444-444444444444'''
\set adm '''55555555-5555-5555-5555-555555555555'''

-- Servicios ya completados (los crea el servidor); el cliente c1 los reseñará con su sesión
CREATE OR REPLACE FUNCTION t.completed_request(p_spec UUID, p_n INT) RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE v UUID;
BEGIN
  INSERT INTO public.service_requests (folio, client_id, specialist_id, problem_title, problem_description,
    address_encrypted, client_zone_public, suggested_date, estimated_budget_mxn, status, completed_at)
  VALUES ('T-' || left(replace(p_spec::TEXT, '-', ''), 6) || '-' || p_n, '11111111-1111-1111-1111-111111111111', p_spec, 'Servicio de prueba ' || p_n,
    'Descripción larga de prueba ' || p_n, '\x00', 'Col. Prueba', 'Hoy', 500, 'completed', NOW())
  RETURNING id INTO v;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION t.review(p_req UUID, p_spec UUID, p_score INT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format($q$INSERT INTO public.verified_reviews (service_request_id, client_id, specialist_id,
    punctuality_score, quality_score, cleanliness_score, fair_price_score, comment_sanitized)
    VALUES (%L, '11111111-1111-1111-1111-111111111111', %L, %s, %s, %s, %s, 'Comentario de prueba de la reseña')$q$,
    p_req, p_spec, p_score, p_score, p_score, p_score);
END $$;

-- Siete servicios para s1 y cinco para s2 (todos con un delay mínimo en created_at para orden estable)
SELECT t.completed_request('33333333-3333-3333-3333-333333333333', n) FROM generate_series(1, 7) n;
SELECT t.completed_request('44444444-4444-4444-4444-444444444444', n) FROM generate_series(1, 5) n;

CREATE TEMP TABLE reqs AS
  SELECT specialist_id, id, row_number() OVER (PARTITION BY specialist_id ORDER BY folio) AS n
  FROM public.service_requests WHERE folio LIKE 'T-%';
GRANT SELECT ON reqs TO PUBLIC;

-- ---------------------------------------------------------------------------
-- Umbrales de s1
-- ---------------------------------------------------------------------------
BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 1), :s1, 1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 2), :s1, 2);
SELECT t.reset();
COMMIT;
SELECT t.eq('con 2 negativas NO hay aviso',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind LIKE 'review_%'$q$, '0');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 3), :s1, 5);
SELECT t.reset();
COMMIT;
SELECT t.eq('una reseña positiva NO cuenta como negativa',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind LIKE 'review_%'$q$, '0');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 4), :s1, 1);
SELECT t.reset();
COMMIT;
SELECT t.eq('la 3ª negativa genera la ADVERTENCIA',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind = 'review_warning'$q$, '1');
SELECT t.eq('todavía NO hay aviso de eliminación',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind = 'review_deletion_notice'$q$, '0');
SELECT t.eq('todavía NO hay caso para el administrador',
  $q$SELECT count(*)::TEXT FROM public.specialist_review_cases$q$, '0');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 5), :s1, 1);
SELECT t.reset();
COMMIT;
SELECT t.eq('la 4ª negativa no duplica la advertencia',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind = 'review_warning'$q$, '1');
SELECT t.eq('con 4 negativas aún no hay aviso de eliminación',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind = 'review_deletion_notice'$q$, '0');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 6), :s1, 1);
SELECT t.reset();
COMMIT;
SELECT t.eq('la 5ª negativa genera el AVISO DE ELIMINACIÓN',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind = 'review_deletion_notice'$q$, '1');
SELECT t.eq('el aviso dice que la cuenta será eliminada',
  $q$SELECT (title ILIKE '%será eliminada%')::TEXT FROM public.notifications WHERE kind = 'review_deletion_notice' AND user_id = '33333333-3333-3333-3333-333333333333'$q$, 'true');
SELECT t.eq('se abre 1 caso con 5 negativas',
  $q$SELECT negative_count::TEXT FROM public.specialist_review_cases WHERE specialist_id = '33333333-3333-3333-3333-333333333333'$q$, '5');
SELECT t.eq('el administrador recibe notificación del caso',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '55555555-5555-5555-5555-555555555555' AND kind = 'admin_review_case'$q$, '1');
SELECT t.eq('el caso quedó en la bitácora',
  $q$SELECT count(*)::TEXT FROM public.security_audit_logs WHERE event_type = 'SPECIALIST_REVIEW_CASE_OPENED'$q$, '1');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s1 AND n = 7), :s1, 2);
SELECT t.reset();
COMMIT;
SELECT t.eq('la 6ª negativa no duplica avisos ni casos',
  $q$SELECT (SELECT count(*) FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind LIKE 'review_%')::TEXT || '/' || (SELECT count(*) FROM public.specialist_review_cases)$q$, '2/1');
SELECT t.eq('el caso actualiza su contador a 6',
  $q$SELECT negative_count::TEXT FROM public.specialist_review_cases WHERE specialist_id = '33333333-3333-3333-3333-333333333333'$q$, '6');

-- ---------------------------------------------------------------------------
-- Privacidad y permisos de las notificaciones
-- ---------------------------------------------------------------------------
BEGIN;
SELECT t.as_user(:s1);
SELECT t.rows('el especialista ve sus 2 avisos', $q$SELECT id FROM public.notifications$q$, 2);
SELECT t.denied('no puede crear notificaciones',
  $q$INSERT INTO public.notifications (user_id, kind, title, body) VALUES ('33333333-3333-3333-3333-333333333333', 'x', 'x', 'x')$q$, 'permission denied');
SELECT t.denied('no puede borrar notificaciones', $q$DELETE FROM public.notifications$q$, 'permission denied');
SELECT t.denied('no puede editar notificaciones', $q$UPDATE public.notifications SET title = 'otro'$q$, 'permission denied');
SELECT t.rows('el especialista no ve los casos de revisión', $q$SELECT id FROM public.specialist_review_cases$q$, 0);
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:c1);
SELECT t.rows('un cliente no ve avisos de otros', $q$SELECT id FROM public.notifications$q$, 0);
SELECT t.reset();
SELECT t.as_anon();
SELECT t.denied('anon no lee notificaciones', $q$SELECT id FROM public.notifications$q$, 'permission denied');
SELECT t.reset();
SELECT t.as_user(:s1);
SELECT t.ok('el especialista marca sus avisos como leídos', $q$SELECT public.mark_notifications_read()$q$);
SELECT t.rows('ya no tiene avisos sin leer', $q$SELECT id FROM public.notifications WHERE read_at IS NULL$q$, 0);
SELECT t.reset();
COMMIT;
SELECT t.eq('mark_notifications_read no tocó avisos ajenos',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '55555555-5555-5555-5555-555555555555' AND read_at IS NULL$q$, '1');

-- ---------------------------------------------------------------------------
-- Administración de casos
-- ---------------------------------------------------------------------------
BEGIN;
SELECT t.as_user(:s1);
SELECT t.denied('el especialista no lista casos', $q$SELECT * FROM public.admin_list_review_cases()$q$, 'FORBIDDEN');
SELECT t.reset();
SELECT t.as_user(:c2);
SELECT t.denied('un cliente no lista casos', $q$SELECT * FROM public.admin_list_review_cases()$q$, 'FORBIDDEN');
SELECT t.reset();
COMMIT;

SELECT id AS case1 FROM public.specialist_review_cases WHERE specialist_id = :s1 \gset

BEGIN;
SELECT t.as_user(:s1);
SELECT t.denied('el especialista no puede resolver su propio caso',
  format($q$SELECT public.admin_resolve_review_case(%L, 'dismiss')$q$, :'case1'), 'FORBIDDEN');
SELECT t.reset();
SELECT t.as_user(:adm);
SELECT t.rows('el admin ve 1 caso abierto', $q$SELECT * FROM public.admin_list_review_cases()$q$, 1);
SELECT t.eq('el admin ve las reseñas negativas recientes (máx. 5)',
  $q$SELECT jsonb_array_length(recent_reviews)::TEXT FROM public.admin_list_review_cases()$q$, '5');
SELECT t.denied('dar de baja exige un motivo',
  format($q$SELECT public.admin_resolve_review_case(%L, 'suspend', '')$q$, :'case1'), 'motivo');
SELECT t.denied('acción inválida',
  format($q$SELECT public.admin_resolve_review_case(%L, 'borrar_todo', 'motivo largo')$q$, :'case1'), 'acción inválida');
SELECT t.reset();
COMMIT;

-- Caso de s2: descartar la alerta
BEGIN;
SELECT t.as_user(:c1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s2 AND n = 1), :s2, 1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s2 AND n = 2), :s2, 1);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s2 AND n = 3), :s2, 2);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s2 AND n = 4), :s2, 2);
SELECT t.review((SELECT id FROM reqs WHERE specialist_id = :s2 AND n = 5), :s2, 1);
SELECT t.reset();
COMMIT;
SELECT id AS case2 FROM public.specialist_review_cases WHERE specialist_id = :s2 \gset

BEGIN;
SELECT t.as_user(:adm);
SELECT t.rows('ahora el admin ve 2 casos', $q$SELECT * FROM public.admin_list_review_cases()$q$, 2);
SELECT t.ok('el admin descarta la alerta de s2',
  format($q$SELECT public.admin_resolve_review_case(%L, 'dismiss', 'Reseñas de un solo cliente')$q$, :'case2'));
SELECT t.denied('un caso resuelto no se resuelve otra vez',
  format($q$SELECT public.admin_resolve_review_case(%L, 'dismiss')$q$, :'case2'), 'CONFLICT');
SELECT t.reset();
COMMIT;
SELECT t.eq('s2 sigue activo tras descartar la alerta',
  $q$SELECT is_suspended::TEXT FROM public.users_profiles WHERE id = '44444444-4444-4444-4444-444444444444'$q$, 'false');
SELECT t.eq('s2 fue notificado de que su cuenta sigue activa',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '44444444-4444-4444-4444-444444444444' AND kind = 'review_case_dismissed'$q$, '1');

-- Baja de la cuenta de s1
BEGIN;
SELECT t.as_user(:adm);
SELECT t.ok('el admin da de baja a s1',
  format($q$SELECT public.admin_resolve_review_case(%L, 'suspend', 'Cinco reseñas negativas confirmadas')$q$, :'case1'));
SELECT t.reset();
COMMIT;
SELECT t.eq('s1 quedó suspendido',
  $q$SELECT is_suspended::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, 'true');
SELECT t.eq('se bloqueó el inicio de sesión de s1',
  $q$SELECT (banned_until = 'infinity')::TEXT FROM auth.users WHERE id = '33333333-3333-3333-3333-333333333333'$q$, 'true');
SELECT t.eq('s1 recibió el aviso de baja',
  $q$SELECT count(*)::TEXT FROM public.notifications WHERE user_id = '33333333-3333-3333-3333-333333333333' AND kind = 'account_suspended'$q$, '1');
SELECT t.eq('la baja quedó en la bitácora',
  $q$SELECT count(*)::TEXT FROM public.security_audit_logs WHERE event_type = 'SPECIALIST_ACCOUNT_SUSPENDED'$q$, '1');

BEGIN;
SELECT t.as_anon();
SELECT t.rows('s1 desapareció del directorio', $q$SELECT id FROM public.v_public_specialists_directory WHERE id = '33333333-3333-3333-3333-333333333333'$q$, 0);
SELECT t.rows('sus reseñas ya no son públicas', $q$SELECT id FROM public.v_public_reviews WHERE specialist_id = '33333333-3333-3333-3333-333333333333'$q$, 0);
SELECT t.reset();
COMMIT;

SELECT t.denied('no se pueden crear solicitudes para un especialista dado de baja',
  $q$INSERT INTO public.service_requests (folio, client_id, specialist_id, problem_title, problem_description, address_encrypted, client_zone_public, suggested_date, estimated_budget_mxn)
     VALUES ('T-BAJA', '11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 'Titulo largo', 'Descripción larga ok', '\x00', 'z', 'm', 500)$q$, 'no está disponible');

\echo ''
\echo '=== TODAS LAS PRUEBAS DE AVISOS POR RESEÑAS PASARON ==='

-- 09: el bucket público no se puede listar (las imágenes se sirven por URL pública)
INSERT INTO storage.objects (bucket_id, name) VALUES ('portfolios', '33333333-3333-3333-3333-333333333333/foto.jpg');
BEGIN;
SELECT t.as_anon();
SELECT t.rows('anon NO puede listar el bucket público de portafolios', $q$SELECT id FROM storage.objects WHERE bucket_id = 'portfolios'$q$, 0);
SELECT t.reset();
SELECT t.as_user('11111111-1111-1111-1111-111111111111');
SELECT t.rows('un cliente tampoco puede listar el bucket público', $q$SELECT id FROM storage.objects WHERE bucket_id = 'portfolios'$q$, 0);
SELECT t.reset();
COMMIT;
