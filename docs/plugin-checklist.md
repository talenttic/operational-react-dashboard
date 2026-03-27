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
- [ ] Define route-level permission keys (`resource:action`) in API RBAC seed list.
- [ ] Add API middleware guards with `context.guards.permission("<key>")`.
- [ ] Add request body validation with `context.validateBody(...)`.
- [ ] Add activity audit events for create/update/delete/execute actions.
- [ ] Add retention policy implications (logs, history, payloads) to docs.
- [ ] Add integration tests for deny/allow authorization behavior.
- [ ] Add contract tests for response payload shape.
- [ ] Add frontend empty/loading/error states and role-aware action controls.

## Priority Tiers (Start Here)

### Tier 0: Operational Foundation (completed)
- [x] Logging Center Plugin
- [x] Data Retention & Lifecycle Plugin
- [x] Notification Center Plugin

### Tier 1: Enterprise Control Plane (implement first)
- [ ] Incident Management Plugin
- [x] Approval Workflows Plugin
- [x] Policy Engine Plugin
- [x] Integration Hub Plugin

### Tier 2: Governance and Scale
- [x] Audit & Compliance Center Plugin
- [x] Secrets & Credential Health Plugin
- [ ] Tenant / Environment Management Plugin
- [ ] Change Management Plugin
- [x] Queue / Workflow Ops Plugin

### Tier 3: Advanced Automation
- [ ] Cronjob Orchestrator Plugin
- [x] AI Workflow Orchestrator Plugin

## Immediate Execution Plan (Next 3 Plugins)

### A) Incident Management Plugin (Start Now)
- [ ] Phase 1 API scaffold:
  - [ ] Create plugin module + route registration (`/plugin/incidents`).
  - [ ] Add sqlite tables: `incidents`, `incident_events`, `incident_comments`.
  - [ ] Seed RBAC permissions: `incidents:list|create|update|assign|resolve`.
- [ ] Phase 1 endpoints:
  - [ ] `GET /plugin/incidents` (filters: status, severity, owner, overdue).
  - [ ] `POST /plugin/incidents` (validate title/severity/owner/slaDueAt).
  - [ ] `PUT /plugin/incidents/:id` (status/severity/summary updates).
  - [ ] `POST /plugin/incidents/:id/assign`.
  - [ ] `POST /plugin/incidents/:id/resolve`.
- [ ] Phase 1 UI:
  - [ ] Route `/plugins/incidents`.
  - [ ] List + severity/status badges + overdue flag.
  - [ ] Detail panel with timeline from `incident_events`.
- [ ] Phase 1 tests:
  - [ ] API allow/deny authz tests.
  - [ ] Incident state transition validation tests.

### B) Approval Workflows Plugin (Immediately After Incidents)
- [x] Phase 1 API scaffold + tables (`approval_workflows`, `approval_requests`, `approval_decisions`, `approval_notifications`).
- [x] Implement approve/reject endpoints with strict state validation.
- [ ] Add queue UI (`pending`, `mine`, `closed`) and approval drawer.
- [ ] Add policy hook integration point (future link with Policy Engine).

### C) Policy Engine Plugin (Third)
- [x] Phase 1 deterministic rules engine only (no agentic execution).
- [x] `POST /plugin/policy-engine/evaluate` for dry-run gate checks.
- [x] Bind policies to high-risk actions (config writes, deploy, dispatch).
- [x] Enforce `allow|warn|deny|require_approval` outcomes.

---

## 1) Incident Management Plugin

### Scope
- [ ] Incident CRUD with severity, status, owner, SLA due date.
- [ ] Timeline/comments and state transitions.
- [ ] Queue views: open, critical, overdue.

### Backend
- [ ] Mount path: `/plugin/incidents`.
- [ ] Endpoints:
  - [ ] `GET /plugin/incidents`
  - [ ] `POST /plugin/incidents`
  - [ ] `PUT /plugin/incidents/:id`
  - [ ] `POST /plugin/incidents/:id/assign`
  - [ ] `POST /plugin/incidents/:id/resolve`
- [ ] DB tables: `incidents`, `incident_events`, `incident_comments`.

### Permissions
- [ ] `incidents:list`
- [ ] `incidents:create`
- [ ] `incidents:update`
- [ ] `incidents:assign`
- [ ] `incidents:resolve`

### Frontend
- [ ] Routes: `/plugins/incidents`, `/plugins/incidents/:id`.
- [ ] Board/list view + details panel + SLA indicators.

### Tests
- [ ] API authz deny/allow by permission.
- [ ] State transition validation tests.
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
- [ ] Queue tabs: pending/mine/closed.
- [x] Approval detail drawer with timeline.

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

### Tests
- [x] Authz deny/allow tests (list/create).
- [x] Rule update and delivery history tests.
- [ ] Delivery retry behavior tests (phase-2 reliability enhancement).

---

## 6) Change Management Plugin

### Scope
- [ ] Change request lifecycle (draft, submitted, approved, deployed).
- [ ] Maintenance windows and risk score.

### Backend
- [ ] Mount path: `/plugin/change-management`.
- [ ] Endpoints:
  - [ ] `GET /plugin/change-management/requests`
  - [ ] `POST /plugin/change-management/requests`
  - [ ] `POST /plugin/change-management/requests/:id/submit`
  - [ ] `POST /plugin/change-management/requests/:id/deploy`
- [ ] DB tables: `change_requests`, `change_windows`, `change_events`.

### Permissions
- [ ] `changes:list`
- [ ] `changes:create`
- [ ] `changes:submit`
- [ ] `changes:deploy`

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

### Tests
- [ ] Authz deny/allow tests for pause/retry actions.
- [x] Retry transitions failed job back to queued.
- [ ] UI action availability follows RBAC permissions.

### Frontend
- [ ] Route: `/plugins/change-management`.
- [ ] Calendar view for change windows.

### Tests
- [ ] State machine tests.
- [ ] Deploy permission tests.

---

## 7) Policy Engine Plugin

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

### Tests
- [x] Deterministic policy evaluation tests.
- [x] Simulation contract tests.

---

## 8) Integration Hub Plugin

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

### Tests
- [x] Connector authz tests.
- [x] Sync run status contract tests.

---

## 9) Data Retention & Lifecycle Plugin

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

### Tests
- [x] Authz deny/allow tests (policies + dry-run).
- [x] Purge safety tests.
- [x] Retention boundary tests.

---

## 10) Tenant / Environment Management Plugin

### Scope
- [ ] Tenant/environment inventory and scoped settings.
- [ ] Safe context switching and profile-aware operations.

### Backend
- [ ] Mount path: `/plugin/tenancy`.
- [ ] Endpoints:
  - [ ] `GET /plugin/tenancy/tenants`
  - [ ] `POST /plugin/tenancy/tenants`
  - [ ] `PUT /plugin/tenancy/tenants/:id`
  - [ ] `GET /plugin/tenancy/environments`
- [ ] DB tables: `tenants`, `tenant_environments`, `tenant_memberships`.

### Permissions
- [ ] `tenancy:list`
- [ ] `tenancy:update`

### Frontend
- [ ] Route: `/plugins/tenancy`.
- [ ] Tenant selector + scoped operations summary.

### Tests
- [ ] Cross-tenant access isolation tests.
- [ ] Scoped query enforcement tests.

---

## 11) Cronjob Orchestrator Plugin

### Scope
- [ ] Central scheduler for recurring jobs (cron and interval).
- [ ] Job registry with enable/disable, concurrency policy, retry policy, timeout.
- [ ] Execution history and manual run trigger.
- [ ] Dispatch jobs to plugin endpoints/events (thin-orchestrator model).

### Backend
- [ ] Mount path: `/plugin/cronjobs`.
- [ ] Endpoints:
  - [ ] `GET /plugin/cronjobs/jobs`
  - [ ] `POST /plugin/cronjobs/jobs`
  - [ ] `PUT /plugin/cronjobs/jobs/:id`
  - [ ] `POST /plugin/cronjobs/jobs/:id/run`
  - [ ] `GET /plugin/cronjobs/runs`
  - [ ] `GET /plugin/cronjobs/runs/:id`
- [ ] DB tables:
  - [ ] `cron_jobs`
  - [ ] `cron_runs`
  - [ ] `cron_dispatches`
  - [ ] `cron_lock_state` (leader lock / single-runner coordination)

### Permissions
- [ ] `cronjobs:list`
- [ ] `cronjobs:create`
- [ ] `cronjobs:update`
- [ ] `cronjobs:run`

### Runtime/Execution Controls
- [ ] Validate cron expression and timezone at create/update.
- [ ] Enforce max run timeout and retry limits.
- [ ] Add idempotency key per scheduled fire window.
- [ ] Prevent overlapping runs based on job concurrency policy.
- [ ] Add dead-letter state for exhausted retries.
- [ ] Emit activity audit events (`cron.job.updated`, `cron.run.started`, `cron.run.failed`, `cron.run.succeeded`).

### Frontend
- [ ] Routes: `/plugins/cronjobs`, `/plugins/cronjobs/runs`.
- [ ] Job table with next run, last run, status, enabled flag.
- [ ] Run history with error details and retry metadata.
- [ ] Manual run action (permission-gated).

### Tests
- [ ] Authz allow/deny tests for management and run actions.
- [ ] Scheduler correctness tests (next-fire computation + timezone handling).
- [ ] Concurrency/idempotency tests (no duplicate side effects).
- [ ] Retry/dead-letter behavior tests.

---

## 12) AI Workflow Orchestrator Plugin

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
- [ ] Routes: `/plugins/ai-workflows`, `/plugins/ai-workflows/:id`.
- [x] Run timeline UI: trigger payload, retrieved context summary, rule evaluation, model output, final decision.
- [x] Replay + manual dispatch controls (permission-gated).

### Tests
- [x] Authz allow/deny tests for each endpoint.
- [x] Idempotency tests (duplicate trigger does not duplicate side effects).
- [x] Decision schema validation tests.
- [x] Dispatch retry/dead-letter tests.
- [x] Contract tests for run detail payload shape.

---

## 13) Logging Center Plugin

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

### Tests
- [ ] Authz tests for logs access and settings updates.
- [ ] Filter query correctness tests.
- [ ] Redaction tests for sensitive payload fields.
- [ ] Retention purge tests.

---

## Delivery Plan (Recommended Order)

- [ ] Wave 1 (Critical): Incident Management, Approval Workflows, Policy Engine, Integration Hub.
- [ ] Wave 2 (Operations): Notification Center, Retention Lifecycle, Compliance Center, Credential Health.
- [ ] Wave 3 (Scale): Tenant Management, Change Management, Cronjob Orchestrator.
- [ ] Wave 4 (Advanced): AI Workflow Orchestrator + optional agentic mode rollout.

## Definition of Done Per Plugin

- [ ] Backend routes implemented and documented.
- [ ] RBAC permissions seeded + UI action guards in place.
- [ ] Frontend pages operational with loading/error/empty states.
- [ ] Integration + contract + authz tests passing.
- [ ] README/docs links updated.
