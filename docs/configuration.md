# Configuration Model

## Goal

Support two runtime modes:
- `.env` only
- DB-backed config override

Profiles are supported via `CONFIG_PROFILE` and `CONFIG_PROFILES`.
Each profile keeps an isolated DB patch namespace.

## Precedence

1. Load base config from `.env`.
2. If `ENABLE_DB_CONFIG=false`, stop and use `.env`.
3. If `ENABLE_DB_CONFIG=true`, load patch from DB.
4. If DB patch has `dbConfigEnabled=false`, use `.env`.
5. Otherwise merge DB patch over `.env`.

Result is exposed by:
- `GET /config/public` (optional `?profile=<key>`)
- `GET /config/admin` (admin only, optional `?profile=<key>`)
- `GET /config/admin/export` (admin only, optional `?profile=<key>`)

## Write Flow

- Admin UI writes config via `PUT /config/admin` (optional `?profile=<key>`).
- Admin UI/import flow writes config via `POST /config/admin/import` (optional `?profile=<key>`).
- API stores patch in sqlite table `app_settings` under key `runtime_config_patch:<profile>`.
- For backward compatibility, `default` profile reads legacy key `runtime_config_patch` if needed.
- If `ALLOW_CONFIG_WRITES=false`, writes are rejected.

## Notes

  - Local development defaults:
  - Frontend (Vite): `http://localhost:4173`
  - API (Express): `http://localhost:3001`
  - `apps/web` dev server binds `0.0.0.0` on port `4173` with `--strictPort` for remote/container compatibility.
  - If `4173` is already occupied, `npm run dev:all` fails fast instead of silently moving to another port.
  - Optional in-app QA docs page: set `VITE_ENABLE_MANUAL_TEST_DOCS=true` to show `Manual Testing` under Documentation.
  - Optional QA AI mode UI: set `VITE_QA_RUNNER_AI_ENABLED=true` to show the AI Mode panel in QA Runner.
  - Backend QA runner API plugin toggle: `QA_RUNNER_ENABLED=true`.
  - QA AI mode toggles: `QA_RUNNER_AI_ENABLED=true`, `QA_RUNNER_PLAYWRIGHT_UI_ENABLED=true`.
  - When `QA_RUNNER_PLAYWRIGHT_UI_ENABLED=false`, AI Playwright bridge endpoints are disabled (`/runs/:runId/ai/prepare`, `/runs/:runId/ai/execute`, and execution status route).
  - QA AI execute runner mode: `QA_RUNNER_PLAYWRIGHT_EXECUTION_MODE=stub|shell`, timeout `QA_RUNNER_PLAYWRIGHT_TIMEOUT_MS=120000`, optional monorepo command root `QA_RUNNER_WORKSPACE_ROOT=/abs/path/to/repo`.
  - QA Runner AI Mode UI now shows execution diagnostics and healing activity in-run:
    - Classifies failures (`infrastructure`, `selector`, `timing`, `assertion`, `permission`, `unknown`).
    - Shows whether auto-fix is supported for the detected class.
    - Summarizes applied fix proposals and affected file paths so users can see what changed.
    - Infrastructure failures are surfaced with actionable guidance and are not auto-edited.
  - QA AI manual checklist execution (Playwright-driven step runner):
    - Endpoint: `POST /plugin/qa/runs/:runId/ai/execute`
    - Purpose: Execute markdown checklist steps in a run and auto-mark steps pass/fail.
    - Runner command always enforces explicit config: `--config=playwright.config.ts`
    - Playwright UI link target for watch-only panel: `QA_RUNNER_PLAYWRIGHT_UI_URL` (default `http://127.0.0.1:9323`)
    - Credentials for AI-driven login steps: `E2E_EMAIL`, `E2E_PASSWORD`
    - Headless Linux support: when `DISPLAY` is missing, Playwright UI is wrapped with `xvfb-run -a` automatically (requires `xvfb-run` installed).
  - Intelligent review metadata labels (persisted with generated suggestions): `QA_RUNNER_SUGGESTION_PROVIDER`, `QA_RUNNER_SUGGESTION_MODEL`, `QA_RUNNER_SUGGESTION_MODE=heuristic|llm|hybrid`.
  - Optional unattended alert-only automation scheduler:
    - `QA_RUNNER_SCHEDULE_ALERT_ONLY_ENABLED=true|false` (default `false`)
    - `QA_RUNNER_SCHEDULE_ALERT_ONLY_INTERVAL_MS=3600000` (minimum 60000)
    - `QA_RUNNER_SCHEDULE_ALERT_ONLY_MAX_ITERATIONS=15`
    - `QA_RUNNER_SCHEDULE_ALERT_ONLY_ACTOR_ID=qa-scheduler`
  - Optional manual QA report webhook on run finalize:
    - `QA_RUNNER_MANUAL_REPORT_WEBHOOK_ENABLED=true|false` (default `false`)
    - `QA_RUNNER_MANUAL_REPORT_WEBHOOK_EVENT=qa.manual.report.ready`
    - When enabled, QA runner emits webhook event payload with full manual run report data via the webhooks plugin.
  - QA evidence storage strategy: `QA_RUNNER_EVIDENCE_STORAGE_MODE=metadata_only` (raw binary/data URI evidence uploads are intentionally rejected; store reference URIs only).
  - QA execution isolation strategy: `QA_RUNNER_EXECUTION_ISOLATION_MODE=local_worker` (QA commands run in the same application host process context).
  - QA data scope strategy: `QA_RUNNER_DATA_SCOPE_MODE=global` (QA runs/suites are global, not profile-partitioned).
  - QA manual suites source: set `QA_RUNNER_CASES_DIR` (default `docs/qa-cases`). QA runner auto-loads all markdown files matching `YYYY-MM-DD__feature-name.md` (excluding `archive/`), and creates suites/cases from those files.
  - Manual Testing UI supports suite duplication: `Duplicate Suite (Today)` creates a new suite dated with the duplication day and resets checklist completion fields.
  - Manual Testing UI supports lifecycle actions for markdown suites: `Archive Suite` moves source files to `docs/qa-cases/archive/`; `Delete Suite Permanently` removes source files. Active runs block archive/delete.
  - Archived markdown suites can be restored from the Manual Testing `Archived suites` panel.
  - Manual Testing shows a markdown validation report (errors/warnings with file and line) sourced from `GET /plugin/qa/suites/validation`.
  - Markdown write operations use file-level lock files (`.qa.lock`) and return HTTP `409` if a suite file is currently busy.
  - Public QA skill source is versioned in `tools/skills/qa-implementation/`; install locally with `npm run setup:qa-skill`.
  - Minimal markdown suite template:
    - `# <suite title>`
    - `feature: <feature-slug>`
    - `date: YYYY-MM-DD`
    - `## [<case-key>] <case title>`
    - `- Priority: low|medium|high|critical`
    - `- Status: not_started|in_progress|passed|failed|blocked`
    - `- Tester:`
    - `- CompletedAt:`
    - `- Use Case: ...`
    - `- Expected: ...`
    - `- Notes:`
    - `- FailureReason:`
    - `### Steps`
    - `- [ ] Step text`
  - Manual case validation enforces required instruction blocks in steps:
    - functional flow action (`navigate/open/click/submit/fill`)
    - browser console check
    - network/API check
    - explicit expected-result verification (`verify/assert/expect`)
  - Playwright run credentials: set `E2E_EMAIL` and `E2E_PASSWORD` to a dedicated test account so e2e logout/session actions do not impact your main interactive admin session.
- API performs fail-fast startup validation for core env/runtime values (URLs, profile wiring, TTL/rate-limit/audit numeric bounds, port range).
- Invalid startup config prevents boot and reports all validation errors in one message.
- API runs startup secret validation policy (`SECRET_VALIDATION_MODE=off|warn|strict`) for direct auth password, OIDC client secret posture, and supabase service key presence.
- DB-backed config storage currently uses sqlite.
- `databaseProvider` in runtime config can be `sqlite`, `postgres`, or `supabase-direct`.
- Database connector profile encryption key (Database Explorer plugin): set `DB_CONNECTOR_ENCRYPTION_KEY` in production to avoid fallback dev-derived key material.
- Database connector pool idle timeout in milliseconds (Database Explorer plugin): set `DB_CONNECTOR_POOL_IDLE_MS` to control how long idle MySQL/Postgres pools remain open before cleanup (default 600000).
- Database connector query timeout in milliseconds (Database Explorer plugin): set `DB_CONNECTOR_QUERY_TIMEOUT_MS` to cap query duration (default 6000).
- Database connector retry count (Database Explorer plugin): set `DB_CONNECTOR_RETRY_MAX` to retry transient failures (default 1).
- Database connector metadata cache TTL in milliseconds (Database Explorer plugin): set `DB_CONNECTOR_METADATA_TTL_MS` for schema/table/column cache (default 15000).
- Database connector slow query threshold in milliseconds (Database Explorer plugin): set `DB_CONNECTOR_SLOW_QUERY_MS` to emit slow query logs (default 1200).
- Email provider secret encryption key: set `EMAIL_PROVIDER_ENCRYPTION_KEY` in production to avoid fallback dev-derived key material.
- API gateway provider secret encryption key: set `APIGW_SECRET_ENCRYPTION_KEY` in production to avoid fallback dev-derived key material.
- API gateway inventory cache TTL: `APIGW_CACHE_TTL_MS` (default `5000`, bounded to `500..60000`) for provider/gateway/api/subscription list caching.
- API gateway provider runtime controls:
  - `APIGW_PROVIDER_TIMEOUT_MS` (default `3000`)
  - `APIGW_PROVIDER_MAX_RETRIES` (default `1`)
  - `APIGW_PROVIDER_CIRCUIT_FAILURE_THRESHOLD` (default `5`)
  - `APIGW_PROVIDER_CIRCUIT_OPEN_MS` (default `60000`)
  - `APIGW_PUBLISH_MAX_CONCURRENCY` (default `2`)
- Workflow interop provider secret encryption key: set `INTEROP_SECRET_ENCRYPTION_KEY` in production to avoid fallback dev-derived key material.
- Workflow interop outbound delivery controls:
  - `INTEROP_OUTBOUND_DELIVERY_MODE=stub|http` (default `stub`)
  - `INTEROP_OUTBOUND_TIMEOUT_MS` (default `10000`, minimum `1000`)
  - `INTEROP_OUTBOUND_CIRCUIT_FAILURE_THRESHOLD` (default `5`) opens provider circuit after consecutive outbound failures
  - `INTEROP_OUTBOUND_CIRCUIT_OPEN_MS` (default `60000`) holds provider in short-circuit mode until cooldown expires
- Branding is part of runtime config (`branding.appName`, `logoUrl`, `primaryColor`, `navLabels.*`) and can be managed via Settings UI or `.env` defaults.
- Runtime payload includes `activeConfigProfile` and `availableConfigProfiles`.
- Rate limiting is environment-controlled via `RATE_LIMIT_*` variables (auth and admin route windows/thresholds).
- Structured request logging can be toggled with `HTTP_STRUCTURED_LOGS_ENABLED=true` (JSON lines to stdout).
- Prometheus-style metrics endpoint can be toggled with `HTTP_METRICS_ENABLED=true` (`GET /metrics`).
- Trace header propagation can be toggled with `HTTP_TRACE_HEADER_ENABLED=true` (`x-trace-id` response header).
- Optional app log external sink can be enabled with `APP_LOG_EXTERNAL_SINK_ENABLED=true` and configured using `APP_LOG_EXTERNAL_SINK_URL`, `APP_LOG_EXTERNAL_SINK_AUTH_TOKEN`, and `APP_LOG_EXTERNAL_SINK_TIMEOUT_MS`.
- AI workflow agentic guardrails are environment-controlled with:
  - `AI_WORKFLOWS_AGENTIC_MODE=disabled|bounded` (default `disabled`)
  - `AI_WORKFLOWS_AGENT_MIN_CONFIDENCE` (default `0.8`)
  - `AI_WORKFLOWS_REQUIRE_APPROVAL_FOR_HIGH_RISK=true|false` (default `true`)
- PDF export storage path: `PDF_STORAGE_PATH` (default `apps/api/data/exports`) for stored PDF artifacts.
- Plugin rollout toggles for staged enterprise enablement:
  - API: `ENABLE_PLUGIN_DATABASE_EXPLORER`, `ENABLE_PLUGIN_API_GATEWAY_MANAGER`, `ENABLE_PLUGIN_WORKFLOW_INTEROP`, `ENABLE_PLUGIN_DISCOVERY_STUDIO`, `ENABLE_PLUGIN_EMAIL_PROVIDER`, `ENABLE_PLUGIN_PDF_GENERATOR` (`true|false`, default `true`)
  - Web: `VITE_ENABLE_PLUGIN_DATABASE_EXPLORER`, `VITE_ENABLE_PLUGIN_API_GATEWAY_MANAGER`, `VITE_ENABLE_PLUGIN_WORKFLOW_INTEROP`, `VITE_ENABLE_PLUGIN_DISCOVERY_STUDIO`, `VITE_ENABLE_PLUGIN_EMAIL_PROVIDER` (`true|false`, default `true`)
- Use `.env.example` as the canonical environment variable reference with inline explanations.
- Use `.env.oidc.example` / `.env.saml.example` for copy-ready auth-specific bootstrap templates.
