-- =============================================================================
-- OFICIOLINK — 09_storage_hardening.sql
-- Se ejecuta DESPUÉS de 01 a 08. Idempotente.
--
-- Las imágenes del bucket público `portfolios` se sirven por su URL pública, que no necesita
-- ninguna política SELECT. Esa política permitía a cualquier cliente LISTAR todos los archivos
-- del bucket (Supabase lo advierte como "Clients can list all files in this bucket").
-- Al quitarla, las imágenes siguen viéndose por su enlace, pero ya no se pueden listar.
-- =============================================================================
DROP POLICY IF EXISTS "storage_portfolios_public_select" ON storage.objects;
