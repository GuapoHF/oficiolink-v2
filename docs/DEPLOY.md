# Puesta en marcha de OficioLink

Todo lo que sigue se hace una sola vez. Tiempo estimado: 20 minutos.

## 1. Crear el proyecto en Supabase
1. Entra a https://supabase.com y crea un proyecto (región cercana a México).
2. Guarda la contraseña de la base de datos en un gestor de contraseñas.

## 2. Crear las tablas y políticas de seguridad
En **SQL Editor** ejecuta, **en este orden**, el contenido de cada archivo de `database/`:

1. `01_schema.sql`
2. `02_rls_policies.sql`
3. `03_security_triggers.sql`
4. `04_seed_data.sql`
5. `05_production_hardening.sql`
6. `06_review_alerts.sql` (avisos por reseñas negativas y baja de cuentas)
7. `07_location_and_schedule.sql` (fecha/hora real y ubicación cifrada en las solicitudes)
8. `08_account_deletion_support.sql` (permite borrar cuentas sin romper la bitácora inmutable)
9. `09_storage_hardening.sql` (el bucket público de portafolios deja de poder listarse)

> Si `05` falla con `vault.decrypted_secrets does not exist`, activa la extensión en
> **Database → Extensions → supabase_vault** y vuelve a ejecutarlo.

## 3. Llave de cifrado (obligatoria)
Genera 64 caracteres hexadecimales aleatorios (por ejemplo con `openssl rand -hex 32`) y guárdalos en Vault:

```sql
select vault.create_secret('PEGA_AQUI_TUS_64_HEX', 'pii_master_key');
```

**Respáldala** en un lugar seguro. Si la pierdes, los datos cifrados (dirección, teléfono, CURP) no se pueden recuperar.
Sin esta llave la app falla cerrada: no guarda datos sensibles en claro.

## 4. Autenticación
En **Authentication**:
- **Providers → Email**: activo. Mantén **Confirm email** activado.
- **Policies**: longitud mínima de contraseña 10 y requisitos de mayúscula, minúscula y número.
- **URL Configuration**: `Site URL` = la URL pública de tu app; agrega también `http://localhost:5173` mientras desarrollas.
- **Attack Protection → Captcha**: activa Cloudflare Turnstile y pega la clave **secreta**; la de **sitio** va en `VITE_TURNSTILE_SITE_KEY`.
- **Rate Limits**: revisa los límites por defecto de inicio de sesión y registro.

## 5. Crear al primer administrador
1. Regístrate en la app con tu correo (queda como cliente) y confirma el correo.
2. En **SQL Editor** (esto solo se puede hacer desde el servidor):

```sql
update public.users_profiles set role = 'admin' where id = (select id from auth.users where email = 'TU_CORREO');
```

3. Cierra sesión y vuelve a entrar: verás **Revisión de identidad** en el menú.

## 6. Variables de entorno de la app
```bash
cp .env.example .env
```
Edita `.env`: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_PUBLIC_KEY` (Project Settings → API → **anon public**).
**Nunca** uses la clave `service_role` en el frontend; la app se niega a arrancar si la detecta.

## 7. Ejecutar
```bash
npm install
npm start
```

## 8. Publicar (Vercel)
Importa el repositorio, agrega las 3 variables `VITE_*` en **Settings → Environment Variables** y despliega.
`vercel.json` ya incluye las cabeceras de seguridad (CSP, HSTS, etc.). Después, en Supabase agrega la URL de producción en **Authentication → URL Configuration**.

## 9. Verificar antes de entregar
```bash
npm run security:check     # secretos expuestos + vulnerabilidades de dependencias
npm run test:db            # 100+ pruebas de ataque contra el esquema (requiere Postgres local)
npm run build
```
Lista de comprobación manual:
- [ ] Registro de cliente y de especialista, con confirmación de correo.
- [ ] El especialista sube INE, reverso y selfie, y queda **pendiente**.
- [ ] El administrador ve los documentos, aprueba, y el especialista aparece en el directorio.
- [ ] Un cliente solicita, el especialista cotiza, el cliente aprueba, el especialista ve la dirección y finaliza.
- [ ] En "Nueva solicitud": el calendario y el reloj eligen la cita; "Usar mi ubicación actual" rellena la dirección (en producción requiere HTTPS).
- [ ] El cliente califica; el promedio del especialista se actualiza.
- [ ] Un usuario sin sesión no puede abrir Mis solicitudes ni Revisión.

## 10. Dejar el sistema desde cero (conservando a los administradores)

Útil antes de una demostración. **Es irreversible.** Requiere haber ejecutado el script `08`.

1. **Vista previa.** En el SQL Editor mira qué cuentas hay; las de rol `admin` se conservarán:

```sql
select u.email, p.role from auth.users u left join public.users_profiles p on p.id = u.id order by p.role, u.email;
```

2. **Borra los archivos de Storage a mano** (el script SQL no puede: Supabase protege esas tablas). En **Storage**, abre cada bucket (`identity-docs`, `portfolios`, `request-photos`), selecciona todo y bórralo. Los documentos de identidad son datos sensibles: no los dejes huérfanos.
3. **Ejecuta** el contenido de `database/maintenance/reset_demo_data.sql` en el SQL Editor. Al final lista las cuentas que quedaron: deben ser solo administradores. Si no existe ningún administrador, se aborta sin borrar nada.
4. **No toques** el secreto `pii_master_key` de Vault ni el catálogo de oficios: la app los necesita.
5. Los navegadores que tenían sesión de una cuenta borrada se cierran solos al intentar renovarla; para la demostración usa una ventana de incógnito.

Se conserva la bitácora de auditoría (con los usuarios borrados anonimizados): es inmutable por diseño.

## 11. Datos de demostración (opcional, solo para exposiciones)

`database/maintenance/seed_demo_data.sql` carga datos **ficticios**: 13 especialistas verificados (4 de pintura, en 5 ciudades y 8 oficios), 6 clientes, 28 proyectos de portafolio, 52 reseñas y 9 solicitudes en distintos estados. Es repetible (no duplica) y falla con un mensaje claro si falta la llave `pii_master_key`.

1. Sube a **Storage → `portfolios`** una carpeta `demo` con las imágenes de pintura (nombres exactos en la cabecera del script, por ejemplo `pintura-sala-antes.jpg`). Las que falten se muestran con un color y el título del proyecto.
2. Ejecuta el script en el SQL Editor. Al final muestra un resumen de lo cargado.
3. Cuentas para iniciar sesión (contraseña `Demo-OficioLink-2026`, editable en el script):
   - Cliente: `mariana.solis@demo.oficiolink.test`
   - Especialista: `arturo.pineda@demo.oficiolink.test` (tiene solicitudes nuevas, cotizadas, en progreso y concluidas)
4. Fotos de perfil (opcional): lo más rápido es `maintenance/seed_demo_avatars_illustrated.sql` (avatares ilustrados, sin subir archivos). Para fotos propias: sube a `portfolios/demo/avatars` una foto por especialista (nombres en `maintenance/seed_demo_avatars.sql`) y ejecuta ese script. Usa personas ficticias (generadas) o con licencia, nunca fotos de personas reales tomadas de internet.
5. Para quitarlo todo: `database/maintenance/reset_demo_data.sql`.

**No lo cargues en un sistema con usuarios reales:** las reseñas y verificaciones son simuladas y las cuentas comparten una contraseña conocida.
