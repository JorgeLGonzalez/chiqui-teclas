/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The desktop app's preview can assign a port through PORT.
const port = process.env.PORT ? Number(process.env.PORT) : undefined;

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the site from /chiqui-teclas/. The dev server stays at /.
  base: command === 'build' || isPreview ? '/chiqui-teclas/' : '/',
  plugins: [react()],
  server: { port: port ?? 5173, strictPort: port !== undefined },
  preview: { port: port ?? 4173, strictPort: port !== undefined },
  // Phaser alone is about 1.7 MB minified, so the default 500 kB warning always fires.
  build: { chunkSizeWarningLimit: 2000 },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
    passWithNoTests: true,
  },
}));
