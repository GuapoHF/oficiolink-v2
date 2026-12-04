-- =============================================================================
-- OFICIOLINK — maintenance/seed_demo_avatars.sql
-- Asigna la foto de perfil a los 13 especialistas de demostración (seed_demo_data.sql).
-- Repetible. Las fotos deben ser de personas FICTICIAS (generadas) o con licencia, nunca de personas
-- reales tomadas de internet sin permiso.
--
-- Sube a Storage -> `portfolios` -> carpeta `demo/avatars` un archivo por especialista, con el nombre
-- del correo antes de la @ y extensión .jpg, por ejemplo:
--   arturo.pineda.jpg   rosa.guzman.jpg      miguel.trevino.jpg     ismael.cordero.jpg
--   roberto.mendoza.jpg valeria.quiroz.jpg   javier.dominguez.jpg   humberto.salas.jpg
--   elena.vazquez.jpg   ricardo.santillan.jpg marco.garza.jpg       guadalupe.hernandez.jpg
--   fernando.aguilar.jpg
-- Si falta alguna, la app muestra las iniciales de esa persona (no se rompe nada).
-- Si tu proyecto es otro, cambia la URL base.
-- =============================================================================
UPDATE public.users_profiles p
   SET avatar_url = 'https://vnpautsrbfxaugobnome.supabase.co/storage/v1/object/public/portfolios/demo/avatars/'
                    || split_part(u.email, '@', 1) || '.jpg'
  FROM auth.users u
 WHERE p.id = u.id
   AND u.email LIKE '%@demo.oficiolink.test'
   AND p.role = 'specialist';

SELECT split_part(u.email, '@', 1) || '.jpg' AS archivo_esperado, p.full_name
  FROM public.users_profiles p JOIN auth.users u ON u.id = p.id
 WHERE p.role = 'specialist' AND u.email LIKE '%@demo.oficiolink.test'
 ORDER BY u.email;
