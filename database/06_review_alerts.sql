-- =============================================================================
-- OFICIOLINK — 06_review_alerts.sql
-- Se ejecuta DESPUÉS de 01 a 05. Idempotente.
--
-- Reseñas negativas (calificación promedio menor a 3):
--   * 3 negativas  -> notificación de ADVERTENCIA al especialista
--   * 5 negativas  -> notificación de que su cuenta será eliminada + caso para un
--                     administrador, que decide dar de baja la cuenta o descartar la alerta.
-- Nada se elimina automáticamente: la baja siempre la confirma una persona.
-- =============================================================================

-- 1. Suspensión de cuenta (baja lógica: se conserva el historial de servicios y reseñas)
ALTER TABLE public.users_profiles ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN NOT NULL DEFAULT FALSE;
GRANT SELECT (is_suspended) ON public.users_profiles TO anon, authenticated;

DROP POLICY IF EXISTS "users_profiles_select_public_or_own" ON public.users_profiles;
CREATE POLICY "users_profiles_select_public_or_own"
  ON public.users_profiles
  FOR SELECT
  USING (
    (role = 'specialist' AND is_identity_verified = TRUE AND is_suspended = FALSE)
    OR auth.uid() = id
    OR public.is_admin_user()
  );

-- La vista pública de reseñas tampoco muestra a especialistas dados de baja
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
WHERE EXISTS (
  SELECT 1 FROM public.users_profiles s
  WHERE s.id = vr.specialist_id AND s.is_identity_verified AND NOT s.is_suspended
);
GRANT SELECT ON public.v_public_reviews TO anon, authenticated;

-- Un especialista dado de baja no puede recibir solicitudes nuevas
CREATE OR REPLACE FUNCTION public.fn_block_suspended_specialist()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.users_profiles WHERE id = NEW.specialist_id AND is_suspended) THEN
    RAISE EXCEPTION 'NOT_FOUND: el especialista no está disponible.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_block_suspended_specialist() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_suspended_specialist ON public.service_requests;
CREATE TRIGGER trg_block_suspended_specialist
  BEFORE INSERT ON public.service_requests
  FOR EACH ROW EXECUTE FUNCTION public.fn_block_suspended_specialist();

-- 2. Notificaciones dentro de la app
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users_profiles(id) ON DELETE CASCADE,
  kind VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications (user_id, created_at DESC);
-- Cada aviso de reseñas se envía una sola vez por especialista
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_review_alert
  ON public.notifications (user_id, kind)
  WHERE kind IN ('review_warning', 'review_deletion_notice');

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
REVOKE ALL ON public.notifications FROM anon, authenticated;
GRANT SELECT ON public.notifications TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_notifications_read()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.notifications SET read_at = NOW() WHERE user_id = auth.uid() AND read_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.mark_notifications_read() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_notifications_read() TO authenticated;

-- 3. Casos de revisión de cuenta (solo administradores)
CREATE TABLE IF NOT EXISTS public.specialist_review_cases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  specialist_id UUID NOT NULL UNIQUE REFERENCES public.users_profiles(id) ON DELETE CASCADE,
  negative_count INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'closed')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  resolved_by UUID REFERENCES public.users_profiles(id),
  resolution_note TEXT
);
ALTER TABLE public.specialist_review_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.specialist_review_cases FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "review_cases_select_admin" ON public.specialist_review_cases;
CREATE POLICY "review_cases_select_admin" ON public.specialist_review_cases FOR SELECT USING (public.is_admin_user());
REVOKE ALL ON public.specialist_review_cases FROM anon, authenticated;
GRANT SELECT ON public.specialist_review_cases TO authenticated;

-- 4. Disparador: cuenta las reseñas negativas y emite los avisos
CREATE OR REPLACE FUNCTION public.fn_review_alerts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_negative INTEGER;
  v_case UUID;
BEGIN
  IF NEW.overall_rating >= 3 THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_negative
    FROM public.verified_reviews
   WHERE specialist_id = NEW.specialist_id AND overall_rating < 3;

  IF v_negative >= 3 THEN
    INSERT INTO public.notifications (user_id, kind, title, body)
    VALUES (
      NEW.specialist_id, 'review_warning', 'Advertencia: 3 reseñas negativas',
      'Has recibido 3 reseñas negativas (calificación menor a 3 estrellas). Revisa los comentarios de tus clientes y mejora tu servicio. '
      || 'Si llegas a 5 reseñas negativas, tu cuenta será eliminada.'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  IF v_negative >= 5 THEN
    INSERT INTO public.notifications (user_id, kind, title, body)
    VALUES (
      NEW.specialist_id, 'review_deletion_notice', 'Aviso: tu cuenta será eliminada',
      'Has acumulado 5 reseñas negativas. De acuerdo con las políticas de OficioLink, tu cuenta quedó en proceso de eliminación: '
      || 'un administrador revisará tu caso y, si se confirma, tu cuenta será dada de baja y dejarás de aparecer en el directorio. '
      || 'Si consideras que hay un error, contacta al equipo de OficioLink.'
    )
    ON CONFLICT DO NOTHING;

    INSERT INTO public.specialist_review_cases (specialist_id, negative_count)
    VALUES (NEW.specialist_id, v_negative)
    ON CONFLICT (specialist_id) DO NOTHING
    RETURNING id INTO v_case;

    IF v_case IS NOT NULL THEN
      -- Caso nuevo: avisar a los administradores y dejar constancia en la bitácora
      INSERT INTO public.notifications (user_id, kind, title, body)
      SELECT a.id, 'admin_review_case', 'Cuenta en revisión por reseñas negativas',
             (SELECT full_name FROM public.users_profiles WHERE id = NEW.specialist_id)
             || ' acumuló 5 reseñas negativas. Revisa el caso en el panel de administración.'
        FROM public.users_profiles a WHERE a.role = 'admin';
      PERFORM private.log_event('SPECIALIST_REVIEW_CASE_OPENED', 'WARN', 'specialist_review_cases',
                                NEW.specialist_id::TEXT, jsonb_build_object('negative_reviews', v_negative));
    ELSE
      UPDATE public.specialist_review_cases
         SET negative_count = v_negative
       WHERE specialist_id = NEW.specialist_id AND status = 'open';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.fn_review_alerts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_review_alerts ON public.verified_reviews;
CREATE TRIGGER trg_review_alerts
  AFTER INSERT ON public.verified_reviews
  FOR EACH ROW EXECUTE FUNCTION public.fn_review_alerts();

-- 5. Administración de casos
CREATE OR REPLACE FUNCTION public.admin_list_review_cases()
RETURNS TABLE (
  id UUID, specialist_id UUID, full_name TEXT, city TEXT, negative_count INTEGER,
  opened_at TIMESTAMPTZ, recent_reviews JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN RAISE EXCEPTION 'FORBIDDEN: solo administradores.'; END IF;
  RETURN QUERY
  SELECT c.id, c.specialist_id, up.full_name::TEXT, up.city::TEXT, c.negative_count, c.opened_at,
         COALESCE((
           SELECT jsonb_agg(jsonb_build_object(
                    'rating', r.overall_rating, 'comment', r.comment_sanitized,
                    'date', r.created_at) ORDER BY r.created_at DESC)
             FROM (SELECT * FROM public.verified_reviews v
                    WHERE v.specialist_id = c.specialist_id AND v.overall_rating < 3
                    ORDER BY v.created_at DESC LIMIT 5) r
         ), '[]'::JSONB)
    FROM public.specialist_review_cases c
    JOIN public.users_profiles up ON up.id = c.specialist_id
   WHERE c.status = 'open'
   ORDER BY c.opened_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_resolve_review_case(p_case_id UUID, p_action TEXT, p_note TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_specialist UUID;
  v_status TEXT;
BEGIN
  IF NOT public.is_admin_user() THEN RAISE EXCEPTION 'FORBIDDEN: solo administradores.'; END IF;
  IF p_action NOT IN ('dismiss', 'suspend') THEN RAISE EXCEPTION 'VALIDATION_ERROR: acción inválida.'; END IF;
  IF p_action = 'suspend' AND (p_note IS NULL OR char_length(btrim(p_note)) < 5) THEN
    RAISE EXCEPTION 'VALIDATION_ERROR: indica el motivo de la baja (mínimo 5 caracteres).';
  END IF;

  SELECT specialist_id, status INTO v_specialist, v_status
    FROM public.specialist_review_cases WHERE id = p_case_id FOR UPDATE;
  IF v_specialist IS NULL THEN RAISE EXCEPTION 'NOT_FOUND: caso inexistente.'; END IF;
  IF v_status <> 'open' THEN RAISE EXCEPTION 'CONFLICT: el caso ya fue resuelto.'; END IF;
  IF v_specialist = auth.uid() THEN RAISE EXCEPTION 'FORBIDDEN: no puedes resolver tu propio caso.'; END IF;

  UPDATE public.specialist_review_cases
     SET status = CASE WHEN p_action = 'suspend' THEN 'closed' ELSE 'dismissed' END,
         resolved_at = NOW(), resolved_by = auth.uid(), resolution_note = left(btrim(COALESCE(p_note, '')), 500)
   WHERE id = p_case_id;

  IF p_action = 'suspend' THEN
    UPDATE public.users_profiles SET is_suspended = TRUE WHERE id = v_specialist;
    -- Bloquea el inicio de sesión y la renovación de sesión de esa persona
    UPDATE auth.users SET banned_until = 'infinity' WHERE id = v_specialist;
    INSERT INTO public.notifications (user_id, kind, title, body)
    VALUES (v_specialist, 'account_suspended', 'Tu cuenta fue dada de baja',
            'Tu cuenta fue dada de baja tras la revisión de tus reseñas negativas.');
  ELSE
    INSERT INTO public.notifications (user_id, kind, title, body)
    VALUES (v_specialist, 'review_case_dismissed', 'Tu cuenta sigue activa',
            'Un administrador revisó tu caso y decidió mantener tu cuenta activa. Cuida la calidad de tu servicio.');
  END IF;

  PERFORM private.log_event(
    CASE WHEN p_action = 'suspend' THEN 'SPECIALIST_ACCOUNT_SUSPENDED' ELSE 'SPECIALIST_REVIEW_CASE_DISMISSED' END,
    'CRITICAL', 'specialist_review_cases', p_case_id::TEXT, jsonb_build_object('specialist_id', v_specialist));
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_review_cases() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_resolve_review_case(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_review_cases() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_review_case(UUID, TEXT, TEXT) TO authenticated;
