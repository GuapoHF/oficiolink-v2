import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Card, Container, PageHeader } from '../components/ui';

const CONTROLS: { t: string; d: string; where: string }[] = [
  { t: 'Autenticación gestionada', d: 'Contraseñas con bcrypt, verificación por correo y límite de intentos a cargo de Supabase Auth.', where: 'Supabase Auth' },
  { t: 'Anti-bots', d: 'Cloudflare Turnstile en registro e inicio de sesión; el token lo valida Supabase en el servidor.', where: 'src/components/Turnstile.tsx' },
  { t: 'Seguridad a nivel de fila (RLS)', d: 'Activa y forzada en las 8 tablas: cada usuario solo accede a lo que le corresponde.', where: 'database/02_rls_policies.sql' },
  { t: 'Permisos por columna', d: 'El teléfono cifrado y los datos internos no son legibles por la API pública.', where: 'database/05_production_hardening.sql' },
  { t: 'Cifrado AES-256 en servidor', d: 'Teléfono, dirección, CURP y clave de elector se cifran en la base de datos; la llave vive en Supabase Vault y nunca llega al navegador.', where: 'private.encrypt_pii()' },
  { t: 'Sin escalada de privilegios', d: 'El rol administrador y la insignia de verificado solo los cambia el servidor; no se aceptan desde el registro.', where: 'fn_handle_new_auth_user / fn_prevent_profile_mass_assignment' },
  { t: 'Verificación de identidad revisada por personas', d: 'INE y selfie se guardan en un almacén privado y un administrador los compara antes de aprobar.', where: 'review_identity_verification()' },
  { t: 'Solicitudes con estados validados', d: 'Quién puede cotizar, aprobar o completar se valida en el servidor, no en la pantalla.', where: 'transition_service_request()' },
  { t: 'Contacto liberado al aprobar', d: 'El especialista recibe tu dirección y teléfono solo cuando apruebas su cotización.', where: 'get_request_contact()' },
  { t: 'Reseñas verificadas', d: 'Solo el cliente de un servicio completado puede reseñar, una vez, y no se puede editar.', where: 'verified_reviews (RLS)' },
  { t: 'Bitácora inmutable', d: 'Los eventos críticos se registran en el servidor y no se pueden modificar ni borrar.', where: 'security_audit_logs' },
  { t: 'Archivos validados', d: 'Se revisa la firma real de la imagen (no solo la extensión), máximo 5 MB y solo JPG, PNG o WebP.', where: 'src/security/uploads.ts + buckets' },
  { t: 'Entradas sanitizadas y validadas', d: 'Todo texto pasa por DOMPurify y esquemas Zod antes de enviarse.', where: 'src/security/schemas.ts' },
  { t: 'Cabeceras HTTP seguras', d: 'CSP estricta, HSTS, X-Frame-Options, X-Content-Type-Options y Referrer-Policy.', where: 'vercel.json' },
  { t: 'Dependencias vigiladas', d: 'Escaneo de secretos y de vulnerabilidades en cada revisión, más Dependabot.', where: 'npm run security:check' },
];

export const SecurityView: React.FC = () => (
  <Container className="py-10 ol-fade-up">
    <PageHeader title="Seguridad y privacidad" subtitle="Así protege OficioLink tus datos y los de los especialistas." />
    <div className="grid sm:grid-cols-2 gap-4">
      {CONTROLS.map((c) => (
        <Card key={c.t} className="p-5">
          <p className="font-display font-bold text-slate-900 flex items-start gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            {c.t}
          </p>
          <p className="text-sm text-slate-600 mt-2">{c.d}</p>
          <p className="text-xs font-mono text-slate-400 mt-3 break-words">{c.where}</p>
        </Card>
      ))}
    </div>
  </Container>
);
