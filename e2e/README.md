# E2E Testing Framework - Refine React Dashboard

This directory contains comprehensive end-to-end testing infrastructure for the Refine React Dashboard application, including both UI and API testing.

## Table of Contents
- [Overview](#overview)
- [Directory Structure](#directory-structure)
- [Setup](#setup)
- [Running Tests](#running-tests)
- [UI Testing](#ui-testing)
- [API Testing](#api-testing)
- [Writing Tests](#writing-tests)
- [CI/CD Integration](#cicd-integration)
- [Troubleshooting](#troubleshooting)

## Overview

The E2E testing framework provides:
- **UI Testing:** Playwright-based browser testing for all user-facing features
- **API Testing:** Vitest-based API endpoint testing
- **Page Object Models:** Reusable page abstractions for maintainable UI tests
- **Test Helpers:** Authentication and server management utilities
- **QA Documentation:** Step-by-step procedures for manual testing

## Directory Structure

```
e2e/
├── ui/                          # UI testing with Playwright
│   ├── tests/                   # Test files
│   │   ├── auth/               # Authentication tests
│   │   ├── core/               # Core feature tests (dashboard, settings, etc.)
│   │   ├── rbac/               # RBAC tests
│   │   ├── plugins/            # Plugin-specific tests
│   │   └── workflows/          # End-to-end workflow tests
│   ├── pages/                   # Page Object Models
│   ├── fixtures/                # Test fixtures and auth setup
│   ├── playwright.config.ts     # Playwright configuration
│   └── package.json             # UI test dependencies
├── api/                         # API testing with Vitest
│   ├── tests/                   # Test files
│   │   ├── auth/               # Authentication API tests
│   │   ├── core/               # Core API tests
│   │   ├── plugins/            # Plugin API tests
│   │   └── integration/        # Integration tests
│   ├── helpers/                 # Test helpers (server, auth, etc.)
│   ├── vitest.config.ts         # Vitest configuration
│   └── package.json             # API test dependencies
├── shared/                      # Shared utilities
│   ├── types/                   # TypeScript types
│   └── utils/                   # Common utilities
├── docs/                        # Documentation
│   └── qa-test-procedures.md    # QA testing procedures
└── README.md                    # This file
```

## Setup

### Prerequisites
- Node.js 20+
- npm or yarn
- Application running (API on port 3001, Web on port 4173)

### Installation

1. Install UI testing dependencies:
```bash
cd e2e/ui
npm install
npx playwright install
```

2. Install API testing dependencies:
```bash
cd e2e/api
npm install
```

## Running Tests

### UI Tests

```bash
# Run all UI tests
cd e2e/ui
npm test

# Run tests with UI mode (interactive)
npm run test:ui

# Run tests in headed mode (visible browser)
npm run test:headed

# Run tests in debug mode
npm run test:debug

# View test report
npm run report
```

### API Tests

```bash
# Run all API tests
cd e2e/api
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage
```

### Run All Tests

From the project root:
```bash
npm run test:e2e
```

## UI Testing

### Page Object Models

Page Object Models provide reusable abstractions for UI elements:

```typescript
import { LoginPage } from '../pages/LoginPage';

test('should login successfully', async ({ page }) => {
  const loginPage = new LoginPage(page);
  await loginPage.goto();
  await loginPage.login('admin@enterprise.local', 'admin123!');
  await loginPage.waitForLoginComplete();
});
```

### Available Page Objects
- `LoginPage` - Login page interactions
- `DashboardPage` - Dashboard page interactions
- More page objects can be added in `ui/pages/`

### Authentication

Tests use stored authentication state for efficiency:

```typescript
// Auth setup runs once before all tests
// Stored in fixtures/.auth/user.json
```

### Test Organization

Tests are organized by feature:
- `auth/` - Authentication flows
- `core/` - Dashboard, settings, logs
- `rbac/` - Role-based access control
- `plugins/` - Plugin-specific features
- `workflows/` - End-to-end workflows

## API Testing

### Test Helpers

```typescript
import { authenticatedFetch, loginAsAdmin } from '../../helpers/auth-helper';

test('should get current user', async () => {
  const response = await authenticatedFetch('/auth/me');
  expect(response.status).toBe(200);
});
```

### Available Helpers
- `getBaseUrl()` - Get test server URL
- `loginAsAdmin()` - Login as admin user
- `loginAsUser()` - Login as specific user
- `authenticatedFetch()` - Make authenticated requests

### Test Organization

API tests mirror the API structure:
- `auth/` - Authentication endpoints
- `core/` - Core API endpoints
- `plugins/` - Plugin API endpoints
- `integration/` - Cross-feature integration tests

## Writing Tests

### UI Test Example

```typescript
import { test, expect } from '@playwright/test';
import { DashboardPage } from '../../pages/DashboardPage';

test.describe('Dashboard', () => {
  test('should display KPI cards', async ({ page }) => {
    const dashboardPage = new DashboardPage(page);
    await dashboardPage.goto();
    await dashboardPage.waitForLoad();
    
    await expect(dashboardPage.page.locator('text=Failed Automations')).toBeVisible();
  });
});
```

### API Test Example

```typescript
import { describe, it, expect } from 'vitest';
import { authenticatedFetch } from '../../helpers/auth-helper';

describe('Incident Management API', () => {
  it('should create incident', async () => {
    const response = await authenticatedFetch('/plugin/incident-management/incidents', {
      method: 'POST',
      body: JSON.stringify({
        title: 'Test Incident',
        description: 'Test description',
        severity: 'high',
      }),
    });

    expect(response.status).toBe(201);
  });
});
```

### Best Practices

1. **Use Page Objects:** Encapsulate page interactions in page objects
2. **Keep Tests Independent:** Each test should be able to run alone
3. **Use Descriptive Names:** Test names should clearly describe what they test
4. **Handle Async Operations:** Always wait for async operations to complete
5. **Clean Up Test Data:** Clean up any data created during tests
6. **Use Fixtures:** Leverage Playwright fixtures for common setup

## CI/CD Integration

### GitHub Actions

Add to `.github/workflows/e2e-tests.yml`:

```yaml
name: E2E Tests

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  api-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: cd e2e/api && npm test

  ui-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: cd e2e/ui && npm install
      - run: cd e2e/ui && npx playwright install --with-deps
      - run: cd e2e/ui && npm test
```

## Troubleshooting

### Common Issues

**Tests fail with "Cannot find module"**
- Run `npm install` in the respective test directory
- Ensure TypeScript is configured correctly

**Playwright browsers not installed**
```bash
cd e2e/ui
npx playwright install
```

**API tests fail to connect**
- Ensure API server is running on port 3001
- Check `TEST_BASE_URL` environment variable

**Authentication fails**
- Verify test user credentials in `helpers/test-server.ts`
- Check database is initialized with seed data

**Tests timeout**
- Increase timeout in configuration files
- Check if application is running and accessible

### Debug Mode

**UI Tests:**
```bash
cd e2e/ui
npm run test:debug
```

**API Tests:**
```bash
cd e2e/api
npm run test:watch
```

### Getting Help

1. Check test logs and error messages
2. Review QA test procedures in `docs/qa-test-procedures.md`
3. Consult development team for application-specific issues

## Contributing

When adding new tests:
1. Follow existing test structure and naming conventions
2. Add page objects for new UI pages
3. Update QA documentation if adding manual test procedures
4. Ensure tests are independent and can run in any order
5. Add appropriate assertions and error handling

## Resources

- [Playwright Documentation](https://playwright.dev/)
- [Vitest Documentation](https://vitest.dev/)
- [QA Test Procedures](./docs/qa-test-procedures.md)
