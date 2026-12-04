import React, { useEffect, useState } from 'react';
import { AlertCircle, Calendar, Camera, Lock, Send, ShieldCheck, X } from 'lucide-react';
import { Specialist, UrgencyLevel } from '../types/oficiolink';
import { requestSchema, firstError } from '../security/schemas';
import { validateImage } from '../security/uploads';
import { createServiceRequest, friendlyError } from '../services/api';
import { Avatar } from './ui';

interface ServiceRequestModalProps {
  isOpen: boolean;
  userId: string;
  onClose: () => void;
  selectedSpecialist: Specialist | null;
  allSpecialists: Specialist[];
  onCreated: (folio: string, specialistName: string) => void;
}

const URGENCY: { id: UrgencyLevel; label: string; sub: string }[] = [
  { id: 'emergencia_hoy', label: 'Hoy mismo', sub: 'Emergencia' },
  { id: 'proximos_dias', label: 'Próximos días', sub: 'Prioritaria' },
  { id: 'programado', label: 'Programado', sub: 'Fecha flexible' },
];

export const ServiceRequestModal: React.FC<ServiceRequestModalProps> = ({
  isOpen,
  userId,
  onClose,
  selectedSpecialist,
  allSpecialists,
  onCreated,
}) => {
  const [specialistId, setSpecialistId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [urgency, setUrgency] = useState<UrgencyLevel>('proximos_dias');
  const [suggestedDate, setSuggestedDate] = useState('');
  const [budget, setBudget] = useState(1500);
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [zone, setZone] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSpecialistId(selectedSpecialist?.id ?? allSpecialists[0]?.id ?? '');
    setError(null);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, selectedSpecialist, allSpecialists, onClose]);

  if (!isOpen) return null;

  const target = allSpecialists.find((s) => s.id === (selectedSpecialist?.id ?? specialistId));
  const lbl = 'block text-sm font-medium text-slate-700';
  const inp = 'mt-1 w-full px-3.5 h-11 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';

  const pickPhoto = async (f: File | undefined) => {
    setPhotoError(null);
    if (!f) return setPhoto(null);
    const v = await validateImage(f);
    if (!v.ok) {
      setPhotoError(v.error);
      return setPhoto(null);
    }
    setPhoto(f);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!target) return setError('Elige un especialista.');
    const parsed = requestSchema.safeParse({ specialistId: target.id, title, description, urgency, zone, address, phone, suggestedDate, budget });
    if (!parsed.success) return setError(firstError(parsed.error));
    setBusy(true);
    try {
      const d = parsed.data;
      const res = await createServiceRequest(userId, d, photo);
      setTitle('');
      setDescription('');
      setAddress('');
      setPhoto(null);
      onCreated(res.folio, target.name);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Solicitar servicio"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl ol-fade-up">
        <div className="px-6 py-5 flex items-start justify-between border-b border-slate-200">
          <div>
            <h2 className="font-display font-extrabold text-xl text-slate-900">Solicitar cotización</h2>
            <p className="text-sm text-slate-500 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              Tu dirección y teléfono se cifran y solo se comparten al aprobar la cotización.
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="p-6 space-y-5 overflow-y-auto" noValidate>
          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 text-[#B91C1C] text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{error}</span>
            </div>
          )}

          {target ? (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={target.avatar} name={target.name} className="w-12 h-12" />
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 truncate">{target.name}</p>
                  <p className="text-sm text-slate-500">{target.primaryTradeLabel} · visita ${target.baseDiagnosticFeeMXN} MXN</p>
                </div>
              </div>
              {!selectedSpecialist && (
                <select value={specialistId} onChange={(e) => setSpecialistId(e.target.value)} aria-label="Especialista" className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm max-w-[200px]">
                  {allSpecialists.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.primaryTradeLabel})</option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <p className="text-sm text-slate-600">Aún no hay especialistas verificados disponibles.</p>
          )}

          <label className={lbl}>¿Qué necesitas resolver?
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inp} placeholder="Ej. Se bota el pastillero al usar el horno" maxLength={160} />
          </label>
          <label className={lbl}>Descripción
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#FF2E3A] focus:outline-none" placeholder="Cuéntale al especialista qué pasa, desde cuándo y qué ya probaste." maxLength={2000} />
          </label>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Urgencia</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
              {URGENCY.map((u) => (
                <button key={u.id} type="button" aria-pressed={urgency === u.id} onClick={() => setUrgency(u.id)} className={`px-3 py-2.5 rounded-xl border-2 text-left ${urgency === u.id ? 'border-[#FF2E3A] bg-red-50/50' : 'border-slate-200 hover:border-slate-300'}`}>
                  <span className="block text-sm font-semibold text-slate-900">{u.label}</span>
                  <span className="block text-xs text-slate-500">{u.sub}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className={lbl}>
              <span className="inline-flex items-center gap-1.5"><Calendar className="w-4 h-4 text-slate-400" />Fecha y horario sugerido</span>
              <input value={suggestedDate} onChange={(e) => setSuggestedDate(e.target.value)} className={inp} placeholder="Ej. Mañana por la tarde" />
            </label>
            <label className={lbl}>Presupuesto estimado (MXN)
              <input type="number" min={100} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className={inp} />
            </label>
            <label className={lbl}>
              <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-slate-400" />Teléfono</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className={inp} inputMode="tel" autoComplete="tel" />
            </label>
            <label className={lbl}>Colonia o zona (visible para el especialista)
              <input value={zone} onChange={(e) => setZone(e.target.value)} className={inp} placeholder="Ej. Col. Del Valle, Benito Juárez" />
            </label>
            <label className={`${lbl} sm:col-span-2`}>
              <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-slate-400" />Dirección exacta (cifrada)</span>
              <input value={address} onChange={(e) => setAddress(e.target.value)} className={inp} autoComplete="street-address" />
            </label>
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700">Foto del problema (opcional)</p>
            <label className={`mt-1 flex items-center gap-3 p-4 rounded-xl border-2 border-dashed cursor-pointer hover:border-[#FF2E3A] ${photo ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-300'}`}>
              <Camera className="w-5 h-5 text-slate-400" />
              <span className="text-sm text-slate-600">{photo ? photo.name : 'Elegir imagen (JPG, PNG o WebP, máx. 5 MB)'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
            </label>
            {photoError && <p className="text-xs text-[#B91C1C] mt-1">{photoError}</p>}
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} className="px-5 h-11 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100">Cancelar</button>
            <button type="submit" disabled={busy || !target} className="inline-flex items-center gap-2 px-6 h-11 rounded-xl bg-[#FF2E3A] text-white text-sm font-semibold hover:bg-[#E0212D] disabled:opacity-50">
              <Send className="w-4 h-4" /> {busy ? 'Enviando…' : 'Enviar solicitud'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
