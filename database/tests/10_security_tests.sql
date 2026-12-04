-- Pruebas de seguridad de la base de datos. Cualquier FAIL aborta con error.
\set ON_ERROR_STOP 1
SET client_min_messages = notice;

CREATE SCHEMA IF NOT EXISTS t;
GRANT USAGE ON SCHEMA t TO PUBLIC;

CREATE OR REPLACE FUNCTION t.as_user(p_uid UUID, p_role TEXT DEFAULT 'authenticated') RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', p_role)::TEXT, TRUE);
  EXECUTE format('SET LOCAL ROLE %I', p_role);
END $$;

CREATE OR REPLACE FUNCTION t.as_anon() RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::TEXT, TRUE);
  EXECUTE 'SET LOCAL ROLE anon';
END $$;

CREATE OR REPLACE FUNCTION t.reset() RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims', '', TRUE);
END $$;

-- Debe fallar con un error que cumpla el patrón
CREATE OR REPLACE FUNCTION t.denied(p_label TEXT, p_sql TEXT, p_pattern TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF sqlerrm !~* p_pattern THEN
      RAISE EXCEPTION 'FAIL  %: error inesperado: %', p_label, sqlerrm;
    END IF;
    RAISE NOTICE 'PASS  %', p_label;
    RETURN;
  END;
  RAISE EXCEPTION 'FAIL  %: debía fallar y se ejecutó', p_label;
END $$;

-- Debe devolver exactamente n filas
CREATE OR REPLACE FUNCTION t.rows(p_label TEXT, p_sql TEXT, p_expected INT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE n INT;
BEGIN
  EXECUTE 'SELECT count(*) FROM (' || p_sql || ') x' INTO n;
  IF n <> p_expected THEN RAISE EXCEPTION 'FAIL  %: esperaba % filas y hubo %', p_label, p_expected, n; END IF;
  RAISE NOTICE 'PASS  %', p_label;
END $$;

-- Ejecuta DML y verifica filas afectadas
CREATE OR REPLACE FUNCTION t.affected(p_label TEXT, p_sql TEXT, p_expected INT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE n INT;
BEGIN
  EXECUTE p_sql;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> p_expected THEN RAISE EXCEPTION 'FAIL  %: afectó % filas, esperaba %', p_label, n, p_expected; END IF;
  RAISE NOTICE 'PASS  %', p_label;
END $$;

CREATE OR REPLACE FUNCTION t.ok(p_label TEXT, p_sql TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE NOTICE 'PASS  %', p_label;
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'FAIL  %: %', p_label, sqlerrm;
END $$;

CREATE OR REPLACE FUNCTION t.eq(p_label TEXT, p_sql TEXT, p_expected TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  EXECUTE p_sql INTO v;
  IF v IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'FAIL  %: esperaba [%] y fue [%]', p_label, p_expected, v; END IF;
  RAISE NOTICE 'PASS  %', p_label;
END $$;

-- ---------------------------------------------------------------------------
-- Datos base (se crean como el servidor: sin sesión de usuario)
-- ---------------------------------------------------------------------------
INSERT INTO vault.secrets (name, secret) VALUES ('pii_master_key', 'a3f1c9d27b8e4f60a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718');

\set c1  '''11111111-1111-1111-1111-111111111111'''
\set c2  '''22222222-2222-2222-2222-222222222222'''
\set s1  '''33333333-3333-3333-3333-333333333333'''
\set s2  '''44444444-4444-4444-4444-444444444444'''
\set adm '''55555555-5555-5555-5555-555555555555'''
\set evl '''66666666-6666-6666-6666-666666666666'''

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  (:c1,  'c1@t.mx',  '{"full_name":"Cliente Uno"}'),
  (:c2,  'c2@t.mx',  '{"full_name":"Cliente Dos"}'),
  (:s1,  's1@t.mx',  '{"full_name":"Roberto Especialista","role":"specialist","city":"CDMX"}'),
  (:s2,  's2@t.mx',  '{"full_name":"Elena Especialista","role":"specialist"}'),
  (:adm, 'adm@t.mx', '{"full_name":"Admin Real"}'),
  (:evl, 'evl@t.mx', '{"full_name":"Atacante","role":"admin"}');
UPDATE public.users_profiles SET role = 'admin' WHERE id = :adm;  -- alta de admin: solo por SQL del servidor

-- ===========================================================================
-- 1. ALTA DE USUARIOS Y ESCALADA DE PRIVILEGIOS
-- ===========================================================================
SELECT t.eq('registro con role=admin en metadata se degrada a client',
  $q$SELECT role::TEXT FROM public.users_profiles WHERE id = '66666666-6666-6666-6666-666666666666'$q$, 'client');
SELECT t.eq('registro como especialista funciona',
  $q$SELECT role::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, 'specialist');
SELECT t.eq('especialista nuevo NO está verificado',
  $q$SELECT is_identity_verified::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, 'false');

BEGIN;
SELECT t.as_user(:evl);
SELECT t.denied('insertar perfil propio directo (role admin) está bloqueado',
  $q$INSERT INTO public.users_profiles (id, full_name, role, is_identity_verified) VALUES (gen_random_uuid(), 'Falso Admin', 'admin', TRUE)$q$, 'permission denied|row-level');
SELECT t.denied('cambiar mi propio role',
  $q$UPDATE public.users_profiles SET role = 'admin' WHERE id = '66666666-6666-6666-6666-666666666666'$q$, 'permission denied|MASS_ASSIGNMENT');
SELECT t.denied('autoverificarme',
  $q$UPDATE public.users_profiles SET is_identity_verified = TRUE WHERE id = '66666666-6666-6666-6666-666666666666'$q$, 'permission denied|MASS_ASSIGNMENT');
SELECT t.denied('inflar mi reputación',
  $q$UPDATE public.users_profiles SET rating_avg = 5, total_reviews = 9999 WHERE id = '66666666-6666-6666-6666-666666666666'$q$, 'permission denied|MASS_ASSIGNMENT');
SELECT t.denied('escribir teléfono cifrado directo',
  $q$UPDATE public.users_profiles SET phone_masked = 'x' WHERE id = '66666666-6666-6666-6666-666666666666'$q$, 'permission denied|MASS_ASSIGNMENT');
SELECT t.ok('editar mi biografía sí está permitido',
  $q$UPDATE public.users_profiles SET bio = 'Hola' WHERE id = '66666666-6666-6666-6666-666666666666'$q$);
SELECT t.affected('no puedo editar el perfil de otro',
  $q$UPDATE public.users_profiles SET bio = 'hack' WHERE id = '11111111-1111-1111-1111-111111111111'$q$, 0);
SELECT t.denied('el atacante no puede leer logs de auditoría ni siquiera con SELECT',
  $q$INSERT INTO public.security_audit_logs (event_type) VALUES ('FORJADO')$q$, 'permission denied');
SELECT t.rows('el atacante (no admin) no ve la bitácora',
  $q$SELECT 1 FROM public.security_audit_logs$q$, 0);
SELECT t.reset();
COMMIT;

-- ===========================================================================
-- 2. PRIVACIDAD DE DATOS PÚBLICOS
-- ===========================================================================
BEGIN;
SELECT t.as_anon();
SELECT t.denied('anon no lee phone_encrypted',
  $q$SELECT phone_encrypted FROM public.users_profiles$q$, 'permission denied');
SELECT t.denied('anon no puede hacer SELECT *',
  $q$SELECT * FROM public.users_profiles$q$, 'permission denied');
SELECT t.rows('anon no ve especialistas sin verificar',
  $q$SELECT id FROM public.users_profiles WHERE role = 'specialist'$q$, 0);
SELECT t.denied('anon no lee solicitudes',
  $q$SELECT id FROM public.service_requests$q$, 'permission denied');
SELECT t.denied('anon no lee identidades',
  $q$SELECT id FROM public.identity_verifications$q$, 'permission denied');
SELECT t.reset();
COMMIT;

SELECT t.eq('funciones heredadas con llave del cliente fueron eliminadas',
  $q$SELECT count(*)::TEXT FROM pg_proc WHERE proname IN ('encrypt_pii_aes256','decrypt_pii_aes256','hash_password_bcrypt_12','record_login_attempt')$q$, '0');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.denied('el cliente no puede ejecutar funciones privadas de cifrado',
  $q$SELECT private.decrypt_pii('\x00'::BYTEA)$q$, 'permission denied');
SELECT t.denied('el cliente no puede leer la llave maestra',
  $q$SELECT private.pii_key()$q$, 'permission denied');
SELECT t.denied('el cliente no lee el Vault',
  $q$SELECT * FROM vault.decrypted_secrets$q$, 'permission denied');
SELECT t.reset();
COMMIT;

-- Bitácora inmutable (incluso para el servidor)
SELECT private.log_event('PRUEBA', 'INFO', 'tests', 'x');
SELECT t.denied('la bitácora no se puede modificar',
  $q$UPDATE public.security_audit_logs SET severity = 'INFO'$q$, 'AUDIT_IMMUTABLE');
SELECT t.denied('la bitácora no se puede borrar',
  $q$DELETE FROM public.security_audit_logs$q$, 'AUDIT_IMMUTABLE');

-- ===========================================================================
-- 3. VERIFICACIÓN DE IDENTIDAD (flujo completo)
-- ===========================================================================
BEGIN;
SELECT t.as_user(:s1);
SELECT t.ok('especialista registra su oficio',
  $q$INSERT INTO public.specialist_trades (specialist_id, trade_category_id, years_experience, base_diagnostic_fee_mxn)
     VALUES ('33333333-3333-3333-3333-333333333333', 'electricidad', 10, 450)$q$);
SELECT t.ok('especialista sube INE frente', $q$INSERT INTO storage.objects (bucket_id, name) VALUES ('identity-docs', '33333333-3333-3333-3333-333333333333/front.jpg')$q$);
SELECT t.ok('especialista sube INE reverso', $q$INSERT INTO storage.objects (bucket_id, name) VALUES ('identity-docs', '33333333-3333-3333-3333-333333333333/back.jpg')$q$);
SELECT t.denied('no puede subir a carpeta ajena',
  $q$INSERT INTO storage.objects (bucket_id, name) VALUES ('identity-docs', '44444444-4444-4444-4444-444444444444/front.jpg')$q$, 'row-level security');
SELECT t.denied('enviar verificación con solo 2 de 3 archivos',
  $q$SELECT public.submit_identity_verification('33333333-3333-3333-3333-333333333333/front.jpg','33333333-3333-3333-3333-333333333333/back.jpg','33333333-3333-3333-3333-333333333333/selfie.jpg',repeat('a',64),'MOLR800101HDFRRB09','MNLRRB80010109H100')$q$, 'archivos deben estar subidos');
SELECT t.ok('especialista sube selfie', $q$INSERT INTO storage.objects (bucket_id, name) VALUES ('identity-docs', '33333333-3333-3333-3333-333333333333/selfie.jpg')$q$);
SELECT t.denied('CURP inválida rechazada',
  $q$SELECT public.submit_identity_verification('33333333-3333-3333-3333-333333333333/front.jpg','33333333-3333-3333-3333-333333333333/back.jpg','33333333-3333-3333-3333-333333333333/selfie.jpg',repeat('a',64),'INVALIDA','MNLRRB80010109H100')$q$, 'CURP inválida');
SELECT t.denied('hash inválido rechazado',
  $q$SELECT public.submit_identity_verification('33333333-3333-3333-3333-333333333333/front.jpg','33333333-3333-3333-3333-333333333333/back.jpg','33333333-3333-3333-3333-333333333333/selfie.jpg','zz','MOLR800101HDFRRB09','MNLRRB80010109H100')$q$, 'hash');
SELECT t.denied('rutas de otra persona rechazadas',
  $q$SELECT public.submit_identity_verification('44444444-4444-4444-4444-444444444444/front.jpg','33333333-3333-3333-3333-333333333333/back.jpg','33333333-3333-3333-3333-333333333333/selfie.jpg',repeat('a',64),'MOLR800101HDFRRB09','MNLRRB80010109H100')$q$, 'fuera de tu carpeta');
SELECT t.ok('envío válido de verificación',
  $q$SELECT public.submit_identity_verification('33333333-3333-3333-3333-333333333333/front.jpg','33333333-3333-3333-3333-333333333333/back.jpg','33333333-3333-3333-3333-333333333333/selfie.jpg',repeat('a',64),'MOLR800101HDFRRB09','MNLRRB80010109H100')$q$);
SELECT t.denied('no se puede enviar dos veces',
  $q$SELECT public.submit_identity_verification('33333333-3333-3333-3333-333333333333/front.jpg','33333333-3333-3333-3333-333333333333/back.jpg','33333333-3333-3333-3333-333333333333/selfie.jpg',repeat('a',64),'MOLR800101HDFRRB09','MNLRRB80010109H100')$q$, 'CONFLICT');
SELECT t.rows('el especialista ve su propio estado', $q$SELECT id FROM public.identity_verifications$q$, 1);
SELECT t.denied('el especialista no lee los datos cifrados',
  $q$SELECT document_metadata_encrypted FROM public.identity_verifications$q$, 'permission denied');
SELECT t.denied('el especialista no puede aprobarse a sí mismo',
  $q$SELECT public.review_identity_verification((SELECT id FROM public.identity_verifications LIMIT 1), TRUE)$q$, 'FORBIDDEN');
SELECT t.denied('el especialista no puede actualizar la tabla de verificación',
  $q$UPDATE public.identity_verifications SET status = 'approved'$q$, 'permission denied');
SELECT t.denied('el especialista no ve la cola de administración',
  $q$SELECT * FROM public.admin_identity_review_queue()$q$, 'FORBIDDEN');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:c1);
SELECT t.denied('un cliente no puede enviar verificación',
  $q$SELECT public.submit_identity_verification('11111111-1111-1111-1111-111111111111/a.jpg','11111111-1111-1111-1111-111111111111/b.jpg','11111111-1111-1111-1111-111111111111/c.jpg',repeat('a',64),'MOLR800101HDFRRB09','MNLRRB80010109H100')$q$, 'FORBIDDEN');
SELECT t.rows('otro usuario no ve identidades ajenas', $q$SELECT id FROM public.identity_verifications$q$, 0);
SELECT t.rows('un cliente no ve documentos de identidad en Storage', $q$SELECT id FROM storage.objects WHERE bucket_id = 'identity-docs'$q$, 0);
SELECT t.denied('un cliente no sube a identity-docs',
  $q$INSERT INTO storage.objects (bucket_id, name) VALUES ('identity-docs', '11111111-1111-1111-1111-111111111111/x.jpg')$q$, 'row-level security');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:adm);
SELECT t.rows('admin ve 1 verificación pendiente', $q$SELECT * FROM public.admin_identity_review_queue()$q$, 1);
SELECT t.eq('admin ve la CURP descifrada', $q$SELECT curp FROM public.admin_identity_review_queue()$q$, 'MOLR800101HDFRRB09');
SELECT t.rows('admin ve los 3 documentos en Storage', $q$SELECT id FROM storage.objects WHERE bucket_id = 'identity-docs'$q$, 3);
SELECT t.denied('rechazar sin motivo',
  $q$SELECT public.review_identity_verification((SELECT id FROM public.identity_verifications LIMIT 1), FALSE, '')$q$, 'motivo');
SELECT t.ok('admin aprueba',
  $q$SELECT public.review_identity_verification((SELECT id FROM public.identity_verifications LIMIT 1), TRUE)$q$);
SELECT t.denied('no se puede resolver dos veces',
  $q$SELECT public.review_identity_verification((SELECT id FROM public.identity_verifications LIMIT 1), TRUE)$q$, 'CONFLICT');
SELECT t.reset();
COMMIT;

SELECT t.eq('al aprobar, el perfil queda verificado',
  $q$SELECT is_identity_verified::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, 'true');
SELECT t.eq('la aprobación quedó en la bitácora',
  $q$SELECT count(*)::TEXT FROM public.security_audit_logs WHERE event_type = 'identity_verifications_UPDATE'$q$, '1');

BEGIN;
SELECT t.as_anon();
SELECT t.rows('anon ya ve al especialista verificado en el directorio',
  $q$SELECT id FROM public.v_public_specialists_directory$q$, 1);
SELECT t.rows('el directorio no incluye al no verificado',
  $q$SELECT id FROM public.v_public_specialists_directory WHERE id = '44444444-4444-4444-4444-444444444444'$q$, 0);
SELECT t.reset();
COMMIT;

-- Rechazo y reenvío
INSERT INTO public.specialist_trades (specialist_id, trade_category_id) VALUES ('44444444-4444-4444-4444-444444444444', 'plomeria');
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('identity-docs', '44444444-4444-4444-4444-444444444444/f.jpg'),
  ('identity-docs', '44444444-4444-4444-4444-444444444444/b.jpg'),
  ('identity-docs', '44444444-4444-4444-4444-444444444444/s.jpg');
BEGIN;
SELECT t.as_user(:s2);
SELECT t.ok('s2 envía verificación',
  $q$SELECT public.submit_identity_verification('44444444-4444-4444-4444-444444444444/f.jpg','44444444-4444-4444-4444-444444444444/b.jpg','44444444-4444-4444-4444-444444444444/s.jpg',repeat('b',64),'GAHE850505MDFRRL07','GRHRLN85050509M200')$q$);
SELECT t.reset();
SELECT t.as_user(:adm);
SELECT t.ok('admin rechaza con motivo',
  $q$SELECT public.review_identity_verification((SELECT id FROM public.identity_verifications WHERE specialist_id = '44444444-4444-4444-4444-444444444444'), FALSE, 'La selfie está borrosa')$q$);
SELECT t.reset();
SELECT t.as_user(:s2);
SELECT t.eq('s2 ve el motivo del rechazo',
  $q$SELECT rejection_reason FROM public.identity_verifications$q$, 'La selfie está borrosa');
SELECT t.ok('s2 puede reenviar tras un rechazo',
  $q$SELECT public.submit_identity_verification('44444444-4444-4444-4444-444444444444/f.jpg','44444444-4444-4444-4444-444444444444/b.jpg','44444444-4444-4444-4444-444444444444/s.jpg',repeat('c',64),'GAHE850505MDFRRL07','GRHRLN85050509M200')$q$);
SELECT t.eq('al reenviar vuelve a pendiente', $q$SELECT status::TEXT FROM public.identity_verifications$q$, 'pending');
SELECT t.reset();
COMMIT;

-- ===========================================================================
-- 4. SOLICITUDES DE SERVICIO
-- ===========================================================================
INSERT INTO storage.objects (bucket_id, name) VALUES ('request-photos', '11111111-1111-1111-1111-111111111111/p1.jpg');

BEGIN;
SELECT t.as_user(:c1);
SELECT t.denied('solicitud a especialista NO verificado',
  $q$SELECT * FROM public.create_service_request('44444444-4444-4444-4444-444444444444','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '1 day',2500,ARRAY[]::TEXT[])$q$, 'no está verificado');
SELECT t.denied('teléfono inválido',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','123',NOW() + INTERVAL '1 day',2500,ARRAY[]::TEXT[])$q$, 'teléfono');
SELECT t.denied('presupuesto absurdo',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '1 day',-5,ARRAY[]::TEXT[])$q$, 'presupuesto');
SELECT t.denied('foto de otra carpeta',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '1 day',2500,ARRAY['99999999-9999-9999-9999-999999999999/x.jpg'])$q$, 'fuera de tu carpeta');
SELECT t.denied('fecha en el pasado rechazada',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() - INTERVAL '2 days',2500,ARRAY[]::TEXT[])$q$, 'fecha y hora');
SELECT t.denied('fecha a más de un año rechazada',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '2 years',2500,ARRAY[]::TEXT[])$q$, 'fecha y hora');
SELECT t.denied('ubicación fuera de México rechazada',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '1 day',2500,ARRAY[]::TEXT[],40.4168,-3.7038)$q$, 'dentro de México');
SELECT t.denied('latitud sin longitud rechazada',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '1 day',2500,ARRAY[]::TEXT[],19.39,NULL)$q$, 'latitud y longitud');
SELECT t.ok('cliente crea solicitud válida',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla eléctrica','Se va la luz al usar el horno','proximos_dias','Col. Del Valle','Calle Uno 123, CDMX','5512345678',NOW() + INTERVAL '1 day',2500,ARRAY['11111111-1111-1111-1111-111111111111/p1.jpg'],19.3910,-99.1570)$q$);
SELECT t.denied('INSERT directo en service_requests',
  $q$INSERT INTO public.service_requests (folio, client_id, specialist_id, problem_title, problem_description, address_encrypted, client_zone_public, suggested_date, estimated_budget_mxn) VALUES ('X','11111111-1111-1111-1111-111111111111','33333333-3333-3333-3333-333333333333','Titulo largo','Descripción larga ok','\x00','z','m',500)$q$, 'permission denied');
SELECT t.denied('UPDATE directo de estado',
  $q$UPDATE public.service_requests SET status = 'completed'$q$, 'permission denied');
SELECT t.denied('el cliente no lee la columna cifrada',
  $q$SELECT address_encrypted FROM public.service_requests$q$, 'permission denied');
SELECT t.denied('el cliente no puede cotizar su propia solicitud',
  $q$SELECT public.transition_service_request((SELECT id FROM public.service_requests LIMIT 1), 'quoted', 100, 'x')$q$, 'INVALID_TRANSITION');
SELECT t.denied('el cliente no puede saltar a completado',
  $q$SELECT public.transition_service_request((SELECT id FROM public.service_requests LIMIT 1), 'completed')$q$, 'INVALID_TRANSITION');
SELECT t.reset();
COMMIT;

SELECT t.eq('la dirección está cifrada en disco',
  $q$SELECT (position('Calle Uno' IN encode(address_encrypted, 'escape')) = 0)::TEXT FROM public.service_requests$q$, 'true');
SELECT t.eq('la ubicación está cifrada en disco',
  $q$SELECT (position('19.391' IN encode(location_encrypted, 'escape')) = 0)::TEXT FROM public.service_requests WHERE location_encrypted IS NOT NULL LIMIT 1$q$, 'true');
SELECT t.eq('la fecha sugerida quedó como timestamp real',
  $q$SELECT (suggested_at > NOW())::TEXT FROM public.service_requests ORDER BY created_at LIMIT 1$q$, 'true');
SELECT t.eq('el teléfono está cifrado en disco',
  $q$SELECT (position('5512345678' IN encode(client_phone_encrypted, 'escape')) = 0)::TEXT FROM public.service_requests$q$, 'true');

SELECT id AS req1 FROM public.service_requests ORDER BY created_at LIMIT 1 \gset

BEGIN;
SELECT t.as_user(:c2);
SELECT t.rows('otro cliente no ve la solicitud (anti-IDOR)', $q$SELECT id FROM public.service_requests$q$, 0);
SELECT t.denied('otro cliente no puede cancelar solicitud ajena',
  format($q$SELECT public.transition_service_request(%L, 'cancelled')$q$, :'req1'), 'FORBIDDEN');
SELECT t.denied('otro cliente no obtiene la dirección',
  format($q$SELECT * FROM public.get_request_contact(%L)$q$, :'req1'), 'FORBIDDEN');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:s1);
SELECT t.rows('el especialista sí ve la solicitud', $q$SELECT id FROM public.service_requests$q$, 1);
SELECT t.denied('especialista NO ve la dirección antes de aprobar',
  format($q$SELECT * FROM public.get_request_contact(%L)$q$, :'req1'), 'FORBIDDEN');
SELECT t.denied('especialista no puede completar sin aprobación',
  format($q$SELECT public.transition_service_request(%L, 'completed')$q$, :'req1'), 'INVALID_TRANSITION');
SELECT t.denied('cotización con monto inválido',
  format($q$SELECT public.transition_service_request(%L, 'quoted', 5, 'x')$q$, :'req1'), 'monto');
SELECT t.ok('especialista cotiza',
  format($q$SELECT public.transition_service_request(%L, 'quoted', 2800, 'Incluye mano de obra y garantía')$q$, :'req1'));
SELECT t.denied('el especialista no puede aprobar su propia cotización',
  format($q$SELECT public.transition_service_request(%L, 'in_progress')$q$, :'req1'), 'INVALID_TRANSITION');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:c1);
SELECT t.eq('el cliente ve el monto cotizado',
  $q$SELECT quoted_amount_mxn::TEXT FROM public.service_requests$q$, '2800.00');
SELECT t.ok('el cliente aprueba la cotización',
  format($q$SELECT public.transition_service_request(%L, 'in_progress')$q$, :'req1'));
SELECT t.eq('el cliente obtiene su ubicación descifrada',
  format($q$SELECT lat::TEXT || ',' || lng::TEXT FROM public.get_request_contact(%L)$q$, :'req1'), '19.391000,-99.157000');
SELECT t.eq('el cliente obtiene su dirección descifrada',
  format($q$SELECT address FROM public.get_request_contact(%L)$q$, :'req1'), 'Calle Uno 123, CDMX');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:s1);
SELECT t.eq('con trabajo aprobado el especialista obtiene la dirección',
  format($q$SELECT address FROM public.get_request_contact(%L)$q$, :'req1'), 'Calle Uno 123, CDMX');
SELECT t.eq('y la ubicación para llegar', format($q$SELECT lat::TEXT || ',' || lng::TEXT FROM public.get_request_contact(%L)$q$, :'req1'), '19.391000,-99.157000');
SELECT t.eq('y el teléfono', format($q$SELECT phone FROM public.get_request_contact(%L)$q$, :'req1'), '5512345678');
SELECT t.rows('el especialista ve la foto del problema en Storage',
  $q$SELECT id FROM storage.objects WHERE bucket_id = 'request-photos'$q$, 1);
SELECT t.ok('el especialista completa el trabajo',
  format($q$SELECT public.transition_service_request(%L, 'completed')$q$, :'req1'));
SELECT t.reset();
COMMIT;

SELECT t.eq('completed_jobs del especialista subió a 1',
  $q$SELECT completed_jobs::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, '1');

BEGIN;
SELECT t.as_user(:c2);
SELECT t.rows('un cliente ajeno no ve fotos de problemas', $q$SELECT id FROM storage.objects WHERE bucket_id = 'request-photos'$q$, 0);
SELECT t.denied('cliente ajeno no puede reseñar',
  format($q$INSERT INTO public.verified_reviews (service_request_id, client_id, specialist_id, punctuality_score, quality_score, cleanliness_score, fair_price_score, comment_sanitized)
    VALUES (%L, '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333', 1, 1, 1, 1, 'Reseña falsa de prueba')$q$, :'req1'), 'row-level security');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:c1);
SELECT t.ok('el cliente reseña el servicio completado',
  format($q$INSERT INTO public.verified_reviews (service_request_id, client_id, specialist_id, punctuality_score, quality_score, cleanliness_score, fair_price_score, comment_sanitized)
    VALUES (%L, '11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 5, 4, 5, 4, 'Trabajo limpio y puntual, muy recomendado')$q$, :'req1'));
SELECT t.denied('no se puede reseñar dos veces la misma orden',
  format($q$INSERT INTO public.verified_reviews (service_request_id, client_id, specialist_id, punctuality_score, quality_score, cleanliness_score, fair_price_score, comment_sanitized)
    VALUES (%L, '11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 5, 5, 5, 5, 'Otra reseña duplicada aquí')$q$, :'req1'), 'duplicate key|unique');
SELECT t.denied('no se puede editar una reseña',
  $q$UPDATE public.verified_reviews SET quality_score = 1$q$, 'permission denied');
SELECT t.affected('no se puede borrar una reseña propia (0 filas)',
  $q$DELETE FROM public.verified_reviews$q$, 0);
SELECT t.reset();
COMMIT;

SELECT t.eq('la reputación se calculó en servidor (4.50)',
  $q$SELECT rating_avg::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, '4.50');
SELECT t.eq('total_reviews = 1',
  $q$SELECT total_reviews::TEXT FROM public.users_profiles WHERE id = '33333333-3333-3333-3333-333333333333'$q$, '1');

BEGIN;
SELECT t.as_anon();
SELECT t.eq('las reseñas públicas muestran nombre abreviado',
  $q$SELECT client_display_name FROM public.v_public_reviews$q$, 'Cliente U.');
SELECT t.denied('anon no puede leer client_id de las reseñas',
  $q$SELECT client_id FROM public.verified_reviews$q$, 'permission denied');
SELECT t.reset();
COMMIT;

-- Reseña sobre una solicitud NO completada
BEGIN;
SELECT t.as_user(:c1);
SELECT t.ok('segunda solicitud (queda en requested)',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Otra falla distinta','Cambio de contactos en la sala','programado','Col. Roma','Calle Dos 456, CDMX','5598765432',NOW() + INTERVAL '1 day',1800,ARRAY[]::TEXT[])$q$);
SELECT t.reset();
COMMIT;
SELECT id AS req2 FROM public.service_requests WHERE status = 'requested' LIMIT 1 \gset
BEGIN;
SELECT t.as_user(:c1);
SELECT t.denied('no se puede reseñar una orden sin completar',
  format($q$INSERT INTO public.verified_reviews (service_request_id, client_id, specialist_id, punctuality_score, quality_score, cleanliness_score, fair_price_score, comment_sanitized)
    VALUES (%L, '11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333', 5, 5, 5, 5, 'Reseña adelantada sin servicio')$q$, :'req2'), 'row-level security');
SELECT t.ok('el cliente puede cancelar una solicitud pendiente',
  format($q$SELECT public.transition_service_request(%L, 'cancelled')$q$, :'req2'));
SELECT t.denied('una solicitud cancelada no avanza',
  format($q$SELECT public.transition_service_request(%L, 'in_progress')$q$, :'req2'), 'INVALID_TRANSITION');
SELECT t.reset();
COMMIT;

BEGIN;
SELECT t.as_user(:c1);
SELECT t.rows('list_my_requests devuelve solo mis solicitudes (cliente)', $q$SELECT id FROM public.list_my_requests()$q$, 2);
SELECT t.eq('el cliente ve el nombre del especialista', $q$SELECT specialist_name FROM public.list_my_requests() LIMIT 1$q$, 'Roberto Especialista');
SELECT t.reset();
SELECT t.as_user(:s1);
SELECT t.rows('list_my_requests (especialista)', $q$SELECT id FROM public.list_my_requests()$q$, 2);
SELECT t.eq('el especialista ve al cliente abreviado', $q$SELECT client_name FROM public.list_my_requests() LIMIT 1$q$, 'Cliente U.');
SELECT t.reset();
SELECT t.as_user(:c2);
SELECT t.rows('un tercero no ve solicitudes ajenas en list_my_requests', $q$SELECT id FROM public.list_my_requests()$q$, 0);
SELECT t.reset();
SELECT t.as_anon();
SELECT t.denied('anon no puede ejecutar list_my_requests', $q$SELECT * FROM public.list_my_requests()$q$, 'permission denied');
SELECT t.rows('folio público visible solo si aprobado', $q$SELECT specialist_id FROM public.v_public_verified_badges$q$, 1);
SELECT t.reset();
COMMIT;

-- Teléfono propio cifrado en servidor
BEGIN;
SELECT t.as_user(:c1);
SELECT t.ok('set_my_phone funciona', $q$SELECT public.set_my_phone('55 1234 5678')$q$);
SELECT t.denied('teléfono inválido en set_my_phone', $q$SELECT public.set_my_phone('abc')$q$, 'teléfono');
SELECT t.denied('la API no expone ni el teléfono enmascarado', $q$SELECT phone_masked FROM public.users_profiles$q$, 'permission denied');
SELECT t.reset();
COMMIT;
SELECT t.eq('el teléfono se guardó enmascarado y cifrado', $q$SELECT phone_masked FROM public.users_profiles WHERE id = '11111111-1111-1111-1111-111111111111'$q$, '*** *** 5678');
SELECT t.eq('el teléfono no está en claro en disco', $q$SELECT (position('5512345678' IN encode(phone_encrypted, 'escape')) = 0)::TEXT FROM public.users_profiles WHERE id = '11111111-1111-1111-1111-111111111111'$q$, 'true');

-- Llave maestra ausente => falla cerrado (nunca guarda en claro)
DELETE FROM vault.secrets WHERE name = 'pii_master_key';
BEGIN;
SELECT t.as_user(:c1);
SELECT t.denied('sin llave en Vault no se crean solicitudes',
  $q$SELECT * FROM public.create_service_request('33333333-3333-3333-3333-333333333333','Falla sin llave','Descripción suficiente aquí','programado','Col. Roma','Calle Tres 789, CDMX','5511223344',NOW() + INTERVAL '1 day',1000,ARRAY[]::TEXT[])$q$, 'CONFIG_ERROR');
SELECT t.reset();
COMMIT;

\echo ''
\echo '=== TODAS LAS PRUEBAS DE SEGURIDAD PASARON ==='
