import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Cabeceras de seguridad: se leen de vercel.json (única fuente de verdad).
 * En desarrollo se omite la CSP porque Vite inyecta scripts en línea para el hot-reload.
 */
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf-8')) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const ALL = vercel.headers.flatMap((h) => h.headers);

interface HasMiddlewares {
  middlewares: {
    use: (fn: (req: unknown, res: { setHeader: (k: string, v: string) => void }, next: () => void) => void) => void;
  };
}

function securityHeaders(includeCsp: boolean) {
  return (server: HasMiddlewares) => {
    server.middlewares.use((_req, res, next) => {
      for (const { key, value } of ALL) {
        if (!includeCsp && key === 'Content-Security-Policy') continue;
        res.setHeader(key, value);
      }
      next();
    });
  };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'oficiolink-security-headers',
      configureServer: securityHeaders(false),
      configurePreviewServer: securityHeaders(true),
    },
  ],
});
