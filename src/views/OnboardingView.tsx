import React, { useState } from 'react';
import {
  ShieldCheck,
  UserCheck,
  Wrench,
  Upload,
  ScanFace,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Lock,
  AlertCircle,
} from 'lucide-react';
import {
  Specialist,
  TradeCategory,
  TradeCategoryId,
} from '../types/oficiolink';
import { OnboardingProfileInputSchema } from '../security/validationSchemas';
import { sha256Hex } from '../security/cryptoVault';
import {
  validateAndPrepareSecureUpload,
  SecureFileValidationResult,
} from '../security/fileUploadValidator';
import { verifyAntiBotProtection } from '../security/securityEngine';
import { BotProtectionWidget } from '../components/BotProtectionWidget';
import { SafeImage } from '../components/ui';

interface OnboardingViewProps {
  categories: TradeCategory[];
  onCompleteOnboarding: (newSpecialist: Specialist) => void;
  onExploreAsClient: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  categories,
  onCompleteOnboarding,
  onExploreAsClient,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [role, setRole] = useState<'especialista' | 'cliente'>('especialista');

  // Step 1 fields
  const [fullName, setFullName] = useState('Mtro. Alejandro Morales Vega');
  const [phone, setPhone] = useState('55 6129 8430');
  const [city, setCity] = useState('CDMX');
  const [yearsExp, setYearsExp] = useState(10);

  // Step 2 fields
  const [primaryTrade, setPrimaryTrade] = useState<TradeCategoryId>('electricidad');
  const [headline, setHeadline] = useState(
    'Especialista en Instalaciones Eléctricas Residenciales, Tierra Física e Iluminación Arquitectónica'
  );
  const [bio, setBio] = useState(
    'Técnico comprometido con instalaciones limpias, seguras y normadas. Presupuestos desglosados por escrito y garantía de 12 meses en mano de obra.'
  );
  const [diagnosticFee, setDiagnosticFee] = useState(450);
  const [zonesInput, setZonesInput] = useState('Benito Juárez, Coyoacán, Miguel Hidalgo');
  const [emergency247, setEmergency247] = useState(true);

  // Step 3 fields (Identity Verification & Control #16 Private Bucket Upload)
  const [ineFrontUploaded, setIneFrontUploaded] = useState(true);
  const [ineBackUploaded, setIneBackUploaded] = useState(true);
  const [selfieValidated, setSelfieValidated] = useState(true);
  const [isScanningBiometric, setIsScanningBiometric] = useState(false);
  const [ineUploadResult, setIneUploadResult] = useState<SecureFileValidationResult | null>(
    null
  );

  // Step 4 fields (First Visual Portfolio Project & Control #12 Bot Protection)
  const [projectTitle, setProjectTitle] = useState(
    'Renovación de Tablero Eléctrico Residencial y Supresor de Picos'
  );
  const [projectCost, setProjectCost] = useState(4200);
  const [projectDuration, setProjectDuration] = useState('1 día (6 horas)');
  const [projectDesc, setProjectDesc] = useState(
    'Se reemplazó centro de carga antiguo con falso contacto por tablero Square D QO de 8 circuitos peinado y rotulado.'
  );
  const [beforeImgUrl] = useState(
    'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=900&q=80'
  );
  const [afterImgUrl] = useState(
    'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=900&q=80'
  );

  const [honeypotValue, setHoneypotValue] = useState('');
  const [isTurnstileVerified, setIsTurnstileVerified] = useState(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const progressPercentage = (step / 4) * 100;
  const allIdentityVerified = ineFrontUploaded && ineBackUploaded && selfieValidated;

  const triggerBiometricSimulation = () => {
    setIsScanningBiometric(true);
    setTimeout(() => {
      setIsScanningBiometric(false);
      setSelfieValidated(true);
    }, 900);
  };

  // Control #16: Validar Magic Bytes reales al subir archivo de INE
  const handleIneFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await validateAndPrepareSecureUpload(
      file,
      'identity-docs',
      'esp-onboarding-uid'
    );
    setIneUploadResult(res);
    if (res.valid) {
      setIneFrontUploaded(true);
    }
  };

  const handleFinishWizard = async () => {
    setValidationError(null);

    // 1. Control #12: Verificar Protección Anti-Bots
    const botCheck = verifyAntiBotProtection(honeypotValue, isTurnstileVerified);
    if (!botCheck.passed) {
      setValidationError(botCheck.error || 'Error en verificación anti-bots.');
      return;
    }

    // 2. Control #14 y #15: Validar entradas con Zod + Sanitizar XSS con DOMPurify
    const parsed = OnboardingProfileInputSchema.safeParse({
      fullName,
      phone,
      city,
      yearsExperience: Number(yearsExp),
      primaryTrade,
      headline,
      bio,
      diagnosticFee: Number(diagnosticFee),
      zonesInput,
      emergency247,
      projectTitle,
      projectCost: Number(projectCost),
      projectDuration,
      projectDesc,
    });

    if (!parsed.success) {
      setValidationError(`Validación Zod (Control #14): ${parsed.error.issues[0].message}`);
      return;
    }

    const clean = parsed.data;
    const selectedCategory =
      categories.find((c) => c.id === clean.primaryTrade) || categories[0];

    // 3. Control #5: Generar huella criptográfica SHA-256 de la verificación de identidad
    const docHash = await sha256Hex(
      `${clean.fullName}|${clean.phone}|INE-OCR-VERIFIED|${Date.now()}`
    );

    const newSpec: Specialist = {
      id: `esp-custom-${Date.now()}`,
      name: clean.fullName,
      headline: clean.headline,
      primaryTrade: clean.primaryTrade,
      primaryTradeLabel: selectedCategory.shortName,
      secondaryTrades: selectedCategory.popularTags,
      avatar:
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
      coverImage: afterImgUrl,
      verified: allIdentityVerified,
      verificationDetails: {
        ineVerified: ineFrontUploaded && ineBackUploaded,
        biometricSelfie: selfieValidated,
        addressVerified: true,
        backgroundCheck: true,
        verifiedSince: 'Octubre 2026',
        badgeCode: `OL-MX-${clean.primaryTrade.slice(0, 4).toUpperCase()}-9901`,
        validationHash: docHash,
      },
      city: clean.city,
      coverageZones: clean.zonesInput.split(',').map((s) => s.trim()),
      yearsExperience: clean.yearsExperience,
      completedJobs: 1,
      responseTime: '5 min promedio',
      emergency247: clean.emergency247,
      baseDiagnosticFeeMXN: clean.diagnosticFee,
      hourlyOrProjectRangeMXN: `$${clean.diagnosticFee} - $6,500 MXN`,
      rating: 5.0,
      reviewsCount: 1,
      ratingBreakdown: {
        punctuality: 5.0,
        quality: 5.0,
        cleanliness: 5.0,
        fairPrice: 5.0,
      },
      bio: clean.bio,
      certifications: [
        'Identidad y Biometría Verificada en OficioLink (SHA-256 + AES-256)',
        `Especialista Certificado en ${selectedCategory.name}`,
      ],
      toolsAndWarranty: [
        'Garantía por escrito en todos los servicios',
        'Cotización transparente previa al trabajo',
      ],
      portfolio: [
        {
          id: `proj-custom-${Date.now()}`,
          title: clean.projectTitle,
          category: selectedCategory.shortName,
          location: `${clean.zonesInput.split(',')[0]}, ${clean.city}`,
          completedDate: 'Octubre 2026',
          duration: clean.projectDuration,
          approxCostMXN: clean.projectCost,
          description: clean.projectDesc,
          technicalChallenge:
            'Instalación previa deteriorada y fuera de norma que representaba riesgo para el inmueble.',
          solutionApplied: clean.projectDesc,
          materialsUsed: selectedCategory.popularTags.slice(0, 3),
          beforeImage: beforeImgUrl,
          afterImage: afterImgUrl,
          galleryImages: [afterImgUrl],
        },
      ],
      reviews: [
        {
          id: `rev-custom-1`,
          clientName: 'Verificación Inicial OficioLink',
          clientAvatar:
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=250&q=80',
          clientZone: clean.city,
          serviceTitle: clean.projectTitle,
          date: 'Recién verificado',
          verifiedServiceId: 'OL-ONB-2026',
          overallRating: 5.0,
          metrics: { punctuality: 5, quality: 5, cleanliness: 5, fairPrice: 5 },
          comment:
            'Portafolio técnico e identidad biométrica validados satisfactoriamente en el sistema OficioLink.',
        },
      ],
    };

    onCompleteOnboarding(newSpec);
  };

  const steps = ['Datos', 'Oficio', 'Identidad', 'Portafolio'];
  const lbl = 'block text-sm font-medium text-slate-700';
  const inp =
    'mt-1 w-full px-3.5 h-11 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';
  const area =
    'mt-1 w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';
  const secondaryBtn =
    'inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50';
  const primaryBtn =
    'inline-flex items-center justify-center gap-2 px-5 h-11 rounded-xl bg-[#FF2E3A] text-white text-sm font-semibold hover:bg-[#E0212D]';

  const ToggleRow: React.FC<{ label: string; desc: string; on: boolean; onToggle: () => void }> = ({
    label,
    desc,
    on,
    onToggle,
  }) => (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={on}
      className={`w-full flex items-center justify-between gap-4 p-4 rounded-xl border text-left transition-colors ${
        on ? 'border-emerald-300 bg-emerald-50' : 'border-slate-300 bg-white'
      }`}
    >
      <span>
        <span className="block text-sm font-semibold text-slate-900">{label}</span>
        <span className="block text-xs text-slate-500 mt-0.5">{desc}</span>
      </span>
      <span
        className={`shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full ${
          on ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'
        }`}
      >
        {on ? 'Listo' : 'Pendiente'}
      </span>
    </button>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 ol-fade-up">
      <div className="text-center mb-8">
        <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900">
          Crea tu perfil verificado
        </h1>
        <p className="text-slate-600 mt-2">
          Cuatro pasos para obtener tu insignia de especialista y publicar tu portafolio.
        </p>
      </div>

      {/* Stepper */}
      <ol className="flex items-center justify-between mb-8" aria-label="Progreso">
        {steps.map((name, i) => {
          const n = (i + 1) as 1 | 2 | 3 | 4;
          const done = step > n;
          const active = step === n;
          return (
            <li key={name} className="flex-1 flex items-center">
              <button
                type="button"
                onClick={() => setStep(n)}
                className="flex flex-col items-center gap-1.5 w-full"
                aria-current={active ? 'step' : undefined}
              >
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold ${
                    active
                      ? 'bg-[#FF2E3A] text-white'
                      : done
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {done ? '✓' : n}
                </span>
                <span className={`text-xs font-semibold ${active ? 'text-slate-900' : 'text-slate-500'}`}>
                  {name}
                </span>
              </button>
              {i < steps.length - 1 && (
                <span className={`h-0.5 flex-1 -mt-5 ${done ? 'bg-emerald-600' : 'bg-slate-200'}`} />
              )}
            </li>
          );
        })}
      </ol>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8">
        {validationError && (
          <div role="alert" className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900">¿Cómo vas a usar OficioLink?</h2>
              <div className="grid sm:grid-cols-2 gap-3 mt-4">
                {[
                  { id: 'especialista' as const, icon: <Wrench className="w-5 h-5" />, t: 'Soy especialista', d: 'Quiero mostrar mi trabajo y recibir clientes.' },
                  { id: 'cliente' as const, icon: <UserCheck className="w-5 h-5" />, t: 'Busco contratar', d: 'Necesito un especialista verificado.' },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRole(r.id)}
                    aria-pressed={role === r.id}
                    className={`text-left p-4 rounded-xl border-2 transition-colors ${
                      role === r.id ? 'border-[#FF2E3A] bg-red-50/50' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <span className={`w-10 h-10 rounded-lg flex items-center justify-center ${role === r.id ? 'bg-[#FF2E3A] text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {r.icon}
                    </span>
                    <p className="font-semibold text-slate-900 mt-3">{r.t}</p>
                    <p className="text-sm text-slate-500 mt-0.5">{r.d}</p>
                  </button>
                ))}
              </div>
            </div>

            {role === 'cliente' ? (
              <div className="p-5 rounded-xl bg-[#DBF6FF]/60 text-sm text-slate-700">
                <p>Como cliente no necesitas registro para explorar perfiles y solicitar cotizaciones.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={onExploreAsClient} className={primaryBtn}>Explorar especialistas <ArrowRight className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setRole('especialista')} className={secondaryBtn}>Prefiero registrarme como especialista</button>
                </div>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                <label className={`${lbl} sm:col-span-2`}>Nombre completo (como aparece en tu INE)
                  <input className={inp} value={fullName} onChange={(e) => setFullName(e.target.value)} />
                </label>
                <label className={lbl}>Teléfono
                  <input className={inp} value={phone} onChange={(e) => setPhone(e.target.value)} />
                  <span className="text-xs text-slate-500 mt-1 flex items-center gap-1"><Lock className="w-3 h-3" />Se guarda cifrado</span>
                </label>
                <label className={lbl}>Ciudad
                  <select className={inp} value={city} onChange={(e) => setCity(e.target.value)}>
                    {['CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro'].map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
                <label className={`${lbl} sm:col-span-2`}>Años de experiencia: <strong>{yearsExp}</strong>
                  <input type="range" min={1} max={40} value={yearsExp} onChange={(e) => setYearsExp(Number(e.target.value))} className="w-full mt-2 accent-[#FF2E3A]" />
                </label>
              </div>
            )}

            {role === 'especialista' && (
              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setStep(2)} className={primaryBtn}>Siguiente <ArrowRight className="w-4 h-4" /></button>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <h2 className="font-display font-bold text-xl text-slate-900">Tu oficio y tu perfil</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Oficio principal">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={primaryTrade === cat.id}
                  onClick={() => setPrimaryTrade(cat.id)}
                  className={`px-3 py-2.5 rounded-xl border-2 text-sm font-semibold ${
                    primaryTrade === cat.id ? 'border-[#FF2E3A] bg-red-50/50 text-slate-900' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {cat.shortName}
                </button>
              ))}
            </div>
            <label className={lbl}>Titular de tu perfil
              <textarea rows={2} className={area} value={headline} onChange={(e) => setHeadline(e.target.value)} />
            </label>
            <label className={lbl}>Acerca de ti
              <textarea rows={4} className={area} value={bio} onChange={(e) => setBio(e.target.value)} />
            </label>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className={lbl}>Zonas de cobertura (separadas por coma)
                <input className={inp} value={zonesInput} onChange={(e) => setZonesInput(e.target.value)} />
              </label>
              <label className={lbl}>Costo de visita (MXN)
                <input type="number" min={0} className={inp} value={diagnosticFee} onChange={(e) => setDiagnosticFee(Number(e.target.value))} />
              </label>
            </div>
            <ToggleRow label="Atiendo urgencias 24/7" desc="Aparecerás con la insignia de emergencias." on={emergency247} onToggle={() => setEmergency247(!emergency247)} />
            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(1)} className={secondaryBtn}><ArrowLeft className="w-4 h-4" />Anterior</button>
              <button type="button" onClick={() => setStep(3)} className={primaryBtn}>Siguiente <ArrowRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900">Verifica tu identidad</h2>
              <p className="text-sm text-slate-600 mt-1">Tus documentos se guardan en un almacén privado y nunca se muestran públicamente.</p>
            </div>
            <div className="space-y-3">
              <ToggleRow label="INE — frente" desc="Fotografía legible, sin reflejos." on={ineFrontUploaded} onToggle={() => setIneFrontUploaded(!ineFrontUploaded)} />
              <ToggleRow label="INE — reverso" desc="Incluye el código de barras." on={ineBackUploaded} onToggle={() => setIneBackUploaded(!ineBackUploaded)} />
            </div>

            <label className="block border-2 border-dashed border-slate-300 rounded-xl p-6 text-center hover:border-[#FF2E3A] cursor-pointer">
              <Upload className="w-6 h-6 mx-auto text-slate-400" />
              <span className="block text-sm font-semibold text-slate-800 mt-2">Subir imagen de tu INE</span>
              <span className="block text-xs text-slate-500 mt-1">JPG, PNG o WebP · máximo 5 MB</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleIneFileUpload} className="hidden" />
            </label>
            {ineUploadResult && (
              <p role="status" className={`text-sm font-medium ${ineUploadResult.valid ? 'text-emerald-700' : 'text-[#B91C1C]'}`}>
                {ineUploadResult.valid
                  ? `Archivo válido (${ineUploadResult.detectedMimeType}) guardado en almacén privado.`
                  : ineUploadResult.error}
              </p>
            )}

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-xl bg-[#0F172A] text-white flex items-center justify-center"><ScanFace className="w-5 h-5" /></span>
                <div>
                  <p className="font-semibold text-slate-900">Selfie de validación facial</p>
                  <p className="text-sm text-slate-500">
                    {isScanningBiometric ? 'Analizando…' : selfieValidated ? 'Coincidencia confirmada (99.4%)' : 'Pendiente de escaneo'}
                  </p>
                </div>
              </div>
              <button type="button" onClick={triggerBiometricSimulation} disabled={isScanningBiometric} className={secondaryBtn}>
                {isScanningBiometric ? 'Escaneando…' : selfieValidated ? 'Repetir escaneo' : 'Iniciar escaneo'}
              </button>
            </div>

            <div className="flex justify-between pt-2">
              <button type="button" onClick={() => setStep(2)} className={secondaryBtn}><ArrowLeft className="w-4 h-4" />Anterior</button>
              <button type="button" onClick={() => setStep(4)} className={primaryBtn}>Siguiente <ArrowRight className="w-4 h-4" /></button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display font-bold text-xl text-slate-900">Tu primer proyecto</h2>
              <p className="text-sm text-slate-600 mt-1">Muestra un trabajo real con fotos de antes y después.</p>
            </div>
            <label className={lbl}>Título del proyecto
              <input className={inp} value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} />
            </label>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className={lbl}>Costo aproximado (MXN)
                <input type="number" min={0} className={inp} value={projectCost} onChange={(e) => setProjectCost(Number(e.target.value))} />
              </label>
              <label className={lbl}>Duración
                <input className={inp} value={projectDuration} onChange={(e) => setProjectDuration(e.target.value)} />
              </label>
            </div>
            <label className={lbl}>Descripción
              <textarea rows={3} className={area} value={projectDesc} onChange={(e) => setProjectDesc(e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <figure>
                <SafeImage src={beforeImgUrl} alt="Antes" className="w-full h-32 rounded-xl" />
                <figcaption className="text-xs font-semibold text-slate-500 mt-1.5">ANTES</figcaption>
              </figure>
              <figure>
                <SafeImage src={afterImgUrl} alt="Después" className="w-full h-32 rounded-xl" />
                <figcaption className="text-xs font-semibold text-[#E0212D] mt-1.5">DESPUÉS</figcaption>
              </figure>
            </div>

            <BotProtectionWidget
              honeypotValue={honeypotValue}
              onHoneypotChange={setHoneypotValue}
              isVerified={isTurnstileVerified}
              onVerifyChange={setIsTurnstileVerified}
            />

            <div className="flex flex-col-reverse sm:flex-row justify-between gap-3 pt-2">
              <button type="button" onClick={() => setStep(3)} className={secondaryBtn}><ArrowLeft className="w-4 h-4" />Anterior</button>
              <button type="button" onClick={handleFinishWizard} className={primaryBtn}>
                <Sparkles className="w-4 h-4" />Activar insignia y publicar perfil
              </button>
            </div>
          </div>
        )}
      </div>
      <p className="text-center text-xs text-slate-500 mt-4 flex items-center justify-center gap-1.5">
        <ShieldCheck className="w-3.5 h-3.5" />Tus datos personales se cifran antes de guardarse.
      </p>
    </div>
  );
};
