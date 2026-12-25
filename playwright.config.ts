import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 60_000, // two browsers at once are slow on a busy laptop
  use: { baseURL: 'http://localhost:4273' },
  projects: process.env.CI ? [{ name: 'chromium' }] : [{ name: 'edge', use: { channel: 'msedge' } }, { name: 'chrome', use: { channel: 'chrome' } }],
  webServer: { command: 'npm run build && npx vite preview --port 4273 --strictPort', url: 'http://localhost:4273', reuseExistingServer: false, timeout: 180_000 },
});
