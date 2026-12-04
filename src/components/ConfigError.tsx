import React from 'react';
import { AlertTriangle } from 'lucide-react';

export const ConfigError: React.FC<{ message: string }> = ({ message }) => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
    <div className="max-w-xl bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
      <AlertTriangle className="w-10 h-10 text-amber-500" />
      <h1 className="font-display font-extrabold text-2xl text-slate-900 mt-4">OficioLink no está configurado</h1>
      <p className="text-slate-700 mt-2">{message}</p>
      <ol className="mt-5 space-y-2 text-sm text-slate-600 list-decimal pl-5">
        <li>Crea un proyecto en Supabase y ejecuta los scripts de <code className="font-mono">database/</code> en orden (01 a 05).</li>
        <li>Copia <code className="font-mono">.env.example</code> a <code className="font-mono">.env</code>.</li>
        <li>Pon la URL y la clave pública (anon) del proyecto en <code className="font-mono">VITE_SUPABASE_URL</code> y <code className="font-mono">VITE_SUPABASE_ANON_PUBLIC_KEY</code>.</li>
        <li>Reinicia con <code className="font-mono">npm start</code>.</li>
      </ol>
      <p className="mt-5 text-sm text-slate-500">La guía completa está en <code className="font-mono">docs/DEPLOY.md</code>.</p>
    </div>
  </div>
);
