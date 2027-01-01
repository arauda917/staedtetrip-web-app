import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const server = loadEnv(mode, '.').VITE_SUPABASE_URL;
  const policy = [
    "default-src 'self'",
    `connect-src ${server || "'none'"}`,
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    // Relativ, damit die App unter jedem Unterordner von GitHub Pages läuft
    base: './',
    plugins: [
      react(),
      {
        // GitHub Pages kann keine eigenen Kopfzeilen senden, darum steht die Regel im HTML.
        name: 'csp',
        apply: 'build',
        transformIndexHtml: () => [
          { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' },
        ],
      },
    ],
  };
});
