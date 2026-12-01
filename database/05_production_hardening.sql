-- =============================================================================
-- OFICIOLINK — 05_production_hardening.sql
-- Se ejecuta DESPUÉS de 01, 02, 03 y 04. Idempotente.
--
-- Corrige huecos de seguridad del esquema original y agrega los flujos reales:
--   * Alta de perfil por trigger (nadie puede autoasignarse role admin/verificado)
--   * Datos sensibles fuera del alcance público (permisos por columna)
--   * Cifrado AES-256 con la llave en Supabase Vault (la llave NUNCA sale del servidor)
--   * Verificación de identidad con revisión manual de un administrador
--   * Solicitudes de servicio por RPC con máquina de estados validada en servidor
--   * Bitácora de auditoría inmutable y sin escritura directa del cliente
--
-- REQUISITO PREVIO (una sola vez, en el SQL Editor de Supabase):
--   select vault.create_secret('<64 caracteres hex aleatorios>', 'pii_master_key');
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 1. LLAVE MAESTRA DE CIFRADO (solo servidor)
-- =============================================================================
CREATE OR REPLACE FUNCTION private.pii_key()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_key TEXT;
BEGIN
  SELECT decrypted_secret INTO v_key
  FROM vault.decrypted_secrets
  WHERE name = 'pii_master_key'
  LIMIT 1;

  IF v_key IS NULL OR char_length(v_key) < 32 THEN
    RAISE EXCEPTION 'CONFIG_ERROR: la llave pii_master_key no está configurada en Vault (mínimo 32 caracteres).';
  END IF;
  RETURN v_key;
END;
$$;
REVOKE ALL ON FUNCTION private.pii_key() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.encrypt_pii(p_plain TEXT)
RETURNS BYTEA
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT CASE
    WHEN p_plain IS NULL OR btrim(p_plain) = '' THEN NULL
    ELSE pgp_sym_encrypt(p_plain, private.pii_key(), 'cipher-algo=aes256, compress-algo=1')
  END;
$$;
REVOKE ALL ON FUNCTION private.encrypt_pii(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.decrypt_pii(p_cipher BYTEA)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
  SELECT CASE WHEN p_cipher IS NULL THEN NULL ELSE pgp_sym_decrypt(p_cipher, private.pii_key()) END;
$$;
REVOKE ALL ON FUNCTION private.decrypt_pii(BYTEA) FROM PUBLIC, anon, authenticated;

-- Funciones heredadas que recibían la llave desde el cliente o se podían abusar
DROP FUNCTION IF EXISTS public.encrypt_pii_aes256(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.decrypt_pii_aes256(BYTEA, TEXT);
DROP FUNCTION IF EXISTS public.hash_password_bcrypt_12(TEXT);
DROP FUNCTION IF EXISTS public.record_login_attempt(UUID, BOOLEAN, VARCHAR, VARCHAR);

-- Las contraseñas y el bloqueo por intentos los gestiona Supabase Auth (bcrypt + rate limits).
ALTER TABLE public.users_profiles DROP COLUMN IF EXISTS password_hash;
ALTER TABLE public.users_profiles DROP COLUMN IF EXISTS failed_login_attempts;
ALTER TABLE public.users_profiles DROP COLUMN IF EXISTS locked_until;

-- =============================================================================
-- 2. BITÁCORA DE AUDITORÍA: solo escribe el servidor, inmutable
-- =============================================================================
DROP POLICY IF EXISTS "security_audit_logs_insert_authenticated" ON public.security_audit_logs;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.security_audit_logs FROM anon, authenticated;

CREATE OR REPLACE FUNCTION private.log_event(
  p_event TEXT, p_severity TEXT, p_table TEXT, p_record TEXT, p_meta JSONB DEFAULT '{}'::JSONB
) RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.security_audit_logs (actor_user_id, event_type, severity, target_table, target_record_id, metadata)
  VALUES (auth.uid(), p_event, p_severity, p_table, p_record, COALESCE(p_meta, '{}'::JSONB));
$$;
REVOKE ALL ON FUNCTION private.log_event(TEXT, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_block_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_IMMUTABLE: la bitácora de auditoría no puede modificarse ni borrarse.';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.security_audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.security_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.fn_block_audit_mutation();

-- =============================================================================
-- 3. PERFILES: alta por trigger, sin inserción directa
-- =============================================================================
DROP POLICY IF EXISTS "users_profiles_insert_own_anti_idor" ON public.users_profiles;
REVOKE INSERT ON public.users_profiles FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.fn_handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
  v_role public.user_role;
  v_city TEXT;
BEGIN
  v_name := btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''));
  IF char_length(v_name) < 3 THEN
    v_name := 'Usuario ' || substr(replace(NEW.id::TEXT, '-', ''), 1, 6);
  END IF;
  v_name := left(v_name, 120);

  -- El rol 'admin' JAMÁS se acepta desde metadata del registro.
  v_role := CASE WHEN NEW.raw_user_meta_data ->> 'role' = 'specialist' THEN 'specialist'::public.user_role
                 ELSE 'client'::public.user_role END;

  v_city := left(COALESCE(NULLIF(btrim(NEW.raw_user_meta_data ->> 'city'), ''), 'CDMX'), 80);

  INSERT INTO public.users_profiles (id, full_name, role, city)
  VALUES (NEW.id, v_name, v_role, v_city)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.fn_handle_new_auth_user();

-- Permisos por columna: lo público nunca incluye teléfono cifrado ni datos internos
REVOKE SELECT ON public.users_profiles FROM anon, authenticated;
GRANT SELECT (
  id, full_name, role, avatar_url, cover_url, headline, city, coverage_zones, bio,
  is_identity_verified, rating_avg, total_reviews, completed_jobs, created_at, updated_at
) ON public.users_profiles TO anon, authenticated;

REVOKE UPDATE ON public.users_profiles FROM anon, authenticated;
GRANT UPDATE (full_name, avatar_url, cover_url, headline, city, coverage_zones, bio)
  ON public.users_profiles TO authenticated;

DROP POLICY IF EXISTS "users_profiles_select_public_or_own" ON public.users_profiles;
CREATE POLICY "users_profiles_select_public_or_own"
  ON public.users_profiles
  FOR SELECT
  USING (
    (role = 'specialist' AND is_identity_verified = TRUE)
    OR auth.uid() = id
    OR public.is_admin_user()
  );

-- Los datos del especialista solo son públicos si su perfil es visible (verificado)
DROP POLICY IF EXISTS "specialist_trades_select_public" ON public.specialist_trades;
CREATE POLICY "specialist_trades_select_public"
  ON public.specialist_trades FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = specialist_trades.specialist_id));

DROP POLICY IF EXISTS "portfolio_projects_select_public" ON public.portfolio_projects;
CREATE POLICY "portfolio_projects_select_public"
  ON public.portfolio_projects FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = portfolio_projects.specialist_id));

DROP POLICY IF EXISTS "verified_reviews_select_public" ON public.verified_reviews;
CREATE POLICY "verified_reviews_select_public"
  ON public.verified_reviews FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = verified_reviews.specialist_id));

-- Solo un especialista puede crear oficios y proyectos propios
DROP POLICY IF EXISTS "specialist_trades_insert_own" ON public.specialist_trades;
CREATE POLICY "specialist_trades_insert_own"
  ON public.specialist_trades FOR INSERT
  WITH CHECK (
    auth.uid() = specialist_id
    AND EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = auth.uid() AND up.role = 'specialist')
  );

DROP POLICY IF EXISTS "portfolio_projects_insert_owner_only" ON public.portfolio_projects;
CREATE POLICY "portfolio_projects_insert_owner_only"
  ON public.portfolio_projects FOR INSERT
  WITH CHECK (
    auth.uid() = specialist_id
    AND EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = auth.uid() AND up.role = 'specialist')
  );

-- Teléfono propio: se cifra en servidor
CREATE OR REPLACE FUNCTION public.set_my_phone(p_phone TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_digits TEXT := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF char_length(v_digits) NOT BETWEEN 10 AND 13 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: teléfono inválido (10 a 13 dígitos).';
  END IF;
  PERFORM set_config('app.profile_phone_write', 'on', TRUE);
  UPDATE public.users_profiles
     SET phone_encrypted = private.encrypt_pii(v_digits),
         phone_masked = '*** *** ' || right(v_digits, 4)
   WHERE id = auth.uid();
END;
$$;

-- Control #8 reforzado: protege campos privilegiados sin depender de GUCs que controle el cliente.
-- Solo admin, procesos internos (triggers anidados) o set_my_phone() (indicador transaccional local) pasan.
CREATE OR REPLACE FUNCTION public.fn_prevent_profile_mass_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := auth.role();
  v_phone_write BOOLEAN := COALESCE(current_setting('app.profile_phone_write', TRUE), '') = 'on';
BEGIN
  IF v_role IN ('anon', 'authenticated') AND pg_trigger_depth() <= 1 AND NOT public.is_admin_user() THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'MASS_ASSIGNMENT_BLOCKED: [id] es inmutable.';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'MASS_ASSIGNMENT_BLOCKED: no puedes modificar el campo protegido [role].';
    END IF;
    IF NEW.is_identity_verified IS DISTINCT FROM OLD.is_identity_verified THEN
      RAISE EXCEPTION 'MASS_ASSIGNMENT_BLOCKED: [is_identity_verified] solo lo cambia la revisión oficial de identidad.';
    END IF;
    IF NEW.rating_avg IS DISTINCT FROM OLD.rating_avg
       OR NEW.total_reviews IS DISTINCT FROM OLD.total_reviews
       OR NEW.completed_jobs IS DISTINCT FROM OLD.completed_jobs THEN
      RAISE EXCEPTION 'MASS_ASSIGNMENT_BLOCKED: la reputación se calcula automáticamente.';
    END IF;
    IF (NEW.phone_encrypted IS DISTINCT FROM OLD.phone_encrypted
        OR NEW.phone_masked IS DISTINCT FROM OLD.phone_masked)
       AND NOT v_phone_write THEN
      RAISE EXCEPTION 'MASS_ASSIGNMENT_BLOCKED: el teléfono solo se cambia con set_my_phone().';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- Vista de directorio: respeta RLS del que consulta (solo especialistas verificados)
DROP VIEW IF EXISTS public.v_public_specialists_directory;
CREATE VIEW public.v_public_specialists_directory
WITH (security_invoker = TRUE) AS
SELECT
  up.id, up.full_name, up.avatar_url, up.cover_url, up.headline, up.city, up.coverage_zones, up.bio,
  up.is_identity_verified, up.rating_avg, up.total_reviews, up.completed_jobs,
  st.trade_category_id AS primary_trade, tc.short_name AS primary_trade_label,
  st.years_experience, st.base_diagnostic_fee_mxn, st.hourly_or_project_range_mxn,
  st.response_time_label, st.emergency_247, st.secondary_specialties, st.certifications, st.tools_and_warranty
FROM public.users_profiles up
JOIN public.specialist_trades st ON st.specialist_id = up.id AND st.is_primary = TRUE
JOIN public.trade_categories tc ON tc.id = st.trade_category_id
WHERE up.role = 'specialist';
GRANT SELECT ON public.v_public_specialists_directory TO anon, authenticated;

-- =============================================================================
-- 4. VERIFICACIÓN DE IDENTIDAD (revisión manual por administrador)
-- =============================================================================
ALTER TABLE public.identity_verifications ALTER COLUMN biometric_match_score DROP NOT NULL;
ALTER TABLE public.identity_verifications ALTER COLUMN biometric_match_score DROP DEFAULT;
UPDATE public.identity_verifications SET biometric_match_score = NULL WHERE biometric_match_score = 99.40;

DROP POLICY IF EXISTS "identity_verifications_insert_owner_only" ON public.identity_verifications;
REVOKE INSERT, UPDATE, DELETE ON public.identity_verifications FROM anon, authenticated;
DROP POLICY IF EXISTS "identity_verifications_update_admin_only" ON public.identity_verifications;

-- El dueño solo lee su estado; los datos cifrados nunca se exponen por columna
REVOKE SELECT ON public.identity_verifications FROM anon, authenticated;
GRANT SELECT (id, specialist_id, status, rejection_reason, badge_code, reviewed_at, created_at, updated_at,
              ine_front_private_path, ine_back_private_path, selfie_private_path)
  ON public.identity_verifications TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_identity_verification(
  p_ine_front_path TEXT,
  p_ine_back_path TEXT,
  p_selfie_path TEXT,
  p_validation_hash TEXT,
  p_curp TEXT,
  p_clave_elector TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role public.user_role;
  v_existing public.verification_status;
  v_trade TEXT;
  v_badge TEXT;
  v_id UUID;
  v_tries INT := 0;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;

  SELECT role INTO v_role FROM public.users_profiles WHERE id = v_uid;
  IF v_role IS DISTINCT FROM 'specialist' THEN
    RAISE EXCEPTION 'FORBIDDEN: solo los especialistas envían verificación de identidad.';
  END IF;

  IF p_validation_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: hash de documentos inválido.';
  END IF;
  IF upper(btrim(p_curp)) !~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9][0-9]$' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: CURP inválida.';
  END IF;
  IF upper(btrim(p_clave_elector)) !~ '^[A-Z]{6}[0-9]{8}[HM][0-9]{3}$' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: clave de elector inválida.';
  END IF;

  -- Los archivos deben estar en la carpeta del propio usuario dentro del bucket privado
  IF p_ine_front_path NOT LIKE v_uid::TEXT || '/%'
     OR p_ine_back_path NOT LIKE v_uid::TEXT || '/%'
     OR p_selfie_path NOT LIKE v_uid::TEXT || '/%' THEN
    RAISE EXCEPTION 'FORBIDDEN: ruta de archivo fuera de tu carpeta.';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'identity-docs' AND name IN (p_ine_front_path, p_ine_back_path, p_selfie_path)
    HAVING COUNT(DISTINCT name) = 3
  ) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: los 3 archivos deben estar subidos antes de enviar.';
  END IF;

  SELECT status INTO v_existing FROM public.identity_verifications WHERE specialist_id = v_uid;
  IF v_existing IN ('pending', 'approved') THEN
    RAISE EXCEPTION 'CONFLICT: ya tienes una verificación en estado %.', v_existing;
  END IF;

  SELECT trade_category_id INTO v_trade FROM public.specialist_trades
   WHERE specialist_id = v_uid ORDER BY is_primary DESC LIMIT 1;

  LOOP
    v_badge := 'OL-MX-' || upper(left(COALESCE(v_trade, 'GEN'), 4)) || '-' || lpad((floor(random() * 10000))::INT::TEXT, 4, '0');
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.identity_verifications WHERE badge_code = v_badge);
    v_tries := v_tries + 1;
    IF v_tries > 50 THEN RAISE EXCEPTION 'INTERNAL: no se pudo generar el folio.'; END IF;
  END LOOP;

  IF v_existing = 'rejected' THEN
    UPDATE public.identity_verifications
       SET ine_front_private_path = p_ine_front_path, ine_back_private_path = p_ine_back_path,
           selfie_private_path = p_selfie_path, validation_hash = p_validation_hash,
           document_metadata_encrypted = private.encrypt_pii(
             jsonb_build_object('curp', upper(btrim(p_curp)), 'clave_elector', upper(btrim(p_clave_elector)))::TEXT),
           status = 'pending', rejection_reason = NULL, reviewed_by = NULL, reviewed_at = NULL,
           badge_code = v_badge, updated_at = NOW()
     WHERE specialist_id = v_uid
     RETURNING id INTO v_id;
  ELSE
    INSERT INTO public.identity_verifications (
      specialist_id, ine_front_private_path, ine_back_private_path, selfie_private_path,
      document_metadata_encrypted, validation_hash, badge_code, status
    ) VALUES (
      v_uid, p_ine_front_path, p_ine_back_path, p_selfie_path,
      private.encrypt_pii(jsonb_build_object('curp', upper(btrim(p_curp)), 'clave_elector', upper(btrim(p_clave_elector)))::TEXT),
      p_validation_hash, v_badge, 'pending'
    ) RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_identity_verification(
  p_verification_id UUID, p_approve BOOLEAN, p_reason TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_specialist UUID;
  v_status public.verification_status;
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'FORBIDDEN: solo un administrador puede revisar identidades.';
  END IF;
  IF NOT p_approve AND (p_reason IS NULL OR char_length(btrim(p_reason)) < 5) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: indica el motivo del rechazo (mínimo 5 caracteres).';
  END IF;

  SELECT specialist_id, status INTO v_specialist, v_status
    FROM public.identity_verifications WHERE id = p_verification_id FOR UPDATE;
  IF v_specialist IS NULL THEN RAISE EXCEPTION 'NOT_FOUND: verificación inexistente.'; END IF;
  IF v_status <> 'pending' THEN RAISE EXCEPTION 'CONFLICT: la verificación ya fue resuelta (%).', v_status; END IF;
  IF v_specialist = auth.uid() THEN RAISE EXCEPTION 'FORBIDDEN: no puedes revisar tu propia identidad.'; END IF;

  UPDATE public.identity_verifications
     SET status = CASE WHEN p_approve THEN 'approved'::public.verification_status ELSE 'rejected'::public.verification_status END,
         rejection_reason = CASE WHEN p_approve THEN NULL ELSE left(btrim(p_reason), 500) END,
         reviewed_by = auth.uid(), reviewed_at = NOW(), updated_at = NOW()
   WHERE id = p_verification_id;
END;
$$;

-- Al resolver la verificación se actualiza el perfil (UPDATE anidado en trigger = autorizado)
CREATE OR REPLACE FUNCTION public.fn_sync_identity_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    UPDATE public.users_profiles
       SET is_identity_verified = (NEW.status = 'approved')
     WHERE id = NEW.specialist_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_identity_status ON public.identity_verifications;
CREATE TRIGGER trg_sync_identity_status
  AFTER UPDATE ON public.identity_verifications
  FOR EACH ROW EXECUTE FUNCTION public.fn_sync_identity_status();

-- Cola de revisión para administradores (con CURP/clave descifradas solo para ellos)
CREATE OR REPLACE FUNCTION public.admin_identity_review_queue()
RETURNS TABLE (
  id UUID, specialist_id UUID, full_name TEXT, city TEXT, badge_code TEXT, status public.verification_status,
  ine_front_private_path TEXT, ine_back_private_path TEXT, selfie_private_path TEXT,
  curp TEXT, clave_elector TEXT, validation_hash TEXT, created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
  PERFORM private.log_event('ADMIN_IDENTITY_QUEUE_READ', 'INFO', 'identity_verifications', NULL);
  RETURN QUERY
  SELECT iv.id, iv.specialist_id, up.full_name::TEXT, up.city::TEXT, iv.badge_code::TEXT, iv.status,
         iv.ine_front_private_path, iv.ine_back_private_path, iv.selfie_private_path,
         (private.decrypt_pii(iv.document_metadata_encrypted)::JSONB ->> 'curp'),
         (private.decrypt_pii(iv.document_metadata_encrypted)::JSONB ->> 'clave_elector'),
         iv.validation_hash::TEXT, iv.created_at
    FROM public.identity_verifications iv
    JOIN public.users_profiles up ON up.id = iv.specialist_id
   WHERE iv.status = 'pending'
   ORDER BY iv.created_at ASC;
END;
$$;

-- =============================================================================
-- 5. SOLICITUDES DE SERVICIO (máquina de estados en servidor)
-- =============================================================================
CREATE SEQUENCE IF NOT EXISTS public.service_request_folio_seq START 1000;

DROP POLICY IF EXISTS "service_requests_insert_authenticated_client" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_update_participants_only" ON public.service_requests;
REVOKE INSERT, UPDATE, DELETE ON public.service_requests FROM anon, authenticated;

REVOKE SELECT ON public.service_requests FROM anon, authenticated;
GRANT SELECT (id, folio, client_id, specialist_id, problem_title, problem_description, urgency, client_zone_public,
              suggested_date, estimated_budget_mxn, quoted_amount_mxn, quote_notes, warranty_days, issue_photos,
              status, completed_at, created_at, updated_at)
  ON public.service_requests TO authenticated;

CREATE OR REPLACE FUNCTION public.create_service_request(
  p_specialist_id UUID, p_title TEXT, p_description TEXT, p_urgency public.urgency_level,
  p_zone TEXT, p_address TEXT, p_phone TEXT, p_suggested_date TEXT, p_budget NUMERIC, p_photos TEXT[]
) RETURNS TABLE (id UUID, folio TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_digits TEXT := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  v_folio TEXT;
  v_id UUID;
  v_photo TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_specialist_id = v_uid THEN RAISE EXCEPTION 'FORBIDDEN: no puedes contratarte a ti mismo.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users_profiles up
                  WHERE up.id = p_specialist_id AND up.role = 'specialist' AND up.is_identity_verified) THEN
    RAISE EXCEPTION 'NOT_FOUND: el especialista no existe o no está verificado.';
  END IF;
  IF char_length(btrim(COALESCE(p_title, ''))) NOT BETWEEN 5 AND 160 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: el título debe tener entre 5 y 160 caracteres.';
  END IF;
  IF char_length(btrim(COALESCE(p_description, ''))) NOT BETWEEN 10 AND 2000 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: la descripción debe tener entre 10 y 2000 caracteres.';
  END IF;
  IF char_length(btrim(COALESCE(p_address, ''))) < 8 OR char_length(p_address) > 300 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: dirección inválida.';
  END IF;
  IF char_length(btrim(COALESCE(p_zone, ''))) NOT BETWEEN 3 AND 120 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: zona inválida.';
  END IF;
  IF char_length(v_digits) NOT BETWEEN 10 AND 13 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: teléfono inválido.';
  END IF;
  IF p_budget IS NULL OR p_budget < 100 OR p_budget > 2000000 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: presupuesto fuera de rango (100 a 2,000,000).';
  END IF;
  IF char_length(btrim(COALESCE(p_suggested_date, ''))) NOT BETWEEN 3 AND 100 THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: fecha sugerida inválida.';
  END IF;

  p_photos := COALESCE(p_photos, ARRAY[]::TEXT[]);
  IF array_length(p_photos, 1) > 5 THEN RAISE EXCEPTION 'VALIDATION_ERROR: máximo 5 fotos.'; END IF;
  FOREACH v_photo IN ARRAY p_photos LOOP
    IF v_photo NOT LIKE v_uid::TEXT || '/%' THEN
      RAISE EXCEPTION 'FORBIDDEN: foto fuera de tu carpeta.';
    END IF;
  END LOOP;

  v_folio := 'OL-' || to_char(NOW(), 'YYYY') || '-' || nextval('public.service_request_folio_seq');

  INSERT INTO public.service_requests (
    folio, client_id, specialist_id, problem_title, problem_description, urgency,
    address_encrypted, client_zone_public, client_phone_encrypted, suggested_date,
    estimated_budget_mxn, issue_photos, status
  ) VALUES (
    v_folio, v_uid, p_specialist_id, btrim(p_title), btrim(p_description), p_urgency,
    private.encrypt_pii(btrim(p_address)), btrim(p_zone), private.encrypt_pii(v_digits), btrim(p_suggested_date),
    p_budget, p_photos, 'requested'
  ) RETURNING service_requests.id INTO v_id;

  RETURN QUERY SELECT v_id, v_folio;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_service_request(
  p_request_id UUID, p_new_status public.service_request_status,
  p_quoted_amount NUMERIC DEFAULT NULL, p_quote_notes TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  r public.service_requests%ROWTYPE;
  v_is_client BOOLEAN;
  v_is_spec BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;

  SELECT * INTO r FROM public.service_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND: solicitud inexistente.'; END IF;

  v_is_client := (r.client_id = v_uid);
  v_is_spec := (r.specialist_id = v_uid);
  IF NOT (v_is_client OR v_is_spec) THEN RAISE EXCEPTION 'FORBIDDEN: no participas en esta solicitud.'; END IF;

  IF r.status = 'requested' AND p_new_status = 'quoted' AND v_is_spec THEN
    IF p_quoted_amount IS NULL OR p_quoted_amount < 100 OR p_quoted_amount > 2000000 THEN
      RAISE EXCEPTION 'VALIDATION_ERROR: monto de cotización fuera de rango.';
    END IF;
    UPDATE public.service_requests
       SET status = 'quoted', quoted_amount_mxn = p_quoted_amount,
           quote_notes = left(btrim(COALESCE(p_quote_notes, '')), 1500), updated_at = NOW()
     WHERE id = r.id;
  ELSIF r.status = 'quoted' AND p_new_status = 'in_progress' AND v_is_client THEN
    UPDATE public.service_requests SET status = 'in_progress', updated_at = NOW() WHERE id = r.id;
  ELSIF r.status = 'in_progress' AND p_new_status = 'completed' AND v_is_spec THEN
    UPDATE public.service_requests SET status = 'completed', completed_at = NOW(), updated_at = NOW() WHERE id = r.id;
  ELSIF r.status IN ('requested', 'quoted') AND p_new_status = 'cancelled' THEN
    UPDATE public.service_requests SET status = 'cancelled', updated_at = NOW() WHERE id = r.id;
  ELSE
    RAISE EXCEPTION 'INVALID_TRANSITION: % -> % no está permitido para tu rol.', r.status, p_new_status;
  END IF;
END;
$$;

-- Dirección y teléfono exactos: el cliente siempre; el especialista solo con trabajo aprobado
CREATE OR REPLACE FUNCTION public.get_request_contact(p_request_id UUID)
RETURNS TABLE (address TEXT, phone TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  r public.service_requests%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT * INTO r FROM public.service_requests WHERE id = p_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;

  IF NOT (r.client_id = v_uid
          OR (r.specialist_id = v_uid AND r.status IN ('in_progress', 'completed'))) THEN
    RAISE EXCEPTION 'FORBIDDEN: los datos de contacto se liberan al aprobar la cotización.';
  END IF;

  PERFORM private.log_event('REQUEST_CONTACT_DECRYPTED', 'INFO', 'service_requests', p_request_id::TEXT);
  RETURN QUERY SELECT private.decrypt_pii(r.address_encrypted), private.decrypt_pii(r.client_phone_encrypted);
END;
$$;

-- Reputación: el contador de trabajos sube al completar la solicitud, no al reseñar
CREATE OR REPLACE FUNCTION public.fn_recalculate_specialist_reputation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.users_profiles up
     SET rating_avg = COALESCE((SELECT ROUND(AVG(overall_rating), 2) FROM public.verified_reviews WHERE specialist_id = NEW.specialist_id), 5.00),
         total_reviews = (SELECT COUNT(*) FROM public.verified_reviews WHERE specialist_id = NEW.specialist_id)
   WHERE up.id = NEW.specialist_id;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fn_count_completed_job()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    UPDATE public.users_profiles SET completed_jobs = completed_jobs + 1 WHERE id = NEW.specialist_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_count_completed_job ON public.service_requests;
CREATE TRIGGER trg_count_completed_job
  AFTER UPDATE ON public.service_requests
  FOR EACH ROW EXECUTE FUNCTION public.fn_count_completed_job();

-- Reseñas: el comentario es texto plano; el cliente no puede reseñar dos veces (UNIQUE ya existente)
REVOKE UPDATE ON public.verified_reviews FROM anon, authenticated;

-- La identidad del cliente que reseña no se expone en la tabla; solo en la vista con nombre abreviado
REVOKE SELECT ON public.verified_reviews FROM anon, authenticated;
GRANT SELECT (id, service_request_id, specialist_id, punctuality_score, quality_score, cleanliness_score,
              fair_price_score, overall_rating, comment_sanitized, created_at)
  ON public.verified_reviews TO anon, authenticated;

DROP VIEW IF EXISTS public.v_public_reviews;
CREATE VIEW public.v_public_reviews AS
SELECT
  vr.id,
  vr.specialist_id,
  split_part(btrim(up.full_name), ' ', 1)
    || COALESCE(' ' || left(NULLIF(split_part(btrim(up.full_name), ' ', 2), ''), 1) || '.', '') AS client_display_name,
  sr.client_zone_public AS client_zone,
  sr.problem_title AS service_title,
  sr.folio,
  vr.punctuality_score, vr.quality_score, vr.cleanliness_score, vr.fair_price_score,
  vr.overall_rating, vr.comment_sanitized, vr.created_at
FROM public.verified_reviews vr
JOIN public.users_profiles up ON up.id = vr.client_id
JOIN public.service_requests sr ON sr.id = vr.service_request_id
WHERE EXISTS (SELECT 1 FROM public.users_profiles s WHERE s.id = vr.specialist_id AND s.is_identity_verified);
GRANT SELECT ON public.v_public_reviews TO anon, authenticated;

-- =============================================================================
-- 6. STORAGE: fotos del problema (privado) + endurecimiento de políticas
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('request-photos', 'request-photos', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET public = FALSE, file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "storage_request_photos_owner_insert" ON storage.objects;
CREATE POLICY "storage_request_photos_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'request-photos' AND (storage.foldername(name))[1] = auth.uid()::TEXT);

DROP POLICY IF EXISTS "storage_request_photos_participants_select" ON storage.objects;
CREATE POLICY "storage_request_photos_participants_select"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'request-photos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::TEXT
      OR EXISTS (
        SELECT 1 FROM public.service_requests sr
        WHERE sr.specialist_id = auth.uid()
          AND sr.client_id::TEXT = (storage.foldername(name))[1]
          AND storage.objects.name = ANY (sr.issue_photos)
      )
      OR public.is_admin_user()
    )
  );

-- Documentos de identidad: solo especialistas suben a su carpeta
DROP POLICY IF EXISTS "storage_identity_docs_owner_insert" ON storage.objects;
CREATE POLICY "storage_identity_docs_owner_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'identity-docs'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
    AND EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = auth.uid() AND up.role = 'specialist')
  );

DROP POLICY IF EXISTS "storage_portfolios_specialist_insert" ON storage.objects;
CREATE POLICY "storage_portfolios_specialist_insert"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'portfolios'
    AND (storage.foldername(name))[1] = auth.uid()::TEXT
    AND EXISTS (SELECT 1 FROM public.users_profiles up WHERE up.id = auth.uid() AND up.role = 'specialist')
  );

-- =============================================================================
-- 7. PERMISOS DE EJECUCIÓN: nada es público por defecto
-- =============================================================================
REVOKE ALL ON FUNCTION public.set_my_phone(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_identity_verification(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_identity_verification(UUID, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_identity_review_queue() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_service_request(UUID, TEXT, TEXT, public.urgency_level, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_service_request(UUID, public.service_request_status, NUMERIC, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_request_contact(UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.set_my_phone(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_identity_verification(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_identity_verification(UUID, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_identity_review_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_service_request(UUID, TEXT, TEXT, public.urgency_level, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_service_request(UUID, public.service_request_status, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_request_contact(UUID) TO authenticated;

-- Las funciones de trigger no deben poder invocarse por la API
REVOKE ALL ON FUNCTION public.fn_handle_new_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_prevent_profile_mass_assignment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_sync_identity_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_count_completed_job() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_recalculate_specialist_reputation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_audit_critical_table_changes() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fn_block_audit_mutation() FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- 8. LECTURAS PARA LA APLICACIÓN
-- =============================================================================
-- Folio público de verificación (sin datos personales)
DROP VIEW IF EXISTS public.v_public_verified_badges;
CREATE VIEW public.v_public_verified_badges AS
SELECT iv.specialist_id, iv.badge_code, iv.reviewed_at
FROM public.identity_verifications iv
WHERE iv.status = 'approved';
GRANT SELECT ON public.v_public_verified_badges TO anon, authenticated;

-- Mis solicitudes (como cliente o especialista) con nombre de la contraparte abreviado
CREATE OR REPLACE FUNCTION public.list_my_requests()
RETURNS TABLE (
  id UUID, folio TEXT, client_id UUID, specialist_id UUID, problem_title TEXT, problem_description TEXT,
  urgency public.urgency_level, client_zone TEXT, suggested_date TEXT, estimated_budget_mxn NUMERIC,
  quoted_amount_mxn NUMERIC, quote_notes TEXT, warranty_days SMALLINT, issue_photos TEXT[],
  status public.service_request_status, created_at TIMESTAMPTZ, completed_at TIMESTAMPTZ, reviewed BOOLEAN,
  client_name TEXT, specialist_name TEXT, specialist_trade TEXT, specialist_avatar TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sr.id, sr.folio::TEXT, sr.client_id, sr.specialist_id, sr.problem_title::TEXT, sr.problem_description,
         sr.urgency, sr.client_zone_public::TEXT, sr.suggested_date::TEXT, sr.estimated_budget_mxn,
         sr.quoted_amount_mxn, sr.quote_notes, sr.warranty_days, sr.issue_photos, sr.status, sr.created_at,
         sr.completed_at,
         EXISTS (SELECT 1 FROM public.verified_reviews vr WHERE vr.service_request_id = sr.id),
         split_part(btrim(cu.full_name), ' ', 1)
           || COALESCE(' ' || left(NULLIF(split_part(btrim(cu.full_name), ' ', 2), ''), 1) || '.', ''),
         su.full_name::TEXT,
         COALESCE((SELECT tc.short_name FROM public.specialist_trades st
                     JOIN public.trade_categories tc ON tc.id = st.trade_category_id
                    WHERE st.specialist_id = su.id ORDER BY st.is_primary DESC LIMIT 1), 'Especialista')::TEXT,
         su.avatar_url
    FROM public.service_requests sr
    JOIN public.users_profiles cu ON cu.id = sr.client_id
    JOIN public.users_profiles su ON su.id = sr.specialist_id
   WHERE auth.uid() IS NOT NULL AND (sr.client_id = auth.uid() OR sr.specialist_id = auth.uid())
   ORDER BY sr.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.list_my_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_requests() TO authenticated;
