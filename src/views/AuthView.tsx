import React, { useCallback, useState } from 'react';
import { MailCheck, Wrench, UserCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Turnstile, turnstileEnabled } from '../components/Turnstile';
import { firstError, loginSchema, registerSchema, emailSchema } from '../security/schemas';
import { Button } from '../components/ui';

export type AuthMode = 'login' | 'register' | 'reset';

interface AuthViewProps {
  initialMode?: AuthMode;
  initialRole?: 'client' | 'specialist';
  onAuthenticated: () => void;
}

const CITIES = ['CDMX', 'Guadalajara', 'Monterrey', 'Puebla', 'Querétaro'];

export const AuthView: React.FC<AuthViewProps> = ({ initialMode = 'login', initialRole = 'client', onAuthenticated }) => {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [role, setRole] = useState<'client' | 'specialist'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('CDMX');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<string | undefined>();
  const [captchaReset, setCaptchaReset] = useState(0);
  const onToken = useCallback((t: string | undefined) => setCaptcha(t), []);

  const input =
    'mt-1 w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';

  const switchMode = (m: AuthMode) => {
    setMode(m);
    setError(null);
    setNotice(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (turnstileEnabled && !captcha) {
      setError('Completa la verificación anti-bots antes de continuar.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'login') {
        const p = loginSchema.safeParse({ email, password });
        if (!p.success) throw new Error(firstError(p.error));
        await signIn(p.data.email, p.data.password, captcha);
        onAuthenticated();
      } else if (mode === 'register') {
        const p = registerSchema.safeParse({ fullName, email, password, role, city });
        if (!p.success) throw new Error(firstError(p.error));
        const { needsEmailConfirmation } = await signUp({ ...p.data, captchaToken: captcha });
        if (needsEmailConfirmation) {
          setNotice(`Te enviamos un correo a ${p.data.email}. Confírmalo para activar tu cuenta y luego inicia sesión.`);
          setMode('login');
          setPassword('');
        } else {
          onAuthenticated();
        }
      } else {
        const p = emailSchema.safeParse(email);
        if (!p.success) throw new Error(firstError(p.error));
        await resetPassword(p.data, captcha);
        setNotice('Si el correo existe, te enviamos un enlace para restablecer tu contraseña.');
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error inesperado.');
    } finally {
      setBusy(false);
      setCaptchaReset((n) => n + 1);
    }
  };

  const title = mode === 'login' ? 'Inicia sesión' : mode === 'register' ? 'Crea tu cuenta' : 'Recupera tu contraseña';

  return (
    <div className="max-w-md mx-auto px-4 py-12 ol-fade-up">
      <h1 className="font-display font-extrabold text-3xl text-slate-900 text-center">{title}</h1>
      <p className="text-slate-600 text-center mt-2">
        {mode === 'register' ? 'Es gratis y toma menos de un minuto.' : 'Accede a tus solicitudes y a tu perfil.'}
      </p>

      <form onSubmit={submit} className="mt-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4" noValidate>
        {notice && (
          <div role="status" className="flex items-start gap-3 p-3.5 rounded-xl bg-emerald-50 text-emerald-900 text-sm">
            <MailCheck className="w-5 h-5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'register' && (
          <>
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Tipo de cuenta">
              {[
                { id: 'client' as const, icon: <UserCheck className="w-5 h-5" />, t: 'Busco contratar' },
                { id: 'specialist' as const, icon: <Wrench className="w-5 h-5" />, t: 'Soy especialista' },
              ].map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={role === r.id}
                  onClick={() => setRole(r.id)}
                  className={`p-3 rounded-xl border-2 text-sm font-semibold flex flex-col items-center gap-2 ${
                    role === r.id ? 'border-[#FF2E3A] bg-red-50/50 text-slate-900' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  {r.icon}
                  {r.t}
                </button>
              ))}
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Nombre completo
              <input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Ciudad
              <select className={input} value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </>
        )}

        <label className="block text-sm font-medium text-slate-700">
          Correo electrónico
          <input type="email" className={input} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
        </label>

        {mode !== 'reset' && (
          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">Contraseña</label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPwd ? 'text' : 'password'}
                className={`${input} pr-12`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                onClick={() => setShowPwd(!showPwd)}
                aria-label={showPwd ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-2 top-1/2 -translate-y-1/2 mt-0.5 p-2 text-slate-500"
              >
                {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mode === 'register' && (
              <span className="text-xs text-slate-500">Mínimo 10 caracteres con mayúscula, minúscula y número.</span>
            )}
          </div>
        )}

        <Turnstile onToken={onToken} resetKey={captchaReset} />

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy ? 'Un momento…' : mode === 'login' ? 'Entrar' : mode === 'register' ? 'Crear cuenta' : 'Enviar enlace'}
        </Button>

        <div className="text-center text-sm text-slate-600 space-y-1.5">
          {mode === 'login' && (
            <>
              <p>
                ¿No tienes cuenta?{' '}
                <button type="button" className="font-semibold text-[#E0212D] hover:underline" onClick={() => switchMode('register')}>
                  Regístrate
                </button>
              </p>
              <p>
                <button type="button" className="font-semibold text-slate-700 hover:underline" onClick={() => switchMode('reset')}>
                  Olvidé mi contraseña
                </button>
              </p>
            </>
          )}
          {mode !== 'login' && (
            <button type="button" className="font-semibold text-[#E0212D] hover:underline" onClick={() => switchMode('login')}>
              Volver a iniciar sesión
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
