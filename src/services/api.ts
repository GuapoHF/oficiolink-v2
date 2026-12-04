import type { User } from '@supabase/supabase-js';
import { sb } from './supabase';
import {
  AppNotification,
  ReviewCase,
  IdentityReviewItem,
  IdentityState,
  PortfolioProject,
  ServiceRequest,
  ServiceRequestStatus,
  Specialist,
  TradeCategoryId,
  UrgencyLevel,
  UserProfile,
  VerifiedReview,
} from '../types/oficiolink';
import { buildStoragePath, sha256Hex, validateImage } from '../security/uploads';

/* ----------------------------- errores legibles ----------------------------- */
export class AppError extends Error {}

export function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : String(err);
  if (/failed to fetch|networkerror|load failed/i.test(raw)) return 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
  if (/invalid login credentials/i.test(raw)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(raw)) return 'Confirma tu correo electrónico antes de iniciar sesión (revisa tu bandeja).';
  if (/user already registered/i.test(raw)) return 'Ya existe una cuenta con ese correo.';
  if (/user is banned|user_banned|banned/i.test(raw)) return 'Tu cuenta fue dada de baja. Si crees que es un error, contacta al equipo de OficioLink.';
  if (/rate limit|too many requests|over_.*_rate_limit/i.test(raw)) return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  if (/captcha/i.test(raw)) return 'No se pudo verificar que eres una persona. Recarga la página e inténtalo de nuevo.';
  if (/jwt expired|invalid jwt|not authenticated|auth_required/i.test(raw)) return 'Tu sesión expiró. Inicia sesión de nuevo.';
  if (/permission denied|row-level security/i.test(raw)) return 'No tienes permiso para realizar esta acción.';
  if (/different from the old password/i.test(raw)) return 'La contraseña nueva debe ser distinta a la anterior.';
  if (/otp_expired|link is invalid or has expired|expired/i.test(raw) && /otp|link|token/i.test(raw)) return 'El enlace expiró o ya se usó. Solicita uno nuevo.';
  if (/code verifier|pkce/i.test(raw)) return 'Abre el enlace en el mismo navegador donde lo solicitaste, o pide uno nuevo.';
  if (/duplicate key/i.test(raw)) return 'Ese registro ya existe.';
  const m = raw.match(/^(?:[A-Z_]{4,}):\s*(.+)$/s);
  return m ? m[1] : raw;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new AppError(friendlyError(res.error));
  return res.data as T;
}

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/* --------------------------------- sesión ---------------------------------- */
export async function loadProfile(user: User): Promise<UserProfile> {
  const row = check(
    await sb()
      .from('users_profiles')
      .select('id, full_name, role, city, avatar_url, is_identity_verified')
      .eq('id', user.id)
      .maybeSingle()
  ) as Row | null;
  if (!row) throw new AppError('Tu perfil aún se está creando. Recarga la página en unos segundos.');
  return {
    id: row.id,
    fullName: row.full_name,
    role: row.role,
    city: row.city,
    avatarUrl: row.avatar_url ?? undefined,
    isIdentityVerified: row.is_identity_verified,
    email: user.email ?? '',
  };
}

/* ------------------------------- directorio -------------------------------- */
const DIR_COLS =
  'id,full_name,avatar_url,cover_url,headline,city,coverage_zones,bio,is_identity_verified,rating_avg,total_reviews,completed_jobs,primary_trade,primary_trade_label,years_experience,base_diagnostic_fee_mxn,hourly_or_project_range_mxn,response_time_label,emergency_247,secondary_specialties,certifications,tools_and_warranty';

const PROJECT_COLS =
  'id,specialist_id,title,category_label,location,completed_date,duration,approx_cost_mxn,description,technical_challenge,solution_applied,materials_used,before_image_url,after_image_url,gallery_images,created_at';

function mapProject(r: Row): PortfolioProject {
  return {
    id: r.id,
    title: r.title,
    category: r.category_label,
    location: r.location,
    completedDate: r.completed_date,
    duration: r.duration,
    approxCostMXN: Number(r.approx_cost_mxn),
    description: r.description,
    technicalChallenge: r.technical_challenge ?? '',
    solutionApplied: r.solution_applied ?? '',
    materialsUsed: r.materials_used ?? [],
    beforeImage: r.before_image_url,
    afterImage: r.after_image_url,
    galleryImages: r.gallery_images ?? [],
  };
}

function mapReview(r: Row): VerifiedReview {
  return {
    id: r.id,
    clientName: r.client_display_name,
    clientAvatar: '',
    clientZone: r.client_zone,
    serviceTitle: r.service_title,
    date: new Date(r.created_at).toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric' }),
    verifiedServiceId: r.folio,
    overallRating: Number(r.overall_rating),
    metrics: {
      punctuality: r.punctuality_score,
      quality: r.quality_score,
      cleanliness: r.cleanliness_score,
      fairPrice: r.fair_price_score,
    },
    comment: r.comment_sanitized,
  };
}

const avg = (xs: number[]) => (xs.length ? Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2)) : 0);

export async function fetchSpecialists(): Promise<Specialist[]> {
  const dir = check(await sb().from('v_public_specialists_directory').select(DIR_COLS).order('rating_avg', { ascending: false }).limit(200)) as Row[];
  if (dir.length === 0) return [];
  const ids = dir.map((d) => d.id);
  const [projects, reviews, badges] = await Promise.all([
    sb().from('portfolio_projects').select(PROJECT_COLS).in('specialist_id', ids).order('created_at', { ascending: false }),
    sb().from('v_public_reviews').select('*').in('specialist_id', ids).order('created_at', { ascending: false }),
    sb().from('v_public_verified_badges').select('specialist_id,badge_code,reviewed_at').in('specialist_id', ids),
  ]);
  const pRows = check(projects) as Row[];
  const rRows = check(reviews) as Row[];
  const bRows = check(badges) as Row[];

  return dir.map((d): Specialist => {
    const myReviews = rRows.filter((r) => r.specialist_id === d.id).map((r) => ({ raw: r, view: mapReview(r) }));
    const badge = bRows.find((b) => b.specialist_id === d.id);
    return {
      id: d.id,
      name: d.full_name,
      headline: d.headline ?? '',
      primaryTrade: d.primary_trade as TradeCategoryId,
      primaryTradeLabel: d.primary_trade_label,
      secondaryTrades: d.secondary_specialties ?? [],
      avatar: d.avatar_url ?? '',
      coverImage: d.cover_url ?? '',
      verified: d.is_identity_verified,
      verificationDetails: {
        ineVerified: d.is_identity_verified,
        biometricSelfie: d.is_identity_verified,
        addressVerified: false,
        backgroundCheck: false,
        verifiedSince: badge?.reviewed_at
          ? new Date(badge.reviewed_at).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
          : '',
        badgeCode: badge?.badge_code ?? '',
      },
      city: d.city,
      coverageZones: d.coverage_zones ?? [],
      yearsExperience: d.years_experience,
      completedJobs: d.completed_jobs,
      responseTime: d.response_time_label,
      emergency247: d.emergency_247,
      baseDiagnosticFeeMXN: Number(d.base_diagnostic_fee_mxn),
      hourlyOrProjectRangeMXN: d.hourly_or_project_range_mxn,
      rating: Number(d.rating_avg),
      reviewsCount: d.total_reviews,
      ratingBreakdown: {
        punctuality: avg(myReviews.map((r) => r.raw.punctuality_score)),
        quality: avg(myReviews.map((r) => r.raw.quality_score)),
        cleanliness: avg(myReviews.map((r) => r.raw.cleanliness_score)),
        fairPrice: avg(myReviews.map((r) => r.raw.fair_price_score)),
      },
      bio: d.bio ?? '',
      certifications: d.certifications ?? [],
      toolsAndWarranty: d.tools_and_warranty ?? [],
      portfolio: pRows.filter((p) => p.specialist_id === d.id).map(mapProject),
      reviews: myReviews.map((r) => r.view),
    };
  });
}

/* ------------------------------- solicitudes ------------------------------- */
export async function fetchMyRequests(): Promise<ServiceRequest[]> {
  const rows = check(await sb().rpc('list_my_requests')) as Row[];
  return rows.map((r) => ({
    id: r.id,
    folio: r.folio,
    clientId: r.client_id,
    specialistId: r.specialist_id,
    clientName: r.client_name,
    specialistName: r.specialist_name,
    specialistTrade: r.specialist_trade,
    specialistAvatar: r.specialist_avatar ?? undefined,
    clientZone: r.client_zone,
    problemTitle: r.problem_title,
    problemDescription: r.problem_description,
    urgency: r.urgency as UrgencyLevel,
    suggestedDate: r.suggested_date,
    suggestedAt: r.suggested_at ?? undefined,
    estimatedBudgetMXN: Number(r.estimated_budget_mxn),
    quotedAmountMXN: r.quoted_amount_mxn != null ? Number(r.quoted_amount_mxn) : undefined,
    quoteNotes: r.quote_notes ?? undefined,
    warrantyDays: r.warranty_days ?? undefined,
    issuePhotos: r.issue_photos ?? [],
    status: r.status as ServiceRequestStatus,
    createdAt: r.created_at,
    completedAt: r.completed_at ?? undefined,
    reviewed: !!r.reviewed,
  }));
}

async function uploadImage(bucket: 'identity-docs' | 'portfolios' | 'request-photos', uid: string, file: File): Promise<string> {
  const v = await validateImage(file);
  if (!v.ok) throw new AppError(v.error);
  const path = buildStoragePath(uid, v.image.ext);
  const { error } = await sb().storage.from(bucket).upload(path, file, { contentType: v.image.mime, upsert: false, cacheControl: '3600' });
  if (error) throw new AppError(friendlyError(error));
  return path;
}

export interface NewRequestInput {
  specialistId: string;
  title: string;
  description: string;
  urgency: UrgencyLevel;
  zone: string;
  address: string;
  phone: string;
  suggestedAt: string;
  budget: number;
  lat?: number | null;
  lng?: number | null;
}

export async function createServiceRequest(uid: string, input: NewRequestInput, photo?: File | null): Promise<{ id: string; folio: string }> {
  const photos: string[] = [];
  if (photo) photos.push(await uploadImage('request-photos', uid, photo));
  const rows = check(
    await sb().rpc('create_service_request', {
      p_specialist_id: input.specialistId,
      p_title: input.title,
      p_description: input.description,
      p_urgency: input.urgency,
      p_zone: input.zone,
      p_address: input.address,
      p_phone: input.phone,
      p_suggested_at: input.suggestedAt,
      p_budget: input.budget,
      p_photos: photos,
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
    })
  ) as Row[];
  return { id: rows[0].id, folio: rows[0].folio };
}

export async function transitionRequest(id: string, status: ServiceRequestStatus, amount?: number, notes?: string): Promise<void> {
  check(await sb().rpc('transition_service_request', { p_request_id: id, p_new_status: status, p_quoted_amount: amount ?? null, p_quote_notes: notes ?? null }));
}

export async function getRequestContact(id: string): Promise<{ address: string; phone: string; lat: number | null; lng: number | null }> {
  const rows = check(await sb().rpc('get_request_contact', { p_request_id: id })) as Row[];
  const r = rows[0] ?? {};
  return { address: r.address ?? '', phone: r.phone ?? '', lat: r.lat != null ? Number(r.lat) : null, lng: r.lng != null ? Number(r.lng) : null };
}

export async function submitReview(
  uid: string,
  req: ServiceRequest,
  v: { punctuality: number; quality: number; cleanliness: number; fairPrice: number; comment: string }
): Promise<void> {
  const { error } = await sb().from('verified_reviews').insert({
    service_request_id: req.id,
    client_id: uid,
    specialist_id: req.specialistId,
    punctuality_score: v.punctuality,
    quality_score: v.quality,
    cleanliness_score: v.cleanliness,
    fair_price_score: v.fairPrice,
    comment_sanitized: v.comment,
  });
  if (error) throw new AppError(friendlyError(error));
}

export async function signedUrl(bucket: 'identity-docs' | 'request-photos', path: string, seconds = 300): Promise<string | null> {
  const { data, error } = await sb().storage.from(bucket).createSignedUrl(path, seconds);
  return error ? null : data.signedUrl;
}

/* ---------------------------- perfil de especialista ---------------------------- */
export interface SpecialistDraft {
  headline: string;
  bio: string;
  city: string;
  trade: TradeCategoryId;
  yearsExperience: number;
  diagnosticFee: number;
  zones: string[];
  emergency247: boolean;
  hasTrade: boolean;
}

export async function loadSpecialistDraft(uid: string): Promise<SpecialistDraft | null> {
  const p = check(await sb().from('users_profiles').select('headline,bio,city,coverage_zones').eq('id', uid).maybeSingle()) as Row | null;
  if (!p) return null;
  const t = check(
    await sb().from('specialist_trades').select('trade_category_id,years_experience,base_diagnostic_fee_mxn,emergency_247').eq('specialist_id', uid).order('is_primary', { ascending: false }).limit(1)
  ) as Row[];
  return {
    headline: p.headline ?? '',
    bio: p.bio ?? '',
    city: p.city,
    trade: (t[0]?.trade_category_id ?? 'electricidad') as TradeCategoryId,
    yearsExperience: t[0]?.years_experience ?? 1,
    diagnosticFee: Number(t[0]?.base_diagnostic_fee_mxn ?? 450),
    zones: p.coverage_zones ?? [],
    emergency247: t[0]?.emergency_247 ?? false,
    hasTrade: t.length > 0,
  };
}

export async function saveSpecialistProfile(
  uid: string,
  v: { headline: string; bio: string; city: string; trade: TradeCategoryId; yearsExperience: number; diagnosticFee: number; zones: string[]; phone: string; emergency247: boolean },
  hasTrade: boolean
): Promise<void> {
  check(await sb().rpc('set_my_phone', { p_phone: v.phone }));
  const up = await sb().from('users_profiles').update({ headline: v.headline, bio: v.bio, city: v.city, coverage_zones: v.zones }).eq('id', uid);
  if (up.error) throw new AppError(friendlyError(up.error));

  const tradeRow = {
    years_experience: v.yearsExperience,
    base_diagnostic_fee_mxn: v.diagnosticFee,
    emergency_247: v.emergency247,
    hourly_or_project_range_mxn: `$${v.diagnosticFee.toLocaleString('es-MX')} - $${Math.round(v.diagnosticFee * 8).toLocaleString('es-MX')} MXN`,
  };
  if (hasTrade) {
    const res = await sb().from('specialist_trades').update({ trade_category_id: v.trade, ...tradeRow }).eq('specialist_id', uid).eq('is_primary', true);
    if (res.error) throw new AppError(friendlyError(res.error));
  } else {
    const res = await sb().from('specialist_trades').insert({ specialist_id: uid, trade_category_id: v.trade, is_primary: true, ...tradeRow });
    if (res.error) throw new AppError(friendlyError(res.error));
  }
}

export async function addPortfolioProject(
  uid: string,
  tradeLabel: string,
  v: { title: string; location: string; duration: string; cost: number; description: string; challenge?: string; solution?: string },
  before: File,
  after: File
): Promise<void> {
  const [b, a] = [await uploadImage('portfolios', uid, before), await uploadImage('portfolios', uid, after)];
  const urlOf = (p: string) => sb().storage.from('portfolios').getPublicUrl(p).data.publicUrl;
  const { error } = await sb().from('portfolio_projects').insert({
    specialist_id: uid,
    title: v.title,
    category_label: tradeLabel,
    location: v.location,
    completed_date: new Date().toLocaleDateString('es-MX', { month: 'long', year: 'numeric' }),
    duration: v.duration,
    approx_cost_mxn: v.cost,
    description: v.description,
    technical_challenge: v.challenge || null,
    solution_applied: v.solution || null,
    before_image_url: urlOf(b),
    after_image_url: urlOf(a),
    gallery_images: [urlOf(a)],
  });
  if (error) throw new AppError(friendlyError(error));
}

/* ------------------------------ identidad (INE) ------------------------------ */
export async function getIdentityState(uid: string): Promise<IdentityState> {
  const rows = check(
    await sb().from('identity_verifications').select('status,rejection_reason,badge_code').eq('specialist_id', uid).limit(1)
  ) as Row[];
  if (!rows[0]) return { status: 'none' };
  return { status: rows[0].status, rejectionReason: rows[0].rejection_reason ?? undefined, badgeCode: rows[0].badge_code };
}

export async function submitIdentity(uid: string, files: { front: File; back: File; selfie: File }, curp: string, claveElector: string): Promise<void> {
  const buffers = await Promise.all([files.front, files.back, files.selfie].map((f) => f.arrayBuffer()));
  const hashes = await Promise.all(buffers.map((b) => sha256Hex(b)));
  const combined = await sha256Hex(new TextEncoder().encode(hashes.join('|')).buffer as ArrayBuffer);

  const front = await uploadImage('identity-docs', uid, files.front);
  const back = await uploadImage('identity-docs', uid, files.back);
  const selfie = await uploadImage('identity-docs', uid, files.selfie);

  check(
    await sb().rpc('submit_identity_verification', {
      p_ine_front_path: front,
      p_ine_back_path: back,
      p_selfie_path: selfie,
      p_validation_hash: combined,
      p_curp: curp,
      p_clave_elector: claveElector,
    })
  );
}

/* ------------------------------- administración ------------------------------- */
export async function adminIdentityQueue(): Promise<IdentityReviewItem[]> {
  const rows = check(await sb().rpc('admin_identity_review_queue')) as Row[];
  return rows.map((r) => ({
    id: r.id,
    specialistId: r.specialist_id,
    fullName: r.full_name,
    city: r.city,
    badgeCode: r.badge_code,
    curp: r.curp,
    claveElector: r.clave_elector,
    validationHash: r.validation_hash,
    createdAt: r.created_at,
    frontPath: r.ine_front_private_path,
    backPath: r.ine_back_private_path,
    selfiePath: r.selfie_private_path,
  }));
}

export async function adminReviewIdentity(id: string, approve: boolean, reason?: string): Promise<void> {
  check(await sb().rpc('review_identity_verification', { p_verification_id: id, p_approve: approve, p_reason: reason ?? null }));
}

/* ------------------------------- notificaciones ------------------------------- */
export async function fetchNotifications(): Promise<AppNotification[]> {
  const rows = check(
    await sb().from('notifications').select('id,kind,title,body,created_at,read_at').order('created_at', { ascending: false }).limit(50)
  ) as Row[];
  return rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, createdAt: r.created_at, read: !!r.read_at }));
}

export async function markNotificationsRead(): Promise<void> {
  check(await sb().rpc('mark_notifications_read'));
}

/* --------------------------- casos por reseñas negativas --------------------------- */
export async function adminReviewCases(): Promise<ReviewCase[]> {
  const rows = check(await sb().rpc('admin_list_review_cases')) as Row[];
  return rows.map((r) => ({
    id: r.id,
    specialistId: r.specialist_id,
    fullName: r.full_name,
    city: r.city,
    negativeCount: r.negative_count,
    openedAt: r.opened_at,
    recentReviews: (r.recent_reviews ?? []) as ReviewCase['recentReviews'],
  }));
}

export async function adminResolveReviewCase(id: string, action: 'dismiss' | 'suspend', note?: string): Promise<void> {
  check(await sb().rpc('admin_resolve_review_case', { p_case_id: id, p_action: action, p_note: note ?? null }));
}
