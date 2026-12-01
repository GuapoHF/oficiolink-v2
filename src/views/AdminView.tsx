import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, CheckCircle2, ShieldAlert, X, XCircle } from 'lucide-react';
import { IdentityReviewItem } from '../types/oficiolink';
import { adminIdentityQueue, adminReviewIdentity, friendlyError } from '../services/api';
import { firstError, rejectionSchema } from '../security/schemas';
import { SignedImage } from '../components/SignedImage';
import { Button, Card, Container, PageHeader } from '../components/ui';

export const AdminView: React.FC<{ onNotify: (m: string) => void }> = ({ onNotify }) => {
  const [items, setItems] = useState<IdentityReviewItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await adminIdentityQueue());
      setError(null);
    } catch (e) {
      setError(friendlyError(e));
      setItems([]);
    }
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

  return (
    <Container className="py-10 ol-fade-up">
      <PageHeader title="Revisión de identidad" subtitle="Compara el INE con la selfie antes de aprobar. Cada decisión queda registrada en la bitácora." />
      {error && (
        <div role="alert" className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
          <ShieldAlert className="w-5 h-5 shrink-0" /> {error}
        </div>
      )}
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

      {zoom && (
        <div className="fixed inset-0 z-50 bg-slate-900/80 flex items-center justify-center p-4" onClick={() => setZoom(null)} role="dialog" aria-modal="true" aria-label="Imagen ampliada">
          <button className="absolute top-4 right-4 p-2 rounded-lg bg-white" aria-label="Cerrar" onClick={() => setZoom(null)}><X className="w-5 h-5" /></button>
          <img src={zoom} alt="Documento ampliado" className="max-h-[90vh] max-w-full rounded-xl" />
        </div>
      )}
    </Container>
  );
};
