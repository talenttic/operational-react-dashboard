# CI And Branch Protection

## Workflow In Repo

GitHub Actions workflow:
- `.github/workflows/ci.yml`

Runs on:
- `pull_request`
- `push` to `main`/`master`

Checks:
- core path guardrail (`apps/*/src/core/**` edits blocked in CI)
- architecture conformance checks (`npm run check:conformance`)
  - no TS/TSX + JS sibling drift in source directories
  - restricted direct plugin-to-plugin imports in API custom plugins
- `npm run lint`
- `npm run typecheck`
- `npm run test -w @enterprise/api`
- `npm run test -w @enterprise/web`
- `qa-runner` job (optional, gated by `QA_RUNNER_ENABLED` repo variable)

## Enforce Required Status Checks

In GitHub repository settings:

1. Go to `Settings` -> `Branches`.
2. Create or edit branch protection rule for `main` (and/or `master`).
3. Enable:
   - `Require a pull request before merging`
   - `Require status checks to pass before merging`
4. Add required checks:
   - `core-guardrail` (blocks direct edits to `apps/api/src/core/*` and `apps/web/src/core/*`)
   - `quality` (job name from `.github/workflows/ci.yml`)
5. Optional but recommended:
   - `Require branches to be up to date before merging`
   - `Require conversation resolution before merging`
   - `Require linear history`
   - `Restrict who can push to matching branches`

## Local Pre-PR Command

Run locally before opening PR:

```bash
npm run check:conformance
npm run lint
npm run typecheck
npm run test -w @enterprise/api
npm run test -w @enterprise/web
```

## Core Edit Guardrail

CI blocks PRs and pushes that edit:
- `apps/api/src/core/*`
- `apps/web/src/core/*`

For project-specific behavior, use:
- `apps/api/src/custom/*`
- `apps/web/src/custom/*`

## Future Quality Gates

When frontend/backend test suites expand, add them to the same workflow:
- web unit/integration tests
- api unit tests
- lint checks
- e2e smoke checks

## QA Runner CI Job

The `qa-runner` job is disabled by default and only runs when the repository variable `QA_RUNNER_ENABLED` is set to `true`. When enabled, it:
- Generates QA artifacts (`npm run qa:generate:ci`)
- Runs QA tests (`npm run qa:test`)
- Generates a report (`npm run qa:report`)
- Uploads generated artifacts and reports
