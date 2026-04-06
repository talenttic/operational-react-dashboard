# Enterprise Control Plane Template - Quick Start Guide

**Version**: 1.1  
**Last Updated**: 2026-04-04  
**Status**: Active

---

## Executive Summary

This guide gets a new user running in **< 10 minutes**.

**Target Audience**: Platform Admins (first-time setup)

---

## Prerequisites

### Required Software
- **Node.js**: v18.x or v20.x (LTS versions)
- **npm**: v9.x or v10.x
- **Git**: v2.x or higher

### Optional Software
- **Docker**: for PostgreSQL local environments
- **PostgreSQL**: for production-like setups

---

## Quick Start (5-10 Minutes)

### Step 1: Clone Repository

```bash
git clone <repository-url>
cd refine-react-dashboard
```

### Step 2: Bootstrap

```bash
npm run bootstrap
```

`bootstrap` does the following by default:
- installs dependencies (if needed)
- creates `.env` from `.env.example` (if missing)
- runs database migrations (`npm run db:migrate`)
- seeds baseline users/roles (`npm run seed`)

Optional flags:
- `npm run bootstrap -- --skip-install`
- `npm run bootstrap -- --skip-migrate`
- `npm run bootstrap -- --skip-seed`
- `npm run bootstrap -- --force-install`

### Step 3: Start Services

```bash
npm run dev:all
```

Default local URLs:
- API: `http://localhost:4301`
- Web: `http://localhost:4373`

### Step 4: Sign In

Open `http://localhost:4173` and sign in:
- **Email**: `admin@enterprise.local`
- **Password**: `admin123!`

Then rotate default credentials before sharing environments.

---

## Manual Setup (Alternative)

```bash
npm install
npm run db:migrate
npm run seed
npm run dev:all
```

Run services separately if needed:

```bash
npm run dev:api
npm run dev:web
```

---

## Docker Compose (Quick Local Setup)

```bash
cp .env.example .env
docker compose up
```

Default local URLs:
- API: `http://localhost:3001`
- Web: `http://localhost:4173`

Notes:
- The compose file uses `node:22` because the API uses `node:sqlite`.
- Data persists in a named volume (`api_data`) under `apps/api/data`.

---

## Environment Baseline

For most local setups:

```bash
cp .env.example .env
```

Use `.env.oidc.example` or `.env.saml.example` for SSO-specific setups.

Commonly adjusted values:
- `PORT=3001`
- `WEB_URL=http://localhost:4173`
- `API_PUBLIC_URL=http://localhost:3001`
- `DATABASE_PROVIDER=sqlite`
- `SQLITE_PATH=apps/api/data/app.sqlite`
- `AUTH_PROVIDERS=direct`

---

## Validation Checklist

After setup, verify:
- [ ] API responds at `GET http://localhost:3001/health`
- [ ] Web loads at `http://localhost:4173`
- [ ] Login works with seeded admin credentials
- [ ] Protected routes are accessible after login
- [ ] No startup errors in API or web terminal logs

Expected health response includes:
- `ok`
- `configSource`
- `databaseProvider`
- `databaseStatus`

---

## First Workflow and Pipeline (Developer Path)

Use this flow after first login to create a real campaign workflow and run a full A-F pipeline.

### Core app map (non-coder view)

- `/` (Dashboard): health and module overview
- `/system/plugins`: turn capabilities on/off
- `/workflows`: create campaign workflow instances and run executions
- `/plugins/campaign-pipelines`: run full campaign pipeline stages A-F
- `/plugins/ai-workflows`: optional AI analysis/orchestration
- `/logs`: troubleshooting and event visibility

### Step 1: Confirm access and plugins

1. Sign in as `admin@enterprise.local` unless your environment already has custom roles.
2. Open `/system/plugins` and confirm these plugins are active:
   - `campaign-pipelines`
   - `ai-workflow-orchestrator`
   - `integration-hub`
   - `approval-workflows` (optional but recommended for governed runs)
   - `policy-engine` (optional but recommended for governed runs)
3. If actions are disabled in UI, verify RBAC permissions include:
   - `campaign:list`
   - `campaign:create`
   - `campaign:update`
   - `aiworkflows:list`
   - `aiworkflows:create`

### Step 2: Create your first workflow

1. Open `/workflows`.
2. Click **Create Campaign Workflow** (top action button).
3. In **Campaign Workflow Builder**, choose profile `ARC Default` (or your target profile).
4. Enter a name and click **Create Workflow**.
5. Confirm the created workflow is selected in **Selected Workflow**.

### Step 3: Configure workflow integrations

1. In `/workflows`, open **Workflow Integrations**.
2. Start with card mode and configure:
   - Webhook path (example: `/hooks/trello`)
   - Notification channel (example: `trello_comment`)
   - Optional cron expression (example: `*/10 * * * *`)
   - Optional approval workflow ID
   - Optional policy rule ID
3. Click **Save Integrations**.

### Step 4: Execute a workflow run

1. In `/workflows`, open **Workflow Execution**.
2. Set trigger type (`manual`, `webhook`, or `cron`).
3. Provide payload JSON and click **Run Workflow**.
4. Review execution history and timeline events on the same page.

### Step 5: Run the full campaign pipeline (A-F)

1. Open `/plugins/campaign-pipelines`.
2. Run in order:
   - **Validate Brief** (Stage A)
   - **Evaluate Signals** and **Generate Concept** (Stage B)
   - **Dispatch Production** and **Execute Production** (Stage C)
   - **Create QA Review** and **QA Decision** (Stage D)
   - **Publish Distribution** (Stage E)
   - **Dashboard/Health checks + automation runs** (Stage F)
3. Use cards mode first; switch to JSON mode for exact payload control.

### How workflow and pipeline are connected

- A **workflow** is a record bound to a campaign profile (`campaign_pipeline_workflows`).
- A **pipeline profile** provides runtime rules/settings (`campaign_pipeline_profiles` config).
- A **workflow run** executes using current profile + integration bindings and writes execution/events.
- `/workflows` is a control surface for creating/running workflow records.
- `/plugins/campaign-pipelines` is the detailed operational surface for end-to-end stage execution.
- `/plugins/ai-workflows` is a separate AI orchestration surface (brief analysis and AI run orchestration).

### Recommended first integration set

- Minimum:
  - campaign-pipelines + integration-hub + notifications
- Production-like:
  - add approval-workflows + policy-engine for gate checks
  - add cronjobs for scheduled runs
  - add queue-ops for retry/recovery operations
  - add rag-knowledge for retrieval-assisted concept generation

### End-to-end execution possibilities

Use one of these paths depending on your goal:

1. UI-only E2E
   - create campaign workflow in `/workflows`
   - run workflow execution in `/workflows`
   - complete stages A-F in `/plugins/campaign-pipelines`
2. API-only E2E
   - bootstrap sample workflow from `/plugin/campaign-pipelines/samples/:sampleId/bootstrap`
   - run sample from `/plugin/campaign-pipelines/samples/:sampleId/run`
   - inspect run timeline from `/plugin/campaign-pipelines/samples/runs`
3. Governed E2E
   - include `approval-workflows` + `policy-engine` + `notifications`
   - use `queue-ops` + `cronjobs` for retries/scheduling
   - publish and verify evidence via compliance-related views

### Create workflow vs create pipeline (important distinction)

- **Create workflow (UI/API)**: create a campaign workflow instance record bound to a profile.
- **Use pipeline (UI/API)**: execute the existing campaign A-F pipeline using profile/integration config.
- **Create new pipeline type (code/plugin)**: build a new plugin/module when you need different domain stages/logic.

Detailed example blueprints:
- In-app page: `/developer-docs/examples`
- Includes example campaign pipeline and workflow compositions with plugin/integration sets.

### When coding is required vs not required

- No coding required:
  - create workflow instances
  - configure integrations
  - execute existing campaign pipelines
  - run E2E through UI or API
- Coding required:
  - introduce a new workflow/pipeline domain
  - change platform capabilities beyond current plugin contracts

---

## Troubleshooting

### Port In Use

```bash
lsof -i :3001
lsof -i :4173
```

Change ports in env if needed:
- API: `PORT=<new-port>`
- Web: update `apps/web/package.json` dev port only if you explicitly need a different fixed port.

### Dependency Issues

```bash
rm -rf node_modules package-lock.json
npm install
```

### Database Initialization Issues

```bash
npm run db:migrate
npm run seed
```

---

## Common Commands

```bash
# Development
npm run dev:all
npm run dev:api
npm run dev:web

# Database
npm run db:migrate
npm run db:rollback
npm run seed

# Quality gates
npm run lint
npm run typecheck
npm run test -w @enterprise/api
npm run test -w @enterprise/web

# Build
npm run build
```

---

## References

- Configuration: `/docs/configuration.md`
- Authentication: `/docs/auth.md`
- RBAC and audit: `/docs/rbac-audit.md`
- Plugins: `/docs/plugins.md`
- Campaign workflow architecture: `/docs/workflow-pipelines/arc-campaign-workflow.md`
- CI gates: `/docs/ci.md`
