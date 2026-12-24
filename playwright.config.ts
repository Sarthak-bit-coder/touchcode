import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4273', channel: process.env.CI ? undefined : 'msedge' }, // Edge ships with Windows
  webServer: { command: 'npm run build && npx vite preview --port 4273 --strictPort', url: 'http://localhost:4273', reuseExistingServer: false, timeout: 180_000 },
});
