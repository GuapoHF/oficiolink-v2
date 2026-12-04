import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { firstError, passwordSchema } from '../security/schemas';
import { Button } from '../components/ui';

/** Se muestra al abrir el enlace de recuperación del correo. */
export const ResetPasswordView: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { updatePassword } = useAuth();
  const [pwd, setPwd] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = 'mt-1 w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:border-[#FF2E3A] focus:outline-none';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const p = passwordSchema.safeParse(pwd);
    if (!p.success) return setError(firstError(p.error));
    if (pwd !== confirm) return setError('Las contraseñas no coinciden.');
    setBusy(true);
    try {
      await updatePassword(pwd);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 ol-fade-up">
      <div className="text-center">
        <span className="mx-auto w-12 h-12 rounded-2xl bg-[#DBF6FF] text-sky-800 flex items-center justify-center"><KeyRound className="w-6 h-6" /></span>
        <h1 className="font-display font-extrabold text-3xl text-slate-900 mt-4">Nueva contraseña</h1>
        <p className="text-slate-600 mt-2">Escribe la contraseña que usarás para entrar a OficioLink.</p>
      </div>
      <form onSubmit={submit} className="mt-8 bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4" noValidate>
        {error && (
          <div role="alert" className="flex items-start gap-3 p-3.5 rounded-xl bg-red-50 text-[#B91C1C] text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" /> <span>{error}</span>
          </div>
        )}
        <div>
          <label htmlFor="new-password" className="block text-sm font-medium text-slate-700">Contraseña nueva</label>
          <div className="relative">
            <input id="new-password" type={show ? 'text' : 'password'} className={`${input} pr-12`} value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="absolute right-2 top-1/2 -translate-y-1/2 mt-0.5 p-2 text-slate-500">
              {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <span className="text-xs text-slate-500">Mínimo 10 caracteres con mayúscula, minúscula y número.</span>
        </div>
        <div>
          <label htmlFor="confirm-password" className="block text-sm font-medium text-slate-700">Repite la contraseña</label>
          <input id="confirm-password" type={show ? 'text' : 'password'} className={input} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</Button>
      </form>
    </div>
  );
};
