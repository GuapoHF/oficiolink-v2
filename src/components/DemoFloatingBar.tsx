import React, { useState } from 'react';
import { Sparkles, Users, Wrench, UserCheck, ShieldCheck, RotateCcw, Eye, X } from 'lucide-react';
import { AppView } from '../types/oficiolink';

export type QuickDemoModeId =
  | 'public_visitor'
  | 'client_session'
  | 'specialist_session'
  | 'onboarding_wizard'
  | 'security_lab';

interface DemoFloatingBarProps {
  activeDemoMode: QuickDemoModeId;
  currentView: AppView;
  specialistsCount: number;
  requestsCount: number;
  onSelectDemoMode: (mode: QuickDemoModeId) => void;
  onResetSeed: () => void;
}

const MODES: { id: QuickDemoModeId; label: string; icon: React.ReactNode }[] = [
  { id: 'public_visitor', label: 'Visitante', icon: <Eye className="w-4 h-4" /> },
  { id: 'client_session', label: 'Cliente', icon: <Users className="w-4 h-4" /> },
  { id: 'specialist_session', label: 'Especialista', icon: <Wrench className="w-4 h-4" /> },
  { id: 'onboarding_wizard', label: 'Registro y verificación', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'security_lab', label: 'Centro de seguridad', icon: <ShieldCheck className="w-4 h-4" /> },
];

export const DemoFloatingBar: React.FC<DemoFloatingBarProps> = ({
  activeDemoMode,
  specialistsCount,
  requestsCount,
  onSelectDemoMode,
  onResetSeed,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-4 left-4 z-40 flex flex-col items-start gap-2">
      {open && (
        <div className="w-72 rounded-2xl bg-white border border-slate-200 shadow-xl p-3 ol-fade-up">
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="text-sm font-bold text-slate-900">Modo demo</p>
            <button
              onClick={() => setOpen(false)}
              aria-label="Cerrar"
              className="p-1 rounded-md text-slate-500 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="px-1 pb-2 text-xs text-slate-500">
            {specialistsCount} especialistas · {requestsCount} solicitudes
          </p>
          <div className="space-y-1">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  onSelectDemoMode(m.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-left ${
                  activeDemoMode === m.id
                    ? 'bg-red-50 text-[#E0212D]'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {m.icon}
                {m.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              onResetSeed();
              setOpen(false);
            }}
            className="mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 border border-slate-200 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer datos de ejemplo
          </button>
        </div>
      )}
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0F172A] text-white text-sm font-semibold shadow-lg hover:bg-slate-800"
      >
        <Sparkles className="w-4 h-4 text-[#FF2E3A]" />
        Demo
      </button>
    </div>
  );
};
