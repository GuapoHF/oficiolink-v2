import React from 'react';
import { Wrench } from 'lucide-react';
import { AppView } from '../types/oficiolink';

interface FooterProps {
  onNavigate: (view: AppView) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const go = (v: AppView) => {
    onNavigate(v);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const link = 'text-sm text-slate-400 hover:text-white transition-colors';
  return (
    <footer className="bg-[#0F172A] text-white mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#FF2E3A] flex items-center justify-center">
            <Wrench className="w-4 h-4 text-white -rotate-12" />
          </span>
          <div>
            <p className="font-display font-extrabold text-lg leading-none">
              Oficio<span className="text-[#FF2E3A]">Link</span>
            </p>
            <p className="text-xs text-slate-400 mt-1">Especialistas técnicos verificados en México</p>
          </div>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Pie de página">
          <button className={link} onClick={() => go('explorer')}>Explorar</button>
          <button className={link} onClick={() => go('dashboard')}>Mis solicitudes</button>
          <button className={link} onClick={() => go('onboarding')}>Soy especialista</button>
          <button className={link} onClick={() => go('security')}>Seguridad</button>
        </nav>
      </div>
      <div className="border-t border-white/10">
        <p className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-slate-500">
          © 2026 OficioLink México
        </p>
      </div>
    </footer>
  );
};
