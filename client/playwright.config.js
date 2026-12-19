import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180_000,
  workers: 1,
  use: { baseURL: 'http://localhost:5174', channel: 'chrome', headless: true, actionTimeout: 12_000, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npm run dev -- --port 5174 --bypass-lock',
    url: 'http://localhost:5174',
    env: { API_PROXY_TARGET: 'http://localhost:3100', VITE_API_BASE_URL: '/api/v1' },
    timeout: 30_000,
    reuseExistingServer: false,
  },
});
