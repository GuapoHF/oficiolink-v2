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
