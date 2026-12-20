/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';

/** The commit being built, for analytics rows: GitHub Actions' commit, else git's, else "local". */
function buildCommit(): string {
  const sha = process.env.GITHUB_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'local';
  }
}

// The desktop app's preview can assign a port through PORT.
const port = process.env.PORT ? Number(process.env.PORT) : undefined;

export default defineConfig(({ command, isPreview }) => ({
  // GitHub Pages serves the site from /chiqui-teclas/. The dev server stays at /.
  base: command === 'build' || isPreview ? '/chiqui-teclas/' : '/',
  plugins: [react()],
  define: {
    __BUILD__: JSON.stringify(buildCommit()),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  server: { port: port ?? 5173, strictPort: port !== undefined },
  preview: { port: port ?? 4173, strictPort: port !== undefined },
  // Phaser alone is about 1.7 MB minified, so the default 500 kB warning always fires.
  build: { chunkSizeWarningLimit: 2000 },
  test: {
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
    passWithNoTests: true,
  },
}));
