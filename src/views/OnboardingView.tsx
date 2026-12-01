import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, BadgeCheck, CheckCircle2, Clock, Lock, ShieldCheck, Upload, XCircle } from 'lucide-react';
import { AppView, IdentityState, TradeCategory, TradeCategoryId, UserProfile } from '../types/oficiolink';
import {
  friendlyError,
  getIdentityState,
  loadSpecialistDraft,
  saveSpecialistProfile,
  submitIdentity,
} from '../services/api';
import { firstError, identitySchema, specialistProfileSchema } from '../security/schemas';
import { validateImage } from '../security/uploads';
import { Button, Card } from '../components/ui';

interface OnboardingViewProps {
  profile: UserProfile;
  categories: TradeCategory[];
  onNavigate: (view: AppView) => void;
  onNotify: (msg: string) => void;
  onProfileChanged: () => void;
}

type FileKey = 'front' | 'back' | 'selfie';

const FILE_LABELS: Record<FileKey, { t: string; d: string }> = {
  front: { t: 'INE — frente', d: 'Foto legible, sin reflejos ni recortes.' },
  back: { t: 'INE — reverso', d: 'Debe verse el código de barras.' },
  selfie: { t: 'Selfie sosteniendo tu INE', d: 'Tu rostro y la credencial deben verse claramente.' },
};

export const OnboardingView: React.FC<OnboardingViewProps> = ({ profile, categories, onNavigate, onNotify, onProfileChanged }) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<IdentityState>({ status: 'none' });
  const [hasTrade, setHasTrade] = useState(false);

  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState(profile.city);
  const [trade, setTrade] = useState<TradeCategoryId>('electricidad');
  const [years, setYears] = useState(1);
  const [fee, setFee] = useState(450);
  const [zones, setZones] = useState('');
  const [phone, setPhone] = useState('');
  const [emergency, setEmergency] = useState(false);

  const [files, setFiles] = useState<Partial<Record<FileKey, File>>>({});
  const [fileErrors, setFileErrors] = useState<Partial<Record<FileKey, string>>>({});
  const [curp, setCurp] = useState('');
  const [clave, setClave] = useState('');

  useEffect(() => {
    if (profile.role !== 'specialist') {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const [draft, ident] = await Promise.all([loadSpecialistDraft(profile.id), getIdentityState(profile.id)]);
        if (!active) return;
        setIdentity(ident);
        if (draft) {
          setHeadline(draft.headline);
          setBio(draft.bio);
          setCity(draft.city);
          setTrade(draft.trade);
          setYears(draft.yearsExperience);
          setFee(draft.diagnosticFee);
          setZones(draft.zones.join(', '));
          setEmergency(draft.emergency247);
          setHasTrade(draft.hasTrade);
          if (draft.hasTrade) setStep(2);
        }
      } catch (e) {
        if (active) setError(friendlyError(e));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [profile.id, profile.role]);

  const lbl = 'block text-sm font-medium text-slate-700';
  const inp = 'mt-1 w-full px-3.5 h-11 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';
  const area = 'mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';

  if (profile.role !== 'specialist') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <ShieldCheck className="w-10 h-10 mx-auto text-slate-400" />
        <h1 className="font-display font-extrabold text-2xl text-slate-900 mt-4">Esta sección es para especialistas</h1>
        <p className="text-slate-600 mt-2">
          Tu cuenta es de {profile.role === 'admin' ? 'administrador' : 'cliente'}. Para ofrecer servicios crea una cuenta nueva como especialista con otro correo.
        </p>
        <Button className="mt-6" onClick={() => onNavigate('explorer')}>Explorar especialistas</Button>
      </div>
    );
  }

  const saveProfile = async () => {
    setError(null);
    const parsed = specialistProfileSchema.safeParse({ headline, bio, city, trade, yearsExperience: years, diagnosticFee: fee, zones, phone, emergency247: emergency });
    if (!parsed.success) return setError(firstError(parsed.error));
    setBusy(true);
    try {
      await saveSpecialistProfile(profile.id, parsed.data, hasTrade);
      setHasTrade(true);
      onProfileChanged();
      setStep(2);
      onNotify('Perfil guardado. Ahora verifica tu identidad.');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async (key: FileKey, file: File | undefined) => {
    setFileErrors((p) => ({ ...p, [key]: undefined }));
    if (!file) return setFiles((p) => ({ ...p, [key]: undefined }));
    const v = await validateImage(file);
    if (!v.ok) {
      setFileErrors((p) => ({ ...p, [key]: v.error }));
      return setFiles((p) => ({ ...p, [key]: undefined }));
    }
    setFiles((p) => ({ ...p, [key]: file }));
  };

  const sendIdentity = async () => {
    setError(null);
    if (!files.front || !files.back || !files.selfie) return setError('Sube las 3 imágenes: INE frente, INE reverso y selfie.');
    const parsed = identitySchema.safeParse({ curp, claveElector: clave });
    if (!parsed.success) return setError(firstError(parsed.error));
    setBusy(true);
    try {
      await submitIdentity(profile.id, { front: files.front, back: files.back, selfie: files.selfie }, parsed.data.curp, parsed.data.claveElector);
      setIdentity(await getIdentityState(profile.id));
      setFiles({});
      onNotify('Documentos enviados. Nuestro equipo los revisará pronto.');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <p className="text-center py-24 text-slate-500">Cargando tu perfil…</p>;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 ol-fade-up">
      <div className="text-center mb-8">
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900">Tu perfil de especialista</h1>
        <p className="text-slate-600 mt-2">Completa tu perfil y verifica tu identidad para aparecer en el directorio.</p>
      </div>

      <ol className="flex items-center gap-3 mb-8" aria-label="Progreso">
        {['Perfil', 'Identidad'].map((name, i) => {
          const n = (i + 1) as 1 | 2;
          return (
            <li key={name} className="flex-1">
              <button
                type="button"
                onClick={() => (n === 1 || hasTrade) && setStep(n)}
                aria-current={step === n ? 'step' : undefined}
                className={`w-full flex items-center justify-center gap-2 h-11 rounded-xl text-sm font-semibold border-2 ${
                  step === n ? 'border-[#FF2E3A] bg-red-50/50 text-slate-900' : 'border-slate-200 text-slate-500'
                }`}
              >
                <span className={`w-6 h-6 rounded-full text-xs flex items-center justify-center ${step === n ? 'bg-[#FF2E3A] text-white' : 'bg-slate-200'}`}>
                  {n === 1 && hasTrade ? '✓' : n}
                </span>
                {name}
              </button>
            </li>
          );
        })}
      </ol>

      <Card className="p-6 sm:p-8">
        {error && (
          <div role="alert" className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Oficio principal">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={trade === c.id}
                  onClick={() => setTrade(c.id)}
                  className={`px-3 py-2.5 rounded-xl border-2 text-sm font-semibold ${trade === c.id ? 'border-[#FF2E3A] bg-red-50/50' : 'border-slate-200 text-slate-600'}`}
                >
                  {c.shortName}
                </button>
              ))}
            </div>
            <label className={lbl}>Titular de tu perfil
              <textarea rows={2} className={area} value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Ej. Maestro electricista certificado, especialista en centros de carga" />
            </label>
            <label className={lbl}>Acerca de ti
              <textarea rows={4} className={area} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Cuenta tu experiencia, tu forma de trabajar y tus garantías." />
            </label>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className={lbl}>Ciudad
                <select className={inp} value={city} onChange={(e) => setCity(e.target.value)}>
                  {['CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className={lbl}>Zonas de cobertura (separadas por coma)
                <input className={inp} value={zones} onChange={(e) => setZones(e.target.value)} placeholder="Del Valle, Narvarte, Coyoacán" />
              </label>
              <label className={lbl}>Años de experiencia
                <input type="number" min={0} max={70} className={inp} value={years} onChange={(e) => setYears(Number(e.target.value))} />
              </label>
              <label className={lbl}>Costo de visita (MXN)
                <input type="number" min={100} className={inp} value={fee} onChange={(e) => setFee(Number(e.target.value))} />
              </label>
              <label className={`${lbl} sm:col-span-2`}>
                <span className="inline-flex items-center gap-1.5"><Lock className="w-3.5 h-3.5 text-slate-400" />Teléfono de contacto (se guarda cifrado)</span>
                <input className={inp} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" />
              </label>
            </div>
            <label className="flex items-center gap-3 text-sm text-slate-700">
              <input type="checkbox" checked={emergency} onChange={(e) => setEmergency(e.target.checked)} className="w-4 h-4 accent-[#FF2E3A]" />
              Atiendo urgencias 24/7
            </label>
            <div className="flex justify-end">
              <Button onClick={saveProfile} disabled={busy}>{busy ? 'Guardando…' : 'Guardar y continuar'} <ArrowRight className="w-4 h-4" /></Button>
            </div>
          </div>
        )}

        {step === 2 && identity.status === 'approved' && (
          <div className="text-center py-6">
            <BadgeCheck className="w-12 h-12 mx-auto text-emerald-600" />
            <h2 className="font-display font-bold text-2xl text-slate-900 mt-3">¡Identidad verificada!</h2>
            <p className="text-slate-600 mt-2">Tu perfil ya es público. Folio: <strong>{identity.badgeCode}</strong></p>
            <Button className="mt-6" onClick={() => onNavigate('dashboard')}>Ir a mi panel</Button>
          </div>
        )}

        {step === 2 && identity.status === 'pending' && (
          <div className="text-center py-6">
            <Clock className="w-12 h-12 mx-auto text-amber-500" />
            <h2 className="font-display font-bold text-2xl text-slate-900 mt-3">Tus documentos están en revisión</h2>
            <p className="text-slate-600 mt-2 max-w-md mx-auto">
              Un administrador compara tu INE con tu selfie. Te avisaremos aquí cuando termine. Folio: <strong>{identity.badgeCode}</strong>
            </p>
            <Button variant="secondary" className="mt-6" onClick={() => onNavigate('dashboard')}>Ir a mi panel</Button>
          </div>
        )}

        {step === 2 && (identity.status === 'none' || identity.status === 'rejected') && (
          <div className="space-y-6">
            {identity.status === 'rejected' && (
              <div role="alert" className="flex items-start gap-3 p-4 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
                <XCircle className="w-5 h-5 shrink-0" />
                <span><strong>Tu verificación fue rechazada.</strong> Motivo: {identity.rejectionReason}. Corrige y vuelve a enviar.</span>
              </div>
            )}
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900">Verifica tu identidad</h2>
              <p className="text-sm text-slate-600 mt-1 flex items-start gap-1.5">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                Tus documentos se guardan en un almacén privado; solo tú y el equipo de verificación pueden verlos.
              </p>
            </div>

            <div className="space-y-3">
              {(Object.keys(FILE_LABELS) as FileKey[]).map((k) => (
                <label key={k} className={`flex items-center justify-between gap-4 p-4 rounded-xl border-2 border-dashed cursor-pointer hover:border-[#FF2E3A] ${files[k] ? 'border-emerald-300 bg-emerald-50/50' : 'border-slate-300'}`}>
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{FILE_LABELS[k].t}</span>
                    <span className="block text-xs text-slate-500 mt-0.5">{files[k] ? files[k]!.name : FILE_LABELS[k].d}</span>
                    {fileErrors[k] && <span className="block text-xs text-[#B91C1C] mt-1">{fileErrors[k]}</span>}
                  </span>
                  {files[k] ? <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> : <Upload className="w-5 h-5 text-slate-400 shrink-0" />}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void pickFile(k, e.target.files?.[0])} />
                </label>
              ))}
            </div>
            <p className="text-xs text-slate-500">JPG, PNG o WebP · máximo 5 MB por archivo.</p>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className={lbl}>CURP
                <input className={`${inp} uppercase`} value={curp} onChange={(e) => setCurp(e.target.value)} maxLength={18} autoComplete="off" />
              </label>
              <label className={lbl}>Clave de elector
                <input className={`${inp} uppercase`} value={clave} onChange={(e) => setClave(e.target.value)} maxLength={18} autoComplete="off" />
              </label>
            </div>

            <div className="flex justify-between">
              <Button variant="secondary" onClick={() => setStep(1)}><ArrowLeft className="w-4 h-4" />Atrás</Button>
              <Button onClick={sendIdentity} disabled={busy}>{busy ? 'Enviando…' : 'Enviar para revisión'}</Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};
