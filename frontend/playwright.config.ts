import { defineConfig, devices } from '@playwright/test'

/** Tests of the whole application with its own backend and database: `npm run test:e2e`. */
export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e-results',
  globalSetup: './e2e/environment.ts',
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    // Set by the global setup, because the port is a free one.
    baseURL: process.env.E2E_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
})
