import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT || 4174);
const BASE_URL = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  timeout: 45_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      maxDiffPixelRatio: 0.02,
      animations: 'disabled',
    },
  },
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 14'] },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node ../server/index.mjs',
        url: `${BASE_URL}/api/health/ready`,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
        env: {
          PORT: String(PORT),
          DB_PATH: ':memory:',
          REQUIRE_AUTH_FOR_SYNC: 'true',
          ALLOW_TEST_BILLING: 'true',
          ALLOW_LIVE_CHARGES: 'false',
          STRUCTURED_LOGS: 'false',
        },
      },
});
