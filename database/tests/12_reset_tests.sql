-- Verifica el resultado de maintenance/reset_demo_data.sql sobre la base ya usada por las pruebas anteriores.
\set ON_ERROR_STOP 1
SET client_min_messages = notice;

SELECT t.eq('solo queda 1 usuario (el administrador)', $q$SELECT count(*)::TEXT FROM auth.users$q$, '1');
SELECT t.eq('y es el administrador', $q$SELECT role::TEXT FROM public.users_profiles$q$, 'admin');
SELECT t.eq('no quedan solicitudes', $q$SELECT count(*)::TEXT FROM public.service_requests$q$, '0');
SELECT t.eq('no quedan reseñas', $q$SELECT count(*)::TEXT FROM public.verified_reviews$q$, '0');
SELECT t.eq('no quedan notificaciones', $q$SELECT count(*)::TEXT FROM public.notifications$q$, '0');
SELECT t.eq('no quedan casos de revisión', $q$SELECT count(*)::TEXT FROM public.specialist_review_cases$q$, '0');
SELECT t.eq('no quedan oficios de especialistas', $q$SELECT count(*)::TEXT FROM public.specialist_trades$q$, '0');
SELECT t.eq('no quedan verificaciones de identidad', $q$SELECT count(*)::TEXT FROM public.identity_verifications$q$, '0');
SELECT t.eq('no quedan proyectos de portafolio', $q$SELECT count(*)::TEXT FROM public.portfolio_projects$q$, '0');
SELECT t.eq('el catálogo de oficios se conserva', $q$SELECT count(*)::TEXT FROM public.trade_categories$q$, '8');
SELECT t.eq('la bitácora se conserva', $q$SELECT (count(*) > 10)::TEXT FROM public.security_audit_logs$q$, 'true');
SELECT t.eq('en la bitácora no queda ningún actor borrado',
  $q$SELECT count(*)::TEXT FROM public.security_audit_logs l WHERE l.actor_user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.users_profiles p WHERE p.id = l.actor_user_id)$q$, '0');
SELECT t.eq('los folios vuelven a empezar en 1000', $q$SELECT nextval('public.service_request_folio_seq')::TEXT$q$, '1000');

-- La bitácora sigue siendo inmutable
SELECT t.denied('la bitácora sigue sin poder borrarse', $q$DELETE FROM public.security_audit_logs$q$, 'AUDIT_IMMUTABLE');
SELECT t.denied('la bitácora sigue sin poder editarse', $q$UPDATE public.security_audit_logs SET severity = 'INFO'$q$, 'AUDIT_IMMUTABLE');
SELECT t.denied('el servidor no puede ocultar a un actor que sigue existiendo',
  $q$UPDATE public.security_audit_logs SET actor_user_id = NULL WHERE actor_user_id = '55555555-5555-5555-5555-555555555555'$q$, 'AUDIT_IMMUTABLE');

\echo ''
\echo '=== TODAS LAS PRUEBAS DE REINICIO PASARON ==='
