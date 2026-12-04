-- =============================================================================
-- OFICIOLINK — maintenance/seed_demo_data.sql
-- DATOS DE DEMOSTRACIÓN (todos ficticios) para exposiciones: especialistas verificados de varios
-- oficios y ciudades, clientes, portafolios, reseñas y solicitudes en distintos estados.
--
-- ⚠ SOLO PARA DEMOSTRACIONES. NO lo cargues en un sistema con usuarios reales:
--   las reseñas y las verificaciones que crea son SIMULADAS, y las cuentas comparten una
--   contraseña conocida (ver más abajo). Para quitarlo todo: maintenance/reset_demo_data.sql.
--
-- Requisitos: scripts 01 a 09 ejecutados y la llave `pii_master_key` en Vault.
-- Es repetible: puedes ejecutarlo varias veces sin duplicar datos.
--
-- IMÁGENES de portafolio: sube a Storage -> `portfolios` -> carpeta `demo` archivos con estos nombres
-- (los que falten se muestran con un color y el título del proyecto):
--   pintura-sala-antes.jpg      pintura-sala-despues.jpg
--   pintura-fachada-antes.jpg   pintura-fachada-despues.jpg
--   pintura-azotea-antes.jpg    pintura-azotea-despues.jpg
--   pintura-recamara-antes.jpg  pintura-recamara-despues.jpg
--
-- CUENTAS PARA INICIAR SESIÓN (misma contraseña, definida abajo en demo_config):
--   Cliente      mariana.solis@demo.oficiolink.test
--   Especialista arturo.pineda@demo.oficiolink.test   (pintor, tiene solicitudes en todos los estados)
-- =============================================================================
BEGIN;

-- Falla con un mensaje claro si falta la llave de cifrado
DO $$ BEGIN PERFORM private.pii_key(); END $$;

-- Configuración: cambia la URL si tu proyecto es otro, y la contraseña de las cuentas de demostración
CREATE TEMP TABLE demo_config ON COMMIT DROP AS
SELECT 'https://vnpautsrbfxaugobnome.supabase.co/storage/v1/object/public/portfolios/demo/'::TEXT AS base_url,
       'Demo-OficioLink-2026'::TEXT AS password;

-- Limpieza de una carga anterior (solicitudes y reseñas de demostración)
DELETE FROM public.verified_reviews WHERE service_request_id IN
  (SELECT id FROM public.service_requests WHERE folio ~ '^OL-2026-9[0-9]{3}$');
DELETE FROM public.service_requests WHERE folio ~ '^OL-2026-9[0-9]{3}$';

-- -----------------------------------------------------------------------------
-- Personas
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE demo_people (
  email TEXT PRIMARY KEY, full_name TEXT, role TEXT, city TEXT,
  zone TEXT, addr TEXT, phone TEXT,                                   -- clientes
  trade TEXT, headline TEXT, bio TEXT, zones TEXT[], years INT, fee NUMERIC, emergency BOOLEAN,
  resp TEXT, certs TEXT[], tools TEXT[], specialties TEXT[], jobs INT, price_range TEXT, -- especialistas
  uid UUID
) ON COMMIT DROP;

INSERT INTO demo_people (email, full_name, role, city, zone, addr, phone) VALUES
 ('mariana.solis@demo.oficiolink.test',     'Mariana Solís Ortega',    'client', 'CDMX',        'Col. Del Valle Centro, Benito Juárez',          'Calle Adolfo Prieto 1126, Col. Del Valle, CDMX',       '5545120893'),
 ('jorge.villarreal@demo.oficiolink.test',  'Jorge Villarreal Cantú',  'client', 'Monterrey',   'Col. Del Valle, San Pedro Garza García',        'Av. Vasconcelos 340, Col. Del Valle, San Pedro, N.L.', '8112345670'),
 ('daniela.reyes@demo.oficiolink.test',     'Daniela Reyes Montes',    'client', 'Guadalajara', 'Col. Providencia, Guadalajara',                 'Av. Providencia 2340, Providencia, Guadalajara',       '3318764521'),
 ('alejandro.fuentes@demo.oficiolink.test', 'Alejandro Fuentes Barrera','client','CDMX',        'Col. Coyoacán Centro, Coyoacán',                'Calle Francisco Sosa 85, Coyoacán, CDMX',              '5598761230'),
 ('lucia.hernandez@demo.oficiolink.test',   'Lucía Hernández Paredes', 'client', 'Puebla',      'Lomas de Angelópolis, San Andrés Cholula',      'Paseo de la Reina 12, Lomas de Angelópolis, Puebla',   '2221456789'),
 ('ricardo.castaneda@demo.oficiolink.test', 'Ricardo Castañeda Luna',  'client', 'Querétaro',   'Juriquilla, Querétaro',                         'Blvd. de las Américas 410, Juriquilla, Querétaro',     '4421987654');

INSERT INTO demo_people (email, full_name, role, city, trade, headline, bio, zones, years, fee, emergency, resp, certs, tools, specialties, jobs, price_range) VALUES
 ('arturo.pineda@demo.oficiolink.test','Arturo Pineda Salgado','specialist','CDMX','pintura',
  'Pintor e impermeabilizador profesional | Fachadas, interiores y azoteas con garantía por escrito',
  'Llevo 15 años pintando casas, oficinas y edificios en la Ciudad de México. Trabajo con equipo Airless y protejo muebles y pisos antes de empezar. Cotizo por escrito, cumplo las fechas y dejo el área limpia. Las impermeabilizaciones incluyen garantía de 5 años.',
  ARRAY['Benito Juárez','Coyoacán','Cuauhtémoc (Roma, Condesa)','Iztapalapa'], 15, 350, FALSE, '14 min promedio',
  ARRAY['Aplicador certificado en impermeabilizantes acrílicos','Curso de pintura epóxica industrial'],
  ARRAY['Garantía escrita de 5 años en impermeabilización','Equipo Airless profesional','Protección de muebles y limpieza al finalizar'],
  ARRAY['Impermeabilización de azoteas','Pintura de fachadas','Resane de humedad','Pintura epóxica'], 289, '$350 - $18,000 MXN'),
 ('rosa.guzman@demo.oficiolink.test','Rosa Elena Guzmán Prieto','specialist','Guadalajara','pintura',
  'Pintora de interiores y acabados decorativos | Asesoría de color incluida',
  'Once años dedicada a la pintura residencial y decorativa en Guadalajara y Zapopan. Te ayudo a elegir el color con muestras en tu pared y trabajo con pinturas lavables de baja emisión de olor. Puntualidad y limpieza son mi sello.',
  ARRAY['Zapopan','Guadalajara Centro','Providencia','Tlaquepaque'], 11, 300, FALSE, '20 min promedio',
  ARRAY['Curso de acabados decorativos y texturizados'],
  ARRAY['Asesoría de color con muestras','Pinturas lavables de bajo olor','Garantía de 12 meses en mano de obra'],
  ARRAY['Pintura de interiores','Texturas y estuco','Cambio de color','Pintura de closets y puertas'], 176, '$300 - $9,500 MXN'),
 ('miguel.trevino@demo.oficiolink.test','Miguel Ángel Treviño Garza','specialist','Monterrey','pintura',
  'Pintura residencial e industrial | Bodegas, oficinas y fachadas en Monterrey',
  'Dieciocho años de experiencia en pintura residencial, comercial e industrial. Coordino cuadrillas para trabajar en fines de semana sin detener tu operación. Manejo recubrimientos epóxicos y pintura anticorrosiva para naves y barandales.',
  ARRAY['Monterrey','San Pedro Garza García','San Nicolás','Guadalupe'], 18, 400, FALSE, '12 min promedio',
  ARRAY['Aplicador de recubrimientos epóxicos','Seguridad en trabajos en altura'],
  ARRAY['Cuadrillas para trabajos en fin de semana','Equipo de alturas certificado','Garantía de 2 años en recubrimientos'],
  ARRAY['Pintura industrial','Fachadas y oficinas','Pisos epóxicos','Pintura anticorrosiva'], 342, '$400 - $22,000 MXN'),
 ('ismael.cordero@demo.oficiolink.test','Ismael Cordero Beltrán','specialist','Puebla','pintura',
  'Pintor de fachadas y residencias en Puebla | Resane y sellado de grietas',
  'Nueve años pintando casas y fraccionamientos en Puebla, Cholula y Angelópolis. Antes de pintar reparo grietas y trato la humedad para que el acabado dure. Presupuestos claros y sin costos escondidos.',
  ARRAY['Puebla','San Andrés Cholula','Angelópolis','San Pedro Cholula'], 9, 280, FALSE, '18 min promedio',
  ARRAY['Curso de aplicación de impermeabilizantes'],
  ARRAY['Presupuesto por escrito sin costos ocultos','Sellado de grietas incluido','Garantía de 12 meses'],
  ARRAY['Pintura de fachadas','Sellado de grietas','Impermeabilización','Pintura de barandales'], 118, '$280 - $15,000 MXN'),
 ('roberto.mendoza@demo.oficiolink.test','Roberto Mendoza Morales','specialist','CDMX','electricidad',
  'Maestro electricista certificado NOM-001-SEDE | Centros de carga, tierras físicas y cargadores EV',
  'Catorce años resolviendo fallas eléctricas residenciales y comerciales. Diagnóstico con equipo de medición, cotización por escrito antes de tocar nada y garantía de 12 meses en mano de obra. Atiendo urgencias.',
  ARRAY['Benito Juárez','Coyoacán','Miguel Hidalgo','Cuauhtémoc'], 14, 450, TRUE, '8 min promedio',
  ARRAY['Estándar CONOCER EC0118','Instalador de cargadores para vehículos eléctricos'],
  ARRAY['Multímetro True RMS y cámara termográfica','Garantía escrita de 12 meses','Limpieza del área al concluir'],
  ARRAY['Centros de carga','Tierras físicas','Cargadores para auto eléctrico','Diagnóstico termográfico'], 318, '$450 - $9,500 MXN'),
 ('valeria.quiroz@demo.oficiolink.test','Valeria Quiroz Ledesma','specialist','Querétaro','electricidad',
  'Ingeniera electricista | Instalaciones residenciales, iluminación LED y automatización',
  'Ocho años diseñando e instalando sistemas eléctricos en casas nuevas y remodelaciones en Querétaro. Entrego planos y diagrama unifilar de cada instalación y trabajo con materiales de marcas certificadas.',
  ARRAY['Querétaro','Juriquilla','El Marqués','Corregidora'], 8, 400, TRUE, '10 min promedio',
  ARRAY['Ingeniería eléctrica, UAQ','Curso de domótica residencial'],
  ARRAY['Diagrama unifilar incluido','Materiales de marcas certificadas','Garantía de 12 meses'],
  ARRAY['Instalaciones nuevas','Iluminación LED','Domótica','Mantenimiento preventivo'], 134, '$400 - $16,000 MXN'),
 ('javier.dominguez@demo.oficiolink.test','Javier Domínguez Ríos','specialist','CDMX','plomeria',
  'Maestro plomero | Detección de fugas sin romper, bombas presurizadoras y boilers',
  'Dieciocho años en plomería residencial y de edificios. Detecto fugas ocultas con equipo acústico sin romper de más, instalo bombas presurizadoras silenciosas y trabajo con tubería de cobre y PPR. Servicio de urgencias.',
  ARRAY['Benito Juárez','Álvaro Obregón','Coyoacán','Iztacalco'], 18, 400, TRUE, '12 min promedio',
  ARRAY['Certificación en termofusión PPR','Curso de detección acústica de fugas'],
  ARRAY['Detección de fugas sin romper','Garantía de 12 meses en instalaciones','Refacciones originales'],
  ARRAY['Fugas ocultas','Bombas presurizadoras','Boilers','Termofusión'], 412, '$400 - $8,500 MXN'),
 ('humberto.salas@demo.oficiolink.test','Humberto Salas Ibarra','specialist','Monterrey','plomeria',
  'Plomero y gasista | Instalaciones hidráulicas, boilers y calentadores solares',
  'Doce años atendiendo hogares y negocios en el área metropolitana de Monterrey. Instalación y mantenimiento de boilers de paso, calentadores solares y redes de gas con prueba de hermeticidad por escrito.',
  ARRAY['Monterrey','San Nicolás','Apodaca','Santa Catarina'], 12, 380, TRUE, '15 min promedio',
  ARRAY['Instalador de gas LP y natural','Calentadores solares'],
  ARRAY['Prueba de hermeticidad por escrito','Garantía de 12 meses','Atención de urgencias'],
  ARRAY['Boilers y calentadores','Redes de gas','Cambio de tubería','Baños completos'], 265, '$380 - $12,000 MXN'),
 ('elena.vazquez@demo.oficiolink.test','Elena Vázquez Lira','specialist','Guadalajara','carpinteria',
  'Maestra ebanista | Cocinas integrales, clósets vestidores y muebles a medida',
  'Ebanista de segunda generación con taller propio en Zapopan. Entrego render 3D antes de cortar, uso herrajes de cierre lento y doy garantía de por vida en los herrajes. Muebles a medida que duran.',
  ARRAY['Zapopan','Guadalajara','Tlajomulco','Tonalá'], 11, 500, FALSE, '25 min promedio',
  ARRAY['Certificación en herrajes Blum'],
  ARRAY['Render 3D sin costo','Herrajes de cierre lento','Garantía de por vida en herrajes'],
  ARRAY['Cocinas integrales','Clósets vestidores','Puertas de madera','Restauración'], 194, '$1,200 - $45,000 MXN'),
 ('ricardo.santillan@demo.oficiolink.test','Ricardo Santillán Cruz','specialist','Querétaro','herreria',
  'Herrero y soldador certificado | Portones automáticos, pérgolas y estructuras',
  'Dieciséis años en herrería arquitectónica. Fabrico e instalo portones automáticos, barandales, pérgolas y escaleras con soldadura MIG certificada y pintura anticorrosiva de larga duración.',
  ARRAY['Querétaro','Corregidora','El Marqués','San Juan del Río'], 16, 450, FALSE, '18 min promedio',
  ARRAY['Soldador certificado AWS D1.1'],
  ARRAY['Soldadura MIG certificada','Pintura anticorrosiva incluida','Garantía de 2 años en estructura'],
  ARRAY['Portones automáticos','Pérgolas de acero','Barandales','Escaleras'], 245, '$900 - $35,000 MXN'),
 ('marco.garza@demo.oficiolink.test','Marco Antonio Garza Treviño','specialist','Monterrey','climatizacion',
  'Técnico en refrigeración y clima | Minisplits inverter, mantenimiento y carga de gas',
  'Doce años instalando y dando mantenimiento a aires acondicionados en Monterrey. Instalación con vacío y prueba de presión, tarjetas electrónicas y mantenimiento preventivo con químicos biodegradables.',
  ARRAY['Monterrey','San Pedro Garza García','Santa Catarina','Escobedo'], 12, 450, TRUE, '6 min promedio',
  ARRAY['Certificación en manejo de gases refrigerantes'],
  ARRAY['Instalación con vacío y prueba de presión','Garantía de 12 meses','Químicos biodegradables'],
  ARRAY['Minisplit inverter','Mantenimiento preventivo','Carga de gas R410A','Cámaras de refrigeración'], 520, '$450 - $15,000 MXN'),
 ('guadalupe.hernandez@demo.oficiolink.test','Guadalupe Hernández Ortiz','specialist','CDMX','albanileria',
  'Maestro albañil | Remodelación de baños, porcelanato y acabados finos',
  'Veinte años en remodelación residencial. Coloco porcelanato de gran formato con niveladores, hago baños completos y muros de tablaroca. Cotizo por metro cuadrado con materiales desglosados.',
  ARRAY['Coyoacán','Benito Juárez','Tlalpan','Xochimilco'], 20, 450, FALSE, '15 min promedio',
  ARRAY['Colocación de porcelanato rectificado'],
  ARRAY['Cotización desglosada por materiales','Porcelanato con niveladores','Garantía de 12 meses'],
  ARRAY['Baños completos','Porcelanato','Tablaroca','Aplanados'], 310, '$450 - $28,000 MXN'),
 ('fernando.aguilar@demo.oficiolink.test','Fernando Aguilar Soto','specialist','Puebla','cerrajeria',
  'Cerrajero | Cerraduras inteligentes, aperturas sin daño y control de acceso',
  'Diez años en seguridad residencial y comercial en Puebla. Apertura de puertas sin dañar la chapa, instalación de cerraduras biométricas y wifi, videoporteros IP y control de acceso para fraccionamientos.',
  ARRAY['Puebla','San Andrés Cholula','Angelópolis','Atlixco'], 10, 400, TRUE, '9 min promedio',
  ARRAY['Instalador de cerraduras inteligentes'],
  ARRAY['Apertura sin daño a la chapa','Garantía de 12 meses','Atención de urgencias 24/7'],
  ARRAY['Cerraduras inteligentes','Aperturas de emergencia','Videoporteros IP','Chapas de alta seguridad'], 227, '$400 - $14,000 MXN');

-- -----------------------------------------------------------------------------
-- Cuentas (si el correo ya existe, por ejemplo porque lo registraste en la app, se reutiliza)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
  v_id UUID;
  v_pwd TEXT := (SELECT password FROM demo_config);
BEGIN
  FOR r IN SELECT * FROM demo_people LOOP
    SELECT u.id INTO v_id FROM auth.users u WHERE u.email = r.email;
    IF v_id IS NULL THEN
      v_id := gen_random_uuid();
      INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, recovery_sent_at, last_sign_in_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, email_change_token_current,
        recovery_token, phone_change, phone_change_token, reauthentication_token
      ) VALUES (
        '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', r.email,
        extensions.crypt(v_pwd, extensions.gen_salt('bf')), NOW(), NOW(), NOW(),
        '{"provider":"email","providers":["email"]}'::JSONB,
        jsonb_build_object('full_name', r.full_name, 'role', r.role, 'city', r.city),
        NOW(), NOW(), '', '', '', '', '', '', '', ''
      );
      INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      VALUES (gen_random_uuid(), v_id, v_id::TEXT,
              jsonb_build_object('sub', v_id::TEXT, 'email', r.email, 'email_verified', TRUE, 'phone_verified', FALSE),
              'email', NOW(), NOW(), NOW());
    END IF;
    UPDATE demo_people SET uid = v_id WHERE email = r.email;
  END LOOP;
END $$;

-- Perfiles (el servidor puede fijar rol y verificación; no hay sesión de usuario en este script)
UPDATE public.users_profiles p
   SET full_name = d.full_name,
       role = d.role::public.user_role,
       city = d.city,
       headline = d.headline,
       bio = d.bio,
       coverage_zones = COALESCE(d.zones, ARRAY[]::TEXT[]),
       is_identity_verified = (d.role = 'specialist'),
       is_suspended = FALSE,
       completed_jobs = COALESCE(d.jobs, 0)
  FROM demo_people d
 WHERE p.id = d.uid;

-- Oficio principal de cada especialista
INSERT INTO public.specialist_trades (
  specialist_id, trade_category_id, is_primary, years_experience, base_diagnostic_fee_mxn,
  hourly_or_project_range_mxn, response_time_label, emergency_247, secondary_specialties, certifications, tools_and_warranty
)
SELECT d.uid, d.trade, TRUE, d.years, d.fee, d.price_range, d.resp, d.emergency, d.specialties, d.certs, d.tools
  FROM demo_people d WHERE d.role = 'specialist'
ON CONFLICT (specialist_id, trade_category_id) DO UPDATE SET
  is_primary = TRUE, years_experience = EXCLUDED.years_experience, base_diagnostic_fee_mxn = EXCLUDED.base_diagnostic_fee_mxn,
  hourly_or_project_range_mxn = EXCLUDED.hourly_or_project_range_mxn, response_time_label = EXCLUDED.response_time_label,
  emergency_247 = EXCLUDED.emergency_247, secondary_specialties = EXCLUDED.secondary_specialties,
  certifications = EXCLUDED.certifications, tools_and_warranty = EXCLUDED.tools_and_warranty;

-- Verificación de identidad aprobada (simulada: no hay documentos reales)
INSERT INTO public.identity_verifications (
  specialist_id, ine_front_private_path, ine_back_private_path, selfie_private_path,
  document_metadata_encrypted, validation_hash, badge_code, status, reviewed_at
)
SELECT d.uid, 'demo/' || d.uid || '/ine-frente.jpg', 'demo/' || d.uid || '/ine-reverso.jpg', 'demo/' || d.uid || '/selfie.jpg',
       private.encrypt_pii('{"demo":true}'),
       encode(extensions.digest(d.email, 'sha256'), 'hex'),
       'OL-MX-' || upper(left(d.trade, 4)) || '-' || lpad((100 + row_number() OVER (ORDER BY d.email))::TEXT, 4, '0'),
       'approved', NOW() - INTERVAL '75 days'
  FROM demo_people d WHERE d.role = 'specialist'
ON CONFLICT (specialist_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- Portafolios (antes y después)
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE demo_projects (
  email TEXT, ord INT, title TEXT, category TEXT, location TEXT, completed TEXT, duration TEXT, cost NUMERIC,
  descr TEXT, challenge TEXT, solution TEXT, materials TEXT[], img TEXT
) ON COMMIT DROP;

INSERT INTO demo_projects VALUES
 ('arturo.pineda@demo.oficiolink.test',1,'Resane de humedad y pintura de sala','Pintura e Impermeabilización','Col. Del Valle, CDMX','Noviembre 2026','2 días',4800,
  'Sala con pintura descarapelada y humedad en la parte baja del muro. Se eliminó el moho, se resanó y se pintó con acabado liso.',
  'Humedad por capilaridad con moho y pintura ampollada en el primer metro del muro.',
  'Tratamiento antihongos, sellador antisalitre y dos manos de pintura vinílica blanca.',
  ARRAY['Sellador antisalitre','Pintura vinílica lavable','Antihongos'],'pintura-sala'),
 ('arturo.pineda@demo.oficiolink.test',2,'Pintura de fachada con resane de grietas','Pintura e Impermeabilización','Col. Narvarte, CDMX','Octubre 2026','4 días',18500,
  'Fachada de dos niveles con pintura desgastada, manchas de lluvia y grietas en el friso. Renovación completa con tono beige y detalles en gris.',
  'Grietas en el friso y pintura calcinada por el sol en la cara sur.',
  'Lavado a presión, sellado de grietas, sellador y dos manos de pintura acrílica exterior.',
  ARRAY['Pintura acrílica exterior','Sellador acrílico','Sellador de grietas'],'pintura-fachada'),
 ('arturo.pineda@demo.oficiolink.test',3,'Impermeabilización de azotea de 60 m²','Pintura e Impermeabilización','Col. Roma, CDMX','Septiembre 2026','2 días',16800,
  'Azotea de concreto con grietas, charcos y filtraciones hacia la recámara. Se impermeabilizó con garantía escrita de 5 años.',
  'Filtraciones recurrentes por grietas y encharcamientos alrededor del tinaco.',
  'Sellado de grietas con elastomérico, primario y dos capas de impermeabilizante acrílico con malla de refuerzo.',
  ARRAY['Impermeabilizante acrílico','Malla de refuerzo','Sellador elastomérico'],'pintura-azotea'),
 ('rosa.guzman@demo.oficiolink.test',1,'Cambio de color y pintura de recámara','Pintura e Impermeabilización','Col. Providencia, Guadalajara','Noviembre 2026','1 día',3900,
  'Recámara con pintura amarilla opaca. Se cambió a verde salvia con acabado liso, protegiendo muebles y piso.',
  'Mueble grande que no podía moverse y pintura anterior con imperfecciones.',
  'Protección completa, lijado de imperfecciones y dos manos de pintura vinílica lavable.',
  ARRAY['Pintura vinílica lavable','Cinta de enmascarar','Lijas'],'pintura-recamara'),
 ('rosa.guzman@demo.oficiolink.test',2,'Pintura y resane de sala','Pintura e Impermeabilización','Zapopan, Jalisco','Octubre 2026','2 días',5200,
  'Sala y comedor con paredes manchadas. Se resanó y se pintó en blanco hueso con acabado uniforme.',
  'Manchas de humedad antigua y varios parches mal hechos.',
  'Resane con pasta, sellador y dos manos de pintura lavable.',
  ARRAY['Pasta para resane','Sellador','Pintura lavable'],'pintura-sala'),
 ('miguel.trevino@demo.oficiolink.test',1,'Pintura de fachada de oficinas','Pintura e Impermeabilización','San Pedro Garza García, N.L.','Noviembre 2026','5 días',24500,
  'Fachada de edificio de oficinas trabajada en fines de semana para no detener la operación.',
  'Trabajo en altura y horario restringido.',
  'Andamios certificados, limpieza a presión y pintura acrílica de alto desempeño.',
  ARRAY['Pintura acrílica de alto desempeño','Andamios certificados'],'pintura-fachada'),
 ('miguel.trevino@demo.oficiolink.test',2,'Impermeabilización de azotea industrial','Pintura e Impermeabilización','Apodaca, N.L.','Agosto 2026','3 días',31800,
  'Azotea de nave con filtraciones. Sellado e impermeabilización con garantía de 2 años.',
  'Superficie extensa con juntas dañadas y encharcamientos.',
  'Sellado de juntas, primario y dos capas de impermeabilizante con refuerzo.',
  ARRAY['Impermeabilizante acrílico','Malla de poliéster'],'pintura-azotea'),
 ('ismael.cordero@demo.oficiolink.test',1,'Pintura de fachada en Angelópolis','Pintura e Impermeabilización','Lomas de Angelópolis, Puebla','Noviembre 2026','3 días',15800,
  'Casa de dos niveles con pintura deteriorada. Sellado de grietas y pintura acrílica en tono arena.',
  'Grietas finas por asentamiento y desgaste por intemperie.',
  'Sellado de grietas, sellador y dos manos de pintura acrílica exterior.',
  ARRAY['Pintura acrílica exterior','Sellador de grietas'],'pintura-fachada'),
 ('ismael.cordero@demo.oficiolink.test',2,'Impermeabilización de azotea de casa','Pintura e Impermeabilización','San Andrés Cholula, Puebla','Octubre 2026','2 días',13900,
  'Azotea con filtraciones en temporada de lluvias. Impermeabilización con garantía escrita.',
  'Filtraciones por grietas en la unión con el pretil.',
  'Sellado de unión, primario y dos capas de impermeabilizante terracota.',
  ARRAY['Impermeabilizante terracota','Primario'],'pintura-azotea'),
 ('ismael.cordero@demo.oficiolink.test',3,'Pintura de recámaras principales','Pintura e Impermeabilización','Puebla, Puebla','Septiembre 2026','2 días',6400,
  'Dos recámaras con cambio de color y acabado liso, protegiendo muebles y pisos.',
  'Muebles que no se podían sacar de las habitaciones.',
  'Protección completa y dos manos de pintura vinílica lavable.',
  ARRAY['Pintura vinílica lavable','Cinta de enmascarar'],'pintura-recamara'),
 ('roberto.mendoza@demo.oficiolink.test',1,'Cambio de centro de carga y balanceo de fases','Electricidad','Col. Del Valle, CDMX','Noviembre 2026','1 día',4200,
  'Sustitución de centro de carga antiguo con falso contacto por uno nuevo, rotulado y con supresor de picos.',
  'Centro de carga viejo con calentamiento y fases desbalanceadas.',
  'Centro de carga Square D nuevo, balanceo de circuitos y rotulado de cada pastilla.',
  ARRAY['Centro de carga Square D','Interruptores termomagnéticos','Cable THW calibre 10'],'electricidad-centro-carga'),
 ('roberto.mendoza@demo.oficiolink.test',2,'Instalación de cargador para auto eléctrico','Electricidad','Col. Condesa, CDMX','Octubre 2026','1 día',6800,
  'Línea dedicada en tubería conduit desde el medidor hasta la cochera para un cargador de 48 A.',
  'Trayecto de 18 metros con curvas y canalización aparente.',
  'Tubería conduit galvanizada, cable calibre 6 y protección termomagnética dedicada.',
  ARRAY['Tubería conduit','Cable calibre 6','Interruptor 2x60 A'],'electricidad-cargador'),
 ('valeria.quiroz@demo.oficiolink.test',1,'Rehabilitación de instalación eléctrica de casa de 90 m²','Electricidad','Juriquilla, Querétaro','Noviembre 2026','4 días',14500,
  'Casa con cableado antiguo. Se renovó la instalación completa con tierra física y centro de carga nuevo.',
  'Cable de aluminio antiguo y ausencia de tierra física.',
  'Recableado con cobre, tierra física, centro de carga nuevo y diagrama unifilar.',
  ARRAY['Cable de cobre THW','Tierra física','Centro de carga'],'electricidad-rehabilitacion'),
 ('valeria.quiroz@demo.oficiolink.test',2,'Iluminación LED en patio y jardín','Electricidad','El Marqués, Querétaro','Octubre 2026','2 días',5200,
  'Iluminación decorativa y de seguridad con control por horario.',
  'Instalación en exterior con humedad y trayectos subterráneos.',
  'Canalización subterránea, luminarias IP65 y temporizador.',
  ARRAY['Luminarias LED IP65','Tubería subterránea'],'electricidad-iluminacion'),
 ('javier.dominguez@demo.oficiolink.test',1,'Detección y reparación de fuga oculta','Plomería','Col. Narvarte, CDMX','Noviembre 2026','1 día',3600,
  'Fuga detectada con equipo acústico en tubería empotrada; se abrió solo lo necesario.',
  'Consumo de agua elevado sin fuga visible.',
  'Detección acústica, reparación con termofusión y resane del muro.',
  ARRAY['Tubería PPR','Coples de termofusión'],'plomeria-fuga'),
 ('javier.dominguez@demo.oficiolink.test',2,'Instalación de bomba presurizadora silenciosa','Plomería','Col. Coyoacán, CDMX','Octubre 2026','1 día',5900,
  'Mejora de presión para tres servicios con bomba silenciosa y válvulas nuevas.',
  'Baja presión en el segundo piso.',
  'Bomba presurizadora, válvula check y tubería nueva de 3/4 pulgada.',
  ARRAY['Bomba presurizadora','Válvula check','Tubería PPR'],'plomeria-bomba'),
 ('humberto.salas@demo.oficiolink.test',1,'Cambio de tubería de cobre a PPR','Plomería','San Nicolás, N.L.','Noviembre 2026','2 días',9800,
  'Sustitución de tubería antigua con fugas por red nueva de PPR.',
  'Tubería de cobre con picaduras y fugas repetidas.',
  'Red nueva de PPR por termofusión con prueba de presión.',
  ARRAY['Tubería PPR','Coples y codos de termofusión'],'plomeria-ppr'),
 ('humberto.salas@demo.oficiolink.test',2,'Boiler de paso y calentador solar','Plomería','Apodaca, N.L.','Septiembre 2026','1 día',7400,
  'Instalación de boiler de paso y calentador solar con prueba de hermeticidad por escrito.',
  'Instalación de gas sin prueba de hermeticidad.',
  'Nueva línea de gas, boiler de paso y calentador solar con prueba documentada.',
  ARRAY['Boiler de paso','Calentador solar'],'plomeria-boiler'),
 ('elena.vazquez@demo.oficiolink.test',1,'Cocina integral en melamina texturizada','Carpintería','Zapopan, Jalisco','Noviembre 2026','12 días',42000,
  'Cocina integral con herrajes de cierre lento y cubierta de cuarzo.',
  'Espacio irregular con columnas y tuberías aparentes.',
  'Diseño 3D, corte industrial y herrajes Blum de cierre lento.',
  ARRAY['Melamina texturizada','Herrajes Blum','Cubierta de cuarzo'],'carpinteria-cocina'),
 ('elena.vazquez@demo.oficiolink.test',2,'Clóset vestidor a medida','Carpintería','Providencia, Guadalajara','Octubre 2026','8 días',28500,
  'Vestidor con iluminación LED, cajones con cierre lento y zapatero extraíble.',
  'Recámara con techo inclinado.',
  'Diseño a medida aprovechando el desnivel y acabados en melamina.',
  ARRAY['Melamina','Herrajes de cierre lento','Iluminación LED'],'carpinteria-closet'),
 ('ricardo.santillan@demo.oficiolink.test',1,'Portón automático corredizo','Herrería','Juriquilla, Querétaro','Noviembre 2026','5 días',31000,
  'Portón corredizo de 5 metros con motor, control remoto y fotoceldas de seguridad.',
  'Piso con desnivel y espacio de recorrido limitado.',
  'Riel nivelado, estructura en PTR y motor con sistema de seguridad.',
  ARRAY['PTR 2 pulgadas','Motor corredizo','Fotoceldas'],'herreria-porton'),
 ('ricardo.santillan@demo.oficiolink.test',2,'Pérgola de acero con cristal templado','Herrería','Corregidora, Querétaro','Octubre 2026','6 días',26500,
  'Pérgola estructural en PTR con cubierta de cristal templado.',
  'Claros grandes y carga de viento.',
  'Cálculo de estructura, soldadura MIG y pintura anticorrosiva.',
  ARRAY['PTR','Cristal templado','Pintura anticorrosiva'],'herreria-pergola'),
 ('marco.garza@demo.oficiolink.test',1,'Instalación de 3 minisplits inverter','Climatización','San Pedro Garza García, N.L.','Noviembre 2026','1 día',28900,
  'Tres equipos inverter con vacío, prueba de presión y soportes en azotea.',
  'Trayectos largos de tubería entre unidades.',
  'Tubería de cobre aislada, vacío profundo y prueba de presión.',
  ARRAY['Minisplit inverter','Tubería de cobre','Soportes'],'climatizacion-minisplit'),
 ('marco.garza@demo.oficiolink.test',2,'Mantenimiento y carga de gas en oficinas','Climatización','Monterrey, N.L.','Septiembre 2026','1 día',4800,
  'Mantenimiento preventivo y carga de gas en cinco equipos de oficina.',
  'Equipos con baja eficiencia por falta de mantenimiento.',
  'Lavado químico biodegradable y carga de gas con medición.',
  ARRAY['Gas R410A','Químico biodegradable'],'climatizacion-mantenimiento'),
 ('guadalupe.hernandez@demo.oficiolink.test',1,'Remodelación integral de baño con porcelanato','Albañilería','Coyoacán, CDMX','Noviembre 2026','10 días',24500,
  'Baño completo con porcelanato rectificado, nicho iluminado y regadera nueva.',
  'Baño pequeño con desniveles y tubería antigua.',
  'Nivelación, impermeabilizado, porcelanato con niveladores y tubería nueva.',
  ARRAY['Porcelanato rectificado','Niveladores','Impermeabilizante'],'albanileria-bano'),
 ('guadalupe.hernandez@demo.oficiolink.test',2,'Muro de tablaroca y nicho iluminado','Albañilería','Benito Juárez, CDMX','Octubre 2026','3 días',8900,
  'División de espacio con tablaroca, nicho decorativo con iluminación y acabado liso.',
  'Dividir sin obra pesada ni polvo excesivo.',
  'Estructura de canal y poste, tablaroca doble cara y pasta.',
  ARRAY['Tablaroca','Canal y poste','Pasta'],'albanileria-tablaroca'),
 ('fernando.aguilar@demo.oficiolink.test',1,'Cerradura inteligente biométrica en puerta principal','Cerrajería','Angelópolis, Puebla','Noviembre 2026','1 día',6200,
  'Instalación de cerradura con huella, código y llave, con respaldo.',
  'Puerta de madera con perforación no estándar.',
  'Adaptación de la perforación sin dañar el acabado.',
  ARRAY['Cerradura biométrica','Kit de adaptación'],'cerrajeria-biometrica'),
 ('fernando.aguilar@demo.oficiolink.test',2,'Videoportero IP y control de acceso','Cerrajería','San Andrés Cholula, Puebla','Octubre 2026','2 días',9400,
  'Videoportero con acceso desde el celular y control de acceso con tarjeta.',
  'Cableado en cochera y acceso desde la banqueta.',
  'Canalización, cámara IP y lector de tarjetas.',
  ARRAY['Videoportero IP','Lector de tarjetas'],'cerrajeria-videoportero');

DELETE FROM public.portfolio_projects WHERE specialist_id IN (SELECT uid FROM demo_people WHERE role = 'specialist');

INSERT INTO public.portfolio_projects (
  specialist_id, trade_category_id, title, category_label, location, completed_date, duration, approx_cost_mxn,
  description, technical_challenge, solution_applied, materials_used, before_image_url, after_image_url, gallery_images, created_at
)
SELECT d.uid, d.trade, p.title, p.category, p.location, p.completed, p.duration, p.cost,
       p.descr, p.challenge, p.solution, p.materials,
       (SELECT base_url FROM demo_config) || p.img || '-antes.jpg',
       (SELECT base_url FROM demo_config) || p.img || '-despues.jpg',
       ARRAY[(SELECT base_url FROM demo_config) || p.img || '-despues.jpg'],
       NOW() - (p.ord * INTERVAL '23 days')
  FROM demo_projects p JOIN demo_people d ON d.email = p.email;

-- -----------------------------------------------------------------------------
-- Servicios concluidos con reseñas (la reputación se recalcula sola por el disparador)
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE demo_templates (trade TEXT, idx INT, cnt INT, title TEXT, descr TEXT, comment TEXT, budget NUMERIC) ON COMMIT DROP;
INSERT INTO demo_templates (trade, idx, cnt, title, descr, comment, budget) VALUES
 ('pintura',1,8,'Pintura de sala y comedor','Quiero pintar sala y comedor; las paredes están manchadas y con pintura vieja.','Quedó impecable. Protegieron todos los muebles y dejaron limpio. Llegó puntual y el color quedó justo como lo pedí.',5200),
 ('pintura',2,8,'Resane de humedad en muro','Tengo humedad en la parte baja del muro de la recámara y la pintura se está cayendo.','Me explicó la causa de la humedad antes de pintar y la resolvió de raíz. Ya pasó una temporada de lluvias y no ha regresado.',4300),
 ('pintura',3,8,'Impermeabilización de azotea','Se filtra agua a la recámara de arriba cada vez que llueve fuerte.','Trabajo muy profesional. Dejó garantía por escrito y en la primera tormenta no hubo ni una gota. Totalmente recomendado.',14800),
 ('pintura',4,8,'Pintura de fachada','La fachada está muy desgastada y con manchas de lluvia; quiero renovarla.','La casa se ve nueva. Cuidaron los detalles en ventanas y portón, y cumplieron los días que prometieron.',17500),
 ('pintura',5,8,'Pintura de recámaras','Quiero cambiar de color dos recámaras; tengo muebles que no puedo sacar.','Cuidadoso con los muebles y muy limpio. El acabado liso se nota, ni una gota en el piso.',6800),
 ('pintura',6,8,'Pintura epóxica en cochera','Necesito pintura epóxica para el piso de la cochera; tiene manchas de aceite.','Quedó un piso resistente y parejo. Explicó cuánto debía esperar antes de meter el coche. Muy serio.',7900),
 ('pintura',7,8,'Pintura de oficina','Quiero pintar mi oficina de 40 metros cuadrados en fin de semana para no detener la operación.','Trabajaron sábado y domingo y el lunes la oficina estaba lista. Muy ordenados y sin olor fuerte.',9400),
 ('pintura',8,8,'Pintura de barda y portón','La barda exterior está descascarada y el portón con óxido.','Lijaron y trataron el óxido antes de pintar, no solo taparon. Se nota la diferencia en durabilidad.',8200),
 ('electricidad',1,5,'Se bota el pastillero al usar el horno','Se bota el pastillero cuando prendo el horno eléctrico y el microondas al mismo tiempo.','Encontró la falla en minutos con su equipo de medición y me explicó todo. Dejó el tablero ordenado y etiquetado.',2800),
 ('electricidad',2,5,'Cambio de centro de carga','El centro de carga es muy viejo y huele a quemado.','Llegó el mismo día. Muy profesional, con cotización clara antes de tocar nada.',4600),
 ('electricidad',3,5,'Contactos con tierra física','Quiero instalar contactos polarizados con tierra física en toda la casa.','Excelente trabajo, cableado limpio y con prueba de cada contacto. Pagué lo que cotizó, sin sorpresas.',5400),
 ('electricidad',4,5,'Luces que parpadean','Las luces de la sala parpadean y bajan de intensidad.','Era un neutro flojo. Lo resolvió con garantía por escrito. Puntual y amable.',1900),
 ('electricidad',5,5,'Cargador para auto eléctrico','Necesito instalar un cargador para auto eléctrico en la cochera.','Instalación impecable con la tubería bien tendida. Me dejó un documento con las especificaciones.',7200),
 ('plomeria',1,5,'Fuga de agua en el baño','Hay una mancha de humedad en el muro del baño y el recibo del agua subió mucho.','Detectó la fuga sin romper de más. Rápido, limpio y con un precio justo.',3600),
 ('plomeria',2,5,'Poca presión de agua','El agua llega con muy poca presión a la regadera del segundo piso.','Instaló la bomba y quedó silenciosa. La presión es otra, muy conforme con el resultado.',5900),
 ('plomeria',3,5,'Cambio de boiler','El boiler de paso ya no calienta bien y huele a gas.','Revisó todo el gas con prueba de hermeticidad y me dio el reporte por escrito. Muy responsable.',4800),
 ('plomeria',4,5,'Tinaco con fuga','El tinaco gotea por la base y el flotador no cierra.','Llegó el mismo día y lo dejó funcionando. Explicó qué había fallado y cómo evitarlo.',2400),
 ('plomeria',5,5,'Cambio de llaves y WC','Quiero cambiar las llaves del lavabo y el WC que gotea.','Trabajo limpio y rápido. Dejó todo seco y sin goteos. Lo volvería a llamar.',3100),
 ('carpinteria',1,5,'Cocina integral','Quiero una cocina integral a medida con cubierta de cuarzo.','Cumplió la fecha y la cocina quedó igual que el render. Los herrajes cierran suave y el acabado es de primera.',42000),
 ('carpinteria',2,5,'Clóset vestidor','Necesito un clóset vestidor con cajones y zapatero.','Aprovechó cada centímetro del cuarto. Se nota la calidad del trabajo y de los materiales.',28500),
 ('carpinteria',3,5,'Puerta principal de madera','Quiero una puerta principal de madera maciza con chapa de seguridad.','La puerta quedó preciosa y ajusta perfecto. Muy detallista con el acabado.',16800),
 ('carpinteria',4,5,'Restauración de comedor','Tengo un comedor antiguo de mi abuela que quiero restaurar.','Devolvió la vida a un mueble que creí perdido. Respetó el diseño original y el barniz quedó perfecto.',7400),
 ('carpinteria',5,5,'Librero a medida','Quiero un librero a medida para la sala con espacio para la televisión.','Muy buena comunicación durante todo el proceso y el resultado superó lo que imaginaba.',12900),
 ('herreria',1,5,'Portón automático','Necesito un portón corredizo automático para la cochera.','Trabajo sólido y bien terminado. El motor funciona perfecto y me explicó cómo darle mantenimiento.',31000),
 ('herreria',2,5,'Pérgola de acero','Quiero una pérgola de acero con cubierta de cristal en el patio.','La estructura quedó firme y con un acabado muy limpio. Cumplió con el diseño y el presupuesto.',26500),
 ('herreria',3,5,'Barandal de escalera','Necesito un barandal de acero para la escalera interior.','Quedó elegante y seguro. Las soldaduras son muy prolijas y la pintura está pareja.',11800),
 ('herreria',4,5,'Reja de protección','Quiero rejas de protección para las ventanas de la planta baja.','Instalación rápida y bien hecha. Se ven bien y dan mucha seguridad.',9300),
 ('herreria',5,5,'Escalera de caracol','Necesito una escalera de caracol para llegar a la azotea.','Trabajo de primera calidad y muy puntual en la entrega. La recomiendo ampliamente.',19400),
 ('climatizacion',1,5,'Instalación de minisplit','Quiero instalar tres minisplits inverter en recámaras y sala.','Instalación limpia y con todo probado. El aire enfría rápido y casi no se escucha.',28900),
 ('climatizacion',2,5,'El aire no enfría','El minisplit prende pero ya no enfría como antes.','Detectó la fuga y recargó gas. Ahora funciona como nuevo, explicó todo el proceso.',3200),
 ('climatizacion',3,5,'Mantenimiento de equipos','Necesito mantenimiento preventivo para cinco equipos de oficina.','Muy ordenados y rápidos. Nos dieron un reporte de cada equipo y ya no hay goteos.',4800),
 ('climatizacion',4,5,'Cambio de tarjeta electrónica','El aire marca error y no arranca.','Diagnóstico acertado y reparación el mismo día. Precio justo y con garantía.',2900),
 ('climatizacion',5,5,'Reubicación de equipo','Quiero cambiar de lugar el minisplit de la recámara.','Hizo la reubicación con vacío y todo funciona perfecto. Muy profesional y amable.',3800),
 ('albanileria',1,5,'Remodelación de baño','Quiero remodelar el baño completo con porcelanato.','El baño quedó espectacular. Cotización clara desde el inicio y sin sorpresas al final.',24500),
 ('albanileria',2,5,'Muro de tablaroca','Necesito dividir un espacio con un muro de tablaroca.','Rápido y limpio, casi sin polvo. El muro quedó liso y firme.',8900),
 ('albanileria',3,5,'Piso de porcelanato','Quiero colocar porcelanato en sala y comedor.','El piso quedó parejo y sin desniveles. Se nota la experiencia en la colocación.',18700),
 ('albanileria',4,5,'Aplanado y resane','Las paredes de la cochera están con aplanado dañado.','Trabajo serio y cuidadoso. Resanó todo y quedó listo para pintar.',6200),
 ('albanileria',5,5,'Ampliación de cuarto','Quiero construir un cuarto de servicio en la azotea.','Cumplió tiempos y presupuesto. Dejó todo limpio y bien terminado.',54000),
 ('cerrajeria',1,5,'Apertura de puerta','Me quedé fuera de mi casa y necesito que abran la puerta sin dañarla.','Llegó en minutos y abrió sin dañar nada. Muy amable y con precio justo.',700),
 ('cerrajeria',2,5,'Cerradura inteligente','Quiero una cerradura inteligente con huella para la puerta principal.','Instalación impecable y me enseñó a configurarla. Funciona perfecto desde el celular.',6200),
 ('cerrajeria',3,5,'Cambio de chapas','Necesito cambiar las chapas de toda la casa por unas de más seguridad.','Rápido y ordenado, y me entregó todas las llaves. Muy buena atención.',4800),
 ('cerrajeria',4,5,'Videoportero IP','Quiero un videoportero con acceso desde el celular.','Quedó muy bien instalado y se ve nítido. Dejó explicado cómo usar la aplicación.',9400),
 ('cerrajeria',5,5,'Cerradura de reja','La cerradura de la reja del portón ya no sirve.','Trabajo rápido, limpio y con garantía. Lo recomiendo con confianza.',1900);

CREATE TEMP TABLE demo_scores (n INT, p INT, q INT, c INT, f INT) ON COMMIT DROP;
INSERT INTO demo_scores VALUES (0,5,5,5,5),(1,5,4,5,5),(2,4,5,5,4),(3,5,5,4,5),(4,5,5,5,4),(5,4,5,5,5),(6,5,4,4,5),(7,5,5,5,5);

CREATE TEMP TABLE demo_jobs ON COMMIT DROP AS
WITH spec AS (
  SELECT d.*, row_number() OVER (ORDER BY d.email) AS sn FROM demo_people d WHERE d.role = 'specialist'
), cli AS (
  SELECT d.*, row_number() OVER (ORDER BY d.email) - 1 AS cn FROM demo_people d WHERE d.role = 'client'
)
SELECT s.uid AS spec_id, c.uid AS client_id, s.trade, s.sn, k.k,
       t.title, t.descr, t.comment, t.budget, c.zone, c.addr, c.phone,
       sc.p, sc.q, sc.c AS cl, sc.f,
       NOW() - ((k.k * 41 + s.sn * 5) * INTERVAL '1 day') AS completed_at,
       row_number() OVER (ORDER BY s.sn, k.k) AS rn
  FROM spec s
  JOIN generate_series(1, 5) k(k) ON k.k <= 3 + (s.sn % 3)
  JOIN cli c ON c.cn = (s.sn + k.k) % 6
  JOIN demo_templates t ON t.trade = s.trade AND t.idx = ((s.sn * 3 + k.k) % t.cnt) + 1
  JOIN demo_scores sc ON sc.n = (s.sn + k.k) % 8;

INSERT INTO public.service_requests (
  folio, client_id, specialist_id, problem_title, problem_description, urgency, address_encrypted, client_zone_public,
  client_phone_encrypted, suggested_date, suggested_at, estimated_budget_mxn, quoted_amount_mxn, quote_notes, warranty_days,
  status, completed_at, created_at, updated_at
)
SELECT 'OL-2026-' || (9000 + j.rn), j.client_id, j.spec_id, j.title, j.descr, 'proximos_dias',
       private.encrypt_pii(j.addr), j.zone, private.encrypt_pii(j.phone),
       to_char(j.completed_at - INTERVAL '1 day', 'DD/MM/YYYY HH24:MI'), j.completed_at - INTERVAL '1 day',
       j.budget, j.budget, 'Incluye mano de obra, materiales y garantía por escrito.', 365,
       'completed', j.completed_at, j.completed_at - INTERVAL '6 days', j.completed_at
  FROM demo_jobs j;

INSERT INTO public.verified_reviews (
  service_request_id, client_id, specialist_id, punctuality_score, quality_score, cleanliness_score, fair_price_score,
  comment_sanitized, created_at
)
SELECT sr.id, j.client_id, j.spec_id, j.p, j.q, j.cl, j.f, j.comment, j.completed_at + INTERVAL '1 day'
  FROM demo_jobs j JOIN public.service_requests sr ON sr.folio = 'OL-2026-' || (9000 + j.rn);

-- -----------------------------------------------------------------------------
-- Solicitudes abiertas, para mostrar los paneles de cliente y de especialista
-- -----------------------------------------------------------------------------
CREATE TEMP TABLE demo_open (n INT, spec_email TEXT, client_email TEXT, status TEXT, title TEXT, descr TEXT,
                             urgency TEXT, budget NUMERIC, quote NUMERIC, notes TEXT, hours INT) ON COMMIT DROP;
INSERT INTO demo_open VALUES
 (1,'arturo.pineda@demo.oficiolink.test','mariana.solis@demo.oficiolink.test','requested','Pintura de fachada y barda','Quiero renovar la fachada de mi casa y pintar la barda; hay manchas de lluvia y pintura descarapelada.','proximos_dias',16000,NULL,NULL,5),
 (2,'arturo.pineda@demo.oficiolink.test','alejandro.fuentes@demo.oficiolink.test','requested','Resane de humedad en techo','Mancha grande de humedad en el techo de la recámara que se está ampliando con las lluvias.','emergencia_hoy',4500,NULL,NULL,2),
 (3,'arturo.pineda@demo.oficiolink.test','mariana.solis@demo.oficiolink.test','quoted','Impermeabilización de azotea','Se filtra agua a la recámara de arriba; la azotea tiene unos 45 metros cuadrados.','programado',13500,14800,'Incluye sellado de grietas, primario y dos capas de impermeabilizante acrílico con malla. Garantía escrita de 5 años.',30),
 (4,'arturo.pineda@demo.oficiolink.test','mariana.solis@demo.oficiolink.test','in_progress','Pintura de sala y escalera','Pintar sala, comedor y la escalera con pintura lavable en tono blanco hueso.','proximos_dias',7800,8200,'Dos manos de pintura vinílica lavable, protección de muebles y limpieza final.',72),
 (5,'arturo.pineda@demo.oficiolink.test','mariana.solis@demo.oficiolink.test','completed','Pintura de recámara','Cambiar de color mi recámara principal a verde salvia con acabado liso.','proximos_dias',3900,3900,'Dos manos de pintura vinílica lavable y protección de muebles.',240),
 (6,'javier.dominguez@demo.oficiolink.test','mariana.solis@demo.oficiolink.test','quoted','Fuga en el baño','Hay una mancha de humedad en el muro del baño y el recibo del agua subió mucho.','proximos_dias',3500,3800,'Detección acústica de la fuga, reparación con termofusión y resane del muro.',20),
 (7,'roberto.mendoza@demo.oficiolink.test','mariana.solis@demo.oficiolink.test','requested','Contactos sin corriente','Varios contactos de la cocina dejaron de funcionar de un día para otro.','proximos_dias',1800,NULL,NULL,9),
 (8,'miguel.trevino@demo.oficiolink.test','jorge.villarreal@demo.oficiolink.test','requested','Pintura de bodega','Necesito pintar una bodega de 300 metros cuadrados, preferentemente en fin de semana.','programado',38000,NULL,NULL,7),
 (9,'rosa.guzman@demo.oficiolink.test','daniela.reyes@demo.oficiolink.test','quoted','Pintura decorativa en sala','Quiero una pared de acento con textura en la sala y pintar el resto en tono claro.','programado',6200,6900,'Incluye asesoría de color, textura decorativa en una pared y dos manos en el resto.',26);

INSERT INTO public.service_requests (
  folio, client_id, specialist_id, problem_title, problem_description, urgency, address_encrypted, client_zone_public,
  client_phone_encrypted, suggested_date, suggested_at, estimated_budget_mxn, quoted_amount_mxn, quote_notes, warranty_days,
  status, completed_at, created_at, updated_at
)
SELECT 'OL-2026-' || (9100 + o.n), c.uid, s.uid, o.title, o.descr, o.urgency::public.urgency_level,
       private.encrypt_pii(c.addr), c.zone, private.encrypt_pii(c.phone),
       to_char(NOW() + INTERVAL '3 days', 'DD/MM/YYYY') || ' 10:00', date_trunc('hour', NOW() + INTERVAL '3 days'),
       o.budget, o.quote, o.notes, CASE WHEN o.quote IS NULL THEN 365 ELSE 365 END,
       o.status::public.service_request_status,
       CASE WHEN o.status = 'completed' THEN NOW() - (o.hours * INTERVAL '1 hour') + INTERVAL '2 hours' END,
       NOW() - (o.hours * INTERVAL '1 hour'),
       NOW() - (o.hours * INTERVAL '1 hour') + INTERVAL '1 hour'
  FROM demo_open o
  JOIN demo_people s ON s.email = o.spec_email
  JOIN demo_people c ON c.email = o.client_email;

-- Contadores de trabajos concluidos mostrados en cada perfil
UPDATE public.users_profiles p SET completed_jobs = d.jobs FROM demo_people d WHERE p.id = d.uid AND d.role = 'specialist';

COMMIT;

-- Resumen
SELECT 'especialistas verificados' AS dato, count(*)::TEXT AS valor FROM public.v_public_specialists_directory
UNION ALL SELECT 'proyectos de portafolio', count(*)::TEXT FROM public.portfolio_projects
UNION ALL SELECT 'reseñas verificadas', count(*)::TEXT FROM public.verified_reviews
UNION ALL SELECT 'solicitudes', count(*)::TEXT FROM public.service_requests;
