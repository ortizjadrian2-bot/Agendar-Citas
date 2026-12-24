import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3015',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'npx tsx server.ts',
    url: 'http://127.0.0.1:3015/api/health',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: '3015',
    },
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
