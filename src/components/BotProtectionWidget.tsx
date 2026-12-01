import React from 'react';
import { ShieldCheck, Check } from 'lucide-react';

interface BotProtectionWidgetProps {
  honeypotValue: string;
  onHoneypotChange: (val: string) => void;
  isVerified: boolean;
  onVerifyChange: (verified: boolean) => void;
  label?: string;
}

/** Control #12: verificación anti-bots (desafío humano + campo honeypot invisible). */
export const BotProtectionWidget: React.FC<BotProtectionWidgetProps> = ({
  honeypotValue,
  onHoneypotChange,
  isVerified,
  onVerifyChange,
  label = 'Confirmo que soy una persona',
}) => (
  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
    <div
      className="sr-only"
      aria-hidden="true"
      style={{ position: 'absolute', left: '-9999px', opacity: 0, height: 0, overflow: 'hidden' }}
    >
      <label htmlFor="website_url_honeypot">No llenar este campo si eres humano</label>
      <input
        id="website_url_honeypot"
        name="website_url_honeypot"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        value={honeypotValue}
        onChange={(e) => onHoneypotChange(e.target.value)}
      />
    </div>
    <button
      type="button"
      role="checkbox"
      aria-checked={isVerified}
      onClick={() => onVerifyChange(!isVerified)}
      className="flex items-center gap-3 text-left"
    >
      <span
        className={`w-6 h-6 rounded-md flex items-center justify-center border-2 ${
          isVerified ? 'bg-[#FF2E3A] border-[#FF2E3A] text-white' : 'bg-white border-slate-400'
        }`}
      >
        {isVerified && <Check className="w-4 h-4" />}
      </span>
      <span className="text-sm font-medium text-slate-800">{label}</span>
    </button>
    <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-slate-500">
      <ShieldCheck className="w-3.5 h-3.5" /> Protegido
    </span>
  </div>
);
