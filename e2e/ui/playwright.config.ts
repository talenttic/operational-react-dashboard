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
  webServer: !MANAGED_WEBSERVERS_ENABLED
    ? undefined
    : [
        {
          command: [
            `PORT=${E2E_API_PORT}`,
            `WEB_URL=${E2E_BASE_URL}`,
            `AUTH_PROVIDERS=${process.env.AUTH_PROVIDERS || "direct"}`,
            `DIRECT_AUTH_EMAIL=${process.env.DIRECT_AUTH_EMAIL || "admin@enterprise.local"}`,
            `DIRECT_AUTH_PASSWORD=${process.env.DIRECT_AUTH_PASSWORD || "admin123!"}`,
            `TEMPLATE_MODE=${process.env.TEMPLATE_MODE || "false"}`,
            `ENABLE_PLUGIN_DISCOVERY_STUDIO=${process.env.ENABLE_PLUGIN_DISCOVERY_STUDIO || "false"}`,
            `RATE_LIMIT_ENABLED=${process.env.RATE_LIMIT_ENABLED || "false"}`,
            `npm run dev:api`,
          ].join(" "),
          cwd: '../..',
          url: `${E2E_API_URL}/health`,
          reuseExistingServer: REUSE_EXISTING_SERVER,
          timeout: 120 * 1000,
        },
        {
          command: [
            `VITE_API_URL=${E2E_API_URL}`,
            `VITE_ENABLE_MANUAL_TEST_DOCS=${process.env.VITE_ENABLE_MANUAL_TEST_DOCS || "true"}`,
            `VITE_QA_RUNNER_AI_ENABLED=${process.env.VITE_QA_RUNNER_AI_ENABLED || "true"}`,
            `VITE_TEMPLATE_MODE=${process.env.VITE_TEMPLATE_MODE || "false"}`,
            `VITE_ENABLE_PLUGIN_DISCOVERY_STUDIO=${process.env.VITE_ENABLE_PLUGIN_DISCOVERY_STUDIO || "false"}`,
            `VITE_E2E_FORCE_PLUGINS_ACTIVE=${process.env.VITE_E2E_FORCE_PLUGINS_ACTIVE || "true"}`,
            `VITE_E2E_ASSUME_ADMIN=${process.env.VITE_E2E_ASSUME_ADMIN || "true"}`,
            `npm run dev -w @enterprise/web -- --port ${E2E_WEB_PORT}`,
          ].join(" "),
          cwd: '../..',
          url: E2E_BASE_URL,
          reuseExistingServer: REUSE_EXISTING_SERVER,
          timeout: 120 * 1000,
        },
      ],
});
