# Seguridad — OficioLink

Este documento describe **lo que el sistema realmente hace**, dónde está implementado y cuáles son sus límites.
Las reglas críticas viven en la base de datos (PostgreSQL/Supabase), no en la pantalla: aunque alguien modifique el
código del navegador, el servidor sigue rechazando lo que no corresponde.

## Controles implementados

| Área | Qué hace | Dónde |
| :-- | :-- | :-- |
| Autenticación | Registro e inicio de sesión con Supabase Auth (contraseñas con bcrypt, confirmación por correo, límites de intentos configurables). PKCE y renovación automática de sesión. | `src/context/AuthContext.tsx`, Supabase Auth |
| Anti-bots | Cloudflare Turnstile en registro, inicio de sesión y recuperación; el token lo valida Supabase en el servidor. | `src/components/Turnstile.tsx` |
| Aislamiento por fila (RLS) | Activo y **forzado** en las 8 tablas. Cada usuario solo ve y modifica lo suyo. | `database/02_rls_policies.sql`, `05_…` |
| Permisos por columna | `phone_encrypted`, datos internos y `client_id` de reseñas no son legibles por la API. | `05_production_hardening.sql` §3, §5 |
| Alta de perfiles | Solo por trigger sobre `auth.users`. El rol `admin` y `is_identity_verified` **no** se aceptan desde el registro ni desde la API. | `fn_handle_new_auth_user`, `fn_prevent_profile_mass_assignment` |
| Cifrado AES-256 | Teléfono, dirección, CURP y clave de elector se cifran **en el servidor** con `pgp_sym_encrypt`. La llave está en Supabase Vault y nunca llega al navegador. Si falta, la operación falla (no guarda en claro). | `private.encrypt_pii()` |
| Verificación de identidad | INE (frente/reverso) y selfie se guardan en un bucket **privado**. Un administrador los compara y aprueba o rechaza; nadie puede aprobarse a sí mismo. | `submit_identity_verification()`, `review_identity_verification()` |
| Solicitudes | Las transiciones (cotizar → aprobar → completar → cancelar) las valida el servidor según el rol. No hay `INSERT`/`UPDATE` directo. | `create_service_request()`, `transition_service_request()` |
| Ubicación exacta | "Usar mi ubicación" lee el GPS solo cuando el usuario lo pide (el navegador pide permiso). Las coordenadas se validan (dentro de México) y se guardan cifradas con la dirección; el especialista las recibe solo al aprobarse la cotización. | `07_location_and_schedule.sql`, `src/services/geolocation.ts` |
| Contacto liberado | El especialista solo obtiene la dirección y teléfono exactos cuando el cliente aprueba su cotización; cada lectura queda en bitácora. | `get_request_contact()` |
| Reseñas | Solo el cliente de un servicio **completado**, una por orden, sin edición ni borrado. La reputación se calcula en el servidor. | `verified_reviews` (RLS + trigger) |
| Reseñas negativas | Con 3 reseñas de menos de 3 estrellas el especialista recibe una advertencia; con 5, el aviso de eliminación y un caso para un administrador, que decide dar de baja la cuenta o descartar la alerta. La baja es lógica (se conserva el historial) y bloquea el inicio de sesión. | `06_review_alerts.sql` |
| Bitácora | Eventos críticos escritos por el servidor; inmutable (ni `UPDATE` ni `DELETE`). Única excepción: anonimizar al actor cuando su cuenta se elimina. Solo administradores la leen. | `security_audit_logs`, `fn_block_audit_mutation` |
| Archivos | Se valida la firma real de la imagen (magic bytes), máximo 5 MB, solo JPG/PNG/WebP; los buckets repiten el límite y los tipos. Carpeta por usuario aplicada por política de Storage. | `src/security/uploads.ts`, `05_…` §6 |
| Entradas | Todo texto pasa por DOMPurify y esquemas Zod; el servidor valida de nuevo. | `src/security/schemas.ts` |
| Cabeceras HTTP | CSP estricta (sin `unsafe-inline` en scripts), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP. | `vercel.json` (la lee `vite.config.ts`) |
| Claves | La app se niega a arrancar si detecta una clave `service_role`. `.env` está ignorado por Git y hay escaneo de secretos. | `src/services/supabase.ts`, `scripts/check-secrets.mjs` |
| Dependencias | `npm audit` y Dependabot semanal. | `npm run security:check`, `.github/dependabot.yml` |

## Pruebas

```bash
npm run test:db        # 105+ ataques contra el esquema, en un Postgres local
npm run security:check # secretos + vulnerabilidades de dependencias
```

`database/tests/10_security_tests.sql` intenta, entre otras cosas: registrarse como admin, autoverificarse, inflar reputación,
leer datos cifrados, leer documentos de identidad ajenos, saltarse estados de una solicitud, reseñar sin servicio completado,
forjar o borrar la bitácora, y operar sin llave de cifrado. Todas deben fallar.

## Límites conocidos (léelos antes de producción)

- **No hay validación automática del INE ni biometría.** La verificación es una revisión manual: una persona compara el INE con la selfie.
  No se consulta al INE/RENAPO ni se hace prueba de vida. Para eso se requiere un proveedor externo con contrato (Truora, Metamap, etc.).
- **El administrador es un punto de confianza:** puede ver documentos y CURP. Cada consulta de la cola queda en bitácora. Se recomienda activar MFA en la cuenta de Supabase y limitar quién es admin.
- **La llave `pii_master_key` debe respaldarse.** Si se pierde, los datos cifrados no se pueden recuperar; si se filtra, se deben re-cifrar.
- **Límites de intentos, confirmación de correo y Captcha se configuran en el panel de Supabase** (ver `docs/DEPLOY.md`); no los impone este repositorio.
- **Dirección a partir de la ubicación:** para convertir coordenadas en dirección, el navegador del cliente consulta OpenStreetMap (Nominatim), de modo que esas coordenadas llegan a un tercero. Su política de uso público es para tráfico bajo; en producción con volumen conviene un geocodificador propio o de pago (cambiar `GEOCODER` en `src/services/geolocation.ts` y la CSP en `vercel.json`).
- **Datos de demostración:** `maintenance/seed_demo_data.sql` crea cuentas con una contraseña conocida y reseñas/verificaciones simuladas. Es solo para exposiciones; jamás en producción.
- No hay autenticación de dos factores para usuarios finales.
- Las imágenes del portafolio están en un bucket público (por diseño); no subas ahí documentos personales.
- El directorio no tiene paginación del lado del servidor más allá de un máximo de 200 especialistas.

## Reportar una vulnerabilidad

Escribe al responsable del proyecto en privado; no abras un issue público con detalles de explotación.
