import React, { useEffect, useState } from 'react';
import {
  ArrowLeft, MapPin, Clock, BadgeCheck, Share2, Zap, X, Check, Award, Wrench, Calendar, Layers,
} from 'lucide-react';
import { Specialist, PortfolioProject } from '../types/oficiolink';
import { Avatar, Badge, Button, Card, Container, Rating, SafeImage, formatMXN } from '../components/ui';
import { TradeCover } from '../components/TradeCover';

interface ProfileViewProps {
  specialist: Specialist;
  allSpecialists: Specialist[];
  onSelectSpecialist: (specialist: Specialist) => void;
  onRequestService: (specialist: Specialist) => void;
  onBackToExplorer: () => void;
}

type Tab = 'resumen' | 'portafolio' | 'resenas';

export const ProfileView: React.FC<ProfileViewProps> = ({
  specialist: sp,
  allSpecialists,
  onSelectSpecialist,
  onRequestService,
  onBackToExplorer,
}) => {
  const [tab, setTab] = useState<Tab>('resumen');
  const [project, setProject] = useState<PortfolioProject | null>(null);
  const [showBefore, setShowBefore] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setTab('resumen');
    setProject(null);
  }, [sp.id]);

  useEffect(() => {
    if (!project) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setProject(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [project]);

  const copyLink = () => {
    try {
      void navigator.clipboard?.writeText(window.location.href);
    } catch {
      /* sin portapapeles */
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const checks: [string, boolean][] = [
    ['INE revisada por nuestro equipo', sp.verificationDetails.ineVerified],
    ['Selfie comparada con la INE', sp.verificationDetails.biometricSelfie],
  ];

  const tabs: { id: Tab; label: string }[] = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'portafolio', label: `Portafolio (${sp.portfolio.length})` },
    { id: 'resenas', label: `Reseñas (${sp.reviews.length})` },
  ];

  const metricRows: [string, number][] = [
    ['Puntualidad', sp.ratingBreakdown.punctuality],
    ['Calidad', sp.ratingBreakdown.quality],
    ['Limpieza', sp.ratingBreakdown.cleanliness],
    ['Precio justo', sp.ratingBreakdown.fairPrice],
  ];

  return (
    <Container className="py-8 ol-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button onClick={onBackToExplorer} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="w-4 h-4" /> Volver a explorar
        </button>
        <select
          value={sp.id}
          onChange={(e) => {
            const next = allSpecialists.find((s) => s.id === e.target.value);
            if (next) onSelectSpecialist(next);
          }}
          aria-label="Cambiar de especialista"
          className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm max-w-full"
        >
          {allSpecialists.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <div className="grid lg:grid-cols-[1fr_340px] gap-8 items-start">
        <div className="min-w-0">
          {/* Cabecera */}
          <Card className="overflow-hidden">
            <SafeImage src={sp.coverImage} alt={`Portada de ${sp.name}`} className="w-full h-40 sm:h-52" fallback={<TradeCover trade={sp.primaryTrade} title={sp.primaryTradeLabel} className="w-full h-40 sm:h-52" />} />
            <div className="p-6 sm:p-8 -mt-14 sm:-mt-16">
              <Avatar src={sp.avatar} name={sp.name} className="w-24 h-24 sm:w-28 sm:h-28 text-3xl ring-4 ring-white" />
              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900">{sp.name}</h1>
                  <p className="text-slate-600 mt-1">{sp.primaryTradeLabel}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={copyLink}>
                  {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                  {copied ? 'Enlace copiado' : 'Compartir'}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-4 text-sm text-slate-600">
                {sp.reviewsCount > 0 ? <Rating value={sp.rating} count={sp.reviewsCount} /> : <span>Nuevo en OficioLink</span>}
                <span className="inline-flex items-center gap-1"><MapPin className="w-4 h-4" />{sp.city}</span>
                <span className="inline-flex items-center gap-1"><Clock className="w-4 h-4" />Responde en {sp.responseTime}</span>
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                {sp.verified && <Badge tone="green"><BadgeCheck className="w-3.5 h-3.5" />Identidad verificada</Badge>}
                {sp.emergency247 && <Badge tone="amber"><Zap className="w-3.5 h-3.5" />Urgencias 24/7</Badge>}
                <Badge>{sp.yearsExperience} años de experiencia</Badge>
                <Badge>{sp.completedJobs} trabajos</Badge>
              </div>
            </div>
          </Card>

          {/* Pestañas */}
          <div className="mt-8 border-b border-slate-200 flex gap-6 overflow-x-auto" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`pb-3 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors ${
                  tab === t.id ? 'border-[#FF2E3A] text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-6">
            {tab === 'resumen' && (
              <div className="space-y-6">
                <Card className="p-6">
                  <h2 className="font-display font-bold text-xl text-slate-900">Acerca del especialista</h2>
                  <p className="text-slate-700 mt-3 leading-relaxed">{sp.bio}</p>
                  <div className="flex flex-wrap gap-2 mt-4">
                    {sp.secondaryTrades.map((t) => (
                      <Badge key={t} tone="blue">{t}</Badge>
                    ))}
                  </div>
                  <p className="mt-5 text-sm text-slate-600">
                    <strong className="text-slate-900">Zonas de cobertura:</strong> {sp.coverageZones.join(' · ')}
                  </p>
                </Card>

                <div className="grid sm:grid-cols-2 gap-6">
                  <Card className="p-6">
                    <h3 className="font-display font-bold text-slate-900">Verificación de identidad</h3>
                    <ul className="mt-4 space-y-3">
                      {checks.map(([label, ok]) => (
                        <li key={label} className="flex items-center gap-3 text-sm text-slate-700">
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                            <Check className="w-3.5 h-3.5" />
                          </span>
                          {label}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-4 text-xs text-slate-500">
                      {sp.verificationDetails.badgeCode && <>Folio {sp.verificationDetails.badgeCode}</>}{sp.verificationDetails.verifiedSince && <> · desde {sp.verificationDetails.verifiedSince}</>}
                    </p>
                  </Card>
                  <Card className="p-6">
                    <h3 className="font-display font-bold text-slate-900 flex items-center gap-2"><Award className="w-4 h-4 text-[#FF2E3A]" />Certificaciones</h3>
                    <ul className="mt-4 space-y-2 text-sm text-slate-700 list-disc pl-5">
                      {sp.certifications.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                    <h3 className="font-display font-bold text-slate-900 flex items-center gap-2 mt-6"><Wrench className="w-4 h-4 text-[#FF2E3A]" />Garantías y equipo</h3>
                    <ul className="mt-4 space-y-2 text-sm text-slate-700 list-disc pl-5">
                      {sp.toolsAndWarranty.map((c) => <li key={c}>{c}</li>)}
                    </ul>
                  </Card>
                </div>
              </div>
            )}

            {tab === 'portafolio' && (
              <div className="grid sm:grid-cols-2 gap-6">
                {sp.portfolio.length === 0 && <p className="text-slate-600">Aún no hay proyectos publicados.</p>}
                {sp.portfolio.map((p) => {
                  const before = !!showBefore[p.id];
                  return (
                    <Card key={p.id} className="overflow-hidden flex flex-col">
                      <div className="relative">
                        <SafeImage src={before ? p.beforeImage : p.afterImage} alt={`${before ? 'Antes' : 'Después'}: ${p.title}`} className="w-full h-48" fallback={<TradeCover trade={sp.primaryTrade} title={p.title} className="w-full h-48" />} />
                        <div className="absolute top-3 left-3 inline-flex rounded-full bg-white/95 p-1 shadow text-xs font-semibold">
                          <button onClick={() => setShowBefore((s) => ({ ...s, [p.id]: true }))} className={`px-3 py-1 rounded-full ${before ? 'bg-[#0F172A] text-white' : 'text-slate-600'}`}>Antes</button>
                          <button onClick={() => setShowBefore((s) => ({ ...s, [p.id]: false }))} className={`px-3 py-1 rounded-full ${!before ? 'bg-[#FF2E3A] text-white' : 'text-slate-600'}`}>Después</button>
                        </div>
                      </div>
                      <div className="p-5 flex flex-col flex-1">
                        <p className="text-xs font-semibold text-[#E0212D]">{p.category} · {p.completedDate}</p>
                        <h3 className="font-display font-bold text-slate-900 mt-1 leading-snug">{p.title}</h3>
                        <p className="text-sm text-slate-600 mt-2 line-clamp-3">{p.description}</p>
                        <div className="mt-auto pt-4 flex items-center justify-between">
                          <span className="font-semibold text-slate-900">{formatMXN(p.approxCostMXN)}</span>
                          <Button variant="secondary" size="sm" onClick={() => setProject(p)}>Ver ficha técnica</Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {tab === 'resenas' && (
              <div className="grid md:grid-cols-[260px_1fr] gap-6 items-start">
                <Card className="p-6">
                  <p className="font-display font-extrabold text-5xl text-slate-900">{sp.rating.toFixed(2)}</p>
                  <p className="text-sm text-slate-500 mt-1">{sp.reviewsCount} servicios verificados</p>
                  <div className="mt-5 space-y-3">
                    {metricRows.map(([label, v]) => (
                      <div key={label}>
                        <div className="flex justify-between text-sm text-slate-700"><span>{label}</span><span className="font-semibold">{v.toFixed(1)}</span></div>
                        <div className="h-1.5 rounded-full bg-slate-100 mt-1"><div className="h-full rounded-full bg-[#FF2E3A]" style={{ width: `${(v / 5) * 100}%` }} /></div>
                      </div>
                    ))}
                  </div>
                </Card>
                <div className="space-y-4">
                  {sp.reviews.length === 0 && <p className="text-slate-600">Aún no hay reseñas.</p>}
                  {sp.reviews.map((r) => (
                    <Card key={r.id} className="p-5">
                      <div className="flex items-start gap-3">
                        <Avatar src={r.clientAvatar} name={r.clientName} className="w-10 h-10 text-sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900">{r.clientName}</p>
                            <Rating value={r.overallRating} />
                          </div>
                          <p className="text-xs text-slate-500">{r.clientZone} · {r.date}</p>
                        </div>
                      </div>
                      <p className="text-sm font-medium text-slate-800 mt-3">{r.serviceTitle}</p>
                      <p className="text-sm text-slate-600 mt-1 leading-relaxed">“{r.comment}”</p>
                      <p className="text-xs text-emerald-700 font-medium mt-3 inline-flex items-center gap-1"><BadgeCheck className="w-3.5 h-3.5" />Servicio verificado {r.verifiedServiceId}</p>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Tarjeta lateral */}
        <aside className="lg:sticky lg:top-24">
          <Card className="p-6">
            <p className="text-sm text-slate-500">Visita de diagnóstico</p>
            <p className="font-display font-extrabold text-3xl text-slate-900 mt-1">{formatMXN(sp.baseDiagnosticFeeMXN)}</p>
            <p className="text-sm text-slate-500 mt-1">Se bonifica al contratar el servicio.</p>
            <Button size="lg" className="w-full mt-5" onClick={() => onRequestService(sp)}>Solicitar cotización</Button>
            <dl className="mt-5 pt-5 border-t border-slate-200 space-y-3 text-sm">
              <div className="flex justify-between"><dt className="text-slate-500">Rango de trabajos</dt><dd className="font-medium text-slate-900 text-right">{sp.hourlyOrProjectRangeMXN}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Respuesta</dt><dd className="font-medium text-slate-900">{sp.responseTime}</dd></div>
              <div className="flex justify-between"><dt className="text-slate-500">Experiencia</dt><dd className="font-medium text-slate-900">{sp.yearsExperience} años</dd></div>
            </dl>
          </Card>
        </aside>
      </div>

      {/* Modal ficha técnica */}
      {project && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60" onClick={() => setProject(null)} role="dialog" aria-modal="true" aria-label={project.title}>
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 p-6 border-b border-slate-200">
              <div>
                <p className="text-xs font-semibold text-[#E0212D]">{project.category}</p>
                <h2 className="font-display font-bold text-xl text-slate-900 mt-1">{project.title}</h2>
              </div>
              <button onClick={() => setProject(null)} aria-label="Cerrar" className="p-2 rounded-lg hover:bg-slate-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid sm:grid-cols-2 gap-4">
                <figure><SafeImage src={project.beforeImage} alt="Antes" className="w-full h-48 rounded-xl" fallback={<TradeCover trade={sp.primaryTrade} title="Antes" className="w-full h-48 rounded-xl" />} /><figcaption className="text-xs font-semibold text-slate-500 mt-2">ANTES</figcaption></figure>
                <figure><SafeImage src={project.afterImage} alt="Después" className="w-full h-48 rounded-xl" fallback={<TradeCover trade={sp.primaryTrade} title="Después" className="w-full h-48 rounded-xl" />} /><figcaption className="text-xs font-semibold text-[#E0212D] mt-2">DESPUÉS</figcaption></figure>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone="red">{formatMXN(project.approxCostMXN)}</Badge>
                <Badge><Clock className="w-3.5 h-3.5" />{project.duration}</Badge>
                <Badge><MapPin className="w-3.5 h-3.5" />{project.location}</Badge>
                <Badge><Calendar className="w-3.5 h-3.5" />{project.completedDate}</Badge>
              </div>
              <div><h3 className="font-semibold text-slate-900">Reto técnico</h3><p className="text-sm text-slate-600 mt-1">{project.technicalChallenge}</p></div>
              <div><h3 className="font-semibold text-slate-900">Solución aplicada</h3><p className="text-sm text-slate-600 mt-1">{project.solutionApplied}</p></div>
              <div>
                <h3 className="font-semibold text-slate-900 flex items-center gap-2"><Layers className="w-4 h-4" />Materiales</h3>
                <div className="flex flex-wrap gap-2 mt-2">{project.materialsUsed.map((m) => <Badge key={m}>{m}</Badge>)}</div>
              </div>
              {project.clientQuote && (
                <blockquote className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
                  “{project.clientQuote.comment}”
                  <footer className="text-xs text-slate-500 mt-2">— {project.clientQuote.clientName} · {project.clientQuote.rating}★</footer>
                </blockquote>
              )}
              <Button size="lg" className="w-full" onClick={() => { setProject(null); onRequestService(sp); }}>
                Solicitar un trabajo similar
              </Button>
            </div>
          </div>
        </div>
      )}
    </Container>
  );
};
