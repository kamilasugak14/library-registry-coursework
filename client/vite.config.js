/* eslint-env node */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Адреса серверної частини для проксі під час розробки. */
const apiTarget = process.env.VITE_API_PROXY ?? 'http://localhost:3000';
const proxy = { '/api': { target: apiTarget, changeOrigin: true } };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
  build: { sourcemap: false, chunkSizeWarningLimit: 600 },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './tests/setup.js',
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/main.jsx'],
      reporter: ['text', 'text-summary', 'json-summary'],
    },
  },
});
