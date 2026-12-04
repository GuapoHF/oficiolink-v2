import React from 'react';
import { BrickWall, Droplets, Flame, Hammer, KeyRound, PaintRoller, Snowflake, Zap } from 'lucide-react';

interface Look {
  from: string;
  to: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const LOOKS: Record<string, Look> = {
  pintura: { from: '#F97316', to: '#FBBF24', Icon: PaintRoller },
  electricidad: { from: '#EAB308', to: '#FDE047', Icon: Zap },
  plomeria: { from: '#0284C7', to: '#38BDF8', Icon: Droplets },
  carpinteria: { from: '#92400E', to: '#D97706', Icon: Hammer },
  herreria: { from: '#334155', to: '#94A3B8', Icon: Flame },
  climatizacion: { from: '#0891B2', to: '#67E8F9', Icon: Snowflake },
  albanileria: { from: '#B91C1C', to: '#F87171', Icon: BrickWall },
  cerrajeria: { from: '#4338CA', to: '#818CF8', Icon: KeyRound },
};
const DEFAULT_LOOK: Look = { from: '#475569', to: '#94A3B8', Icon: Hammer };

/** Reconoce el oficio por su id (pintura) o por su etiqueta ("Pintura e Impermeabilización"). */
export function lookFor(trade?: string): Look {
  const t = (trade ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
  const key = Object.keys(LOOKS).find((k) => t.startsWith(k.slice(0, 5)));
  return (key && LOOKS[key]) || DEFAULT_LOOK;
}

/**
 * Portada ilustrada por oficio. Se muestra cuando un proyecto o perfil aún no tiene foto,
 * en lugar de un color liso. Si se sube la foto real, esta portada deja de verse sola.
 */
export const TradeCover: React.FC<{ trade?: string; title?: string; className?: string }> = ({ trade, title, className = '' }) => {
  const { from, to, Icon } = lookFor(trade);
  return (
    <div
      role="img"
      aria-label={title ?? 'Portada del oficio'}
      className={`relative overflow-hidden flex items-center justify-center ${className}`}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <Icon className="absolute -left-4 -bottom-6 w-32 h-32 text-white opacity-15 -rotate-12" strokeWidth={1.5} />
      <Icon className="absolute -right-3 -top-5 w-24 h-24 text-white opacity-15 rotate-12" strokeWidth={1.5} />
      <div className="relative flex flex-col items-center gap-2 px-4 text-center">
        <span className="w-14 h-14 rounded-full bg-white/90 shadow-md flex items-center justify-center" style={{ color: from }}>
          <Icon className="w-7 h-7" strokeWidth={2} />
        </span>
        {title && <span className="text-xs sm:text-sm font-semibold text-white drop-shadow-sm line-clamp-2 max-w-[18rem]">{title}</span>}
      </div>
    </div>
  );
};
