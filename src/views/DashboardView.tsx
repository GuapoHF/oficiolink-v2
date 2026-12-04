import React, { useEffect, useState } from 'react';
import { BadgeCheck, Calendar, Camera, CheckCircle2, Clock, Inbox, MapPin, Phone, Plus, ShieldAlert, Star, User, XCircle } from 'lucide-react';
import { AppNotification, AppView, IdentityState, ServiceRequest, ServiceRequestStatus, Specialist, UserProfile } from '../types/oficiolink';
import {
  addPortfolioProject,
  friendlyError,
  getIdentityState,
  getRequestContact,
  submitReview,
  transitionRequest,
} from '../services/api';
import { firstError, portfolioSchema, quoteSchema, reviewSchema } from '../security/schemas';
import { validateImage } from '../security/uploads';
import { Avatar, Badge, Button, Card, Container, PageHeader, formatMXN } from '../components/ui';
import { SignedImage } from '../components/SignedImage';
import { mapsLink } from '../services/geolocation';

function whenLabel(r: ServiceRequest): string {
  if (!r.suggestedAt) return r.suggestedDate;
  return new Date(r.suggestedAt).toLocaleString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

interface DashboardViewProps {
  profile: UserProfile;
  requests: ServiceRequest[];
  specialists: Specialist[];
  notifications: AppNotification[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
  onNavigate: (view: AppView) => void;
  onOpenNewRequest: () => void;
  onViewSpecialist: (s: Specialist) => void;
}

const STATUS: Record<ServiceRequestStatus, { label: string; tone: 'red' | 'blue' | 'dark' | 'green' | 'neutral' }> = {
  requested: { label: 'Nueva', tone: 'red' },
  quoted: { label: 'Cotizada', tone: 'blue' },
  in_progress: { label: 'En progreso', tone: 'dark' },
  completed: { label: 'Finalizada', tone: 'green' },
  cancelled: { label: 'Cancelada', tone: 'neutral' },
};

const field = 'w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-[#FF2E3A] focus:outline-none';

export const DashboardView: React.FC<DashboardViewProps> = ({ profile, requests, specialists, notifications, onRefresh, onNotify, onNavigate, onOpenNewRequest, onViewSpecialist }) => {
  const isSpec = profile.role === 'specialist';
  const [filter, setFilter] = useState<'all' | ServiceRequestStatus>('all');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [identity, setIdentity] = useState<IdentityState | null>(null);

  const [quotingId, setQuotingId] = useState<string | null>(null);
  const [quoteAmount, setQuoteAmount] = useState(0);
  const [quoteNotes, setQuoteNotes] = useState('');

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [scores, setScores] = useState({ punctuality: 5, quality: 5, cleanliness: 5, fairPrice: 5 });
  const [comment, setComment] = useState('');

  const [contacts, setContacts] = useState<Record<string, { address: string; phone: string; lat: number | null; lng: number | null }>>({});

  const [showProject, setShowProject] = useState(false);
  const [proj, setProj] = useState({ title: '', location: '', duration: '', cost: 0, description: '' });
  const [beforeFile, setBeforeFile] = useState<File | null>(null);
  const [afterFile, setAfterFile] = useState<File | null>(null);

  useEffect(() => {
    if (isSpec) getIdentityState(profile.id).then(setIdentity).catch(() => setIdentity(null));
  }, [isSpec, profile.id]);

  const count = (s: ServiceRequestStatus) => requests.filter((r) => r.status === s).length;
  const visible = requests.filter((r) => filter === 'all' || r.status === filter);
  const earned = requests.filter((r) => r.status === 'completed').reduce((a, r) => a + (r.quotedAmountMXN ?? 0), 0);

  const run = async (id: string, fn: () => Promise<void>, ok: string) => {
    setError(null);
    setBusyId(id);
    try {
      await fn();
      await onRefresh();
      onNotify(ok);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusyId(null);
    }
  };

  const sendQuote = (r: ServiceRequest) => {
    const p = quoteSchema.safeParse({ amount: quoteAmount, notes: quoteNotes });
    if (!p.success) return setError(firstError(p.error));
    void run(r.id, async () => {
      await transitionRequest(r.id, 'quoted', p.data.amount, p.data.notes);
      setQuotingId(null);
    }, 'Cotización enviada al cliente.');
  };

  const publishReview = (r: ServiceRequest) => {
    const p = reviewSchema.safeParse({ ...scores, comment });
    if (!p.success) return setError(firstError(p.error));
    void run(r.id, async () => {
      await submitReview(profile.id, r, p.data);
      setReviewingId(null);
      setComment('');
    }, 'Reseña verificada publicada.');
  };

  const showContact = async (r: ServiceRequest) => {
    setError(null);
    try {
      const c = await getRequestContact(r.id);
      setContacts((p) => ({ ...p, [r.id]: c }));
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  const pickImage = async (f: File | undefined, set: (f: File | null) => void) => {
    if (!f) return set(null);
    const v = await validateImage(f);
    if (!v.ok) {
      setError(v.error);
      return set(null);
    }
    setError(null);
    set(f);
  };

  const publishProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const p = portfolioSchema.safeParse(proj);
    if (!p.success) return setError(firstError(p.error));
    if (!beforeFile || !afterFile) return setError('Sube las fotos de antes y después.');
    setBusyId('project');
    try {
      const label = specialists.find((s) => s.id === profile.id)?.primaryTradeLabel ?? 'Servicio técnico';
      await addPortfolioProject(profile.id, label, p.data, beforeFile, afterFile);
      setShowProject(false);
      setBeforeFile(null);
      setAfterFile(null);
      setProj({ title: '', location: '', duration: '', cost: 0, description: '' });
      await onRefresh();
      onNotify('Proyecto publicado en tu portafolio.');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  const stats = isSpec
    ? [
        { l: 'Ingresos cerrados', v: formatMXN(earned) },
        { l: 'Por cotizar', v: String(count('requested')) },
        { l: 'En progreso', v: String(count('in_progress')) },
        { l: 'Finalizadas', v: String(count('completed')) },
      ]
    : [
        { l: 'Solicitudes', v: String(requests.length) },
        { l: 'Cotizaciones por revisar', v: String(count('quoted')) },
        { l: 'En progreso', v: String(count('in_progress')) },
        { l: 'Por calificar', v: String(requests.filter((r) => r.status === 'completed' && !r.reviewed).length) },
      ];

  const tabs: { id: 'all' | ServiceRequestStatus; label: string; n: number }[] = [
    { id: 'all', label: 'Todas', n: requests.length },
    { id: 'requested', label: 'Nuevas', n: count('requested') },
    { id: 'quoted', label: 'Cotizadas', n: count('quoted') },
    { id: 'in_progress', label: 'En progreso', n: count('in_progress') },
    { id: 'completed', label: 'Finalizadas', n: count('completed') },
    { id: 'cancelled', label: 'Canceladas', n: count('cancelled') },
  ];

  const scoreLabels: [keyof typeof scores, string][] = [['punctuality', 'Puntualidad'], ['quality', 'Calidad'], ['cleanliness', 'Limpieza'], ['fairPrice', 'Precio justo']];

  return (
    <Container className="py-10 ol-fade-up">
      <PageHeader
        title={isSpec ? 'Panel del especialista' : 'Mis servicios'}
        subtitle={isSpec ? 'Cotiza solicitudes, actualiza tus órdenes y alimenta tu portafolio.' : 'Revisa cotizaciones, aprueba presupuestos y califica servicios concluidos.'}
        actions={!isSpec && <Button onClick={onOpenNewRequest}><Plus className="w-4 h-4" /> Nueva solicitud</Button>}
      />

      {error && <div role="alert" className="mb-6 p-4 rounded-xl bg-red-50 text-[#B91C1C] text-sm">{error}</div>}

      {isSpec && (() => {
        const notice = notifications.find((n) => n.kind === 'review_deletion_notice');
        const cleared = notice && notifications.some((n) => n.kind === 'review_case_dismissed' && n.createdAt > notice.createdAt);
        const warning = notifications.find((n) => n.kind === 'review_warning' && !n.read);
        const shown = notice && !cleared ? { n: notice, severe: true } : warning ? { n: warning, severe: false } : null;
        return shown ? (
          <div role="alert" className={`mb-6 p-5 rounded-2xl border flex items-start gap-3 ${shown.severe ? 'bg-red-50 border-red-200 text-[#991B1B]' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
            <ShieldAlert className="w-6 h-6 shrink-0" />
            <div>
              <p className="font-display font-bold">{shown.n.title}</p>
              <p className="text-sm mt-1">{shown.n.body}</p>
            </div>
          </div>
        ) : null;
      })()}

      {isSpec && identity && identity.status !== 'approved' && (
        <Card className="p-5 mb-6 flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50/50">
          <p className="text-sm text-slate-800 flex items-start gap-2">
            <Clock className="w-5 h-5 text-amber-600 shrink-0" />
            {identity.status === 'pending'
              ? 'Tu verificación de identidad está en revisión. Tu perfil será público cuando se apruebe.'
              : identity.status === 'rejected'
                ? `Tu verificación fue rechazada: ${identity.rejectionReason}.`
                : 'Aún no verificas tu identidad. Sin verificación no apareces en el directorio ni recibes solicitudes.'}
          </p>
          <Button size="sm" onClick={() => onNavigate('onboarding')}>{identity.status === 'pending' ? 'Ver estado' : 'Completar verificación'}</Button>
        </Card>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Card key={s.l} className="p-5">
            <p className="text-sm text-slate-500">{s.l}</p>
            <p className="font-display font-extrabold text-2xl text-slate-900 mt-1">{s.v}</p>
          </Card>
        ))}
      </div>

      {isSpec && identity?.status === 'approved' && (
        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#DBF6FF] text-sky-800 flex items-center justify-center"><Camera className="w-5 h-5" /></span>
              <div>
                <p className="font-semibold text-slate-900">Actualiza tu portafolio</p>
                <p className="text-sm text-slate-500">Sube un trabajo terminado con fotos de antes y después.</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => { const me = specialists.find((s) => s.id === profile.id); if (me) onViewSpecialist(me); }}>Ver mi perfil</Button>
              <Button size="sm" onClick={() => setShowProject(!showProject)}><Plus className="w-4 h-4" /> Subir proyecto</Button>
            </div>
          </div>
          {showProject && (
            <form onSubmit={publishProject} className="mt-5 pt-5 border-t border-slate-200 grid sm:grid-cols-2 gap-4">
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Título
                <input className={`${field} mt-1`} value={proj.title} onChange={(e) => setProj({ ...proj, title: e.target.value })} />
              </label>
              <label className="text-sm font-medium text-slate-700">Ubicación
                <input className={`${field} mt-1`} value={proj.location} onChange={(e) => setProj({ ...proj, location: e.target.value })} placeholder="Ej. Col. Del Valle, CDMX" />
              </label>
              <label className="text-sm font-medium text-slate-700">Duración
                <input className={`${field} mt-1`} value={proj.duration} onChange={(e) => setProj({ ...proj, duration: e.target.value })} placeholder="Ej. 1 día" />
              </label>
              <label className="text-sm font-medium text-slate-700">Costo (MXN)
                <input type="number" min={100} className={`${field} mt-1`} value={proj.cost || ''} onChange={(e) => setProj({ ...proj, cost: Number(e.target.value) })} />
              </label>
              <span />
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Descripción
                <textarea rows={3} className={`${field} mt-1`} value={proj.description} onChange={(e) => setProj({ ...proj, description: e.target.value })} />
              </label>
              {([['Foto de ANTES', beforeFile, setBeforeFile], ['Foto de DESPUÉS', afterFile, setAfterFile]] as const).map(([label, file, set]) => (
                <label key={label} className={`flex items-center gap-3 p-3 rounded-xl border-2 border-dashed cursor-pointer text-sm ${file ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-300'}`}>
                  <Camera className="w-4 h-4 text-slate-400" /> {file ? file.name : label}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pickImage(e.target.files?.[0], set)} />
                </label>
              ))}
              <div className="sm:col-span-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowProject(false)}>Cancelar</Button>
                <Button type="submit" disabled={busyId === 'project'}>{busyId === 'project' ? 'Publicando…' : 'Publicar'}</Button>
              </div>
            </form>
          )}
        </Card>
      )}

      <div className="mt-8 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Estado">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={filter === t.id} onClick={() => setFilter(t.id)} className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold border ${filter === t.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-white text-slate-700 border-slate-300'}`}>
            {t.label} <span className="opacity-60">{t.n}</span>
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {visible.length === 0 && (
          <Card className="p-12 text-center">
            <Inbox className="w-10 h-10 text-slate-400 mx-auto" />
            <p className="font-display font-bold text-lg text-slate-900 mt-3">No hay solicitudes aquí</p>
            <p className="text-slate-600 mt-1">
              {isSpec ? 'Cuando un cliente te solicite un servicio aparecerá en esta lista.' : 'Explora especialistas y pide tu primera cotización.'}
            </p>
            {!isSpec && <Button className="mt-5" onClick={() => onNavigate('explorer')}>Explorar especialistas</Button>}
          </Card>
        )}

        {visible.map((r) => {
          const st = STATUS[r.status];
          const sp = specialists.find((s) => s.id === r.specialistId);
          const busy = busyId === r.id;
          const canSeeContact = isSpec && (r.status === 'in_progress' || r.status === 'completed');
          const contact = contacts[r.id];
          return (
            <Card key={r.id} className="p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row gap-5">
                {r.issuePhotos[0] ? (
                  <SignedImage bucket="request-photos" path={r.issuePhotos[0]} alt={r.problemTitle} className="w-full sm:w-36 h-32 sm:h-28 rounded-xl shrink-0" />
                ) : (
                  <div className="hidden sm:flex w-36 h-28 rounded-xl bg-slate-100 text-slate-400 items-center justify-center shrink-0"><Camera className="w-6 h-6" /></div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {r.urgency === 'emergencia_hoy' && <Badge tone="amber">Urgente hoy</Badge>}
                    <span className="text-xs text-slate-500">Folio {r.folio} · {new Date(r.createdAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}</span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 mt-2 leading-snug">{r.problemTitle}</h3>
                  <p className="text-sm text-slate-600 mt-1 line-clamp-2">{r.problemDescription}</p>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4" />{r.clientZone}</span>
                    <span className="inline-flex items-center gap-1.5"><Calendar className="w-4 h-4" />{whenLabel(r)}</span>
                    <span className="inline-flex items-center gap-1.5"><User className="w-4 h-4" />{isSpec ? r.clientName : r.specialistName}</span>
                  </div>
                </div>
                <div className="sm:w-52 shrink-0 sm:text-right flex sm:flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">{r.quotedAmountMXN ? 'Cotización' : 'Presupuesto estimado'}</p>
                    <p className="font-display font-extrabold text-xl text-slate-900">{formatMXN(r.quotedAmountMXN ?? r.estimatedBudgetMXN)}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {isSpec && r.status === 'requested' && (
                      <>
                        <Button size="sm" disabled={busy} onClick={() => { setQuotingId(r.id); setQuoteAmount(r.estimatedBudgetMXN); setQuoteNotes(''); }}>Enviar cotización</Button>
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(r.id, () => transitionRequest(r.id, 'cancelled'), 'Solicitud rechazada.')}>Rechazar</Button>
                      </>
                    )}
                    {isSpec && r.status === 'quoted' && <p className="text-sm text-slate-500">Esperando que el cliente apruebe…</p>}
                    {isSpec && r.status === 'in_progress' && (
                      <Button size="sm" disabled={busy} onClick={() => void run(r.id, () => transitionRequest(r.id, 'completed'), 'Trabajo marcado como finalizado.')}>Marcar finalizada</Button>
                    )}
                    {!isSpec && r.status === 'requested' && (
                      <>
                        <p className="text-sm text-slate-500">Esperando cotización…</p>
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(r.id, () => transitionRequest(r.id, 'cancelled'), 'Solicitud cancelada.')}>Cancelar</Button>
                      </>
                    )}
                    {!isSpec && r.status === 'quoted' && (
                      <>
                        <Button size="sm" disabled={busy} onClick={() => void run(r.id, () => transitionRequest(r.id, 'in_progress'), 'Cotización aprobada. El especialista ya puede ver tu dirección.')}>Aprobar cotización</Button>
                        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run(r.id, () => transitionRequest(r.id, 'cancelled'), 'Solicitud cancelada.')}>Rechazar</Button>
                      </>
                    )}
                    {!isSpec && r.status === 'in_progress' && <p className="text-sm text-slate-500">El especialista está trabajando.</p>}
                    {!isSpec && r.status === 'completed' && !r.reviewed && (
                      <Button size="sm" onClick={() => { setReviewingId(r.id); setComment(''); }}><Star className="w-4 h-4" />Calificar</Button>
                    )}
                    {r.status === 'completed' && (isSpec || r.reviewed) && (
                      <p className="text-sm font-medium text-emerald-700 inline-flex items-center gap-1.5 sm:justify-end"><CheckCircle2 className="w-4 h-4" />{r.reviewed ? 'Calificada' : 'Orden cerrada'}</p>
                    )}
                    {r.status === 'cancelled' && <p className="text-sm text-slate-500 inline-flex items-center gap-1.5 sm:justify-end"><XCircle className="w-4 h-4" />Cancelada</p>}
                  </div>
                </div>
              </div>

              {r.quoteNotes && r.quotedAmountMXN && quotingId !== r.id && (
                <p className="mt-4 text-sm text-slate-700 bg-[#DBF6FF]/60 rounded-xl p-3"><strong>Cotización:</strong> {r.quoteNotes}</p>
              )}

              {canSeeContact && (
                <div className="mt-4">
                  {contact ? (
                    <p className="text-sm text-slate-800 bg-emerald-50 rounded-xl p-3 flex flex-wrap gap-x-6 gap-y-1">
                      <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4" />{contact.address}</span>
                      <span className="inline-flex items-center gap-1.5"><Phone className="w-4 h-4" />{contact.phone}</span>
                      {contact.lat != null && contact.lng != null && (
                        <a href={mapsLink(contact.lat, contact.lng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-[#E0212D] hover:underline">
                          <MapPin className="w-4 h-4" />Abrir en el mapa
                        </a>
                      )}
                    </p>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => void showContact(r)}><MapPin className="w-4 h-4" />Ver dirección y teléfono</Button>
                  )}
                </div>
              )}

              {!isSpec && sp && (
                <button onClick={() => onViewSpecialist(sp)} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-[#FF2E3A]">
                  <Avatar src={sp.avatar} name={sp.name} className="w-6 h-6 text-[10px]" /> Ver perfil de {sp.name}
                  {sp.verified && <BadgeCheck className="w-4 h-4 text-emerald-600" />}
                </button>
              )}

              {quotingId === r.id && (
                <div className="mt-5 pt-5 border-t border-slate-200 grid sm:grid-cols-[200px_1fr] gap-4">
                  <label className="text-sm font-medium text-slate-700">Monto (MXN)
                    <input type="number" min={100} className={`${field} mt-1`} value={quoteAmount} onChange={(e) => setQuoteAmount(Number(e.target.value))} />
                  </label>
                  <label className="text-sm font-medium text-slate-700">Detalle y garantía
                    <textarea rows={3} className={`${field} mt-1`} value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} placeholder="Qué incluye, materiales, tiempo y garantía." />
                  </label>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setQuotingId(null)}>Cancelar</Button>
                    <Button size="sm" disabled={busy} onClick={() => sendQuote(r)}>Enviar cotización</Button>
                  </div>
                </div>
              )}

              {reviewingId === r.id && (
                <div className="mt-5 pt-5 border-t border-slate-200">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {scoreLabels.map(([k, label]) => (
                      <label key={k} className="text-sm font-medium text-slate-700">{label}
                        <select className={`${field} mt-1`} value={scores[k]} onChange={(e) => setScores((s) => ({ ...s, [k]: Number(e.target.value) }))}>
                          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                  <label className="block mt-4 text-sm font-medium text-slate-700">Cuenta cómo te fue
                    <textarea rows={3} className={`${field} mt-1`} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Mínimo 10 caracteres." />
                  </label>
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setReviewingId(null)}>Cancelar</Button>
                    <Button size="sm" disabled={busy} onClick={() => publishReview(r)}>Publicar reseña verificada</Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </Container>
  );
};
