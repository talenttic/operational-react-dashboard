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
- [ ] Add section routes: `/plugins/incidents`, `/plugins/incidents/settings`, `/plugins/incidents/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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
- [ ] Add section routes: `/plugins/approval-workflows`, `/plugins/approval-workflows/settings`, `/plugins/approval-workflows/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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
- [ ] Add section routes: `/plugins/compliance`, `/plugins/compliance/settings`, `/plugins/compliance/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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
- [ ] Add section routes: `/plugins/credentials`, `/plugins/credentials/settings`, `/plugins/credentials/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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
- [ ] Add section routes: `/plugins/notifications`, `/plugins/notifications/settings`, `/plugins/notifications/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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
- [ ] Add section routes: `/plugins/change-management`, `/plugins/change-management/settings`, `/plugins/change-management/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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
- [ ] Add section routes: `/plugins/ai-workflows`, `/plugins/ai-workflows/settings`, `/plugins/ai-workflows/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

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

## 15) RAG Knowledge Plugin (Planned)

### Scope
- [ ] Provide retrieval + indexing capabilities through a provider-agnostic plugin contract.
- [ ] Support document and asset ingestion from multiple external sources (not tied to a single PM/DAM vendor).
- [ ] Provide full UI inspection of indexed/embedded records (including parsed content preview and metadata).
- [ ] Treat embedding/index operations as async jobs through queue/cron controls.
- [ ] Emit operational events for indexing/query failures and notification integration.

### Backend
- [ ] Mount path: `/plugin/rag`.
- [ ] Core endpoints:
  - [ ] `POST /plugin/rag/query` (semantic retrieval + answer composition; include trace metadata).
  - [ ] `POST /plugin/rag/index` (enqueue indexing/embedding job for documents/assets).
  - [ ] `GET /plugin/rag/jobs/:id` (job status, retries, error context).
  - [ ] `GET /plugin/rag/collections` (knowledge collections/inventories).
  - [ ] `GET /plugin/rag/records` (filterable inspection list).
  - [ ] `GET /plugin/rag/records/:id` (record detail: extracted text/content blocks + metadata).
  - [ ] `GET /plugin/rag/chunks` (chunk-level search/index inspection).
  - [ ] `GET /plugin/rag/chunks/:id` (embedding/vector metadata and source linkage).
  - [ ] `GET /plugin/rag/health` (provider readiness, vector DB connectivity, queue health summary).
- [ ] DB tables (suggested):
  - [ ] `rag_collections` (collection metadata and ownership).
  - [ ] `rag_records` (source file/item registry + parser/ingest status).
  - [ ] `rag_chunks` (chunk text/content + offsets/page refs + embedding model info).
  - [ ] `rag_embeddings` (vector metadata + provider reference/id; local or external store pointer).
  - [ ] `rag_index_jobs` (job lifecycle, attempts, error detail, timestamps).
  - [ ] `rag_query_logs` (query/request metadata, retrieved refs, latency/cost, decision trace).
- [ ] Provider abstraction:
  - [ ] `embed(content, metadata)`
  - [ ] `upsert(chunks)`
  - [ ] `search(query, topK, filters)`
  - [ ] `delete(recordId|collectionId)`
  - [ ] `health()` (provider/model/index availability checks)
- [ ] Indexing failure handling:
  - [ ] Persist parser errors, embed errors, and storage errors with machine-readable codes.
  - [ ] Push failure events to Notification plugin rule pipeline (`eventType`: `rag.embedding.failed`, `rag.index.failed`).

### Multimodal Assets (Images/InDesign)
- [ ] Accept binary assets with parser strategy by mime/file type.
- [ ] Store canonical metadata (source system, hash, size, tenant/env scope, version, ingest timestamp).
- [ ] For images:
  - [ ] Store OCR/caption/extracted text artifacts as inspectable content blocks.
  - [ ] Keep relation to source asset and derived chunk records.
- [ ] For InDesign/package assets:
  - [ ] Store extracted text frames/metadata artifacts and parse diagnostics.
  - [ ] Track unsupported components explicitly (so failures are visible, not silent).
- [ ] UI must show both:
  - [ ] Raw source metadata (file/type/version/provenance).
  - [ ] Extracted/indexed content preview used for retrieval.

### Permissions
- [ ] `rag:list` (inspect collections/records/chunks/jobs).
- [ ] `rag:query` (run retrieval/query calls).
- [ ] `rag:index` (submit ingestion/index jobs).
- [ ] `rag:update` (reindex/delete/repair operations).

### Frontend
- [ ] Route: `/plugins/rag`.
- [ ] Tabs:
  - [ ] `Collections`
  - [ ] `Records`
  - [ ] `Chunks`
  - [ ] `Jobs`
  - [ ] `Query Playground`
- [ ] Inspection UX requirements:
  - [ ] Collection summary (counts, freshness, last index run).
  - [ ] Record list with status badges (`indexed`, `partial`, `failed`, `pending`).
  - [ ] Record detail panel with extracted content preview and provenance metadata.
  - [ ] Chunk inspector with similarity/debug context (score, source refs, chunk boundaries).
  - [ ] Job detail with retry history and failure diagnostics.
- [ ] Notification UX:
  - [ ] RAG failure events visible in Notification Center deliveries.
  - [ ] Quick filters for `rag.embedding.failed` / `rag.index.failed`.
- [ ] RAG Health UI:
  - [ ] provider readiness status (embedding model, retrieval model, vector DB).
  - [ ] index freshness, failed-job count, queue backlog, last successful index timestamp.
  - [ ] actionable remediation hints when health is degraded.

### Plugin UX Sections
- [ ] Add section routes: `/plugins/rag`, `/plugins/rag/settings`, `/plugins/rag/info`.
- [ ] Add icon menu buttons for `Overview`, `Settings`, `App Info`.
- [ ] Add plain-language setting cards with icons.
- [ ] Add app info panel with integrations + example usage.

### Runtime/Execution Controls
- [ ] Use Queue Ops for indexing and reindex tasks (retry + dead-letter support).
- [ ] Optional scheduled sync/reindex through Cronjobs plugin.
- [ ] Policy + Approval hooks for sensitive collections/actions.
- [ ] Correlate query/index runs with global trace/correlation IDs.
- [ ] Runtime configuration in Settings:
  - [ ] select vector DB provider (e.g., pgvector, Pinecone, Weaviate, Qdrant, etc.).
  - [ ] select embedding model and retrieval/generation model per environment/profile.
  - [ ] configure default top-k, chunk size/overlap, and timeout/retry policy.
  - [ ] validate and show config health before save.

### Storage/Connector Contract (Integration Hub)
- [ ] RAG must consume normalized connector contract, not vendor-specific logic in core plugin.
- [ ] Required connector capabilities:
  - [ ] list assets (with pagination/filtering and updated-since sync).
  - [ ] fetch asset metadata and stable version/hash.
  - [ ] fetch content stream or derivation suitable for parsing/indexing.
  - [ ] emit sync events for create/update/delete.
- [ ] Planned connectors to support roadmap:
  - [ ] DAM connector (e.g., Canto).
  - [ ] Cloud drive connector (e.g., Google Drive).
  - [ ] Creative generation connector (Canvas API for image generation workflows).
  - [ ] Scheduling connector (e.g., Postix) for downstream publish/schedule operations.
- [ ] Orchestration examples:
  - [ ] RAG query -> compose content brief -> Canvas image generation -> policy/approval -> schedule via Postix.
  - [ ] asset update event from Canto/Drive -> reindex job -> health + notification on failure.

### Tests
- [ ] Authz allow/deny tests for each RAG endpoint.
- [ ] Parser/ingestion tests for text/pdf/image/indesign sample fixtures.
- [ ] Chunking/embedding contract tests (stable schema + provider adapter behavior).
- [ ] Failure-path tests that assert notification events are emitted for failed embeddings/index jobs.
- [ ] UI tests for record/chunk/job inspection and failure-state rendering.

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
