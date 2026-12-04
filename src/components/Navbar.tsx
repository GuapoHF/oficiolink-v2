import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Menu, Wrench, X } from 'lucide-react';
import { AppNotification, AppView, UserProfile } from '../types/oficiolink';
import { NotificationsBell } from './NotificationsBell';
import { Avatar } from './ui';

interface NavbarProps {
  currentView: AppView;
  profile: UserProfile | null;
  pendingRequestsCount: number;
  onNavigate: (view: AppView) => void;
  onLogin: () => void;
  onRegisterSpecialist: () => void;
  onOpenQuickRequest: () => void;
  onSignOut: () => void;
  notifications: AppNotification[];
  onMarkNotificationsRead: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  profile,
  pendingRequestsCount,
  onNavigate,
  onLogin,
  onRegisterSpecialist,
  onOpenQuickRequest,
  onSignOut,
  notifications,
  onMarkNotificationsRead,
}) => {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const items: { id: AppView; label: string; badge?: number }[] = [
    { id: 'landing', label: 'Inicio' },
    { id: 'explorer', label: 'Explorar' },
    ...(profile ? [{ id: 'dashboard' as AppView, label: 'Mis solicitudes', badge: pendingRequestsCount }] : []),
    ...(profile?.role === 'specialist' ? [{ id: 'onboarding' as AppView, label: 'Mi perfil' }] : []),
    ...(profile?.role === 'admin' ? [{ id: 'admin' as AppView, label: 'Revisión de identidad' }] : []),
    { id: 'security', label: 'Seguridad' },
  ];

  const isActive = (id: AppView) => currentView === id || (id === 'explorer' && currentView === 'profile');

  const go = (view: AppView) => {
    onNavigate(view);
    setOpen(false);
    setMenu(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showQuote = !profile || profile.role === 'client';

  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <button onClick={() => go('landing')} className="flex items-center gap-2.5 shrink-0" aria-label="OficioLink, ir al inicio">
          <span className="w-9 h-9 rounded-xl bg-[#FF2E3A] flex items-center justify-center">
            <Wrench className="w-4.5 h-4.5 text-white -rotate-12" />
          </span>
          <span className="font-display font-extrabold text-xl text-slate-900">Oficio<span className="text-[#FF2E3A]">Link</span></span>
        </button>

        <nav className="hidden md:flex items-center gap-1" aria-label="Principal">
          {items.map((it) => (
            <button
              key={it.id}
              onClick={() => go(it.id)}
              aria-current={isActive(it.id) ? 'page' : undefined}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                isActive(it.id) ? 'text-[#FF2E3A] bg-red-50' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {it.label}
              {it.badge ? <span className="ml-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#FF2E3A] text-white text-[11px] font-bold">{it.badge}</span> : null}
            </button>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-2">
          {showQuote && (
            <button onClick={onOpenQuickRequest} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-800 border border-slate-300 hover:bg-slate-50">Cotizar trabajo</button>
          )}
          {profile && <NotificationsBell notifications={notifications} onMarkRead={onMarkNotificationsRead} />}
          {profile ? (
            <div className="relative" ref={menuRef}>
              <button onClick={() => setMenu(!menu)} aria-expanded={menu} className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full border border-slate-300 hover:bg-slate-50">
                <Avatar src={profile.avatarUrl} name={profile.fullName} className="w-8 h-8 text-xs" />
                <span className="text-sm font-semibold text-slate-800 max-w-32 truncate">{profile.fullName.split(' ')[0]}</span>
                <ChevronDown className="w-4 h-4 text-slate-500" />
              </button>
              {menu && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl border border-slate-200 shadow-lg p-2">
                  <p className="px-3 py-2 text-xs text-slate-500 truncate">{profile.email}</p>
                  <button onClick={() => { setMenu(false); onSignOut(); }} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100">
                    <LogOut className="w-4 h-4" /> Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <button onClick={onLogin} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100">Iniciar sesión</button>
              <button onClick={onRegisterSpecialist} className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#FF2E3A] text-white hover:bg-[#E0212D]">Soy especialista</button>
            </>
          )}
        </div>

        <div className="md:hidden flex items-center gap-2">
          {profile && <NotificationsBell notifications={notifications} onMarkRead={onMarkNotificationsRead} />}
          <button className="p-2 rounded-lg border border-slate-200" onClick={() => setOpen(!open)} aria-label="Menú" aria-expanded={open}>
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
          {items.map((it) => (
            <button key={it.id} onClick={() => go(it.id)} className={`w-full flex items-center justify-between px-3 py-3 rounded-lg text-sm font-semibold ${isActive(it.id) ? 'bg-red-50 text-[#FF2E3A]' : 'text-slate-700 hover:bg-slate-50'}`}>
              {it.label}
              {it.badge ? <span className="px-2 py-0.5 rounded-full bg-[#FF2E3A] text-white text-xs font-bold">{it.badge}</span> : null}
            </button>
          ))}
          <div className="grid grid-cols-2 gap-2 pt-2">
            {profile ? (
              <>
                <p className="col-span-2 px-1 text-xs text-slate-500 truncate">{profile.email}</p>
                {showQuote && <button onClick={() => { setOpen(false); onOpenQuickRequest(); }} className="py-2.5 rounded-xl text-sm font-semibold border border-slate-300">Cotizar</button>}
                <button onClick={() => { setOpen(false); onSignOut(); }} className="py-2.5 rounded-xl text-sm font-semibold bg-slate-900 text-white">Cerrar sesión</button>
              </>
            ) : (
              <>
                <button onClick={() => { setOpen(false); onLogin(); }} className="py-2.5 rounded-xl text-sm font-semibold border border-slate-300">Iniciar sesión</button>
                <button onClick={() => { setOpen(false); onRegisterSpecialist(); }} className="py-2.5 rounded-xl text-sm font-semibold bg-[#FF2E3A] text-white">Soy especialista</button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
