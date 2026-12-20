import { defineConfig, devices } from '@playwright/test';

// The browser smoke test (SPEC: Built for AI agents, Browser smoke test). It
// runs against the built site from `vite preview`, on its own port so a
// preview you have open doesn't get in the way. `npm run test:smoke` builds
// first.
const port = 4317;

export default defineConfig({
  testDir: 'e2e',
  // The whole smoke test must finish in under 30 seconds.
  timeout: 30_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: `http://localhost:${port}/chiqui-teclas/`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run preview',
    env: { PORT: String(port) },
    url: `http://localhost:${port}/chiqui-teclas/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
