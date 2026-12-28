import { defineConfig, devices } from '@playwright/test';

/**
 * Set DATABASE_URL to a test database to include the saving test. Run `npm run build` first.
 * CHROMIUM_PATH is only for machines that already have a browser and cannot download Playwright's own.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4001', trace: 'retain-on-failure', launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    { command: 'npx tsx tests/e2e/fakeGemini.mts', port: 4010, reuseExistingServer: false },
    { command: 'npx next start -p 4001', url: 'http://localhost:4001/api/health', reuseExistingServer: false, env: { GEMINI_API_KEY: 'test-only', GEMINI_ENDPOINT: 'http://127.0.0.1:4010', GEMINI_MODELS: 'stand-in-model', DATABASE_URL: process.env.DATABASE_URL ?? '' } },
  ],
});
