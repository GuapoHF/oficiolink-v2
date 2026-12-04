import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CheckCircle2, ShieldAlert, Star, X, XCircle } from 'lucide-react';
import { IdentityReviewItem, ReviewCase } from '../types/oficiolink';
import {
  adminIdentityQueue,
  adminResolveReviewCase,
  adminReviewCases,
  adminReviewIdentity,
  friendlyError,
} from '../services/api';
import { firstError, rejectionSchema } from '../security/schemas';
import { SignedImage } from '../components/SignedImage';
import { Button, Card, Container, PageHeader } from '../components/ui';

type Tab = 'identidad' | 'resenas';

export const AdminView: React.FC<{ onNotify: (m: string) => void }> = ({ onNotify }) => {
  const [tab, setTab] = useState<Tab>('identidad');
  const [items, setItems] = useState<IdentityReviewItem[] | null>(null);
  const [cases, setCases] = useState<ReviewCase[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [suspending, setSuspending] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.allSettled([adminIdentityQueue(), adminReviewCases()]);
    setItems(a.status === 'fulfilled' ? a.value : []);
    setCases(b.status === 'fulfilled' ? b.value : []);
    const failed = [a, b].find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
    setError(failed ? friendlyError(failed.reason) : null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (it: IdentityReviewItem, approve: boolean) => {
    setError(null);
    let why: string | undefined;
    if (!approve) {
      const p = rejectionSchema.safeParse({ reason });
      if (!p.success) return setError(firstError(p.error));
      why = p.data.reason;
    }
    setBusy(it.id);
    try {
      await adminReviewIdentity(it.id, approve, why);
      onNotify(approve ? `${it.fullName} fue verificado.` : `Verificación de ${it.fullName} rechazada.`);
      setRejecting(null);
      setReason('');
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const resolveCase = async (c: ReviewCase, action: 'dismiss' | 'suspend') => {
    setError(null);
    if (action === 'suspend' && note.trim().length < 5) return setError('Indica el motivo de la baja (mínimo 5 caracteres).');
    setBusy(c.id);
    try {
      await adminResolveReviewCase(c.id, action, note.trim() || undefined);
      onNotify(action === 'suspend' ? `Se dio de baja la cuenta de ${c.fullName}.` : `Se descartó la alerta de ${c.fullName}.`);
      setSuspending(null);
      setNote('');
      await load();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const tabs: { id: Tab; label: string; n: number | null }[] = [
    { id: 'identidad', label: 'Verificación de identidad', n: items?.length ?? null },
    { id: 'resenas', label: 'Cuentas con reseñas negativas', n: cases?.length ?? null },
  ];

  return (
    <Container className="py-10 ol-fade-up">
      <PageHeader title="Administración" subtitle="Cada decisión queda registrada en la bitácora de auditoría." />

      <div className="flex gap-2 overflow-x-auto pb-1 mb-6" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`shrink-0 px-4 py-2 rounded-full text-sm font-semibold border ${tab === t.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-white text-slate-700 border-slate-300'}`}
          >
            {t.label}
            {t.n ? <span className="ml-2 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-[#FF2E3A] text-white text-[11px] font-bold">{t.n}</span> : null}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
          <ShieldAlert className="w-5 h-5 shrink-0" /> {error}
        </div>
      )}

      {tab === 'identidad' && (
        <>
          <p className="text-slate-600 mb-6">Compara el INE con la selfie antes de aprobar.</p>
          {items === null && <p className="text-slate-500">Cargando…</p>}
          {items?.length === 0 && !error && (
            <Card className="p-12 text-center">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
              <p className="font-display font-bold text-lg text-slate-900 mt-3">No hay verificaciones pendientes</p>
            </Card>
          )}
          <div className="space-y-6">
            {items?.map((it) => (
              <Card key={it.id} className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-xl text-slate-900">{it.fullName}</h2>
                    <p className="text-sm text-slate-500">{it.city} · enviado {new Date(it.createdAt).toLocaleString('es-MX')} · folio {it.badgeCode}</p>
                  </div>
                  <dl className="text-sm text-right">
                    <div><dt className="inline text-slate-500">CURP: </dt><dd className="inline font-mono font-semibold">{it.curp}</dd></div>
                    <div><dt className="inline text-slate-500">Clave de elector: </dt><dd className="inline font-mono font-semibold">{it.claveElector}</dd></div>
                  </dl>
                </div>
                <div className="grid sm:grid-cols-3 gap-4 mt-5">
                  {[
                    ['INE frente', it.frontPath],
                    ['INE reverso', it.backPath],
                    ['Selfie', it.selfiePath],
                  ].map(([label, path]) => (
                    <figure key={label}>
                      <SignedImage bucket="identity-docs" path={path} alt={`${label} de ${it.fullName}`} className="w-full h-44 rounded-xl border border-slate-200" onOpen={setZoom} />
                      <figcaption className="text-xs font-semibold text-slate-500 mt-1.5">{label}</figcaption>
                    </figure>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mt-3 font-mono break-all">SHA-256 de documentos: {it.validationHash}</p>

                {rejecting === it.id ? (
                  <div className="mt-5 pt-5 border-t border-slate-200 space-y-3">
                    <label className="block text-sm font-medium text-slate-700">Motivo del rechazo (el especialista lo verá)
                      <textarea rows={2} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300" value={reason} onChange={(e) => setReason(e.target.value)} />
                    </label>
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => { setRejecting(null); setReason(''); }}>Cancelar</Button>
                      <Button disabled={busy === it.id} onClick={() => void decide(it, false)}><XCircle className="w-4 h-4" />Confirmar rechazo</Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 pt-5 border-t border-slate-200 flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setRejecting(it.id)}><XCircle className="w-4 h-4" />Rechazar</Button>
                    <Button disabled={busy === it.id} onClick={() => void decide(it, true)}><BadgeCheck className="w-4 h-4" />Aprobar identidad</Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === 'resenas' && (
        <>
          <p className="text-slate-600 mb-6">
            Especialistas con 5 o más reseñas negativas (menos de 3 estrellas). Ya recibieron el aviso de eliminación.
            Tú decides: dar de baja la cuenta o descartar la alerta.
          </p>
          {cases === null && <p className="text-slate-500">Cargando…</p>}
          {cases?.length === 0 && !error && (
            <Card className="p-12 text-center">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
              <p className="font-display font-bold text-lg text-slate-900 mt-3">No hay cuentas en revisión</p>
            </Card>
          )}
          <div className="space-y-6">
            {cases?.map((c) => (
              <Card key={c.id} className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-xl text-slate-900">{c.fullName}</h2>
                    <p className="text-sm text-slate-500">{c.city} · caso abierto {new Date(c.openedAt).toLocaleDateString('es-MX', { dateStyle: 'medium' })}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-red-50 text-[#B91C1C] text-sm font-semibold">{c.negativeCount} reseñas negativas</span>
                </div>
                <ul className="mt-5 space-y-3">
                  {c.recentReviews.map((r, i) => (
                    <li key={i} className="rounded-xl bg-slate-50 p-3.5">
                      <p className="text-sm font-semibold text-slate-800 inline-flex items-center gap-1">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> {Number(r.rating).toFixed(2)}
                        <span className="font-normal text-slate-500 ml-2">{new Date(r.date).toLocaleDateString('es-MX', { dateStyle: 'medium' })}</span>
                      </p>
                      <p className="text-sm text-slate-700 mt-1">“{r.comment}”</p>
                    </li>
                  ))}
                </ul>

                {suspending === c.id ? (
                  <div className="mt-5 pt-5 border-t border-slate-200 space-y-3">
                    <label className="block text-sm font-medium text-slate-700">Motivo de la baja (queda en la bitácora)
                      <textarea rows={2} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300" value={note} onChange={(e) => setNote(e.target.value)} />
                    </label>
                    <p className="text-xs text-slate-500">La cuenta deja de aparecer en el directorio y no podrá iniciar sesión. El historial de servicios y reseñas se conserva.</p>
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => { setSuspending(null); setNote(''); }}>Cancelar</Button>
                      <Button disabled={busy === c.id} onClick={() => void resolveCase(c, 'suspend')}><XCircle className="w-4 h-4" />Confirmar baja</Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-5 pt-5 border-t border-slate-200 flex justify-end gap-2">
                    <Button variant="secondary" disabled={busy === c.id} onClick={() => void resolveCase(c, 'dismiss')}>Descartar alerta</Button>
                    <Button onClick={() => { setSuspending(c.id); setNote(''); }}>Dar de baja la cuenta…</Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        </>
      )}

      {zoom && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4" onClick={() => setZoom(null)} role="dialog" aria-modal="true" aria-label="Imagen ampliada">
          <button className="absolute top-4 right-4 p-2 rounded-lg bg-white" aria-label="Cerrar" onClick={() => setZoom(null)}><X className="w-5 h-5" /></button>
          <img src={zoom} alt="Documento ampliado" className="max-h-[90vh] max-w-full rounded-xl" />
        </div>
      )}
    </Container>
  );
};
