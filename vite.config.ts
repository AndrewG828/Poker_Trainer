import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { offline } from './src/offline/plugin.ts';
import { relay } from './src/online/relayPlugin.ts';

export default defineConfig({
  // Relative URLs, so the build runs from any folder or static host.
  base: './',
  plugins: [react(), offline(), relay()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  preview: { allowedHosts: true },
  build: {
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    testTimeout: 60_000,
  },
});
