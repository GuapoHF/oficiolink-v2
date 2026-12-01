import React, { useState } from 'react';
import { Menu, X, Wrench } from 'lucide-react';
import { AppView } from '../types/oficiolink';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  pendingRequestsCount: number;
  onOpenQuickRequest: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  pendingRequestsCount,
  onOpenQuickRequest,
}) => {
  const [open, setOpen] = useState(false);

  const items: { id: AppView; label: string; badge?: number }[] = [
    { id: 'landing', label: 'Inicio' },
    { id: 'explorer', label: 'Explorar' },
    { id: 'dashboard', label: 'Mis solicitudes', badge: pendingRequestsCount },
    { id: 'security', label: 'Seguridad' },
  ];

  const isActive = (id: AppView) =>
    currentView === id || (id === 'explorer' && currentView === 'profile');

  const go = (view: AppView) => {
    onNavigate(view);
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <button
          onClick={() => go('landing')}
          className="flex items-center gap-2.5 shrink-0"
          aria-label="OficioLink, ir al inicio"
        >
          <span className="w-9 h-9 rounded-xl bg-[#FF2E3A] flex items-center justify-center">
            <Wrench className="w-4.5 h-4.5 text-white -rotate-12" />
          </span>
          <span className="font-display font-extrabold text-xl text-slate-900">
            Oficio<span className="text-[#FF2E3A]">Link</span>
          </span>
        </button>

        <nav className="hidden md:flex items-center gap-1" aria-label="Principal">
          {items.map((it) => (
            <button
              key={it.id}
              onClick={() => go(it.id)}
              aria-current={isActive(it.id) ? 'page' : undefined}
              className={`relative px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
                isActive(it.id)
                  ? 'text-[#FF2E3A] bg-red-50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {it.label}
              {it.badge ? (
                <span className="ml-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#FF2E3A] text-white text-[11px] font-bold">
                  {it.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2">
          <button
            onClick={onOpenQuickRequest}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-800 border border-slate-300 hover:bg-slate-50"
          >
            Cotizar trabajo
          </button>
          <button
            onClick={() => go('onboarding')}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#FF2E3A] text-white hover:bg-[#E0212D]"
          >
            Soy especialista
          </button>
        </div>

        <button
          className="md:hidden p-2 rounded-lg border border-slate-200"
          onClick={() => setOpen(!open)}
          aria-label="Menú"
          aria-expanded={open}
        >
          {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          {items.map((it) => (
            <button
              key={it.id}
              onClick={() => go(it.id)}
              className={`w-full flex items-center justify-between px-3 py-3 rounded-lg text-sm font-semibold ${
                isActive(it.id) ? 'bg-red-50 text-[#FF2E3A]' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {it.label}
              {it.badge ? (
                <span className="px-2 py-0.5 rounded-full bg-[#FF2E3A] text-white text-xs font-bold">
                  {it.badge}
                </span>
              ) : null}
            </button>
          ))}
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              onClick={() => {
                setOpen(false);
                onOpenQuickRequest();
              }}
              className="py-2.5 rounded-xl text-sm font-semibold border border-slate-300"
            >
              Cotizar
            </button>
            <button
              onClick={() => go('onboarding')}
              className="py-2.5 rounded-xl text-sm font-semibold bg-[#FF2E3A] text-white"
            >
              Soy especialista
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
