-- =============================================================================
-- OFICIOLINK — 08_account_deletion_support.sql
-- Se ejecuta DESPUÉS de 01 a 07. Idempotente.
--
-- La bitácora es inmutable, pero la llave foránea `actor_user_id ... ON DELETE SET NULL`
-- necesita actualizar filas cuando se elimina una cuenta. Sin este ajuste, borrar cualquier
-- cuenta con eventos registrados fallaba con AUDIT_IMMUTABLE.
-- Única modificación permitida: anonimizar al actor SOLO si su cuenta ya no existe.
-- Cualquier otro UPDATE o DELETE sigue bloqueado.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.fn_block_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.actor_user_id IS NOT NULL
     AND NEW.actor_user_id IS NULL
     AND (to_jsonb(NEW) - 'actor_user_id') = (to_jsonb(OLD) - 'actor_user_id')
     AND NOT EXISTS (SELECT 1 FROM public.users_profiles WHERE id = OLD.actor_user_id) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'AUDIT_IMMUTABLE: la bitácora de auditoría no puede modificarse ni borrarse.';
END;
$$;
REVOKE ALL ON FUNCTION public.fn_block_audit_mutation() FROM PUBLIC, anon, authenticated;
