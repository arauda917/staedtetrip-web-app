import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    cloudflareTest({
      main: './worker/index.ts',
      miniflare: {
        compatibilityDate: '2026-12-01',
        d1Databases: ['DB'],
        bindings: {
          ADMIN_PASSWORD: 'test-admin-passwort',
          PIN_SECRET: 'test-geheimnis-mit-mehr-als-32-zeichen',
        },
      },
    }),
  ],
});
