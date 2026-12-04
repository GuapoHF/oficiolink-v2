-- =============================================================================
-- OFICIOLINK — 07_location_and_schedule.sql
-- Se ejecuta DESPUÉS de 01 a 06. Idempotente.
--
--   * Fecha y hora sugeridas como valor real (timestamptz) en lugar de texto libre.
--   * Ubicación exacta (latitud/longitud) cifrada con AES-256 como la dirección;
--     se libera al especialista solo al aprobar la cotización.
-- =============================================================================

ALTER TABLE public.service_requests ADD COLUMN IF NOT EXISTS suggested_at TIMESTAMPTZ;
ALTER TABLE public.service_requests ADD COLUMN IF NOT EXISTS location_encrypted BYTEA;
GRANT SELECT (suggested_at) ON public.service_requests TO authenticated;
-- location_encrypted NO se concede a la API: solo se lee con get_request_contact()

-- 1. Crear solicitud (nueva firma: fecha/hora real y coordenadas opcionales)
DROP FUNCTION IF EXISTS public.create_service_request(UUID, TEXT, TEXT, public.urgency_level, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT[]);

CREATE OR REPLACE FUNCTION public.create_service_request(
  p_specialist_id UUID, p_title TEXT, p_description TEXT, p_urgency public.urgency_level,
  p_zone TEXT, p_address TEXT, p_phone TEXT, p_suggested_at TIMESTAMPTZ, p_budget NUMERIC, p_photos TEXT[],
  p_lat NUMERIC DEFAULT NULL, p_lng NUMERIC DEFAULT NULL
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
  IF p_suggested_at IS NULL OR p_suggested_at < NOW() - INTERVAL '10 minutes' OR p_suggested_at > NOW() + INTERVAL '1 year' THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: elige una fecha y hora válidas (desde ahora y hasta dentro de un año).';
  END IF;
  IF (p_lat IS NULL) <> (p_lng IS NULL) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: la ubicación debe incluir latitud y longitud.';
  END IF;
  IF p_lat IS NOT NULL AND (p_lat NOT BETWEEN 14 AND 33 OR p_lng NOT BETWEEN -119 AND -86) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: la ubicación debe estar dentro de México.';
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
    address_encrypted, client_zone_public, client_phone_encrypted, suggested_date, suggested_at,
    location_encrypted, estimated_budget_mxn, issue_photos, status
  ) VALUES (
    v_folio, v_uid, p_specialist_id, btrim(p_title), btrim(p_description), p_urgency,
    private.encrypt_pii(btrim(p_address)), btrim(p_zone), private.encrypt_pii(v_digits),
    to_char(p_suggested_at AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY HH24:MI'), p_suggested_at,
    CASE WHEN p_lat IS NULL THEN NULL
         ELSE private.encrypt_pii(round(p_lat, 6)::TEXT || ',' || round(p_lng, 6)::TEXT) END,
    p_budget, p_photos, 'requested'
  ) RETURNING service_requests.id INTO v_id;

  RETURN QUERY SELECT v_id, v_folio;
END;
$$;

REVOKE ALL ON FUNCTION public.create_service_request(UUID, TEXT, TEXT, public.urgency_level, TEXT, TEXT, TEXT, TIMESTAMPTZ, NUMERIC, TEXT[], NUMERIC, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_service_request(UUID, TEXT, TEXT, public.urgency_level, TEXT, TEXT, TEXT, TIMESTAMPTZ, NUMERIC, TEXT[], NUMERIC, NUMERIC) TO authenticated;

-- 2. Datos de contacto: ahora incluyen la ubicación (mismas reglas de liberación)
DROP FUNCTION IF EXISTS public.get_request_contact(UUID);

CREATE OR REPLACE FUNCTION public.get_request_contact(p_request_id UUID)
RETURNS TABLE (address TEXT, phone TEXT, lat NUMERIC, lng NUMERIC)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  r public.service_requests%ROWTYPE;
  v_loc TEXT;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  SELECT * INTO r FROM public.service_requests WHERE id = p_request_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;

  IF NOT (r.client_id = v_uid
          OR (r.specialist_id = v_uid AND r.status IN ('in_progress', 'completed'))) THEN
    RAISE EXCEPTION 'FORBIDDEN: los datos de contacto se liberan al aprobar la cotización.';
  END IF;

  PERFORM private.log_event('REQUEST_CONTACT_DECRYPTED', 'INFO', 'service_requests', p_request_id::TEXT);
  v_loc := private.decrypt_pii(r.location_encrypted);
  RETURN QUERY SELECT
    private.decrypt_pii(r.address_encrypted),
    private.decrypt_pii(r.client_phone_encrypted),
    CASE WHEN v_loc IS NULL THEN NULL ELSE split_part(v_loc, ',', 1)::NUMERIC END,
    CASE WHEN v_loc IS NULL THEN NULL ELSE split_part(v_loc, ',', 2)::NUMERIC END;
END;
$$;

REVOKE ALL ON FUNCTION public.get_request_contact(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_request_contact(UUID) TO authenticated;

-- 3. Mis solicitudes: incluye la fecha/hora real
DROP FUNCTION IF EXISTS public.list_my_requests();

CREATE OR REPLACE FUNCTION public.list_my_requests()
RETURNS TABLE (
  id UUID, folio TEXT, client_id UUID, specialist_id UUID, problem_title TEXT, problem_description TEXT,
  urgency public.urgency_level, client_zone TEXT, suggested_date TEXT, suggested_at TIMESTAMPTZ,
  estimated_budget_mxn NUMERIC, quoted_amount_mxn NUMERIC, quote_notes TEXT, warranty_days SMALLINT,
  issue_photos TEXT[], status public.service_request_status, created_at TIMESTAMPTZ, completed_at TIMESTAMPTZ,
  reviewed BOOLEAN, client_name TEXT, specialist_name TEXT, specialist_trade TEXT, specialist_avatar TEXT
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sr.id, sr.folio::TEXT, sr.client_id, sr.specialist_id, sr.problem_title::TEXT, sr.problem_description,
         sr.urgency, sr.client_zone_public::TEXT, sr.suggested_date::TEXT, sr.suggested_at,
         sr.estimated_budget_mxn, sr.quoted_amount_mxn, sr.quote_notes, sr.warranty_days, sr.issue_photos,
         sr.status, sr.created_at, sr.completed_at,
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
