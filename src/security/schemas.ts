import { z } from 'zod';
import { sanitizeUserText } from './xssSanitizer';

/** Control #14 + #15: toda entrada se sanitiza (anti-XSS) y se valida con esquemas estrictos. */
const text = (min: number, max: number, label: string) =>
  z
    .string()
    .transform((v) => sanitizeUserText(v))
    .pipe(z.string().min(min, `${label}: mínimo ${min} caracteres.`).max(max, `${label}: máximo ${max} caracteres.`));

const phone = z
  .string()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^\d{10,13}$/, 'Teléfono inválido (10 a 13 dígitos).'));

export const emailSchema = z.string().trim().toLowerCase().email('Correo electrónico inválido.').max(254);

export const passwordSchema = z
  .string()
  .min(10, 'La contraseña debe tener al menos 10 caracteres.')
  .max(72, 'La contraseña no puede pasar de 72 caracteres.')
  .regex(/[a-z]/, 'Incluye al menos una minúscula.')
  .regex(/[A-Z]/, 'Incluye al menos una mayúscula.')
  .regex(/\d/, 'Incluye al menos un número.');

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'Escribe tu contraseña.').max(72) });

export const registerSchema = z.object({
  fullName: text(3, 120, 'Nombre'),
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(['client', 'specialist']),
  city: text(2, 80, 'Ciudad'),
});

export const requestSchema = z.object({
  specialistId: z.guid('Especialista inválido.'),
  title: text(5, 160, 'Título'),
  description: text(10, 2000, 'Descripción'),
  urgency: z.enum(['emergencia_hoy', 'proximos_dias', 'programado']),
  zone: text(3, 120, 'Zona'),
  address: text(8, 300, 'Dirección'),
  phone,
  suggestedAt: z
    .string({ error: 'Elige el día y la hora de la visita.' })
    .refine((v) => {
      const t = Date.parse(v);
      return !Number.isNaN(t) && t > Date.now() - 10 * 60 * 1000 && t < Date.now() + 366 * 24 * 3600 * 1000;
    }, 'Elige una fecha y hora válidas (desde ahora y hasta dentro de un año).'),
  lat: z.number().min(14).max(33).nullable().optional(),
  lng: z.number().min(-119).max(-86).nullable().optional(),
  budget: z.coerce.number().min(100, 'Presupuesto mínimo: $100.').max(2_000_000, 'Presupuesto máximo: $2,000,000.'),
});

export const requestSchemaChecked = requestSchema.refine((v) => (v.lat == null) === (v.lng == null), {
  message: 'La ubicación debe incluir latitud y longitud.',
});

export const quoteSchema = z.object({
  amount: z.coerce.number().min(100, 'Monto mínimo: $100.').max(2_000_000, 'Monto máximo: $2,000,000.'),
  notes: text(10, 1500, 'Detalle de la cotización'),
});

export const reviewSchema = z.object({
  punctuality: z.coerce.number().int().min(1).max(5),
  quality: z.coerce.number().int().min(1).max(5),
  cleanliness: z.coerce.number().int().min(1).max(5),
  fairPrice: z.coerce.number().int().min(1).max(5),
  comment: text(10, 1500, 'Comentario'),
});

export const specialistProfileSchema = z.object({
  headline: text(10, 220, 'Titular'),
  bio: text(20, 2000, 'Acerca de ti'),
  city: text(2, 80, 'Ciudad'),
  trade: z.enum(['electricidad', 'plomeria', 'carpinteria', 'herreria', 'climatizacion', 'pintura', 'albanileria', 'cerrajeria']),
  yearsExperience: z.coerce.number().int().min(0).max(70),
  diagnosticFee: z.coerce.number().min(100, 'Visita mínima: $100.').max(50000, 'Visita máxima: $50,000.'),
  zones: z
    .string()
    .transform((v) => v.split(',').map((z) => sanitizeUserText(z)).filter(Boolean).slice(0, 15))
    .pipe(z.array(z.string().max(80)).min(1, 'Indica al menos una zona de cobertura.')),
  phone,
  emergency247: z.boolean(),
});

export const identitySchema = z.object({
  curp: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/, 'CURP inválida (18 caracteres).'),
  claveElector: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{6}\d{8}[HM]\d{3}$/, 'Clave de elector inválida (18 caracteres).'),
});

export const portfolioSchema = z.object({
  title: text(5, 160, 'Título'),
  location: text(3, 120, 'Ubicación'),
  duration: text(2, 60, 'Duración'),
  cost: z.coerce.number().min(100, 'Costo mínimo: $100.').max(2_000_000, 'Costo máximo: $2,000,000.'),
  description: text(20, 2000, 'Descripción'),
  challenge: text(0, 1000, 'Reto técnico').optional(),
  solution: text(0, 1000, 'Solución').optional(),
});

export const rejectionSchema = z.object({ reason: text(5, 500, 'Motivo del rechazo') });

/** Primer mensaje de error legible de un resultado de Zod. */
export function firstError(err: z.ZodError): string {
  return err.issues[0]?.message ?? 'Datos inválidos.';
}
