-- =============================================================================
-- OFICIOLINK — maintenance/reset_demo_data.sql
-- BORRA TODAS LAS CUENTAS Y DATOS DE USO, y CONSERVA las cuentas de administrador.
-- Úsalo para dejar el sistema "desde cero" (por ejemplo, antes de una demostración).
--
-- ES IRREVERSIBLE. Antes: haz una copia si hay algo que quieras conservar.
-- Se ejecuta a mano en el SQL Editor de Supabase. NO forma parte de la aplicación.
--
-- Qué conserva : administradores, catálogo de oficios, llave de cifrado (Vault),
--                esquema y políticas, bitácora de auditoría (con los actores anonimizados).
-- Qué borra    : usuarios no administradores y todo lo suyo (perfiles, oficios, portafolios,
--                verificaciones, solicitudes, reseñas, notificaciones y casos de revisión).
-- NO borra     : los archivos de Storage (INE, fotos). Eso se hace en el panel (ver docs/DEPLOY.md).
-- =============================================================================
BEGIN;

-- Salvaguarda: si no hay ningún administrador, se aborta (te quedarías sin acceso).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users_profiles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'ABORTADO: no existe ninguna cuenta de administrador. No se borró nada.';
  END IF;
END $$;

-- 1. Datos que impiden borrar cuentas (referencias RESTRICT) y datos de uso
DELETE FROM public.verified_reviews;
DELETE FROM public.service_requests;
DELETE FROM public.specialist_review_cases;
DELETE FROM public.notifications;

-- 2. Cuentas: todo lo que no sea administrador (perfil, oficios, portafolio e identidad se eliminan en cascada)
DELETE FROM auth.users
 WHERE id NOT IN (SELECT id FROM public.users_profiles WHERE role = 'admin');

-- 3. Los folios vuelven a empezar
ALTER SEQUENCE public.service_request_folio_seq RESTART WITH 1000;

COMMIT;

-- Resultado: debe listar solo administradores
SELECT u.email, p.role FROM auth.users u JOIN public.users_profiles p ON p.id = u.id ORDER BY u.email;
