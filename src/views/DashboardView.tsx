import React, { useState } from 'react';
import { Plus, Star, Camera, Clock, MapPin, Calendar, CheckCircle2, Inbox } from 'lucide-react';
import {
  ServiceRequest,
  ServiceRequestStatus,
  Specialist,
  PortfolioProject,
  VerifiedReview,
} from '../types/oficiolink';
import { VerifiedReviewInputSchema } from '../security/validationSchemas';
import { sanitizeUserText } from '../security/xssSanitizer';
import { Avatar, Badge, Button, Card, Container, PageHeader, SafeImage, formatMXN } from '../components/ui';

interface DashboardViewProps {
  requests: ServiceRequest[];
  specialists: Specialist[];
  dashboardMode: 'especialista' | 'cliente';
  onDashboardModeChange: (mode: 'especialista' | 'cliente') => void;
  onUpdateRequestStatus: (
    requestId: string,
    newStatus: ServiceRequestStatus,
    quotedAmount?: number,
    quoteNotes?: string
  ) => void;
  onAddPortfolioProject: (specialistId: string, project: PortfolioProject) => void;
  onAddVerifiedReview: (specialistId: string, requestId: string, review: VerifiedReview) => void;
  onOpenNewRequestModal: () => void;
  onViewSpecialistProfile: (specialist: Specialist) => void;
}

const STATUS: Record<ServiceRequestStatus, { label: string; tone: 'red' | 'blue' | 'dark' | 'green' }> = {
  nueva: { label: 'Nueva', tone: 'red' },
  cotizada: { label: 'Cotizada', tone: 'blue' },
  en_progreso: { label: 'En progreso', tone: 'dark' },
  finalizada: { label: 'Finalizada', tone: 'green' },
};

const URGENCY: Record<string, string> = {
  emergencia_hoy: 'Urgente hoy',
  proximos_dias: 'Próximos días',
  programado: 'Programado',
};

const input =
  'w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-[#FF2E3A] focus:outline-none';

export const DashboardView: React.FC<DashboardViewProps> = ({
  requests,
  specialists,
  dashboardMode,
  onDashboardModeChange,
  onUpdateRequestStatus,
  onAddPortfolioProject,
  onAddVerifiedReview,
  onOpenNewRequestModal,
  onViewSpecialistProfile,
}) => {
  const [filter, setFilter] = useState<'todas' | ServiceRequestStatus>('todas');

  const [quotingId, setQuotingId] = useState<string | null>(null);
  const [quoteAmount, setQuoteAmount] = useState(3200);
  const [quoteNotes, setQuoteNotes] = useState(
    'Incluye mano de obra certificada, insumos de norma y garantía escrita por 365 días.'
  );

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [revComment, setRevComment] = useState(
    'Trabajo impecable, llegó puntual y dejó todo funcionando al 100%.'
  );
  const [revScores, setRevScores] = useState({ punctuality: 5, quality: 5, cleanliness: 5, fairPrice: 5 });

  const [showAddProject, setShowAddProject] = useState(false);
  const [projTitle, setProjTitle] = useState('Sustitución de interruptor general y tierra física');
  const [projCost, setProjCost] = useState(3900);
  const [projDesc, setProjDesc] = useState('Se instaló varilla Copperweld y se balancearon dos circuitos de cocina.');
  const [projOk, setProjOk] = useState(false);

  const count = (s: ServiceRequestStatus) => requests.filter((r) => r.status === s).length;
  const visible = requests.filter((r) => (filter === 'todas' ? true : r.status === filter));
  const earned = requests
    .filter((r) => r.status === 'finalizada')
    .reduce((sum, r) => sum + (r.quotedAmountMXN ?? r.estimatedBudgetMXN), 0);

  const sendQuote = (id: string) => {
    onUpdateRequestStatus(id, 'cotizada', quoteAmount, sanitizeUserText(quoteNotes));
    setQuotingId(null);
  };

  const publishProject = (e: React.FormEvent) => {
    e.preventDefault();
    const sp = specialists[0];
    const desc = sanitizeUserText(projDesc);
    const proj: PortfolioProject = {
      id: `proj-dash-${Date.now()}`,
      title: sanitizeUserText(projTitle),
      category: sp.primaryTradeLabel,
      location: sp.city,
      completedDate: 'Octubre 2026',
      duration: '1 jornada',
      approxCostMXN: projCost,
      description: desc,
      technicalChallenge: 'Falla recurrente reportada mediante orden de servicio OficioLink.',
      solutionApplied: desc,
      materialsUsed: sp.secondaryTrades.slice(0, 3),
      beforeImage: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=900&q=80',
      afterImage: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=900&q=80',
      galleryImages: ['https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=900&q=80'],
    };
    onAddPortfolioProject(sp.id, proj);
    setShowAddProject(false);
    setProjOk(true);
    setTimeout(() => setProjOk(false), 4000);
  };

  const submitReview = (req: ServiceRequest) => {
    const parsed = VerifiedReviewInputSchema.safeParse({
      serviceRequestId: req.id,
      specialistId: req.specialistId,
      ...revScores,
      comment: revComment,
    });
    const comment = parsed.success ? parsed.data.comment : sanitizeUserText(revComment);
    const avg = Number(
      ((revScores.punctuality + revScores.quality + revScores.cleanliness + revScores.fairPrice) / 4).toFixed(2)
    );
    onAddVerifiedReview(req.specialistId, req.id, {
      id: `rev-live-${Date.now()}`,
      clientName: req.clientName,
      clientAvatar: '',
      clientZone: req.clientZone,
      serviceTitle: req.problemTitle,
      date: 'Hace unos instantes',
      verifiedServiceId: req.folio,
      overallRating: avg,
      metrics: { ...revScores },
      comment,
    });
    setReviewingId(null);
  };

  const tabs: { id: 'todas' | ServiceRequestStatus; label: string; n: number }[] = [
    { id: 'todas', label: 'Todas', n: requests.length },
    { id: 'nueva', label: 'Nuevas', n: count('nueva') },
    { id: 'cotizada', label: 'Cotizadas', n: count('cotizada') },
    { id: 'en_progreso', label: 'En progreso', n: count('en_progreso') },
    { id: 'finalizada', label: 'Finalizadas', n: count('finalizada') },
  ];

  const stats =
    dashboardMode === 'especialista'
      ? [
          { l: 'Ingresos cerrados', v: formatMXN(earned) },
          { l: 'Por cotizar', v: String(count('nueva')) },
          { l: 'En progreso', v: String(count('en_progreso')) },
          { l: 'Finalizadas', v: String(count('finalizada')) },
        ]
      : [
          { l: 'Solicitudes', v: String(requests.length) },
          { l: 'Cotizaciones por revisar', v: String(count('cotizada')) },
          { l: 'En progreso', v: String(count('en_progreso')) },
          { l: 'Por calificar', v: String(requests.filter((r) => r.status === 'finalizada' && !r.reviewed).length) },
        ];

  const scoreLabels: [keyof typeof revScores, string][] = [
    ['punctuality', 'Puntualidad'],
    ['quality', 'Calidad'],
    ['cleanliness', 'Limpieza'],
    ['fairPrice', 'Precio justo'],
  ];

  return (
    <Container className="py-10 ol-fade-up">
      <PageHeader
        title={dashboardMode === 'especialista' ? 'Panel del especialista' : 'Mis servicios'}
        subtitle={
          dashboardMode === 'especialista'
            ? 'Cotiza solicitudes, actualiza el estado de tus órdenes y alimenta tu portafolio.'
            : 'Revisa cotizaciones, aprueba presupuestos y califica servicios concluidos.'
        }
        actions={
          <>
            <div className="inline-flex rounded-xl bg-slate-200/70 p-1" role="tablist" aria-label="Vista">
              {(['especialista', 'cliente'] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={dashboardMode === m}
                  onClick={() => onDashboardModeChange(m)}
                  className={`px-4 py-1.5 rounded-lg text-sm font-semibold ${
                    dashboardMode === m ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {m === 'especialista' ? 'Especialista' : 'Cliente'}
                </button>
              ))}
            </div>
            <Button onClick={onOpenNewRequestModal}>
              <Plus className="w-4 h-4" /> Nueva solicitud
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Card key={s.l} className="p-5">
            <p className="text-sm text-slate-500">{s.l}</p>
            <p className="font-display font-extrabold text-2xl text-slate-900 mt-1">{s.v}</p>
          </Card>
        ))}
      </div>

      {dashboardMode === 'especialista' && (
        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-[#DBF6FF] text-sky-800 flex items-center justify-center"><Camera className="w-5 h-5" /></span>
              <div>
                <p className="font-semibold text-slate-900">Actualiza tu portafolio</p>
                <p className="text-sm text-slate-500">¿Terminaste un trabajo? Súbelo en 30 segundos.</p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => onViewSpecialistProfile(specialists[0])}>Ver mi perfil</Button>
              <Button size="sm" onClick={() => setShowAddProject(!showAddProject)}>
                <Plus className="w-4 h-4" /> Subir proyecto
              </Button>
            </div>
          </div>
          {projOk && (
            <p className="mt-4 text-sm font-medium text-emerald-700 inline-flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Proyecto publicado en tu portafolio.</p>
          )}
          {showAddProject && (
            <form onSubmit={publishProject} className="mt-5 pt-5 border-t border-slate-200 grid sm:grid-cols-2 gap-4">
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Título
                <input className={`${input} mt-1`} value={projTitle} onChange={(e) => setProjTitle(e.target.value)} required minLength={5} />
              </label>
              <label className="text-sm font-medium text-slate-700">Costo (MXN)
                <input type="number" min={0} className={`${input} mt-1`} value={projCost} onChange={(e) => setProjCost(Number(e.target.value))} />
              </label>
              <label className="text-sm font-medium text-slate-700 sm:col-span-2">Descripción
                <textarea rows={3} className={`${input} mt-1`} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} required />
              </label>
              <div className="sm:col-span-2 flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setShowAddProject(false)}>Cancelar</Button>
                <Button type="submit">Publicar</Button>
              </div>
            </form>
          )}
        </Card>
      )}

      {/* Pestañas de estado */}
      <div className="mt-8 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Estado">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={filter === t.id}
            onClick={() => setFilter(t.id)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold border ${
              filter === t.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            {t.label} <span className="opacity-60">{t.n}</span>
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-4">
        {visible.length === 0 && (
          <Card className="p-12 text-center">
            <Inbox className="w-10 h-10 text-slate-400 mx-auto" />
            <p className="font-display font-bold text-lg text-slate-900 mt-3">No hay solicitudes aquí</p>
            <p className="text-slate-600 mt-1">Cuando cambie el estado de una orden, aparecerá en su pestaña.</p>
          </Card>
        )}

        {visible.map((req) => {
          const st = STATUS[req.status];
          const sp = specialists.find((s) => s.id === req.specialistId);
          const isSpec = dashboardMode === 'especialista';
          return (
            <Card key={req.id} className="p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row gap-5">
                <SafeImage
                  src={req.issuePhotos[0]}
                  alt={req.problemTitle}
                  fallbackLabel="Foto del cliente"
                  className="w-full sm:w-36 h-32 sm:h-28 rounded-xl shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    {req.urgency === 'emergencia_hoy' && <Badge tone="amber">{URGENCY[req.urgency]}</Badge>}
                    <span className="text-xs text-slate-500">Folio {req.folio} · {req.createdAt}</span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-slate-900 mt-2 leading-snug">{req.problemTitle}</h3>
                  <p className="text-sm text-slate-600 mt-1 line-clamp-2">{req.problemDescription}</p>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4" />{req.clientZone}</span>
                    <span className="inline-flex items-center gap-1.5"><Calendar className="w-4 h-4" />{req.suggestedDate}</span>
                    <span className="inline-flex items-center gap-1.5"><Clock className="w-4 h-4" />{isSpec ? req.clientName : req.specialistName}</span>
                  </div>
                </div>
                <div className="sm:w-52 shrink-0 sm:text-right flex sm:flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500">{req.quotedAmountMXN ? 'Cotización' : 'Presupuesto estimado'}</p>
                    <p className="font-display font-extrabold text-xl text-slate-900">{formatMXN(req.quotedAmountMXN ?? req.estimatedBudgetMXN)}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    {isSpec && req.status === 'nueva' && (
                      <>
                        <Button size="sm" onClick={() => { setQuotingId(req.id); setQuoteAmount(req.estimatedBudgetMXN); }}>Enviar cotización</Button>
                        <Button size="sm" variant="secondary" onClick={() => onUpdateRequestStatus(req.id, 'en_progreso')}>Aceptar e iniciar</Button>
                      </>
                    )}
                    {isSpec && req.status === 'cotizada' && (
                      <Button size="sm" onClick={() => onUpdateRequestStatus(req.id, 'en_progreso')}>Pasar a en progreso</Button>
                    )}
                    {isSpec && req.status === 'en_progreso' && (
                      <Button size="sm" onClick={() => onUpdateRequestStatus(req.id, 'finalizada')}>Marcar finalizada</Button>
                    )}
                    {!isSpec && req.status === 'nueva' && <p className="text-sm text-slate-500">Esperando cotización…</p>}
                    {!isSpec && req.status === 'cotizada' && (
                      <Button size="sm" onClick={() => onUpdateRequestStatus(req.id, 'en_progreso')}>Aprobar cotización</Button>
                    )}
                    {!isSpec && req.status === 'en_progreso' && (
                      <Button size="sm" onClick={() => onUpdateRequestStatus(req.id, 'finalizada')}>Confirmar finalizado</Button>
                    )}
                    {!isSpec && req.status === 'finalizada' && !req.reviewed && (
                      <Button size="sm" onClick={() => setReviewingId(req.id)}><Star className="w-4 h-4" />Calificar</Button>
                    )}
                    {req.status === 'finalizada' && (isSpec || req.reviewed) && (
                      <p className="text-sm font-medium text-emerald-700 inline-flex items-center gap-1.5 sm:justify-end"><CheckCircle2 className="w-4 h-4" />{req.reviewed ? 'Calificada' : 'Orden cerrada'}</p>
                    )}
                  </div>
                </div>
              </div>

              {req.quoteNotes && req.quotedAmountMXN && quotingId !== req.id && (
                <p className="mt-4 text-sm text-slate-700 bg-[#DBF6FF]/60 rounded-xl p-3">
                  <strong>Cotización:</strong> {req.quoteNotes}
                </p>
              )}

              {!isSpec && sp && (
                <button onClick={() => onViewSpecialistProfile(sp)} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-[#FF2E3A]">
                  <Avatar src={sp.avatar} name={sp.name} className="w-6 h-6 text-[10px]" /> Ver perfil de {sp.name}
                </button>
              )}

              {quotingId === req.id && (
                <div className="mt-5 pt-5 border-t border-slate-200 grid sm:grid-cols-[200px_1fr] gap-4">
                  <label className="text-sm font-medium text-slate-700">Monto (MXN)
                    <input type="number" min={0} className={`${input} mt-1`} value={quoteAmount} onChange={(e) => setQuoteAmount(Number(e.target.value))} />
                  </label>
                  <label className="text-sm font-medium text-slate-700">Detalle y garantía
                    <textarea rows={3} className={`${input} mt-1`} value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} />
                  </label>
                  <div className="sm:col-span-2 flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setQuotingId(null)}>Cancelar</Button>
                    <Button size="sm" onClick={() => sendQuote(req.id)}>Enviar cotización</Button>
                  </div>
                </div>
              )}

              {reviewingId === req.id && (
                <div className="mt-5 pt-5 border-t border-slate-200">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {scoreLabels.map(([k, label]) => (
                      <label key={k} className="text-sm font-medium text-slate-700">{label}
                        <select className={`${input} mt-1`} value={revScores[k]} onChange={(e) => setRevScores((s) => ({ ...s, [k]: Number(e.target.value) }))}>
                          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
                        </select>
                      </label>
                    ))}
                  </div>
                  <label className="block mt-4 text-sm font-medium text-slate-700">Comentario
                    <textarea rows={3} className={`${input} mt-1`} value={revComment} onChange={(e) => setRevComment(e.target.value)} />
                  </label>
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setReviewingId(null)}>Cancelar</Button>
                    <Button size="sm" onClick={() => submitReview(req)}>Publicar reseña verificada</Button>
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
