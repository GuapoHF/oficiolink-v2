# OficioLink

Plataforma para encontrar **especialistas técnicos verificados** en México (electricistas, plomeros, carpinteros, herreros,
climatización, pintura, albañilería y cerrajería): perfiles con portafolio de *antes y después*, solicitudes de cotización
y reseñas que solo pueden dejar quienes contrataron el servicio.

## Qué hace

- **Directorio** con búsqueda y filtros por oficio, ciudad, calificación y urgencias 24/7.
- **Perfil del especialista**: portafolio, certificaciones, reseñas verificadas y folio de verificación.
- **Cuentas reales** (cliente, especialista y administrador) con confirmación de correo.
- **Verificación de identidad**: el especialista sube INE y selfie a un almacén privado; un administrador los revisa y aprueba o rechaza.
- **Calidad del servicio**: con 3 reseñas negativas el especialista recibe una advertencia; con 5 se le avisa que su cuenta será eliminada y un administrador decide la baja.
- **Solicitudes de servicio** con calendario y reloj para la cita y ubicación automática (GPS): el cliente pide, el especialista cotiza, el cliente aprueba, el especialista completa y el cliente califica. Dirección y teléfono van cifrados y solo se liberan al aprobar.

## Tecnología

React 19 · TypeScript · Vite · Tailwind CSS 4 · Supabase (Postgres, Auth, Storage) · Zod · DOMPurify.

## Puesta en marcha

Necesitas Node 18 o superior y un proyecto de Supabase. La guía paso a paso está en **[docs/DEPLOY.md](docs/DEPLOY.md)**.

```bash
git clone https://github.com/GuapoHF/oficiolink-v2.git
cd oficiolink-v2
npm install
cp .env.example .env     # y completa las variables (ver docs/DEPLOY.md)
npm start
```

Sin las variables de Supabase la app muestra una pantalla de configuración en lugar de datos de ejemplo.

## Scripts

| Comando | Descripción |
| :-- | :-- |
| `npm start` | Servidor de desarrollo |
| `npm run build` | Verificación de tipos y build de producción |
| `npm run preview` | Sirve el build con las cabeceras de seguridad completas |
| `npm run test:db` | Pruebas de seguridad del esquema (requiere Postgres local) |
| `npm run security:check` | Escaneo de secretos y de dependencias |

## Estructura

```
database/            Esquema, políticas RLS, triggers, endurecimiento y pruebas (01 → 07)
docs/DEPLOY.md       Guía de configuración y despliegue
src/context/         Sesión (AuthContext)
src/services/        Cliente de Supabase y API tipada
src/security/        Esquemas Zod, sanitización y validación de archivos
src/views/           Pantallas (inicio, explorar, perfil, acceso, registro de especialista, panel, administración, seguridad)
src/components/      Navegación, modal de solicitud, Turnstile, UI compartida
```

## Seguridad

Consulta [SECURITY.md](SECURITY.md): controles implementados, cómo probarlos y **límites conocidos** (la verificación de identidad es revisión manual, no biometría automática).

## Licencia

Ver [LICENSE](LICENSE).
