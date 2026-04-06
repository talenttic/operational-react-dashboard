# Core Plugin Implementation Checklist

Goal: provide implementation-ready plugin blueprints for enterprise-grade extensions.

## Design Principle: Thin Plugins

- [ ] Keep plugins thin and composable: validate input, enforce RBAC, emit events, dispatch to bounded services.
- [ ] Avoid heavy side effects directly inside plugin route handlers.
- [ ] Put long-running logic in workflow/worker services with retries and idempotency keys.
- [ ] Prefer event-driven communication between plugins over direct plugin-to-plugin imports.

## Shared Plugin Standards (Apply to Every Plugin)

- [ ] Register frontend plugin in `apps/web/src/custom/plugins/customPlugins.tsx`.
- [ ] Register backend plugin in `apps/api/src/custom/plugins/customPlugins.ts`.
- [ ] Declare plugin dependencies in metadata (`dependencies`) and keep them vendor-neutral.
- [ ] Enforce dependency guardrails on plugin status API updates (activate requires deps; deactivate blocked by active dependents).
- [ ] Define route-level permission keys (`resource:action`) in API RBAC seed list.
- [ ] Add API middleware guards with `context.guards.permission("<key>")`.
- [ ] Add request body validation with `context.validateBody(...)`.
- [ ] Add activity audit events for create/update/delete/execute actions.
- [ ] Add retention policy implications (logs, history, payloads) to docs.
- [ ] Add integration tests for deny/allow authorization behavior.
- [ ] Add contract tests for response payload shape.
- [ ] Add frontend empty/loading/error states and role-aware action controls.
- [ ] Show dependency relationships in plugin information UI (standalone vs depends-on list).

## Shared Interaction Contracts (Apply to Every Workflow-Capable Plugin)

- [ ] Publish plugin capabilities:
  - [ ] `triggers[]` with input schema.
  - [ ] `actions[]` with input/output schema.
  - [ ] `healthChecks[]` with expected readiness semantics.
  - [ ] `settingsSchema` (configurable without code edits).
- [ ] Ensure actions are idempotent when retried using correlation/idempotency keys.
- [ ] Emit standardized run events (`trigger.received`, `step.started`, `step.completed`, `step.failed`, `run.completed`).
- [ ] Keep workflow logic in workflow engine/state machine, not inside connector plugins.
- [ ] Keep environment/project specifics in pipeline profile bindings, not in workflow definitions.
- [ ] Support policy and approval gates as first-class interceptors for high-risk actions.
- [ ] Add adapter hooks for external orchestrators (for example n8n) while preserving local run/audit source of truth.

## Shared UX Navigation Standard (Apply to Every Plugin)

- [ ] Add plugin-local section navigation with icon buttons: `Overview`, `Settings`, `App Info`.
- [ ] Add section routes for every plugin:
  - [ ] `<plugin-base-route>`
  - [ ] `<plugin-base-route>/settings`
  - [ ] `<plugin-base-route>/info`
- [ ] In `Settings`, explain controls in plain language with one icon per setting group.
- [ ] In `App Info`, document plugin purpose, standalone vs integrated mode, supported integrations, and example usage.

## Priority Tiers (Start Here)

### Tier 0: Operational Foundation (completed)
- [x] Logging Center Plugin
- [x] Data Retention & Lifecycle Plugin
- [x] Notification Center Plugin

### Tier 1: Enterprise Control Plane (implement first)
- [x] Incident Management Plugin
- [x] Approval Workflows Plugin
- [x] Policy Engine Plugin
- [x] Integration Hub Plugin

### Tier 2: Governance and Scale
- [x] Audit & Compliance Center Plugin
- [x] Secrets & Credential Health Plugin
- [x] Tenant / Environment Management Plugin
- [x] Change Management Plugin
- [x] Queue / Workflow Ops Plugin

### Tier 3: Advanced Automation
- [x] Cronjob Orchestrator Plugin
- [x] AI Workflow Orchestrator Plugin

## Immediate Execution Plan (Next 3 Plugins)

### A) Incident Management Plugin (Start Now)
- [x] Phase 1 API scaffold:
  - [x] Create plugin module + route registration (`/plugin/incidents`).
  - [x] Add sqlite tables: `incidents`, `incident_events`, `incident_comments`.
  - [x] Seed RBAC permissions: `incidents:list|create|update|assign|resolve`.
- [x] Phase 1 endpoints:
  - [x] `GET /plugin/incidents` (filters: status, severity, owner, overdue).
  - [x] `POST /plugin/incidents` (validate title/severity/owner/slaDueAt).
  - [x] `PUT /plugin/incidents/:id` (status/severity/summary updates).
  - [x] `POST /plugin/incidents/:id/assign`.
  - [x] `POST /plugin/incidents/:id/resolve`.
- [x] Phase 1 UI:
  - [x] Route `/plugins/incidents`.
  - [x] List + severity/status badges + overdue flag.
  - [x] Detail panel with timeline from `incident_events`.
- [x] Phase 1 tests:
  - [x] API allow/deny authz tests.
  - [x] Incident state transition validation tests.

### B) Approval Workflows Plugin (Immediately After Incidents)
- [x] Phase 1 API scaffold + tables (`approval_workflows`, `approval_requests`, `approval_decisions`, `approval_notifications`).
- [x] Implement approve/reject endpoints with strict state validation.
- [x] Add queue UI (`pending`, `mine`, `closed`) and approval drawer.
- [x] Add policy hook integration point (future link with Policy Engine).

### C) Policy Engine Plugin (Third)
- [x] Phase 1 deterministic rules engine only (no agentic execution).
- [x] `POST /plugin/policy-engine/evaluate` for dry-run gate checks.
- [x] Bind policies to high-risk actions (config writes, deploy, dispatch).
- [x] Enforce `allow|warn|deny|require_approval` outcomes.

---

## 1) Incident Management Plugin

### Scope
- [x] Incident CRUD with severity, status, owner, SLA due date.
- [x] Timeline/comments and state transitions.
- [x] Queue views: open, critical, overdue.

### Backend
- [x] Mount path: `/plugin/incidents`.
- [x] Endpoints:
  - [x] `GET /plugin/incidents`
  - [x] `POST /plugin/incidents`
  - [x] `PUT /plugin/incidents/:id`
  - [x] `POST /plugin/incidents/:id/assign`
  - [x] `POST /plugin/incidents/:id/resolve`
- [x] DB tables: `incidents`, `incident_events`, `incident_comments`.

### Permissions
- [x] `incidents:list`
- [x] `incidents:create`
- [x] `incidents:update`
- [x] `incidents:assign`
- [x] `incidents:resolve`

### Frontend
- [x] Routes: `/plugins/incidents`, `/plugins/incidents/:id`.
- [x] Board/list view + details panel + SLA indicators.

### Plugin UX Sections
- [x] Add section routes: `/plugins/incidents`, `/plugins/incidents/settings`, `/plugins/incidents/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] API authz deny/allow by permission.
- [x] State transition validation tests.
- [ ] Frontend role-based action visibility tests.

---

## 2) Approval Workflows Plugin

### Scope
- [x] Approval requests for risky actions (config changes, automation runs).
- [x] Multi-step approvals and approval history.

### Backend
- [x] Mount path: `/plugin/approval-workflows`.
- [ ] Endpoints:
  - [x] `GET /plugin/approval-workflows/requests`
  - [x] `POST /plugin/approval-workflows/requests`
  - [x] `POST /plugin/approval-workflows/requests/:id/decision` (`approve|reject`)
  - [x] `GET /plugin/approval-workflows/workflows`
  - [x] `POST /plugin/approval-workflows/workflows`
  - [x] `PUT /plugin/approval-workflows/workflows/:id`
- [x] DB tables: `approval_workflows`, `approval_requests`, `approval_decisions`, `approval_notifications`.

### Permissions
- [x] `approvals:list`
- [x] `approvals:read`
- [x] `approvals:create`
- [x] `approvals:update`
- [x] `approvals:request`
- [x] `approvals:decide`

### Frontend
- [x] Route: `/plugins/approval-workflows`.
- [x] Queue tabs: pending/mine/closed.
- [x] Approval detail drawer with timeline.

### Plugin UX Sections
- [x] Add section routes: `/plugins/approval-workflows`, `/plugins/approval-workflows/settings`, `/plugins/approval-workflows/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] Unauthorized approve/reject denied.
- [x] Valid approval chain behavior.
- [ ] UI disables actions without permission.

---

## 3) Audit & Compliance Center Plugin

### Scope
- [x] Unified audit explorer (auth/admin/rbac/plugin actions).
- [x] Compliance controls dashboard and export.

### Backend
- [x] Mount path: `/plugin/compliance`.
- [x] Endpoints:
  - [x] `GET /plugin/compliance/events`
  - [x] `GET /plugin/compliance/controls`
  - [x] `POST /plugin/compliance/reports/export`
- [x] DB table: `compliance_reports` (metadata and generated file refs).

### Permissions
- [x] `compliance:list`
- [x] `compliance:export`

### Frontend
- [x] Route: `/plugins/compliance`.
- [x] Filters, saved views, export actions.

### Plugin UX Sections
- [x] Add section routes: `/plugins/compliance`, `/plugins/compliance/settings`, `/plugins/compliance/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] Export endpoint authz tests.
- [x] Filter contract tests.

---

## 4) Secrets & Credential Health Plugin

### Scope
- [x] Track integration credential metadata (expiry/owner/rotation date).
- [x] Flag expiring or stale secrets.

### Backend
- [x] Mount path: `/plugin/credentials`.
- [x] Endpoints:
  - [x] `GET /plugin/credentials/health`
  - [x] `POST /plugin/credentials/items`
  - [x] `PUT /plugin/credentials/items/:id`
- [x] DB table: `credential_inventory` (metadata only, no secret value).

### Permissions
- [x] `credentials:list`
- [x] `credentials:update`

### Frontend
- [x] Route: `/plugins/credentials`.
- [x] Risk badges (expired, expires soon, stale rotation).

### Plugin UX Sections
- [x] Add section routes: `/plugins/credentials`, `/plugins/credentials/settings`, `/plugins/credentials/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] Metadata-only storage validation.
- [x] Expiry calculation tests.

---

## 5) Notification Center Plugin

### Scope
- [x] Alert routing rules by severity/event type.
- [x] Destination channels baseline (phase-1 webhook/default channel implementation).

### Backend
- [x] Mount path: `/plugin/notifications`.
- [ ] Endpoints:
  - [x] `GET /plugin/notifications/rules`
  - [x] `POST /plugin/notifications/rules`
  - [x] `PUT /plugin/notifications/rules/:id`
  - [x] `POST /plugin/notifications/test`
  - [x] `GET /plugin/notifications/deliveries`
- [x] DB tables: `notification_rules`, `notification_channels`, `notification_deliveries`.

### Permissions
- [x] `notifications:list`
- [x] `notifications:update`
- [x] `notifications:test`

### Frontend
- [x] Route: `/plugins/notifications`.
- [x] Rules builder + test-send action.
- [x] Delivery status history table.

### Plugin UX Sections
- [x] Add section routes: `/plugins/notifications`, `/plugins/notifications/settings`, `/plugins/notifications/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] Authz deny/allow tests (list/create).
- [x] Rule update and delivery history tests.
- [ ] Delivery retry behavior tests (phase-2 reliability enhancement).

---

## 6) Change Management Plugin

### Scope
- [x] Change request lifecycle (draft, submitted, approved, deployed).
- [x] Maintenance windows and risk score.

### Backend
- [x] Mount path: `/plugin/change-management`.
- [x] Endpoints:
  - [x] `GET /plugin/change-management/requests`
  - [x] `POST /plugin/change-management/requests`
  - [x] `POST /plugin/change-management/requests/:id/submit`
  - [x] `POST /plugin/change-management/requests/:id/deploy`
- [x] DB tables: `change_requests`, `change_windows`, `change_events`.

### Permissions
- [x] `changes:list`
- [x] `changes:create`
- [x] `changes:submit`
- [x] `changes:deploy`

### Frontend
- [x] Route: `/plugins/change-management`.
- [x] Calendar view for change windows.

### Plugin UX Sections
- [x] Add section routes: `/plugins/change-management`, `/plugins/change-management/settings`, `/plugins/change-management/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] State machine tests.
- [x] Deploy permission tests.

---

## 6A) Webhooks Plugin

### Scope
- [x] Outbound webhook endpoint management and delivery tracking.
- [x] Discord and generic provider support.

### Frontend
- [x] Routes: `/plugins/webhooks`, `/plugins/webhooks/settings`, `/plugins/webhooks/info`.
- [x] Left-side icon menu with `Overview`, `Settings`, `App Info`.
- [x] Settings section with icon-led simple explanations.
- [x] App info section with purpose, integration options, and example usage.

### Tests
- [ ] Add UI navigation tests for section switching (`overview/settings/info`).
- [ ] Add route tests for direct deep-links to settings/info.

---

## 7) Queue / Workflow Ops Plugin

### Scope
- [x] Operational control plane for queued workflow execution.
- [x] Queue health, backlog visibility, and failed-job recovery actions.

### Backend
- [x] Mount path: `/plugin/queue-ops`.
- [ ] Endpoints:
  - [x] `GET /plugin/queue-ops/health`
  - [x] `GET /plugin/queue-ops/jobs`
  - [x] `POST /plugin/queue-ops/queues/:queueName/pause`
  - [x] `POST /plugin/queue-ops/queues/:queueName/resume`
  - [x] `POST /plugin/queue-ops/jobs/:id/retry`
- [x] DB tables: `workflow_queue_jobs`, `workflow_queue_controls`.

### Permissions
- [x] `queues:list`
- [x] `queues:pause`
- [x] `queues:retry`

### Frontend
- [x] Route: `/plugins/queue-ops`.
- [x] Queue health cards + pause/resume controls.
- [x] Job table with status filters and retry action for failed jobs.

### Plugin UX Sections
- [ ] Add section routes: `/plugins/queue-ops`, `/plugins/queue-ops/settings`, `/plugins/queue-ops/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [x] Authz deny/allow tests for pause/retry actions.
- [x] Retry transitions failed job back to queued.
- [x] UI action availability follows RBAC permissions.

---

## 8) Policy Engine Plugin

### Scope
- [x] Policy definitions for pre-action checks (allow/warn/deny/require approval).
- [x] Dry-run and policy simulation.

### Backend
- [x] Mount path: `/plugin/policy-engine`.
- [ ] Endpoints:
  - [x] `GET /plugin/policy-engine/rules`
  - [x] `POST /plugin/policy-engine/rules`
  - [x] `PUT /plugin/policy-engine/rules/:id`
  - [x] `POST /plugin/policy-engine/evaluate`
- [x] DB tables: `policy_rules`, `policy_evaluations`, `policy_violations`, `policy_gates`, `policy_gate_evaluations`.

### Permissions
- [x] `policies:list`
- [x] `policies:create`
- [x] `policies:read`
- [x] `policies:update`
- [x] `policies:evaluate`

### Frontend
- [x] Route: `/plugins/policy-engine`.
- [x] Rule editor + simulation panel.

### Plugin UX Sections
- [ ] Add section routes: `/plugins/policy-engine`, `/plugins/policy-engine/settings`, `/plugins/policy-engine/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [x] Deterministic policy evaluation tests.
- [x] Simulation contract tests.

---

## 9) Integration Hub Plugin

### Scope
- [x] Connector inventory and connection status.
- [x] Retry/backoff and sync diagnostics.

### Backend
- [x] Mount path: `/plugin/integrations`.
- [ ] Endpoints:
  - [x] `GET /plugin/integrations/connectors`
  - [x] `POST /plugin/integrations/connectors`
  - [x] `POST /plugin/integrations/connectors/:id/test`
  - [x] `GET /plugin/integrations/sync-runs`
- [x] DB tables: `integration_connectors`, `integration_sync_runs`.

### Permissions
- [x] `integrations:list`
- [x] `integrations:update`
- [x] `integrations:test`

### Frontend
- [x] Route: `/plugins/integrations`.
- [x] Health/status table and per-connector diagnostics.

### Plugin UX Sections
- [ ] Add section routes: `/plugins/integrations`, `/plugins/integrations/settings`, `/plugins/integrations/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [x] Connector authz tests.
- [x] Sync run status contract tests.

---

## 10) Data Retention & Lifecycle Plugin

### Scope
- [x] Central retention policies baseline for log datasets.
- [x] Dry-run purge estimation and manual purge run.

### Backend
- [x] Mount path: `/plugin/retention`.
- [ ] Endpoints:
  - [x] `GET /plugin/retention/policies`
  - [x] `PUT /plugin/retention/policies/:id`
  - [x] `POST /plugin/retention/purge/dry-run`
  - [x] `POST /plugin/retention/purge/run`
  - [x] `GET /plugin/retention/jobs`
- [x] DB tables: `retention_policies`, `retention_jobs`.

### Permissions
- [x] `retention:list`
- [x] `retention:update`
- [x] `retention:run`

### Frontend
- [x] Route: `/plugins/retention`.
- [x] Policy matrix + dry-run/run controls.
- [x] Retention job history table.

### Plugin UX Sections
- [ ] Add section routes: `/plugins/retention`, `/plugins/retention/settings`, `/plugins/retention/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [x] Authz deny/allow tests (policies + dry-run).
- [x] Purge safety tests.
- [x] Retention boundary tests.

---

## 11) Tenant / Environment Management Plugin

### Scope
- [x] Tenant/environment inventory and scoped settings.
- [x] Safe context switching and profile-aware operations.

### Backend
- [x] Mount path: `/plugin/tenancy`.
- [x] Endpoints:
  - [x] `GET /plugin/tenancy/tenants`
  - [x] `POST /plugin/tenancy/tenants`
  - [x] `PUT /plugin/tenancy/tenants/:id`
  - [x] `GET /plugin/tenancy/environments`
- [x] DB tables: `tenants`, `tenant_environments`, `tenant_memberships`.

### Permissions
- [x] `tenancy:list`
- [x] `tenancy:update`

### Frontend
- [x] Route: `/plugins/tenancy`.
- [x] Tenant selector + scoped operations summary.

### Plugin UX Sections
- [ ] Add section routes: `/plugins/tenancy`, `/plugins/tenancy/settings`, `/plugins/tenancy/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [x] Cross-tenant access isolation tests (Deferred for current non-SaaS single-tenant scope).
- [x] Scoped query enforcement tests.

---

## 12) Cronjob Orchestrator Plugin

### Scope
- [x] Central scheduler for recurring jobs (cron and interval).
- [x] Job registry with enable/disable, concurrency policy, retry policy, timeout.
- [x] Execution history and manual run trigger.
- [x] Dispatch jobs to plugin endpoints/events (thin-orchestrator model).

### Backend
- [x] Mount path: `/plugin/cronjobs`.
- [x] Endpoints:
  - [x] `GET /plugin/cronjobs/jobs`
  - [x] `POST /plugin/cronjobs/jobs`
  - [x] `PUT /plugin/cronjobs/jobs/:id`
  - [x] `POST /plugin/cronjobs/jobs/:id/run`
  - [x] `GET /plugin/cronjobs/runs`
  - [x] `GET /plugin/cronjobs/runs/:id`
- [x] DB tables:
  - [x] `cron_jobs`
  - [x] `cron_runs`
  - [x] `cron_dispatches`
  - [x] `cron_lock_state` (leader lock / single-runner coordination)

### Permissions
- [x] `cronjobs:list`
- [x] `cronjobs:create`
- [x] `cronjobs:update`
- [x] `cronjobs:run`

### Runtime/Execution Controls
- [x] Validate cron expression and timezone at create/update.
- [x] Enforce max run timeout and retry limits.
- [x] Add idempotency key per scheduled fire window.
- [x] Prevent overlapping runs based on job concurrency policy.
- [x] Add dead-letter state for exhausted retries.
- [x] Emit activity audit events (`cron.job.updated`, `cron.run.started`, `cron.run.failed`, `cron.run.succeeded`).

### Frontend
- [x] Routes: `/plugins/cronjobs`, `/plugins/cronjobs/runs`.
- [x] Job table with next run, last run, status, enabled flag.
- [x] Run history with error details and retry metadata.
- [x] Manual run action (permission-gated).

### Plugin UX Sections
- [ ] Add section routes: `/plugins/cronjobs`, `/plugins/cronjobs/settings`, `/plugins/cronjobs/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [x] Authz allow/deny tests for management and run actions.
- [x] Scheduler correctness tests (next-fire computation + timezone handling).
- [x] Concurrency/idempotency tests (no duplicate side effects).
- [x] Retry/dead-letter behavior tests.

---

## 13) AI Workflow Orchestrator Plugin

### Scope
- [x] Ingest external instructions (Trello/API/webhook trigger).
- [x] Execute decision flow: retrieval (RAG) + JSON rule evaluation + model assessment.
- [x] Produce structured decision output.
- [x] Dispatch action requests to internal endpoints/events (for example design decision workflows).

### Backend
- [x] Mount path: `/plugin/ai-workflows`.
- [x] Endpoints:
  - [x] `POST /plugin/ai-workflows/triggers/trello`
  - [x] `POST /plugin/ai-workflows/runs`
  - [x] `GET /plugin/ai-workflows/runs`
  - [x] `GET /plugin/ai-workflows/runs/:id`
  - [x] `POST /plugin/ai-workflows/runs/:id/replay`
  - [x] `POST /plugin/ai-workflows/runs/:id/dispatch`
  - [x] `POST /plugin/ai-workflows/dispatches/:id/retry`
- [x] DB tables:
  - [x] `workflow_runs`
  - [x] `workflow_steps`
  - [x] `workflow_decisions`
  - [x] `workflow_dispatches`
  - [x] `workflow_sources` (external source metadata)

### Permissions
- [x] `aiworkflows:list`
- [x] `aiworkflows:create`
- [x] `aiworkflows:replay`
- [x] `aiworkflows:dispatch`
- [x] `aiworkflows:update`

### Runtime/Execution Controls
- [x] Enforce JSON schema for model outputs before decision acceptance.
- [x] Add idempotency key support on trigger and run creation.
- [x] Add retry/backoff + dead-letter handling for dispatch failures.
- [x] Store correlation IDs across trigger -> decision -> dispatch chain.
- [x] Add per-step audit events (`workflow.triggered`, `workflow.assessed`, `workflow.dispatched`, `workflow.failed`).

### Agent Introduction Policy
- [ ] Phase 1 (default): deterministic workflow engine only (rules + RAG + typed decision output).
- [ ] Phase 2 (optional): enable agentic steps only for bounded tasks (classification/summarization/proposal generation).
- [ ] Never allow autonomous direct side effects from agent output without explicit policy/approval gate.
- [ ] Require strict structured output contracts (JSON schema) for all agent responses.
- [ ] Require human approval for high-risk actions (config writes, production dispatch, destructive operations).
- [ ] Persist full execution trace for agent runs (inputs, prompts/templates, outputs, validation result, chosen action).
- [ ] Define kill-switch env/config to disable agentic mode at runtime.
- [ ] Define fallback path: on agent failure/low confidence, revert to deterministic rules-only flow.

### Frontend
- [x] Routes: `/plugins/ai-workflows`, `/plugins/ai-workflows/:id`.
- [x] Run timeline UI: trigger payload, retrieved context summary, rule evaluation, model output, final decision.
- [x] Replay + manual dispatch controls (permission-gated).

### Plugin UX Sections
- [x] Add section routes: `/plugins/ai-workflows`, `/plugins/ai-workflows/settings`, `/plugins/ai-workflows/info`.
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add plain-language setting cards with icons.
- [x] Add app info panel with integrations + example usage.

### Tests
- [x] Authz allow/deny tests for each endpoint.
- [x] Idempotency tests (duplicate trigger does not duplicate side effects).
- [x] Decision schema validation tests.
- [x] Dispatch retry/dead-letter tests.
- [x] Contract tests for run detail payload shape.

---

## 14) Logging Center Plugin

### Scope
- [x] Unified operational logs across API + UI + plugin actions.
- [x] Severity model (`debug`, `info`, `warn`, `error`) with actor, action, correlation, trace context.
- [ ] Advanced filtering and saved views.

### Backend
- [ ] Mount path: `/plugin/logging` (or extend core `/logs` with plugin UI).
- [ ] Endpoints:
  - [x] `GET /logs` with filters (`level`, `source`, `status`, `method`, `path`, `actor`, `query`, `from`, `to`, `correlationId`, `traceId`, `limit`).
  - [x] `GET /plugin/logging/exports`
  - [x] `GET /plugin/logging/saved-views`
  - [x] `POST /plugin/logging/saved-views`
  - [x] `DELETE /plugin/logging/saved-views/:id`
  - [x] `GET /plugin/logging/settings`
  - [x] `PUT /plugin/logging/settings`
- [ ] DB tables:
  - [x] `app_logs`
  - [x] `log_saved_views`
  - [x] `log_settings`

### Permissions
- [x] `logs:list`
- [x] `logs.settings:update`
- [x] `logs.exports:list` (global export history)

### Runtime/Execution Controls
- [x] Structured log output with correlation + trace IDs on every request.
- [x] Payload scrubbing/redaction for secrets/PII fields.
- [x] Retention policy and scheduled purge for `app_logs` and `log_export_events`.
- [ ] Optional external sink support (Loki/ELK/OpenSearch) without breaking local mode.

### Frontend
- [x] Route: `/logs` (Logging Center).
- [x] Filter controls for level/source/status/method/path/actor/query/date range.
- [ ] Correlation/trace drilldown view.
- [x] Runtime logging settings controls (retention/purge/redaction).
- [x] Retention impact preview before save.
- [x] Saved view presets.
- [x] Export option (CSV/JSON).
- [x] Export history list.
- [x] Admin/global export history list (cross-user).

### Plugin UX Sections
- [ ] Add section routes: `/logs`, `/logs/settings`, `/logs/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Tests
- [ ] Authz tests for logs access and settings updates.
- [ ] Filter query correctness tests.
- [ ] Redaction tests for sensitive payload fields.
- [ ] Retention purge tests.

---

## 15) RAG Knowledge Plugin (Execution Plan)

### 15.0 QA-Implementation Baseline (Do First)
- [x] Create manual QA suite: `docs/qa-cases/2026-03-29__rag-knowledge-plugin.md`.
- [x] Add suite metadata and case format per qa-implementation skill (`Use Case`, `Expected`, `Priority`, `Status`, checklist steps).
- [x] Include console and network verification steps in every manual case.
- [x] Create Playwright POM scaffold: `e2e/ui/pages/rag/RagPage.ts`.
- [x] Create Playwright spec scaffold: `e2e/ui/tests/plugins/rag.spec.ts`.
- [x] Standardize `data-testid` naming for RAG UI: `rag-<area>-<element>`.
- [x] Add initial smoke scenario in Playwright (`open page`, `tabs visible`, `health card visible`).

### 15.1 Foundation: Plugin + Schema + Permissions
- [x] Mount backend path `/plugin/rag` and frontend route `/plugins/rag`.
- [x] Add tables:
  - [x] `rag_collections`
  - [x] `rag_records`
  - [x] `rag_chunks`
  - [x] `rag_embeddings`
  - [x] `rag_index_jobs`
  - [x] `rag_query_logs`
- [x] Seed RBAC permissions:
  - [x] `rag:list`
  - [x] `rag:query`
  - [x] `rag:index`
  - [x] `rag:update`
- [x] Implement `GET /plugin/rag/health` baseline.

### 15.1 Tests
- [x] API authz allow/deny tests for `GET /plugin/rag/health`.
- [x] Migration tests for all RAG tables.
- [x] Playwright smoke test validates route load + unauthorized behavior (`403` UX).

### 15.2 Provider Abstraction
- [x] Implement provider adapter contract:
  - [x] `embed(content, metadata)`
  - [x] `upsert(chunks)`
  - [x] `search(query, topK, filters)`
  - [x] `delete(recordId|collectionId)`
  - [x] `health()`
- [x] Add settings-driven provider selection (vendor-neutral).
- [x] Add adapter error normalization (machine-readable error codes).

### 15.2 Tests
- [x] Contract tests for all provider methods with deterministic fixtures.
- [x] Negative tests for provider health and embed failures.
- [x] Playwright Settings test for provider config validation errors.

### 15.3 Indexing Jobs + Queue Integration
- [x] Implement endpoints:
  - [x] `POST /plugin/rag/index`
  - [x] `GET /plugin/rag/jobs/:id`
- [x] Run indexing through Queue Ops (retry + dead-letter support).
- [x] Persist parser/embed/storage failure detail with structured codes.
- [x] Emit Notification events:
  - [x] `rag.embedding.failed`
  - [x] `rag.index.failed`

### 15.3 Tests
- [x] API tests for job create/status and idempotent submit behavior.
- [x] Retry/dead-letter tests with forced provider/parser failures.
- [x] Notification integration tests assert event emission on failed jobs.
- [x] Playwright Jobs tab test for pending/failed/succeeded rendering.

### 15.4 Query Pipeline
- [x] Implement `POST /plugin/rag/query` (retrieval + answer composition + trace metadata).
- [x] Persist query logs (`rag_query_logs`) with latency, retrieved refs, and decision trace.
- [x] Enforce stable response schema with references/citations.

### 15.4 Tests
- [x] Authz allow/deny tests for query endpoint.
- [x] Contract tests for query response payload shape.
- [x] Relevance sanity tests with seeded fixtures (top-K + filter behavior).
- [x] Playwright Query Playground test for submit + results + citations UI.

### 15.5 Inspection APIs (Collections, Records, Chunks)
- [x] Implement endpoints:
  - [x] `GET /plugin/rag/collections`
  - [x] `GET /plugin/rag/records`
  - [x] `GET /plugin/rag/records/:id`
  - [x] `GET /plugin/rag/chunks`
  - [x] `GET /plugin/rag/chunks/:id`
- [x] Include provenance metadata and extracted content preview fields.
- [x] Add filter/sort/pagination consistency with existing plugin patterns.

### 15.5 Tests
- [x] API filter/pagination contract tests for records and chunks.
- [x] Record/chunk detail tests for provenance and extraction fields.
- [x] Playwright tests for tab navigation and detail drawers.

### 15.6 Frontend RAG Console + Plugin UX Sections
- [x] Add routes:
  - [x] `/plugins/rag`
  - [x] `/plugins/rag/settings`
  - [x] `/plugins/rag/info`
- [x] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [x] Add tabs:
  - [x] `Collections`
  - [x] `Records`
  - [x] `Chunks`
  - [x] `Jobs`
  - [x] `Query Playground`
- [x] Add RAG health panel (provider readiness, index freshness, backlog, failed jobs, remediation hints).
- [x] Add loading/error/empty states + RBAC-aware controls for all actions.
- [x] Add required `data-testid` hooks for menu, tab, table, detail, and action controls.

### 15.6 Tests
- [x] Playwright coverage for section switching (`overview/settings/info`).
- [x] Playwright deep-link tests for `/settings` and `/info`.
- [x] Playwright RBAC visibility tests for query/index/update actions.
- [x] UI error-state tests (provider down, empty index, job failure).

### 15.7 Connector Contract (Integration Hub)
- [x] Consume normalized Integration Hub connector contract only (no vendor logic in core plugin).
- [x] Enforce required capabilities:
  - [x] list assets (paging/filtering + updated-since)
  - [x] fetch metadata + stable version/hash
  - [x] fetch content stream/derivative
  - [x] emit sync events (`create|update|delete`)
- [x] Implement first connector (cloud drive), then DAM connector.
- [x] Hook connector events to reindex jobs.

### 15.7 Tests
- [x] Connector capability contract tests (all required methods present and validated).
- [x] Sync event tests for create/update/delete -> reindex job trigger.
- [x] Playwright ingest workflow test from connector source to indexed record visibility.

### 15.8 Multimodal Assets (Image, Video, Layout Packages)
- [x] Add capability-based parser strategy by asset class + MIME/file type (`text`, `pdf`, `image`, `video`, `layout_package`, `audio`, `unknown`).
- [x] Keep connector layer vendor-neutral (`indesign`, `canva`, and future providers map into shared asset classes).
- [x] For image assets:
  - [x] store OCR/caption/extracted text artifacts
  - [x] maintain linkage to source + derived chunks
- [x] For video assets:
  - [x] store transcript/frame-caption artifacts + timing metadata
  - [x] maintain linkage to source + derived chunks
- [x] For layout/package assets:
  - [x] store extracted text-frame artifacts + parse diagnostics
  - [x] track unsupported components explicitly
- [x] Expose raw source metadata + extracted preview in UI.

### 15.8 Tests
- [x] Parser/ingestion tests for text, PDF, image, video, and layout-package fixtures (vendor-agnostic).
- [x] Artifact integrity tests for source-to-chunk linkage.
- [x] Connector capability mapping tests (`indesign`, `canva`, others) to shared multimodal asset classes.
- [x] Playwright record detail tests for metadata + extracted-preview rendering across image/video/layout-package records.
- [x] Playwright assertions for multimodal artifact fields:
  - [x] image (`ocrText`, `caption`)
  - [x] video (`transcript`, `frameCaptions`, `timeRanges`)
  - [x] layout-package (`textFrames`, `parseDiagnostics`, `unsupportedComponents`)

### 15.9 Governance + Runtime Controls
- [x] Integrate Policy + Approval hooks for sensitive collections/actions.
- [x] Enforce no autonomous high-risk side effects without explicit approval gate.
- [x] Add correlation/trace IDs across index/query/job flows.
- [x] Settings must support:
  - [x] vector DB provider
  - [x] embedding mode/provider (`external|internal`, provider identifier)
  - [x] embedding/retrieval model per environment
  - [x] top-K, chunk size/overlap, timeout/retry
  - [x] environment-backed default bootstrap (`RAG_*` defaults at initial settings seed)
  - [x] pre-save config health validation
- [x] Add runtime kill switch for advanced/agentic modes and deterministic fallback.

### 15.9 Tests
- [x] Policy outcome tests (`allow|warn|deny|require_approval`) for RAG actions.
- [x] Approval gate tests for sensitive operations.
- [x] Correlation ID propagation tests across request -> job -> notification.
- [x] Playwright settings tests for validation and degraded-health warnings.

### 15.10 Final Verification and DoD
- [x] API endpoints implemented and documented in existing docs under `/docs`.
  - [x] `GET /plugin/rag/query-logs/:id/export`
  - [x] `GET /plugin/rag/health/deep`
  - [x] `POST /plugin/rag/embedding/test`
- [x] RBAC + UI action guards complete.
- [ ] Manual QA suite completed and signed off.
- [x] Playwright suite passes in CI for RAG critical flows.
- [x] Notification/Queue/Cron integration validated in end-to-end scenario.
- [x] Add orchestration validation examples:
  - [x] RAG query -> content brief -> policy/approval -> schedule dispatch
    - Validation path:
      1. `POST /plugin/rag/query` returns `logId` + `correlationId`.
      2. Draft brief payload includes retrieved refs + trace export (`GET /plugin/rag/query-logs/:id/export`).
      3. Sensitive action is gated by policy (`allow|warn|deny|require_approval`) and approval ID when required.
      4. Dispatch request is queued via orchestrator integration and status is observable from queue/job views.
  - [x] connector update event -> reindex -> failure notification path
    - Validation path:
      1. `POST /plugin/rag/connectors/:id/sync` emits `create|update|delete` sync event.
      2. Reindex job is created with correlated trace ID.
      3. Forced failure transitions `failed -> dead_letter` at retry limit.
      4. Notification delivery includes `rag.embedding.failed` or `rag.index.failed` with job/error diagnostics.

### 15.10 Tests
- [x] End-to-end happy path: index -> query -> inspect -> export trace.
- [x] End-to-end failure path: forced embedding failure -> dead-letter -> notification visible.
- [x] Regression suite integrated into CI (`npm --prefix e2e/ui run test` target).

---

## 16) Campaign Pipelines UI Plugin (Low-Code Builder Plan)

### 16.0 Product Direction (Confirmed)
- [x] Implement as a reusable plugin/module (`campaign-pipelines`) under `/custom` plugin architecture, not ARC-hardcoded dashboard logic.
- [x] Start with low-code schema/config builder in React (forms + JSON preview + validation), not full drag-and-drop no-code canvas.
- [x] Keep execution/runtime logic in backend plugins/services; UI is control plane for configuration + operations.
- [x] Preserve vendor-neutral model for multimodal inputs and creative tools (InDesign, Canva, future providers).

### 16.1 UI Plugin Scope (Phase 1)
- [x] Add plugin route `/plugins/campaign-pipelines` with section routes:
  - [x] `/plugins/campaign-pipelines`
  - [x] `/plugins/campaign-pipelines/settings`
  - [x] `/plugins/campaign-pipelines/info`
- [x] Add section navigation buttons: `Overview`, `Settings`, `Workflow`.
- [x] `Overview` capabilities:
  - [x] validate Stage A brief payload
  - [x] Stage A brief editor supports `cards/json` mode
  - [x] inspect parsed output (tier, formats, concept mode, missing fields)
  - [x] evaluate Stage B approval signals before Stage C progression
  - [x] Stage B signal editor supports `cards/json` mode
  - [x] generate Stage B concept draft + feedback decision (`approve|amend`) with amend/escalation visibility
  - [x] Stage C dispatch + execute controls for desktop-bridge stub
  - [x] Stage C production contract supports `cards/json` mode editing
  - [x] Stage A/B/C show inline capability schema hints sourced from `/plugin/capabilities/:pluginId`
- [x] `Settings` capabilities:
  - [x] load/save pipeline profile config
  - [x] validate config before save
  - [x] show stage/tier defaults and guardrail errors clearly
  - [x] support `cards/json` mode for both pipeline profile config and automation worker config
- [x] `Workflow` capabilities:
  - [x] document Stage A-F blueprint with per-stage `automatic|manual|hybrid` mode tags
  - [x] display stage-level dependency chips
  - [x] display consolidated dependency inventory for orchestration readiness
  - [x] display capability contract references (triggers/actions/settings schema) sourced from `/plugin/capabilities/:pluginId`
- [x] Persisted campaign workflow registry:
  - [x] `GET /plugin/campaign-pipelines/workflows`
  - [x] `POST /plugin/campaign-pipelines/workflows`
  - [x] `PUT /plugin/campaign-pipelines/workflows/:id`
  - [x] `DELETE /plugin/campaign-pipelines/workflows/:id`
  - [x] `/workflows` page reads campaign workflow list and links selected workflow to campaign pipeline profile settings
- [x] Workflow integration bindings:
  - [x] `GET /plugin/campaign-pipelines/workflows/:id/integrations`
  - [x] `PUT /plugin/campaign-pipelines/workflows/:id/integrations`
  - [x] Workflow UI panel to configure `webhook`, `notifications`, `cron`, `approval`, `rules` per workflow
  - [x] Quick links from workflow panel to `/plugins/webhooks`, `/plugins/notifications`, `/plugins/cronjobs`, `/plugins/approval-workflows`, `/plugins/policy-engine`
  - [x] Execution adapters dispatch to plugin-backed stores/endpoints for approval requests, notification deliveries, webhook deliveries, and cron run dispatch
  - [x] `/workflows` includes executable enterprise sample workflows beyond campaign lifecycle (change release, incident recovery, access offboarding, compliance broadcast, vendor ingest, optimization loop)

### 16.2 Stage Configuration Coverage (A-F)
- [x] Stage A: Trello brief completeness + signal validation gate before progression, with queued Trello write-back updates.
- [x] Stage B: tier-based concept mode (`bronze|silver` automated, `gold|platinum|diamond` manual), configurable by profile.
- [x] Stage C: dispatch contract + desktop-bridge execution stub with rule validation and output artifacts.
- [x] Stage D: QA review create/decision flow with amend-round tracking and manual escalation at configured tier limits.
- [x] Stage E: distribution publish flow with Canto-style foldering, metadata tags, and Trello completion payload.
- [x] Stage F: monitoring summary and health endpoints with pipeline-state/failure/escalation counts and connector readiness snapshot.

### 16.3 Decision Tree + Rules
- [x] Define deterministic decision tree per format class (print, social, video, layout package, etc.).
- [x] Support policy-style outcomes for ambiguous signals/rules (`proceed|pause|ignore` and escalation target).
- [x] Add rule conflict handling (`pause_and_request_clarification`) with actionable diagnostics.
- [x] Keep all rules config-driven and environment-portable.

### 16.4 RAG + Embedding Runtime Controls
- [x] Support env-backed defaults for RAG settings (`RAG_*` bootstrap) with explicit UI visibility.
- [x] Support internal/external embedding modes and provider-specific model selection.
- [x] Document and expose `topK` with guidance in settings UI (quality/latency trade-off).
- [x] Add health endpoints/surfaces to confirm vector store connectivity/readiness.

### 16.5 Tests (Required per Section)
- [x] API tests:
  - [x] authz allow/deny for profile, brief validation, signals, settings, and production dispatch endpoints
  - [x] brief parse/validation contract tests
  - [x] signal decision tests (`proceed|pause|ignore`, conflict, unsupported type)
  - [x] Stage B concept generation/feedback tests (approve and amend escalation path)
  - [x] config validation tests (tier defaults, sample rates, amend limits, trigger indicators)
  - [x] Stage C production dispatch contract + desktop-bridge execution tests
  - [x] campaign workflows registry CRUD tests
  - [x] capability registry list/detail authz + shape tests (`/plugin/capabilities`, `/plugin/capabilities/:pluginId`)
- [x] UI tests:
  - [x] section switching (`overview/settings/info`) and deep links
  - [x] brief validation flow rendering parsed output + errors
  - [x] Stage A brief `cards` mode validation flow
  - [x] signal evaluation flow and decision rendering
  - [x] Stage B signal `cards` mode evaluation flow
  - [x] settings validation flow with error state coverage
  - [x] settings save flow with error state coverage
  - [x] Stage C production `cards/json` mode dispatch + execute coverage
- [x] Playwright:
  - [x] smoke test for plugin page and section routes
  - [x] end-to-end happy path Stage A -> Stage B gate
  - [x] failure path for incomplete brief and conflicting signals
  - [x] worker config `cards` mode save flow
  - [x] workflow runtime retry/resume controls in `/workflows` using campaign execution IDs

---

## Delivery Plan (Recommended Order)

- [ ] Wave 1 (Critical): Incident Management, Approval Workflows, Policy Engine, Integration Hub.
- [ ] Wave 2 (Operations): Notification Center, Retention Lifecycle, Compliance Center, Credential Health.
- [ ] Wave 3 (Scale): Tenant Management, Change Management, Cronjob Orchestrator.
- [ ] Wave 4 (Advanced): AI Workflow Orchestrator + optional agentic mode rollout.
- [ ] Wave 5 (Knowledge): RAG Knowledge Plugin + inspection/alerting integration.

## Definition of Done Per Plugin

- [ ] Backend routes implemented and documented.
- [ ] RBAC permissions seeded + UI action guards in place.
- [ ] Frontend pages operational with loading/error/empty states.
- [ ] Integration + contract + authz tests passing.
- [ ] README/docs links updated.

## UI Manual Testing Checklist (Step-by-Step)

### Preflight
- [ ] Start app stack (`npm run dev:all`) and verify API + web are reachable.
- [ ] Login as `admin` and confirm `/auth/me` and `/auth/permissions` return `200`.
- [ ] Confirm no stale browser state (clear cookies/storage if auth state looks inconsistent).

### Global Navigation and Session
- [ ] Open dashboard and verify key cards render without JS errors.
- [ ] Navigate through plugin routes from nav/quick links and confirm no blank pages.
- [ ] Verify table pagination controls render and function on data-heavy plugin pages (Compliance, Credentials, Integrations, Tenancy, Automations).
- [ ] Logout/login cycle works and returns to expected route.
- [ ] Expire/clear session and verify UI redirects to login on `401`.

### RBAC Visibility
- [ ] Admin user sees plugin actions (create/update/run/dispatch/retry).
- [ ] Restricted user does not see gated actions (buttons disabled/hidden where expected).
- [ ] Attempt direct URL access for restricted actions and verify `403` handling UX.

### System and Plugin Management
- [ ] Open `/system/plugins`.
- [ ] Verify plugin status filters work (`All`, `Active`, `Inactive`).
- [ ] Verify plugin type filters work (`All Types`, `Core`, `Optional`).
- [ ] Click the plugin info icon and verify the modal shows type/status/id/route/resource/description.
- [ ] Toggle one plugin `active -> inactive -> active` and verify success feedback.
- [ ] Confirm core plugins are visibly labeled and dashboard remains required.
- [ ] Verify dependency guards:
  - [ ] Activation is blocked when required dependencies are inactive.
  - [ ] Deactivation is blocked when active plugins depend on the plugin.
  - [ ] Inline dependency reason text is visible.
- [ ] Refresh page and verify plugin status persists.

### Approval Workflows UI Flow
- [ ] Open `/plugins/approval-workflows`.
- [ ] Verify top tabs render (`Workflows`, `Requests`, `Notifications`).
- [ ] Verify request queue tabs render (`Pending`, `Mine`, `Closed`) with counts.
- [ ] Create a workflow and request; verify request appears in `Pending`.
- [ ] Approve/reject a pending request and verify it moves to `Closed`.
- [ ] Verify Policy Hook panel is visible and link to Policy Engine works.

### Queue Ops UI Flow
- [ ] Open `/plugins/queue-ops`.
- [ ] Verify health cards load and queue list renders.
- [ ] Pause and resume one queue; verify status updates after refresh.
- [ ] Seed or locate failed job and click `Retry`; verify state transitions to `queued`.
- [ ] Validate RBAC behavior: without `queues:pause`/`queues:retry`, actions are disabled.

### AI Workflows UI Flow
- [ ] Open `/plugins/ai-workflows` and create a run.
- [ ] Select run and verify details (steps/decisions/dispatches) load.
- [ ] Navigate directly to `/plugins/ai-workflows/:id` and verify route-driven detail loads.
- [ ] Replay run and dispatch action; verify new records appear.

### Tenancy UI Flow (Single-Tenant Mode)
- [ ] Open `/plugins/tenancy`.
- [ ] Create a tenant and verify it appears in inventory.
- [ ] Toggle tenant active/inactive and verify status persists.
- [ ] Select tenant and verify environment scope updates.
- [ ] Confirm behavior is scoped for operational environments, not SaaS cross-tenant isolation.

### Logging and Diagnostics UI
- [ ] Open `/logs`, apply filters, and verify results change accordingly.
- [ ] Save/load a view and verify persistence.
- [ ] Export logs (CSV/JSON) and verify history entries appear.
- [ ] Open auth diagnostics/admin pages and confirm they load with correct permissions.

### Manual Test Exit Criteria
- [ ] No critical console errors during primary flows.
- [ ] No broken routes or dead-end navigation.
- [ ] All permission-gated actions behave as expected for admin vs restricted users.
- [ ] Core pipeline paths (Approval, Queue Ops, AI Workflows, Tenancy, System Plugin Toggle) pass end-to-end.

---

## 17) Multi-Database Explorer Plugin (`database-explorer`)

### 17.1 Architecture Decision
- [x] Implement as a plugin (`database-explorer`) with an internal integration/adapter layer.
- [x] Keep plugin responsibilities: UI routes, API routes, RBAC, audit, and lifecycle management.
- [x] Keep integration responsibilities: database driver adapters, connection pooling, and engine-specific normalization.
- [x] Register plugin on both surfaces (`api`, `web`) and include in `packages/shared/src/pluginManifest.ts`.

### 17.2 Scope and Outcomes (E2E)
- [x] Support multiple connectors per tenant/project context.
- [ ] Validate target scenario: 5 concurrent connectors (2 SQLite, 2 MySQL, 1 Postgres).
- [x] Provide connector lifecycle: create, list, update, delete, and test connection.
- [x] Provide data explorer lifecycle: schema browse, table browse, row-level CRUD.
- [x] Preserve enterprise safety: RBAC-gated actions, audited mutations, and guardrails on read/write operations.

### 17.3 Backend Foundation
- [x] Add API plugin mount path: `/plugin/database-explorer`.
- [x] Add adapter interface with methods:
  - [x] `connect()`
  - [x] `ping()`
  - [x] `listSchemas()`
  - [x] `listTables()`
  - [x] `listColumns()`
  - [x] `listRows()`
  - [x] `createRow()`
  - [x] `updateRow()`
  - [x] `deleteRow()`
- [x] Implement SQLite adapter.
- [x] Implement MySQL adapter.
- [x] Implement Postgres adapter.
- [x] Add connector pool manager keyed by connector ID with safe reuse and cleanup.
- [x] Standardize backend error mapping (`connection_failed`, `permission_denied`, `constraint_violation`, `timeout`, `not_found`, `validation_failed`).

### 17.4 Connector Management + Connection Testing
- [x] Add storage table `db_connectors` (metadata + encrypted secret fields + health/status timestamps).
- [x] Add storage table `db_connector_tests` (history of ping/test results and latency).
- [x] Implement endpoints:
  - [x] `GET /plugin/database-explorer/connectors`
  - [x] `POST /plugin/database-explorer/connectors`
  - [x] `PUT /plugin/database-explorer/connectors/:id`
  - [x] `DELETE /plugin/database-explorer/connectors/:id`
  - [x] `POST /plugin/database-explorer/connectors/:id/test`
  - [x] `GET /plugin/database-explorer/connectors/:id/test-history`
- [x] Encrypt connector secrets at rest using environment-backed key material.
- [x] Ensure API never returns raw secret values to frontend responses.

### 17.5 Data Explorer + CRUD Endpoints
- [x] Implement endpoints:
  - [x] `GET /plugin/database-explorer/connectors/:id/schemas`
  - [x] `GET /plugin/database-explorer/connectors/:id/tables`
  - [x] `GET /plugin/database-explorer/connectors/:id/tables/:table/columns`
- [x] `GET /plugin/database-explorer/connectors/:id/tables/:table/rows?limit=&offset=&sort=&filter=`
  - [x] `POST /plugin/database-explorer/connectors/:id/tables/:table/rows`
  - [x] `PUT /plugin/database-explorer/connectors/:id/tables/:table/rows/:pk`
  - [x] `DELETE /plugin/database-explorer/connectors/:id/tables/:table/rows/:pk`
- [x] Require explicit PK criteria for update/delete operations.
- [x] Wrap write operations in transactions where applicable.
- [x] Enforce page-size limits and payload size constraints.
- [x] Add write rate limits for mutation endpoints.

### 17.6 Security, RBAC, and Audit
- [x] Add RBAC permissions:
  - [x] `db.connectors:list`
  - [x] `db.connectors:create`
  - [x] `db.connectors:update`
  - [x] `db.connectors:delete`
  - [x] `db.connectors:test`
  - [x] `db.explorer:list`
  - [x] `db.explorer:read`
  - [x] `db.explorer:create`
  - [x] `db.explorer:update`
  - [x] `db.explorer:delete`
- [x] Seed permissions and verify baseline integrity checks pass.
- [x] Apply route-level permission guards to all connector and CRUD endpoints.
- [x] Add request validation middleware for each endpoint body/query/params.
- [x] Add audit events for connector lifecycle and row mutations:
  - [x] `db.connector.created`
  - [x] `db.connector.updated`
  - [x] `db.connector.deleted`
  - [x] `db.connector.tested`
  - [x] `db.row.created`
  - [x] `db.row.updated`
  - [x] `db.row.deleted`
- [x] Include actor, connector ID, table, row key, and sanitized before/after change context in audit payload.

### 17.7 UI/UX: Polished Modern Experience
- [x] Add web routes:
  - [x] `/plugins/database-explorer`
  - [x] `/plugins/database-explorer/settings`
  - [x] `/plugins/database-explorer/info`
- [ ] Build layout:
  - [x] Left pane: connector inventory with health badges and quick-test actions.
  - [x] Middle pane: schema/table tree with search.
  - [x] Main pane: data grid with sticky header, sort, filter, and pagination.
  - [x] Side drawer/modal: create/edit row forms generated from column metadata.
- [x] Add polished UX states: skeleton loading, empty state, inline errors, retry actions, toast feedback.
- [x] Add destructive action confirmations and clear risk copy for delete/update operations.
- [x] Add role-aware UI controls (hidden/disabled actions based on permission set).
- [x] Validate responsive behavior across desktop and mobile breakpoints.

### 17.8 Performance and Reliability
- [x] Add connector-level query timeout controls.
- [x] Add connection retry policy for transient failures.
- [x] Add pagination defaults and hard caps to prevent unbounded scans.
- [x] Add metadata caching for schema/table/column browsing with invalidation.
- [x] Add structured logs for slow queries and connector failures.

### 17.9 Testing Strategy (E2E Required)
- [ ] Unit tests:
  - [ ] adapter normalization (types/defaults/errors)
  - [ ] request validation and guardrail boundaries
- [ ] Integration tests:
  - [x] SQLite connector lifecycle and CRUD
  - [x] MySQL connector lifecycle and CRUD
  - [x] Postgres connector lifecycle and CRUD
- [ ] API authz tests:
  - [x] allow/deny matrix for all `db.connectors:*` and `db.explorer:*` permissions
- [ ] API contract tests:
  - [x] response shape + error code consistency across engines
- [ ] UI tests:
  - [ ] role-based visibility/disable behavior for create/update/delete/test actions
  - [x] connector creation/edit/delete/test flows
  - [x] table browsing and row CRUD flows
- [ ] Playwright E2E target scenario:
  - [ ] create and verify 5 connectors (2 SQLite, 2 MySQL, 1 Postgres)
  - [ ] run connection test for each and verify status history
  - [ ] browse schema/table for each connector
  - [ ] perform create/update/delete on sample tables
  - [ ] verify resulting audit records are emitted and queryable

### 17.10 Delivery Slices
- [x] Slice A: Connector management + connection testing (all 3 engines).
- [x] Slice B: Read-only explorer (schema, tables, rows, pagination/filter/sort).
- [x] Slice C: Full CRUD with RBAC/audit/guardrails.
- [ ] Slice D: UI polish + reliability/performance hardening + full E2E automation.

### 17.11 Documentation and Rollout
- [x] Update `docs/plugins.md` with plugin route and permission contracts.
- [x] Update `docs/rbac-audit.md` with new permission keys and audit action taxonomy.
- [x] Update `docs/database.md` with connector configuration, SSL guidance, and operational limits.
- [x] Add rollout feature flag and staged enablement guidance.
- [x] Verify all related docs are updated in the same PR as implementation.

---

## 18) API Gateway Manager Plugin (`api-gateway-manager`)

### 18.1 Architecture Decision
- [x] Implement as a generic plugin (`api-gateway-manager`), not Azure-only.
- [x] Use provider adapters to support multiple API/proxy managers through a shared contract.
- [x] Ship `azure-apim` as the first adapter while keeping core APIs provider-neutral.
- [x] Keep provider-specific payload mapping and workflow differences isolated inside adapters.

### 18.2 Scope and Outcomes (E2E)
- [x] Manage gateway connection profiles across providers.
- [x] Support API inventory, API lifecycle, operation inventory, policy assignment, publish flow, and runtime route testing.
- [x] Support proxy manager scenario parity where feasible using capability flags.
- [x] Ensure RBAC and audit coverage for all critical operations.

### 18.3 Provider-Neutral Domain Model
- [x] Define canonical entities:
  - [x] `Gateway`
  - [x] `Api`
  - [x] `Operation`
  - [x] `Policy`
  - [x] `ProductPlan`
  - [x] `Subscription`
  - [x] `Deployment`
- [x] Define canonical lifecycle states: `draft`, `published`, `retired`.
- [x] Define canonical actions: create, update, delete, import OpenAPI, publish, test.
- [x] Add provider capability matrix (for unsupported features, partial support, or different semantics).

### 18.4 Adapter Contract and Engine Design
- [x] Add adapter interface methods:
  - [x] `testConnection()`
  - [x] `listGateways()`
  - [x] `listApis()`
  - [x] `getApi()`
  - [x] `upsertApi()`
  - [x] `deleteApi()`
  - [x] `listOperations()`
  - [x] `upsertPolicy()`
  - [x] `publishRevision()`
  - [x] `listSubscriptions()`
  - [x] `createSubscription()`
  - [x] `testRoute()`
- [x] Add adapter capability metadata returned with each provider profile.
- [x] Implement resilient error normalization for provider API failures.
- [x] Add idempotency controls for publish and sync operations.

### 18.5 Backend APIs
- [x] Add API plugin mount path: `/plugin/api-gateway-manager`.
- [x] Implement profile endpoints:
  - [x] `GET /plugin/api-gateway-manager/providers`
  - [x] `POST /plugin/api-gateway-manager/providers`
  - [x] `PUT /plugin/api-gateway-manager/providers/:id`
  - [x] `DELETE /plugin/api-gateway-manager/providers/:id`
  - [x] `POST /plugin/api-gateway-manager/providers/:id/test`
- [x] Implement resource endpoints:
  - [x] `GET /plugin/api-gateway-manager/gateways`
  - [x] `GET /plugin/api-gateway-manager/apis`
  - [x] `POST /plugin/api-gateway-manager/apis/import-openapi`
  - [x] `POST /plugin/api-gateway-manager/apis`
  - [x] `PUT /plugin/api-gateway-manager/apis/:id`
  - [x] `DELETE /plugin/api-gateway-manager/apis/:id`
  - [x] `GET /plugin/api-gateway-manager/apis/:id/operations`
  - [x] `PUT /plugin/api-gateway-manager/apis/:id/policies`
  - [x] `POST /plugin/api-gateway-manager/apis/:id/publish`
  - [x] `GET /plugin/api-gateway-manager/subscriptions`
  - [x] `POST /plugin/api-gateway-manager/subscriptions`
  - [x] `POST /plugin/api-gateway-manager/routes/test`
- [x] Add pagination/filter/sort for API list endpoints.

### 18.6 Provider Adapters (Initial and Future)
- [x] Implement `azure-apim` adapter as first-class provider.
- [x] Normalize Azure-specific concepts (revisions/version sets/products/policies) to canonical domain model.
- [x] Add extension points for future providers (Kong, Apigee, AWS API Gateway, others).
- [x] Preserve provider-native identifiers for traceability while exposing canonical IDs to UI.

### 18.7 Security, RBAC, and Audit
- [x] Add RBAC permissions:
  - [x] `apigw:list`
  - [x] `apigw:read`
  - [x] `apigw:create`
  - [x] `apigw:update`
  - [x] `apigw:delete`
  - [x] `apigw:publish`
  - [x] `apigw:test`
- [x] Enforce route-level permissions on all endpoints.
- [x] Encrypt provider secrets/tokens at rest and never return secrets in API responses.
- [x] Add audit actions:
  - [x] `apigw.connection.created`
  - [x] `apigw.connection.updated`
  - [x] `apigw.connection.deleted`
  - [x] `apigw.connection.tested`
  - [x] `apigw.api.imported`
  - [x] `apigw.api.published`
  - [x] `apigw.policy.updated`
  - [x] `apigw.route.tested`
- [x] Include actor, provider, gateway, API identifier, and sanitized change metadata in payload.

### 18.8 UI/UX: Polished Modern Experience
- [x] Add web routes:
  - [x] `/plugins/api-gateway-manager`
  - [x] `/plugins/api-gateway-manager/settings`
  - [x] `/plugins/api-gateway-manager/info`
- [ ] Build UI areas:
  - [x] Provider profile management with status badges and quick connection tests.
  - [x] Gateway/API inventory grid with rich filters and search.
  - [x] API detail view with operations, policies, deployment status, and publish controls.
  - [x] Runtime route test panel with request/response traces.
- [x] Add capability-aware rendering (hide/disable unsupported features per provider).
- [x] Add polished UX states: skeletons, empty states, inline validation, error recovery, toasts, and confirmation dialogs.
- [ ] Ensure responsive behavior on desktop and mobile breakpoints.

### 18.9 Performance and Reliability
- [x] Add request timeout/retry policies for provider API calls.
- [x] Add bounded concurrency for sync/publish operations.
- [x] Cache inventory reads with explicit invalidation on writes.
- [x] Add structured logs for provider errors, throttling, and latency hotspots.
- [x] Add circuit-breaker/backoff strategy for degraded provider endpoints.

### 18.10 Testing Strategy (E2E Required)
- [x] Unit tests:
  - [x] canonical model mapping and capability flag logic
  - [x] request validation and error normalization
- [x] Integration tests:
  - [x] provider profile CRUD + connection test
  - [x] API import/create/update/delete
  - [x] policy upsert + publish workflow
  - [x] route test workflow
- [x] API authz tests:
  - [x] allow/deny matrix for all `apigw:*` permissions
- [x] API contract tests:
  - [x] stable response shape for canonical resources across providers
- [x] UI tests:
  - [x] capability-aware control visibility
  - [x] profile management, API management, publish, and route test flows
- [x] Playwright E2E target scenario:
  - [x] create Azure APIM profile and test connection
  - [x] import OpenAPI and publish API
  - [x] update policy and verify publish history status changes
  - [x] execute route test and verify trace/result rendering
  - [x] verify audit entries for connection test, publish, and policy update

### 18.11 Delivery Slices
- [x] Slice A: Generic provider profile model + Azure APIM connection test + API listing.
- [x] Slice B: OpenAPI import/create/update/delete + operation inventory.
- [x] Slice C: Policy management + publish workflow + audit/RBAC completion.
- [x] Slice D: Runtime route testing + UI polish + resilience hardening + full E2E automation.

### 18.12 Documentation and Rollout
- [x] Update `docs/plugins.md` with `api-gateway-manager` route and contract details.
- [x] Update `docs/rbac-audit.md` with `apigw:*` permissions and audit taxonomy.
- [x] Update `docs/configuration.md` with provider credential/env guidance.
- [x] Update `docs/support-matrix.md` with provider capability matrix and maturity levels.
- [x] Add feature flag and staged rollout guidance for enterprise environments.

---

## 19) Workflow Interop Plugin (`workflow-interop`) - n8n First Adapter

### 19.1 Architecture Decision
- [x] Implement as a generic interop plugin (`workflow-interop`) with provider adapters.
- [x] Ship `n8n` as the first adapter, preserving provider-neutral contracts.
- [x] Keep core orchestration concerns in plugin domain; keep provider API differences inside adapters.
- [x] Reuse existing workflow event standards and correlation identifiers.

### 19.2 Scope and Outcomes (E2E)
- [x] Dispatch outbound workflow triggers to external automation tools.
- [x] Ingest inbound callbacks for progress, success, failure, and approval outcomes.
- [x] Provide reliable delivery with retries, dead-letter handling, replay, and visibility.
- [x] Support operational scenarios: trigger automation on events, surface external failures quickly, and maintain audit traceability.

### 19.3 Provider-Neutral Interop Contract
- [ ] Define canonical trigger payload model (`triggerType`, `correlationId`, `executionId`, `source`, `event`, `payload`, `metadata`).
- [ ] Define callback model (`status`, `providerRunId`, `checkpoint`, `error`, `result`, `timestamps`).
- [x] Define standardized status model: `queued`, `dispatched`, `acknowledged`, `running`, `completed`, `failed`, `dead_letter`.
- [ ] Define delivery semantics: at-least-once with idempotency and dedup safeguards.

### 19.4 Adapter Contract and Runtime
- [ ] Add adapter interface methods:
  - [ ] `testConnection()`
  - [ ] `dispatchTrigger()`
  - [ ] `validateInboundSignature()`
  - [ ] `parseCallback()`
  - [ ] `queryRunStatus()` (optional capability)
  - [ ] `cancelRun()` (optional capability)
- [ ] Add capability flags per provider (status polling, cancellation, signed callbacks, batch dispatch).
- [ ] Implement resilient error normalization (`provider_unavailable`, `signature_invalid`, `timeout`, `rate_limited`, `payload_invalid`).

### 19.5 Backend APIs
- [x] Add API plugin mount path: `/plugin/workflow-interop`.
- [x] Implement provider profile endpoints:
  - [x] `GET /plugin/workflow-interop/providers`
  - [x] `POST /plugin/workflow-interop/providers`
  - [x] `PUT /plugin/workflow-interop/providers/:id`
  - [x] `DELETE /plugin/workflow-interop/providers/:id`
  - [x] `POST /plugin/workflow-interop/providers/:id/test`
- [x] Implement dispatch endpoints:
  - [x] `POST /plugin/workflow-interop/dispatch`
  - [x] `GET /plugin/workflow-interop/dispatches`
  - [x] `GET /plugin/workflow-interop/dispatches/:id`
  - [x] `POST /plugin/workflow-interop/dispatches/:id/retry`
  - [x] `POST /plugin/workflow-interop/dispatches/:id/replay`
  - [x] `POST /plugin/workflow-interop/dispatches/retry-due`
- [x] Implement callback endpoints:
  - [x] `POST /plugin/workflow-interop/callbacks/:providerId`
  - [x] `GET /plugin/workflow-interop/callbacks/:providerId/health`
  - [x] `GET /plugin/workflow-interop/callbacks/:providerId/events`
- [x] Implement dead-letter and operations endpoints:
  - [x] `GET /plugin/workflow-interop/dead-letters`
  - [x] `POST /plugin/workflow-interop/dead-letters/:id/requeue`

### 19.6 n8n Adapter (First-Class)
- [x] Implement outbound webhook dispatch to n8n workflow/webhook URLs.
- [x] Support custom headers/auth modes (API key, bearer token) via secure profile configuration.
- [x] Implement inbound callback signature verification (shared secret/HMAC mode).
- [x] Map n8n execution identifiers to canonical `providerRunId`.
- [x] Normalize n8n execution states into canonical plugin statuses.

### 19.7 Reliability and Delivery Controls
- [x] Add idempotency key precedence: explicit key -> payload key -> deterministic fallback.
- [x] Add retry scheduler with backoff + max attempts.
- [x] Add dead-letter transition rules and deterministic requeue behavior.
- [x] Add concurrency controls to protect provider endpoints and local queues.
- [x] Add timeout and circuit-breaker policy for external provider outages.

### 19.8 Security, RBAC, and Audit
- [x] Add RBAC permissions:
  - [x] `interop:list`
  - [x] `interop:read`
  - [x] `interop:dispatch`
  - [x] `interop:retry`
  - [x] `interop:replay`
  - [x] `interop:admin`
- [x] Apply route-level permission guards for profile, dispatch, retry/replay, and dead-letter actions.
- [x] Encrypt provider secrets/webhook tokens at rest; never expose secrets in API responses.
- [x] Enforce callback signature validation and timestamp skew checks.
- [ ] Add audit actions:
  - [x] `interop.profile.created`
  - [x] `interop.profile.updated`
  - [x] `interop.profile.deleted`
  - [x] `interop.dispatch.requested`
  - [x] `interop.dispatch.sent`
  - [x] `interop.dispatch.failed`
  - [x] `interop.dispatch.dead_lettered`
  - [x] `interop.dispatch.retried`
  - [x] `interop.dispatch.replayed`
  - [x] `interop.callback.received`
  - [x] `interop.callback.rejected`

### 19.9 UI/UX: Polished Modern Experience
- [x] Add web routes:
  - [x] `/plugins/workflow-interop`
  - [x] `/plugins/workflow-interop/settings`
  - [x] `/plugins/workflow-interop/info`
- [ ] Build UX areas:
  - [x] Provider profile management (connection cards, status badges, quick-test action).
  - [x] Dispatch timeline with state badges and latency/retry metadata.
  - [x] Dead-letter queue view with requeue/replay actions.
  - [x] Callback inspection panel (headers, signature result, normalized payload summary).
- [x] Add rich filtering by provider, status, correlationId, executionId, and time range.
- [ ] Add skeleton/empty/error states, inline validation, and safe destructive confirmations.
- [ ] Add role-aware control visibility and disabled states.
- [ ] Ensure responsive behavior on desktop and mobile breakpoints.

### 19.10 Data Model and Storage
- [x] Add table `interop_provider_profiles` (provider type, endpoint config, encrypted credentials, status metadata).
- [x] Add table `interop_dispatches` (correlation, payload hash, status, attempts, provider run IDs, timestamps).
- [x] Add table `interop_callbacks` (raw metadata, signature validation result, normalized body, linkage to dispatch).
- [x] Add table `interop_dead_letters` (failure reason, replay history, operator actions).
- [x] Add indexes for status/time/correlation filters.

### 19.11 Testing Strategy (E2E Required)
- [ ] Unit tests:
  - [ ] adapter mapping and signature verification
  - [ ] idempotency, retry, and dead-letter transition logic
  - [ ] payload validation and normalization
- [ ] Integration tests:
  - [ ] provider profile CRUD + connection tests
  - [ ] dispatch success/failure/timeouts
  - [ ] callback accept/reject paths
  - [ ] retry/replay/dead-letter workflows
- [ ] API authz tests:
  - [ ] allow/deny matrix for all `interop:*` permissions
- [ ] API contract tests:
  - [ ] stable canonical response schema for dispatch and callback resources
- [ ] UI tests:
  - [ ] profile setup, dispatch timeline, dead-letter actions, callback inspection
  - [ ] role-based action visibility and disable behavior
- [ ] Playwright E2E target scenario:
  - [ ] configure n8n provider profile and test connection
  - [ ] dispatch trigger and verify n8n callback updates status to completed
  - [ ] simulate provider failure and verify retry -> dead-letter path
  - [ ] requeue/replay dead-letter and verify completion
  - [ ] verify audit entries for dispatch lifecycle and callback validation outcomes

### 19.12 Delivery Slices
- [x] Slice A: Provider profile management + n8n connection test + basic dispatch endpoint.
- [x] Slice B: Callback ingestion + signature validation + normalized run-state timeline.
- [x] Slice C: Retry/dead-letter/replay controls + RBAC/audit completion.
- [ ] Slice D: UI polish, operational dashboards, resilience hardening, and full E2E automation.

### 19.13 Documentation and Rollout
- [x] Update `docs/plugins.md` with `workflow-interop` purpose, routes, and lifecycle contracts.
- [x] Update `docs/rbac-audit.md` with `interop:*` permissions and audit taxonomy.
- [x] Update `docs/webhooks.md` with callback signing, replay protection, and operational guidance.
- [x] Update `docs/support-matrix.md` with provider capability matrix (`n8n` initial maturity).
- [x] Add rollout feature flag and staged enablement plan for enterprise environments.
