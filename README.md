# Refine Enterprise Dashboard

Monorepo scaffold with:
- React + Refine frontend (`apps/web`)
- Express API (`apps/api`)
- Shared contracts (`packages/shared`)

## Implemented

- Dynamic login screen powered by runtime config.
- Auth modes: `direct`, `oidc`, `saml` (OIDC/SAML start endpoints included).
- Protected routes: dashboard, workflows, logs, settings, admin.
- Admin settings page that updates runtime config.
- Branding settings surface (app name/logo/primary color/nav labels) in runtime config.
- Config precedence:
  - If DB config is enabled and not disabled in DB: DB override mode.
  - Otherwise: `.env` mode.
- SQLite-backed config store for runtime config patch data.
- Database provider selection in config: `sqlite`, `postgres`, `supabase-direct`.

## Quick Start

```bash
npm run bootstrap
```

Equivalent manual setup:

```bash
npm install
npm run db:migrate
npm run seed
npm run dev:all
```

Or run separately:

```bash
npm run dev:api
npm run dev:web
```

- Web: `http://localhost:4173`
- API: `http://localhost:3001`

Run API auth integration tests:

```bash
npm run test -w @enterprise/api
```

Seed baseline users and RBAC assignments:

```bash
npm run seed
```

Apply database schema migrations:

```bash
npm run db:migrate
```

Rollback database to latest backup snapshot:

```bash
npm run db:rollback
```

Bootstrap options:
- `npm run bootstrap -- --skip-install`
- `npm run bootstrap -- --skip-migrate`
- `npm run bootstrap -- --skip-seed`
- `npm run bootstrap -- --force-install`

Run the same quality gates used in CI:

```bash
npm run lint
npm run typecheck
npm run test -w @enterprise/api
npm run test -w @enterprise/web
```

Release helpers:

```bash
npm run release:check
npm run release:tag -- v1
```

Generate a new custom module scaffold:

```bash
npm run create:module -- incident-center
npm run create:plugin -- approvals
npm run create:plugin -- approvals --inactive --resource-name approvals_queue
npm run create:plugin -- approvals --target package
npm run create:module -- incident-center --target package
```

Run a sample pipeline quickly (after login and copying your bearer token):

```bash
curl "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af" \
  -H "Authorization: Bearer <token>"

curl "http://localhost:3001/plugin/campaign-pipelines/samples/presets" \
  -H "Authorization: Bearer <token>"

curl "http://localhost:3001/plugin/campaign-pipelines/samples/presets/campaign-launch" \
  -H "Authorization: Bearer <token>"

curl "http://localhost:3001/plugin/campaign-pipelines/samples/runs?limit=10&sampleId=sample-campaign-stage-af" \
  -H "Authorization: Bearer <token>"

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/bootstrap" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json"

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/run" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"triggerType":"manual"}'

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/presets/incident-response/run" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"triggerType":"manual"}'

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/presets/campaign-launch/run-with-qa" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"triggerType":"manual","qaSelectedTestTypes":["ui_functional","integration_e2e"]}'

curl -X POST "http://localhost:3001/plugin/campaign-pipelines/samples/sample-campaign-stage-af/run" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "triggerType":"webhook",
    "integrations":{
      "notifications":{"enabled":true,"channel":"ops_feed","topic":"campaign.override"},
      "cron":null
    },
    "payload":{
      "campaignId":"cmp_live_uk_q2",
      "approvalDecision":"approve"
    }
  }'
```

Default direct-login credentials:
- email: `admin@enterprise.local`
- password: `admin123!`

Default sample users created by `npm run seed` (unless disabled):
- operator: `operator@enterprise.local` / `operator123!` (RBAC role `user`)
- viewer: `viewer@enterprise.local` / `viewer123!` (RBAC role `viewer`)

## QA Suite Setup

This repo includes a public, versioned QA skill and manual QA markdown workflow.

### 1. Setup the repo

```bash
npm run bootstrap
npm run dev:all
```

For QA pages, ensure these are set in `.env`:

```bash
VITE_ENABLE_MANUAL_TEST_DOCS=true
VITE_QA_RUNNER_AI_ENABLED=true
QA_RUNNER_ENABLED=true
QA_RUNNER_CASES_DIR=docs/qa-cases
```

Playwright local execution policy (default):
- Reuse your already running app/API servers.
- Do not auto-start dedicated Playwright web servers unless explicitly enabled.

Optional overrides:

```bash
# Enable Playwright-managed servers (off by default)
PW_MANAGED_WEBSERVERS=true

# When managed servers are enabled, reuse existing instances if present (default true)
PW_REUSE_EXISTING_SERVER=true

# Optional target URLs/ports for E2E runs
BASE_URL=http://localhost:4173
E2E_API_URL=http://localhost:4301
E2E_WEB_PORT=4173
E2E_API_PORT=4301
```

### 2. Setup skills

Canonical skill source in repo:

- `tools/skills/qa-implementation/`

Install into your Codex skills directory:

```bash
npm run setup:qa-skill
```

This copies the skill to `$CODEX_HOME/skills/qa-implementation` (or `~/.codex/skills/qa-implementation`).

### 3. Use the skill

Prompt pattern:

```text
Use qa-implementation workflow for this feature: <feature-name>, routes: <routes>, acceptance criteria: <criteria>, risk types: <types>.
```

Expected outputs:

1. Manual suite markdown in the private documentation repo under `docs/qa-cases/YYYY-MM-DD__feature-slug.md`
2. Playwright POM/spec scaffolds when automation is requested
3. Required `data-testid` hooks for changed UI controls

### 4. Manual markdown file format (`.md`)

Create files under the private docs repo `docs/qa-cases/` with naming:

```text
YYYY-MM-DD__feature-slug.md
```

Minimal template:

```md
# <Suite Name>
feature: <feature-slug>
date: YYYY-MM-DD
run_status:
run_tester:
run_completed_at:
run_notes:

## [<case-key>] <Case Title>
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: <who does what>
- Expected: <observable expected outcome>
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: execute the primary user path end-to-end
- [ ] Console check: verify no browser console errors during flow
- [ ] Network/API check: verify no failed API calls for required endpoints
- [ ] Expected result verification: assert final UI/backend state matches expected
```

## Config Files

Use `.env` in repo root (or exported env vars). Key variables:

```bash
PORT=3001
TEMPLATE_MODE=true
ENABLE_DB_CONFIG=true
ALLOW_CONFIG_WRITES=true
CONFIG_PROFILE=default
CONFIG_PROFILES=default,staging,production
SESSION_TTL_MINUTES=480
SECRET_VALIDATION_MODE=warn
SESSION_COOKIE_NAME=enterprise_session
SESSION_CSRF_COOKIE_NAME=enterprise_csrf
SESSION_CSRF_BYPASS_TOKENS=
SESSION_COOKIE_SECURE=false
SESSION_COOKIE_SAMESITE=lax
RATE_LIMIT_ENABLED=true
RATE_LIMIT_AUTH_MAX=30
RATE_LIMIT_AUTH_WINDOW_MS=60000
RATE_LIMIT_ADMIN_MAX=120
RATE_LIMIT_ADMIN_WINDOW_MS=60000
RBAC_AUDIT_PURGE_ENABLED=true
RBAC_AUDIT_RETENTION_DAYS=90
RBAC_AUDIT_PURGE_INTERVAL_MINUTES=60
DATABASE_PROVIDER=sqlite
SQLITE_PATH=apps/api/data/app.sqlite
DB_BACKUP_DIR=apps/api/data/backups

AUTH_PROVIDERS=direct
DIRECT_AUTH_EMAIL=admin@enterprise.local
DIRECT_AUTH_PASSWORD=admin123!
DIRECT_AUTH_NAME=Enterprise Admin
DIRECT_AUTH_ROLE=admin

OIDC_DISCOVERY_URL=
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=
OIDC_REDIRECT_URI=http://localhost:3001/auth/oidc/callback
OIDC_SCOPES=openid profile email
OIDC_ADMIN_EMAILS=
OIDC_ROLE_CLAIMS=role,roles,groups
OIDC_ADMIN_ROLE_VALUES=admin
OIDC_POST_LOGIN_REDIRECT_URL=http://localhost:4173/login
SAML_ENTRY_POINT=
SAML_ENTITY_ID=
SAML_AUDIENCE=
SAML_IDP_ISSUER=
SAML_CALLBACK_URL=http://localhost:3001/auth/saml/acs
SAML_ACCEPTED_CLOCK_SKEW_MS=60000
SAML_MAX_ASSERTION_AGE_MS=300000
SAML_IDP_CERT=
SAML_IDP_CERT_PATH=
SAML_TRUST_PROXY_ASSERTION=false
SAML_ALLOW_UNSIGNED_ASSERTION=false
SAML_ADMIN_EMAILS=
SAML_ROLE_ATTRIBUTES=role,roles,http://schemas.microsoft.com/ws/2008/06/identity/claims/role
SAML_ADMIN_ROLE_VALUES=admin
SAML_POST_LOGIN_REDIRECT_URL=http://localhost:4173/login

BRANDING_APP_NAME=Admin Console
BRANDING_LOGO_URL=
BRANDING_PRIMARY_COLOR=#0f766e
BRANDING_NAV_DASHBOARD=Dashboard
BRANDING_NAV_WORKFLOWS=Workflows
BRANDING_NAV_LOGS=Logs
BRANDING_NAV_SETTINGS=Settings
BRANDING_NAV_ADMIN=Admin
BRANDING_NAV_AUTH_DIAGNOSTICS=Auth
BRANDING_NAV_RBAC=RBAC
BRANDING_NAV_RBAC_AUDIT=RBAC Audit

WEB_URL=http://localhost:4173
API_PUBLIC_URL=http://localhost:3001
VITE_TEMPLATE_MODE=true

POSTGRES_URL=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

SEED_SAMPLE_USERS=true
SEED_OPERATOR_EMAIL=operator@enterprise.local
SEED_OPERATOR_PASSWORD=operator123!
SEED_OPERATOR_NAME=Enterprise Operator
SEED_VIEWER_EMAIL=viewer@enterprise.local
SEED_VIEWER_PASSWORD=viewer123!
SEED_VIEWER_NAME=Enterprise Viewer
```

Environment reference:
- `ENABLE_DB_CONFIG`: enables DB patch overrides on top of `.env`.
- `ALLOW_CONFIG_WRITES`: allows/disallows runtime config writes from admin APIs.
- `CONFIG_PROFILE`: active runtime config profile key for reads/writes.
- `CONFIG_PROFILES`: profile keys exposed in Settings profile selector.
- Startup is fail-fast on invalid core config values (port/URLs/profile wiring/session-rate/audit numeric bounds).
- `SESSION_TTL_MINUTES`: auth session token lifetime.
- `SECRET_VALIDATION_MODE`: startup secret policy (`off|warn|strict`).
- `SESSION_COOKIE_NAME`: cookie key for browser session auth.
- `SESSION_CSRF_COOKIE_NAME`: CSRF cookie key for double-submit protection.
- `SESSION_CSRF_BYPASS_TOKENS`: optional comma-separated trusted bypass tokens for internal cookie-auth clients.
  Use long random secrets and rotate them regularly (for example every 90 days).
- `SESSION_COOKIE_SECURE`: set true in HTTPS production.
- `SESSION_COOKIE_SAMESITE`: cookie same-site mode (`lax|strict|none`).
- `RATE_LIMIT_ENABLED`: enables/disables fixed-window rate limiting for auth/admin endpoints.
- `RATE_LIMIT_AUTH_MAX` / `RATE_LIMIT_AUTH_WINDOW_MS`: auth route rate-limit threshold and window.
- `RATE_LIMIT_ADMIN_MAX` / `RATE_LIMIT_ADMIN_WINDOW_MS`: admin/config/RBAC route rate-limit threshold and window.
- `RBAC_AUDIT_RETENTION_DAYS`: days to retain RBAC audit records in sqlite.
- `RBAC_AUDIT_PURGE_INTERVAL_MINUTES`: retention purge frequency.
- `RBAC_AUDIT_PURGE_ENABLED`: enables/disables scheduled audit retention purging.
- `APP_LOG_RETENTION_DAYS`: days to retain persisted app logs (`app_logs`).
- `APP_LOG_EXPORT_RETENTION_DAYS`: days to retain log export history events (`log_export_events`).
- `APP_LOG_PURGE_INTERVAL_MINUTES`: app log retention purge frequency.
- `APP_LOG_PURGE_ENABLED`: enables/disables scheduled app log retention purging.
- `APP_LOG_REDACTION_ENABLED`: redacts sensitive fields before persisting app logs.
- `AUTH_PROVIDERS`: enabled login providers (`direct,oidc,saml`).
- `TEMPLATE_MODE`: when true, bundled backend custom plugins are disabled for a clean template baseline.
- `DIRECT_AUTH_*`: bootstrap direct-login user upserted into sqlite.
- `BRANDING_*`: baseline branding defaults (app name, logo URL, primary color, nav labels).
- `DB_BACKUP_DIR`: backup location used by `db:migrate` and `db:rollback`.
- `SEED_SAMPLE_USERS`: include sample operator/viewer users during `npm run seed`.
- `SEED_OPERATOR_*` / `SEED_VIEWER_*`: sample user overrides used by `npm run seed`.
- `OIDC_*`: OIDC login/callback settings and role mapping hints.
- `OIDC_ROLE_CLAIMS`: comma-separated role claim keys (supports dot path segments).
- `OIDC_ADMIN_ROLE_VALUES`: role values that map an OIDC user to admin.
- `SAML_TRUST_PROXY_ASSERTION`: trusts upstream-validated SAML identity headers.
- `SAML_ALLOW_UNSIGNED_ASSERTION`: dev/testing-only direct SAMLResponse parsing.
- `SAML_IDP_CERT` / `SAML_IDP_CERT_PATH`: enables signed SAML response/assertion validation.
- `SAML_AUDIENCE` / `SAML_IDP_ISSUER`: expected audience/issuer checks for SAML assertions.
- `SAML_ACCEPTED_CLOCK_SKEW_MS` / `SAML_MAX_ASSERTION_AGE_MS`: SAML time-condition validation controls.
- `SAML_ADMIN_EMAILS`: comma-separated emails mapped to admin role on SAML login.
- `SAML_ROLE_ATTRIBUTES`: SAML attribute names used for role mapping.
- `SAML_ADMIN_ROLE_VALUES`: role values that map a SAML user to admin.
- `VITE_API_URL`: frontend API base URL.
- `VITE_TEMPLATE_MODE`: when true, bundled frontend custom plugins are hidden by default.
- `WEB_URL` / `API_PUBLIC_URL`: canonical URLs used for auth redirect defaults.

Copy-ready auth profiles:
- `.env.oidc.example`: OIDC-first setup with optional direct fallback.
- `.env.saml.example`: SAML-first setup with optional direct fallback.

Quick bootstrap:
```bash
cp .env.oidc.example .env
# or
cp .env.saml.example .env
```

Template release docs:
- `docs/starter-packs.md`
- `docs/clone-configure-deploy.md`

## Repo Layout

- `apps/web`: UI, login/settings/admin pages, plugin routes.
- `apps/api`: auth, config endpoints, logging, sqlite-backed config patch storage.
- `packages/shared`: shared TS contracts for auth/config/logging/plugins.
- `docs/`: public implementation and extension documentation.

Core/custom extension split:
- `apps/web/src/core/*`: upstream-owned baseline implementation.
- `apps/web/src/custom/*`: project-owned extensions and overrides.
- `apps/api/src/core/*`: upstream-owned API plugin definitions.
- `apps/api/src/custom/*`: project-owned API plugins.

Customization should be done in `custom/*` so core updates can be pulled without rewriting project code.

## Custom Module Generator

Use this command to scaffold a new custom module end-to-end:

```bash
npm run create:module -- <module-name> [--inactive] [--resource-name <value>]
```

Example:

```bash
npm run create:module -- billing-reports
npm run create:module -- billing-reports --inactive --resource-name billing_reports
```

The generator will:
- create `apps/web/src/custom/pages/<ModuleName>Page.tsx`
- create `apps/api/src/custom/plugins/<module-name>.ts`
- auto-register frontend plugin in `apps/web/src/custom/plugins/customPlugins.tsx`
- auto-register backend plugin in `apps/api/src/custom/plugins/customPlugins.ts`

## Custom Plugin Generator

Use this command to scaffold a plugin-oriented stub (frontend page + backend plugin route):

```bash
npm run create:plugin -- <plugin-name> [--inactive] [--resource-name <value>]
```

Example:

```bash
npm run create:plugin -- approvals
npm run create:plugin -- approvals --inactive --resource-name approvals_queue
```

Generator flags:
- `--inactive`: creates plugin/module with `status: "inactive"` so it is scaffolded but disabled by default.
- `--resource-name`: overrides the generated frontend resource key (letters, numbers, underscore).

## Upgrade-Safe Workflow

To keep custom code isolated while updating core:

1. Keep project-specific code in `apps/web/src/custom/*` and `apps/api/src/custom/*`.
2. Pull upstream core updates (`git pull` or rebase workflow).
3. Run validation:
   - `npm run typecheck`
   - `npm run build`
4. Resolve only integration-level issues; avoid moving custom code into `core/*`.
5. CI guardrail blocks direct edits in `apps/*/src/core/*`; keep project changes in `custom/*`.
6. Review compatibility notes in `CHANGELOG.md` and `docs/upgrade-notes.md` before merging.

## Included Custom Examples

- `custom-automations`
- `custom-incident-center`

## Useful Endpoints

- `GET /health`
- `GET /database/status`
- `GET /metrics` (Prometheus format, can be disabled via env)
- `GET /extensions/contracts`
- `GET /config/public`
- `GET /config/admin` (requires `settings:list`)
- `PUT /config/admin` (requires `settings:update`)
- `GET /config/admin/export` (requires `settings:list`)
- `POST /config/admin/import` (requires `settings:update`)
- `GET /plugins/status` (requires `plugins:list`)
- `PUT /plugins/status/:pluginId` (requires `plugins:update`)

Config profile query support:
- `GET /config/public?profile=<key>`
- `GET /config/admin?profile=<key>`
- `PUT /config/admin?profile=<key>`
- `GET /config/admin/export?profile=<key>`
- `POST /config/admin/import?profile=<key>`
- `POST /auth/login`
- `POST /auth/sso/start`
- `GET /auth/oidc/callback`
- `POST /auth/saml/acs`
- `GET /auth/diagnostics` (settings permission required)
- `GET /auth/me`
- `GET /auth/sessions` (requires `auth.sessions:list`)
- `POST /auth/logout`
- `POST /auth/logout` (`{ "allSessions": true }` to invalidate all user sessions)
- `POST /auth/sessions/:id/revoke` (requires `auth.sessions:update`)

Auth session model:
- API persists sessions in sqlite (`app_sessions`) with hashed tokens and revocation state.
- API sets HttpOnly session cookie on direct/SSO login callbacks.
- API enforces CSRF header validation for cookie-authenticated `POST/PUT/PATCH/DELETE` requests.
- CSRF bypass tokens (if configured) are accepted via `x-csrf-bypass-token` and each bypass is audit logged (`security.csrf.bypass`).
- `/auth/diagnostics` exposes non-sensitive CSRF bypass status (`enabled`, token count, weak token count).
- `/auth/diagnostics` exposes non-sensitive secret-validation status (`mode`, issue counts).
- `POST /auth/logout` revokes current session token.
- `POST /auth/logout` with `allSessions=true` revokes all active sessions for the user.
- `GET /logs` (requires `logs:list`)
- `GET /plugin/logging/export` (requires `logs:list`, query `format=csv|json`)
- `GET /plugin/logging/exports` (requires `logs:list`)
- `GET /plugin/logging/exports/all` (requires `logs.exports:list`)
- `GET /plugin/logging/saved-views` (requires `logs:list`)
- `POST /plugin/logging/saved-views` (requires `logs:list`)
- `DELETE /plugin/logging/saved-views/:id` (requires `logs:list`)
- `GET /plugin/logging/settings` (requires `logs:list`)
- `GET /plugin/logging/retention-preview` (requires `logs.settings:update`)
- `PUT /plugin/logging/settings` (requires `logs.settings:update`)
- `GET /rbac/audit` (requires `rbac.permissions:list`)
- `GET /rbac/audit?limit=100&action=...&actor=...&entity=...&from=...&to=...`

API envelope model:
- JSON object responses are wrapped with `ok`.
- Success responses include `ok: true` and existing payload keys (for example `data`, `user`, `token`).
- Error responses include:
  - `ok: false`
  - `error` (legacy string message)
  - `errorInfo` with structured fields: `code`, `message`, optional `details`.

RBAC UI routes:
- `/admin/rbac`
- `/admin/rbac/users`
- `/admin/rbac/files`
- `/admin/rbac/audit`

System plugin management routes:
- `/system/plugins` (requires `plugins:list`)
- plugin activation/deactivation actions require `plugins:update`

## Documentation
- Private documentation (internal) is hosted in:
```text
https://git.talenttic.com/talenttic_Tech_Hub/project_documentation.git
```
Path: `project_documentation/refine-react-dashboard/docs`

- In-app internal stakeholder briefing: open `/stakeholder-docs` (last sidebar section: `Documentation`).
- Stakeholder briefing source: `apps/web/src/pages/StakeholderDocsPage.tsx`.
- UI QA Manual Testing checklist: [`docs/plugin-checklist.md` → `UI Manual Testing Checklist (Step-by-Step)`](docs/plugin-checklist.md#ui-manual-testing-checklist-step-by-step).
- [Configuration](docs/configuration.md)
- [Database](docs/database.md)
- [Database Migrations](docs/database-migrations.md)
- [Auth](docs/auth.md)
- [API Route Authorization Matrix](docs/api-route-authz.md)
- [RBAC Audit](docs/rbac-audit.md)
- [Webhooks Plugin](docs/webhooks.md)
- [RBAC Recovery Runbook](docs/rbac-recovery.md)
- [Plugins](docs/plugins.md)
- [Core Plugin Checklist](docs/plugin-checklist.md)
- [CI and Branch Protection](docs/ci.md)
- [Upgrade Notes](docs/upgrade-notes.md)
- [Starter Packs](docs/starter-packs.md)
- [Clone Configure Deploy](docs/clone-configure-deploy.md)
