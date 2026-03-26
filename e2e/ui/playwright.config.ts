import { defineConfig, devices } from '@playwright/test';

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
    baseURL: process.env.BASE_URL || 'http://localhost:5173',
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
  webServer: process.env.CI
    ? undefined
    : [
        {
          command: 'cd ../.. && npm run dev:api',
          url: 'http://localhost:3001/health',
          reuseExistingServer: process.env.PW_REUSE_EXISTING_SERVER === 'true',
          timeout: 120 * 1000,
        },
        {
          command: 'cd ../.. && npm run dev:web',
          url: 'http://localhost:5173',
          reuseExistingServer: process.env.PW_REUSE_EXISTING_SERVER === 'true',
          timeout: 120 * 1000,
        },
      ],
});
