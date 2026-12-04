import React, { useState } from 'react';
import { Star } from 'lucide-react';

/* ---------- Imagen segura: nunca muestra un icono roto ---------- */
const GRADIENTS = [
  'from-sky-200 to-cyan-100',
  'from-rose-200 to-orange-100',
  'from-indigo-200 to-sky-100',
  'from-emerald-200 to-teal-100',
  'from-amber-200 to-yellow-100',
  'from-fuchsia-200 to-pink-100',
];

function hashIndex(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h % GRADIENTS.length;
}

export function initialsOf(name: string): string {
  const clean = name
    .replace(/\b(Ing|Téc|Tec|Esp|Mtro|Mtra|Arq|Dr|Dra|Lic)\.?\s*/gi, '')
    .trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  /** Contenido a mostrar si no hay imagen o no carga (por ejemplo, una portada ilustrada) */
  fallback?: React.ReactNode;
}

export const SafeImage: React.FC<SafeImageProps> = ({ src, alt, className = '', fallbackLabel, fallback }) => {
  const [failed, setFailed] = useState(false);
  if ((!src || failed) && fallback) return <>{fallback}</>;
  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`bg-gradient-to-br ${GRADIENTS[hashIndex(alt)]} flex items-center justify-center text-slate-500 ${className}`}
      >
        {fallbackLabel ? (
          <span className="text-xs font-semibold px-3 text-center">{fallbackLabel}</span>
        ) : null}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`object-cover bg-gradient-to-br ${GRADIENTS[hashIndex(alt)]} ${className}`}
    />
  );
};

/* ---------- Avatar con iniciales de respaldo ---------- */
export const Avatar: React.FC<{ src?: string; name: string; className?: string }> = ({
  src,
  name,
  className = 'w-12 h-12',
}) => {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={name}
        className={`rounded-full bg-gradient-to-br ${GRADIENTS[hashIndex(name)]} text-slate-700 font-bold flex items-center justify-center shrink-0 ${className}`}
      >
        <span className="text-[0.85em]">{initialsOf(name)}</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={name}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`rounded-full object-cover shrink-0 bg-gradient-to-br ${GRADIENTS[hashIndex(name)]} ${className}`}
    />
  );
};

/* ---------- Pequeños bloques de UI ---------- */
type Tone = 'neutral' | 'red' | 'blue' | 'green' | 'dark' | 'amber';
const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700',
  red: 'bg-red-50 text-[#E0212D]',
  blue: 'bg-[#DBF6FF] text-sky-900',
  green: 'bg-emerald-50 text-emerald-700',
  dark: 'bg-[#0F172A] text-white',
  amber: 'bg-amber-50 text-amber-700',
};

export const Badge: React.FC<{ tone?: Tone; children: React.ReactNode; className?: string }> = ({
  tone = 'neutral',
  children,
  className = '',
}) => (
  <span
    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${TONES[tone]} ${className}`}
  >
    {children}
  </span>
);

export const Rating: React.FC<{ value: number; count?: number; className?: string }> = ({
  value,
  count,
  className = '',
}) => (
  <span className={`inline-flex items-center gap-1 text-sm font-semibold text-slate-900 ${className}`}>
    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
    {value.toFixed(2)}
    {count !== undefined && <span className="font-normal text-slate-500">({count})</span>}
  </span>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
    <div className="min-w-0">
      <h1 className="font-display font-extrabold text-3xl sm:text-4xl text-slate-900">{title}</h1>
      {subtitle && <p className="text-slate-600 mt-2 max-w-2xl">{subtitle}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
  </div>
);

export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`}>{children}</div>;

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'dark';
const BTN: Record<BtnVariant, string> = {
  primary: 'bg-[#FF2E3A] text-white hover:bg-[#E0212D] shadow-sm',
  secondary: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50',
  ghost: 'text-slate-700 hover:bg-slate-100',
  dark: 'bg-[#0F172A] text-white hover:bg-slate-800',
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg' }
> = ({ variant = 'primary', size = 'md', className = '', ...rest }) => (
  <button
    {...rest}
    className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:opacity-50 ${
      size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-6 py-3.5 text-base' : 'px-4 py-2.5 text-sm'
    } ${BTN[variant]} ${className}`}
  />
);

export const Container: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 ${className}`}>{children}</div>;

export function formatMXN(n: number): string {
  return `$${n.toLocaleString('es-MX')} MXN`;
}
