-- =============================================================================
-- OFICIOLINK — maintenance/seed_demo_avatars_illustrated.sql
-- Avatares ILUSTRADOS (DiceBear, estilo "Lorelei", dominio público CC0) para los 13 especialistas
-- de demostración. No requiere subir archivos y no representa a ninguna persona real.
-- Repetible. Para fotos propias en Storage usa seed_demo_avatars.sql.
-- La CSP de vercel.json ya permite https://api.dicebear.com en img-src.
-- =============================================================================
UPDATE public.users_profiles p
   SET avatar_url = 'https://api.dicebear.com/9.x/lorelei/svg?seed=' || split_part(u.email, '@', 1)
                    || '&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf'
  FROM auth.users u
 WHERE p.id = u.id
   AND u.email LIKE '%@demo.oficiolink.test'
   AND p.role = 'specialist';
