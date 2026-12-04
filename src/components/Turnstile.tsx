import React, { useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id: string) => void;
    };
  }
}

const SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '').trim();
export const turnstileEnabled = SITE_KEY.length > 0;
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) return resolve();
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SRC}"]`);
    const s = existing ?? document.createElement('script');
    s.addEventListener('load', () => resolve());
    s.addEventListener('error', () => reject(new Error('No se pudo cargar la verificación anti-bots.')));
    if (!existing) {
      s.src = SRC;
      s.async = true;
      document.head.appendChild(s);
    }
  });
}

/** Control #12: desafío anti-bots de Cloudflare Turnstile (Supabase valida el token en el servidor). */
export const Turnstile: React.FC<{ onToken: (t: string | undefined) => void; resetKey?: number }> = ({ onToken, resetKey }) => {
  const ref = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);

  useEffect(() => {
    if (!turnstileEnabled || !ref.current) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        id.current = window.turnstile.render(ref.current, {
          sitekey: SITE_KEY,
          callback: (t: string) => onToken(t),
          'expired-callback': () => onToken(undefined),
          'error-callback': () => onToken(undefined),
        });
      })
      .catch(() => onToken(undefined));
    return () => {
      cancelled = true;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [onToken]);

  useEffect(() => {
    if (resetKey && id.current && window.turnstile) {
      onToken(undefined);
      window.turnstile.reset(id.current);
    }
  }, [resetKey, onToken]);

  if (!turnstileEnabled) return null;
  return <div ref={ref} className="min-h-[65px]" aria-label="Verificación anti-bots" />;
};
