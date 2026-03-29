import { defineConfig, devices } from '@playwright/test';

const E2E_WEB_PORT = Number(process.env.E2E_WEB_PORT || 4173);
const E2E_API_PORT = Number(process.env.E2E_API_PORT || 4301);
const E2E_BASE_URL = process.env.BASE_URL || `http://localhost:${E2E_WEB_PORT}`;
const E2E_API_URL = process.env.E2E_API_URL || `http://localhost:${E2E_API_PORT}`;
const MANAGED_WEBSERVERS_ENABLED = process.env.PW_MANAGED_WEBSERVERS === 'true';
const REUSE_EXISTING_SERVER =
  process.env.PW_REUSE_EXISTING_SERVER === undefined
    ? true
    : process.env.PW_REUSE_EXISTING_SERVER === 'true';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ['html', { open: 'never' }],
    ['list'],
  ],
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
    },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      dependencies: ['setup'],
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      dependencies: ['setup'],
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
      dependencies: ['setup'],
    },
  ],
  webServer: process.env.CI || !MANAGED_WEBSERVERS_ENABLED
      ? undefined
      : [
        {
          command: `cd ../.. && PORT=${E2E_API_PORT} WEB_URL=${E2E_BASE_URL} npm run dev:api`,
          url: `${E2E_API_URL}/health`,
          reuseExistingServer: REUSE_EXISTING_SERVER,
          timeout: 120 * 1000,
        },
        {
          command: `cd ../.. && VITE_API_URL=${E2E_API_URL} VITE_ENABLE_MANUAL_TEST_DOCS=true VITE_QA_RUNNER_AI_ENABLED=true npm run dev -w @enterprise/web -- --port ${E2E_WEB_PORT}`,
          url: E2E_BASE_URL,
          reuseExistingServer: REUSE_EXISTING_SERVER,
          timeout: 120 * 1000,
        },
      ],
});
