import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'test/features',
  testMatch: '**/*.spec.js',
  workers: 1,
  timeout: 25_000,
  use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 1200, height: 900 } },
  projects: [
    { name: 'chrome', use: { browserName: 'chromium', channel: 'chrome' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: 'pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
  },
})
