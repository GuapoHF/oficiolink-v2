import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const key = (import.meta.env.VITE_SUPABASE_ANON_PUBLIC_KEY ?? '').trim();

/** Control #3: jamás aceptar una clave de servidor en el navegador. */
export function looksLikeServiceRoleKey(candidate: string): boolean {
  if (candidate.startsWith('sb_secret_')) return true;
  const parts = candidate.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.role === 'service_role';
  } catch {
    return false;
  }
}

export const configError: string | null = (() => {
  if (!url || !key) return 'Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_PUBLIC_KEY.';
  if (url.includes('your-project-ref') || key.startsWith('your-')) {
    return 'Las variables de Supabase todavía tienen los valores de ejemplo.';
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    return 'VITE_SUPABASE_URL no parece una URL válida de Supabase.';
  }
  if (looksLikeServiceRoleKey(key)) {
    return 'PELIGRO: la clave configurada es de servidor (service_role). Usa solo la clave pública (anon).';
  }
  return null;
})();

export const isSupabaseConfigured = configError === null;

const client: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

export function sb(): SupabaseClient {
  if (!client) throw new Error(configError ?? 'Supabase no está configurado.');
  return client;
}
