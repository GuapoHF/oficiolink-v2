import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  Calendar,
  Send,
  Lock,
  AlertCircle,
} from 'lucide-react';
import {
  Specialist,
  ServiceRequest,
  UrgencyLevel,
} from '../types/oficiolink';
import { ServiceRequestInputSchema } from '../security/validationSchemas';
import { encryptPIIAes256, maskPhonePII } from '../security/cryptoVault';
import { verifyAntiBotProtection } from '../security/securityEngine';
import { BotProtectionWidget } from './BotProtectionWidget';
import { Avatar, SafeImage } from './ui';

interface ServiceRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedSpecialist: Specialist | null;
  allSpecialists: Specialist[];
  onSubmitRequest: (newRequest: ServiceRequest) => void;
}

const SAMPLE_ISSUE_PHOTOS = [
  {
    label: 'Tablero / Corto Eléctrico',
    url: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=600&q=80',
  },
  {
    label: 'Fuga / Tubería Hidráulica',
    url: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=600&q=80',
  },
  {
    label: 'Carpintería / Remodelación',
    url: 'https://images.unsplash.com/photo-1556909212-d5b604d0c90d?auto=format&fit=crop&w=600&q=80',
  },
];

export const ServiceRequestModal: React.FC<ServiceRequestModalProps> = ({
  isOpen,
  onClose,
  selectedSpecialist,
  allSpecialists,
  onSubmitRequest,
}) => {
  const [specialistId, setSpecialistId] = useState<string>(
    selectedSpecialist?.id || allSpecialists[0]?.id || 'esp-1'
  );
  const [clientName, setClientName] = useState('Ing. Carlos Alberto Méndez');
  const [clientPhone, setClientPhone] = useState('55 4190 8273');
  const [clientZone, setClientZone] = useState('Col. Del Valle Centro, Benito Juárez, CDMX');
  const [problemTitle, setProblemTitle] = useState(
    'Revisión de variación de voltaje y cambio de centro de carga'
  );
  const [problemDescription, setProblemDescription] = useState(
    'Notamos que baja la intensidad de las luces cuando arranca el refrigerador y una pastilla zumba ligeramente.'
  );
  const [urgency, setUrgency] = useState<UrgencyLevel>('proximos_dias');
  const [suggestedDate, setSuggestedDate] = useState('Mañana a las 11:00 AM');
  const [estimatedBudget, setEstimatedBudget] = useState<number>(2800);
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string>(SAMPLE_ISSUE_PHOTOS[0].url);

  // Control #12: Bot Protection State
  const [honeypotValue, setHoneypotValue] = useState<string>('');
  const [isTurnstileVerified, setIsTurnstileVerified] = useState<boolean>(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!isOpen) return null;

  const targetSpec =
    allSpecialists.find((s) => s.id === (selectedSpecialist?.id || specialistId)) ||
    allSpecialists[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    // 1. Control #12: Verificar Protección Anti-Bots (Turnstile + Honeypot)
    const botCheck = verifyAntiBotProtection(honeypotValue, isTurnstileVerified);
    if (!botCheck.passed) {
      setValidationError(botCheck.error || 'Fallo en validación anti-bots.');
      return;
    }

    // 2. Control #14 y #15: Validar esquema estricto con Zod + Sanitizar XSS con DOMPurify
    const parsed = ServiceRequestInputSchema.safeParse({
      specialistId: targetSpec.id,
      clientName,
      clientPhone,
      clientZone,
      problemTitle,
      problemDescription,
      urgency,
      suggestedDate,
      estimatedBudgetMXN: Number(estimatedBudget),
      issuePhotos: [selectedPhotoUrl],
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setValidationError(`Validación Zod (Control #14): ${firstIssue.message}`);
      return;
    }

    const clean = parsed.data;

    // 3. Control #5: Cifrar PII sensible (teléfono directo y dirección) con AES-256-GCM
    const encryptedPhone = await encryptPIIAes256(clean.clientPhone);
    const encryptedAddress = await encryptPIIAes256(clean.clientZone);

    const newReq: ServiceRequest = {
      id: `req-${Date.now()}`,
      folio: `OL-2026-${Math.floor(9100 + Math.random() * 899)}`,
      clientId: 'client-auth-uid-01',
      specialistId: targetSpec.id,
      specialistName: targetSpec.name,
      specialistTrade: targetSpec.primaryTradeLabel,
      specialistAvatar: targetSpec.avatar,
      clientName: clean.clientName,
      clientPhone: maskPhonePII(clean.clientPhone),
      clientPhoneEncrypted: encryptedPhone,
      clientZone: clean.clientZone,
      addressEncrypted: encryptedAddress,
      problemTitle: clean.problemTitle,
      problemDescription: clean.problemDescription,
      urgency: clean.urgency,
      suggestedDate: clean.suggestedDate,
      estimatedBudgetMXN: clean.estimatedBudgetMXN,
      status: 'nueva',
      createdAt: 'Hace unos segundos',
      issuePhotos: clean.issuePhotos,
    };

    onSubmitRequest(newReq);
  };

  const lbl = 'block text-sm font-medium text-slate-700';
  const inp =
    'mt-1 w-full px-3.5 h-11 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';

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
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Tus datos de contacto se cifran antes de enviarse.
            </p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
          {validationError && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 text-[#B91C1C] text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar src={targetSpec.avatar} name={targetSpec.name} className="w-12 h-12" />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 truncate">{targetSpec.name}</p>
                <p className="text-sm text-slate-500">
                  {targetSpec.primaryTradeLabel} · visita ${targetSpec.baseDiagnosticFeeMXN} MXN
                </p>
              </div>
            </div>
            {!selectedSpecialist && (
              <select
                value={specialistId}
                onChange={(e) => setSpecialistId(e.target.value)}
                aria-label="Especialista"
                className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm max-w-[200px]"
              >
                {allSpecialists.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name.split(' ').slice(0, 3).join(' ')} ({sp.primaryTradeLabel})
                  </option>
                ))}
              </select>
            )}
          </div>

          <label className={lbl}>¿Qué necesitas resolver?
            <input type="text" required value={problemTitle} onChange={(e) => setProblemTitle(e.target.value)} className={inp} />
          </label>
          <label className={lbl}>Descripción
            <textarea
              rows={3}
              required
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              className="mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:border-[#FF2E3A] focus:outline-none"
            />
          </label>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Urgencia</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
              {[
                { id: 'emergencia_hoy' as UrgencyLevel, label: 'Hoy mismo', sub: 'Emergencia' },
                { id: 'proximos_dias' as UrgencyLevel, label: 'Próximos días', sub: 'Prioritaria' },
                { id: 'programado' as UrgencyLevel, label: 'Programado', sub: 'Fecha flexible' },
              ].map((u) => (
                <button
                  key={u.id}
                  type="button"
                  aria-pressed={urgency === u.id}
                  onClick={() => setUrgency(u.id)}
                  className={`px-3 py-2.5 rounded-xl border-2 text-left ${
                    urgency === u.id ? 'border-[#FF2E3A] bg-red-50/50' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <span className="block text-sm font-semibold text-slate-900">{u.label}</span>
                  <span className="block text-xs text-slate-500">{u.sub}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className={lbl}>
              <span className="inline-flex items-center gap-1.5"><Calendar className="w-4 h-4 text-slate-400" />Fecha y horario sugerido</span>
              <input type="text" value={suggestedDate} onChange={(e) => setSuggestedDate(e.target.value)} className={inp} />
            </label>
            <label className={lbl}>Presupuesto estimado (MXN)
              <input type="number" min={0} value={estimatedBudget} onChange={(e) => setEstimatedBudget(Number(e.target.value))} className={inp} />
            </label>
            <label className={lbl}>Tu nombre
              <input type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} className={inp} />
            </label>
            <label className={lbl}>
              <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-slate-400" />Teléfono</span>
              <input type="text" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className={inp} />
            </label>
            <label className={`${lbl} sm:col-span-2`}>
              <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-slate-400" />Dirección o colonia</span>
              <input type="text" value={clientZone} onChange={(e) => setClientZone(e.target.value)} className={inp} />
            </label>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Foto del problema</legend>
            <div className="grid grid-cols-3 gap-3 mt-1">
              {SAMPLE_ISSUE_PHOTOS.map((photo) => {
                const active = selectedPhotoUrl === photo.url;
                return (
                  <button
                    key={photo.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedPhotoUrl(photo.url)}
                    className={`rounded-xl overflow-hidden border-2 text-left ${active ? 'border-[#FF2E3A]' : 'border-slate-200'}`}
                  >
                    <SafeImage src={photo.url} alt={photo.label} className="w-full h-20" />
                    <span className="block p-2 text-xs font-medium text-slate-700 truncate">{photo.label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <BotProtectionWidget
            honeypotValue={honeypotValue}
            onHoneypotChange={setHoneypotValue}
            isVerified={isTurnstileVerified}
            onVerifyChange={setIsTurnstileVerified}
          />

          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} className="px-5 h-11 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100">
              Cancelar
            </button>
            <button type="submit" className="inline-flex items-center gap-2 px-6 h-11 rounded-xl bg-[#FF2E3A] text-white text-sm font-semibold hover:bg-[#E0212D]">
              <Send className="w-4 h-4" />
              Enviar solicitud
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
