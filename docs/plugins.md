# Plugin Development Guide

## Purpose

Plugins extend frontend routes and (optionally) backend capabilities.
To keep upgrades safe, add project-specific plugins in `custom/` files only.
This template includes a sample custom module: `custom-automations`.
When `TEMPLATE_MODE=true` and `VITE_TEMPLATE_MODE=true`, runtime plugin loading follows the shared manifest starter-pack defaults.

Extension compatibility baseline:
- Contract endpoint: `GET /extensions/contracts`
- Policy guide: `docs/upgrade-notes.md`

Developer onboarding references:
- In-app developer guide: `/developer-docs`
- First workflow/pipeline runbook: `docs/quick-start.md` (section: "First Workflow and Pipeline (Developer Path)")

## Plugin Manifest (Week 2 Foundation)

Runtime loading is now manifest-aware using shared manifest metadata in:
- `packages/shared/src/pluginManifest.ts`

Manifest schema:
- `id`: plugin identifier matching runtime plugin definitions
- `surfaces`: `api`, `web`, or both
- `enabledInTemplate`: whether plugin is included when template mode is enabled
- `forceActiveInTemplate` (web): forces active status for starter-pack routes in template mode

Migration path:
1. Keep static plugin definitions in existing registries (`core/*`, `custom/*`).
2. Add/update plugin entry in `pluginManifest` to control runtime inclusion order and template starter-pack behavior.
3. Move to package/distribution loading after manifest coverage is complete.

Starter-pack behavior:
- Template mode includes a minimal workflow-capable plugin pack by manifest configuration.
- Static registries remain as compatibility fallback if manifest selection is empty.

System plugin management permissions:
- `plugins:list`: allows viewing plugin status inventory (`/system/plugins`, `GET /plugins/status`).
- `plugins:update`: allows activating/deactivating plugins (`PUT /plugins/status/:pluginId`).
- Keep `plugins:update` limited to trusted admin roles.
- Default seed behavior: `admin` has both permissions; `user` and `viewer` do not.

Incident management API permissions:
- `incidents:list`
- `incidents:read`
- `incidents:create`
- `incidents:update`
- `incidents:assign`
- `incidents:resolve`
- `incidents:comment`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/incidents` (legacy alias `/plugin/incident-management` is retained).

Queue/workflow ops API permissions:
- `queues:list`
- `queues:pause`
- `queues:retry`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Queue job timeline endpoint: `GET /plugin/queue-ops/jobs/:id/events` returns standardized workflow events for queue job lifecycle visibility.
- Standardized workflow events: queue job create/retry paths emit ordered lifecycle events (`trigger.*` -> `profile.resolved` -> `workflow.step.started` -> terminal `workflow.step.*`/`workflow.run.*`), with retry actions logged via `workflow.action.dispatched`.
- Web UI: `/plugins/queue-ops` includes a per-job events panel opened from each row.
- Queue jobs expose `lifecycleState` in addition to base `state`, with derived values `retrying` and `dead_letter` for operational visibility.

Queue/workflow ops provider configuration:
- `QUEUE_PROVIDER=sqlite` (default): local sqlite-backed queue ops store for bootstrap/dev.
- `QUEUE_PROVIDER=bullmq`: enables Redis-backed BullMQ queue operations.
- `REDIS_URL=<redis-connection-url>` is required when `QUEUE_PROVIDER=bullmq`.
- Worker runtime: run `npm run worker:queues -w @enterprise/api` to process `workflow:*` queues.
- Demo queue job payload (`POST /plugin/queue-ops/jobs`) can include worker controls: `correlationId`, `idempotencyKey`, `simulateFailure`, and `failureMode` (`retryable|unrecoverable`) for transition validation.
- Worker handler registry: queue workers resolve handlers by queue + step (`default` fallback per queue) instead of a generic placeholder processor.
- Deterministic retry/dead-letter/idempotency controls:
  - idempotency key precedence: explicit job key -> payload key -> workflow+step+correlation fallback.
  - idempotency state is persisted in Redis (`workflow:idempotency:*`) with statuses `processing|retrying|completed|dead_letter`.
  - retries/dead-letter are deterministic by attempt count and unrecoverable error classification.
- Worker operational settings:
  - `QUEUE_WORKER_CONCURRENCY` (default `4`)
  - `QUEUE_WORKER_IDEMPOTENCY_TTL_SECONDS` (default `86400`)
  - `QUEUE_WORKER_PROCESSING_DELAY_MS` (default `120`)
- Structured worker telemetry: JSON logs emit `worker.job_started`, `worker.job_retry_scheduled`, `worker.job_dead_letter`, `worker.job_completed`, and runtime failure events.

Campaign pipeline sample workflow endpoints:
- `GET /plugin/campaign-pipelines/samples`
- `GET /plugin/campaign-pipelines/samples/runs`
- `GET /plugin/campaign-pipelines/samples/:sampleId`
- `POST /plugin/campaign-pipelines/samples/:sampleId/bootstrap`
- `POST /plugin/campaign-pipelines/samples/:sampleId/run`
- `GET /plugin/campaign-pipelines/samples/presets`
- `GET /plugin/campaign-pipelines/samples/presets/:presetId`
- `POST /plugin/campaign-pipelines/samples/presets/:presetId/bootstrap`
- `POST /plugin/campaign-pipelines/samples/presets/:presetId/run`
- `POST /plugin/campaign-pipelines/samples/presets/:presetId/run-with-qa`
- Interop contract endpoints:
  - `GET /plugin/campaign-pipelines/interop/contracts`
  - `POST /plugin/campaign-pipelines/interop/executors/:executorId/dispatch`
  - `POST /plugin/campaign-pipelines/interop/executors/:executorId/callback`
- Purpose: quickly instantiate and execute sample workflows with plugin/integration bindings applied.
- Starter preset IDs: `onboarding`, `incident-response`, `campaign-launch`.
- Composition contract: each sample now publishes `composition.pluginRefs`, `composition.integrationRefs`, and `composition.dataFlow[]` so teams can reuse integration wiring across plugins without hardcoded coupling.
- Workflow run events: campaign pipeline executions emit standardized workflow events (`trigger.*`, `profile.resolved`, `workflow.step.*`, `workflow.action.dispatched`, `policy.evaluated`, `approval.required`, `workflow.run.*`) with legacy `workflow.execution.*` emitted in parallel for compatibility.
- External interop contract: dispatch/callback requires correlation and run identifiers (`correlationId`, `executionId`) and callback reconciliation is appended to local run timeline (`workflow.interop.*`) without replacing local source-of-truth records.
- Run override contract (`POST /samples/:sampleId/run`):
  - `triggerType`: `manual | webhook | cron`
  - `integrations`: optional partial overrides (`webhook`, `notifications`, `cron`, `approval`, `rules`; set key to `null` to disable)
  - `payload`: optional payload overrides merged onto sample default payload
- Sample run history contract (`GET /samples/runs`):
  - query params: `limit`, optional `sampleId`
  - returns recent sample-origin executions across workflows with `workflowName` for dashboard visibility

Integration hub API permissions:
- `integrations:list`
- `integrations:update`
- `integrations:test`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.

Secrets & credential health API permissions:
- `credentials:list`
- `credentials:update`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/credentials` for health summary, metadata item create, and metadata item update.
- Storage policy: `credential_inventory` stores metadata only (owner, expiry, rotation fields, notes); no secret values are persisted.

Audit & compliance API permissions:
- `compliance:list`
- `compliance:export`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/compliance` for unified event exploration, controls status, and export metadata records.
- Export persistence: `compliance_reports` stores report metadata and file references (`file_ref`) for generated compliance artifacts.

Change management API permissions:
- `changes:list`
- `changes:create`
- `changes:submit`
- `changes:deploy`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/change-management` for request lifecycle (`draft -> submitted -> approved -> deployed`) and maintenance window visibility.

Cronjob orchestrator API permissions:
- `cronjobs:list`
- `cronjobs:create`
- `cronjobs:update`
- `cronjobs:run`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/cronjobs` for job registry, run execution, and run history.
- Runtime controls include cron/timezone validation, idempotency by scheduled fire window, retry/dead-letter states, and concurrency guardrails.

Approval workflows API permissions:
- `approvals:list`
- `approvals:read`
- `approvals:create`
- `approvals:update`
- `approvals:request`
- `approvals:decide`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/approval-workflows` for workflows, requests, decision actions, and notifications.

AI workflow orchestrator API permissions:
- `aiworkflows:list`
- `aiworkflows:create`
- `aiworkflows:replay`
- `aiworkflows:dispatch`
- `aiworkflows:update`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Dispatch behavior: `POST /plugin/ai-workflows/runs/:id/dispatch` now performs first attempt immediately, stores retry metadata, and supports manual retry via `POST /plugin/ai-workflows/dispatches/:id/retry` until `dead_letter`.
- Run timeline endpoint: `GET /plugin/ai-workflows/runs/:id/events` exposes standardized workflow events for run-level monitoring.
- Decision validation: dispatch requests reject invalid decision payloads with `422` unless `action`, `destination`, `confidence` (0..1), `rationale`, and `requiresHumanApproval` are valid.
- Workflow audit events: internal app logs include `workflow.triggered`, `workflow.assessed`, `workflow.dispatched`, and `workflow.failed` with source `plugin.ai-workflows`.
- Guardrail/dispatch sequencing: dispatch emits explicit `dispatch_guardrails` and `dispatch` step lifecycle events (`workflow.step.started|completed|paused|failed`), with `policy.evaluated`/`approval.required` on `dispatch_guardrails` and `workflow.action.dispatched` on `dispatch`.
- Standardized workflow events: `ai-workflows` now emits `trigger.*`, `profile.resolved`, `workflow.step.*`, `workflow.action.dispatched`, `policy.evaluated`, `approval.required`, and terminal `workflow.run.*` events.
- Web UI: `/plugins/ai-workflows` includes a run-level standardized events table in Run Detail.
- Policy binding: AI dispatch now evaluates active `policy_rules` (resourceType `ai_workflow_dispatch`) and blocks (`403`) when matched actions include `deny`; `require_approval` yields `202`.

Database explorer API permissions:
- `db.connectors:list`
- `db.connectors:create`
- `db.connectors:update`
- `db.connectors:delete`
- `db.connectors:test`
- `db.explorer:list`
- `db.explorer:read`
- `db.explorer:create`
- `db.explorer:update`
- `db.explorer:delete`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/database-explorer` for connector profile CRUD and connection test history.
- Read-only explorer endpoints currently available:
  - `GET /plugin/database-explorer/connectors/:id/schemas`
  - `GET /plugin/database-explorer/connectors/:id/tables`
  - `GET /plugin/database-explorer/connectors/:id/tables/:table/columns`
  - `GET /plugin/database-explorer/connectors/:id/tables/:table/rows?limit=&offset=&sortBy=&sortDir=&filter=`
- Mutation endpoints (primary-key tables only):
  - `POST /plugin/database-explorer/connectors/:id/tables/:table/rows`
  - `PUT /plugin/database-explorer/connectors/:id/tables/:table/rows/:pk`
  - `DELETE /plugin/database-explorer/connectors/:id/tables/:table/rows/:pk`
- Write guardrails:
  - mutation payload limit: 100 fields / 32 KB JSON body.
  - per-actor+connector mutation rate limit: 40 writes per 60 seconds (`429` + `Retry-After` on breach).
- Connector audit visibility endpoint:
  - `GET /plugin/database-explorer/connectors/:id/audit-events`
- Audit actions emitted to activity audit stream:
  - `db.connector.created`
  - `db.connector.updated`
  - `db.connector.deleted`
  - `db.connector.tested`
  - `db.row.created`
  - `db.row.updated`
  - `db.row.deleted`

Discovery Studio API permissions:
- `discovery:list`
- `discovery:read`
- `discovery:create`
- `discovery:update`
- `discovery:delete`
- `discovery:comment`
- `discovery:invite`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/discovery-studio`.
- Session endpoints:
  - `GET /plugin/discovery-studio/sessions`
  - `GET /plugin/discovery-studio/sessions/:id`
  - `PUT /plugin/discovery-studio/sessions/:id`
  - `DELETE /plugin/discovery-studio/sessions/:id`
  - `POST /plugin/discovery-studio/sessions/:id/request`
- Comment endpoints:
  - `GET /plugin/discovery-studio/sessions/:id/comments`
  - `POST /plugin/discovery-studio/sessions/:id/comments`
- Invite endpoints:
  - `POST /plugin/discovery-studio/invites`
  - `POST /plugin/discovery-studio/invites/:id/remind`
  - `GET /plugin/discovery-studio/invite/:token`
  - `POST /plugin/discovery-studio/invite/:token/refresh`
  - `PUT /plugin/discovery-studio/invite/:token/sessions/:id`
  - `GET /plugin/discovery-studio/invite/:token/sessions/:id/comments`
  - `POST /plugin/discovery-studio/invite/:token/sessions/:id/comments`
- Audit actions emitted to activity audit stream:
  - `discovery.session.created`
  - `discovery.session.updated`
  - `discovery.session.deleted`
  - `discovery.comment.created`
  - `discovery.invite.created`
  - `discovery.request.sent`
  - `discovery.reminder.sent`
  - `discovery.invite.refreshed`

PDF generator API permissions:
- `pdf:render`
- `pdf:read`
- Endpoint set is mounted at `/plugin/pdf`.
- Render endpoint:
  - `POST /plugin/pdf/render`
- File download endpoint:
  - `GET /plugin/pdf/files/:id`
- Audit actions emitted to activity audit stream:
  - `pdf.rendered`

API gateway manager API permissions:
- `apigw:list`
- `apigw:read`
- `apigw:create`
- `apigw:update`
- `apigw:delete`
- `apigw:publish`
- `apigw:test`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/api-gateway-manager`.
- Provider secrets are encrypted at rest (configure `APIGW_SECRET_ENCRYPTION_KEY` in production) and are never returned in API payloads.
- Provider profile endpoints:
  - `GET /plugin/api-gateway-manager/providers`
  - `GET /plugin/api-gateway-manager/providers/capabilities`
  - `POST /plugin/api-gateway-manager/providers`
  - `PUT /plugin/api-gateway-manager/providers/:id`
  - `DELETE /plugin/api-gateway-manager/providers/:id`
  - `POST /plugin/api-gateway-manager/providers/:id/test`
- Provider adapter contract is now centralized and provider-neutral with methods:
  - `testConnection`, `listGateways`, `listApis`, `getApi`, `upsertApi`, `deleteApi`
  - `listOperations`, `upsertPolicy`, `publishRevision`
  - `listSubscriptions`, `createSubscription`, `testRoute`
- Provider profiles and connection tests include capability metadata for UI capability-aware rendering.
- Inventory reads (`providers`, `gateways`, `apis`, `subscriptions`) use short-lived in-memory caching with write-triggered invalidation.
- API inventory and lifecycle endpoints:
  - `GET /plugin/api-gateway-manager/apis` (supports `providerProfileId`, `q`, `lifecycle`, `sortBy`, `sortDir`, `limit`, `offset`)
  - `POST /plugin/api-gateway-manager/apis`
  - `PUT /plugin/api-gateway-manager/apis/:id`
  - `DELETE /plugin/api-gateway-manager/apis/:id`
  - `POST /plugin/api-gateway-manager/apis/import-openapi`
  - `GET /plugin/api-gateway-manager/apis/:id/operations`
  - `GET /plugin/api-gateway-manager/apis/:id/policies`
  - `PUT /plugin/api-gateway-manager/apis/:id/policies`
  - `POST /plugin/api-gateway-manager/apis/:id/publish`
  - `GET /plugin/api-gateway-manager/apis/:id/publish-history`
  - `GET /plugin/api-gateway-manager/apis/:id/route-tests`
  - `GET /plugin/api-gateway-manager/subscriptions`
  - `POST /plugin/api-gateway-manager/subscriptions`
  - `POST /plugin/api-gateway-manager/routes/test`
- Audit actions emitted to activity audit stream:
  - `apigw.connection.created`
  - `apigw.connection.updated`
  - `apigw.connection.deleted`
  - `apigw.connection.tested`
  - `apigw.api.imported`
  - `apigw.api.published`
  - `apigw.policy.updated`
  - `apigw.route.tested`
- Publish endpoint supports idempotency:
  - request key precedence: body `idempotencyKey` then `x-idempotency-key`, else deterministic fallback.
  - duplicate publish requests for the same API+idempotency key return the existing publish event with `meta.deduplicated=true`.
- Provider operation runtime controls:
  - timeout/retry wrapper for adapter operations.
  - bounded publish concurrency (`APIGW_PUBLISH_MAX_CONCURRENCY`).
  - provider circuit breaker/backoff on repeated failures.
  - structured operation logs include provider profile, operation name, attempt, status, error code, and latency.

Workflow interop API permissions:
- `interop:list`
- `interop:read`
- `interop:dispatch`
- `interop:retry`
- `interop:replay`
- `interop:admin`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.
- Endpoint set is mounted at `/plugin/workflow-interop`.
- Provider profile endpoints:
  - `GET /plugin/workflow-interop/providers`
  - `POST /plugin/workflow-interop/providers`
  - `PUT /plugin/workflow-interop/providers/:id`
  - `DELETE /plugin/workflow-interop/providers/:id`
  - `POST /plugin/workflow-interop/providers/:id/test`
- Provider auth profile options:
  - `authMode`: `none` | `bearer` | `api_key`
  - `authHeaderName`: custom header for `api_key` mode (default `x-api-key`)
  - `secret`: encrypted at rest; used for callback signature verification and outbound auth header/token.
- Dispatch lifecycle endpoints:
  - `POST /plugin/workflow-interop/dispatch`
  - `GET /plugin/workflow-interop/dispatches` (supports `providerProfileId`, `status`, `correlationId`, `executionId`, `from`, `to`, `limit`)
  - `GET /plugin/workflow-interop/dispatches/:id`
  - `POST /plugin/workflow-interop/dispatches/:id/retry`
  - `POST /plugin/workflow-interop/dispatches/:id/replay`
  - `POST /plugin/workflow-interop/dispatches/retry-due` (bounded-concurrency retry processor for due failed dispatches)
- Callback and dead-letter endpoints:
  - `POST /plugin/workflow-interop/callbacks/:providerId`
  - `GET /plugin/workflow-interop/callbacks/:providerId/health`
  - `GET /plugin/workflow-interop/callbacks/:providerId/events`
  - `GET /plugin/workflow-interop/dead-letters`
  - `GET /plugin/workflow-interop/dead-letters/records`
  - `POST /plugin/workflow-interop/dead-letters/:id/requeue`
- Dispatch idempotency semantics:
  - key precedence: explicit `idempotencyKey` (or `x-idempotency-key`) -> `payload.idempotencyKey`/`payload.idempotency_key` -> deterministic hash fallback.
  - when a matching provider+idempotency key already exists, API returns the existing dispatch with `meta.deduplicated=true`.
- Retry scheduler semantics:
  - failed callbacks are scheduled with exponential backoff (`nextRetryAt`) until `maxAttempts` is reached.
  - due retries can be processed via `POST /plugin/workflow-interop/dispatches/retry-due` using bounded concurrency.
  - exhausted retries transition dispatches to `dead_letter` and persist dead-letter history records.
- Outbound delivery mode:
  - `INTEROP_OUTBOUND_DELIVERY_MODE=stub|http` (default `stub`).
  - in `http` mode, dispatch requests send canonical trigger payloads to provider `webhookUrl`.
  - outbound circuit breaker:
    - `INTEROP_OUTBOUND_CIRCUIT_FAILURE_THRESHOLD` controls consecutive failures before opening.
    - `INTEROP_OUTBOUND_CIRCUIT_OPEN_MS` controls cooldown duration while calls are short-circuited.
- Callback security contract:
  - requires `x-interop-timestamp` and `x-interop-signature` (or `timestamp`/`signature` in body).
  - accepted skew window: 5 minutes.
  - signature algorithm: `hex(hmac_sha256(secret, "${timestamp}.${dispatchId}.${status}.${providerRunId}.${checkpoint}"))`.
  - callback `providerRunId` is normalized from `providerRunId`, `executionId`, `runId`, and related n8n-compatible fields.
  - callback status is normalized to canonical states: `acknowledged`, `running`, `completed`, `failed`, `dead_letter`.
  - callbacks with missing/invalid signatures are rejected with `401`.

Quick scaffold command:

```bash
npm run create:module -- <module-name>
npm run create:module -- <module-name> --inactive --resource-name <resource_key>
npm run create:plugin -- <plugin-name>
npm run create:plugin -- <plugin-name> --inactive --resource-name <resource_key>
```

Flags supported by both generators:
- `--inactive`: scaffold entry with `status: "inactive"`.
- `--resource-name <value>`: override generated frontend resource key (letters, numbers, underscore).

## Frontend Plugin Steps

1. Add page component in `apps/web/src/custom/pages`.
2. Register plugin in `apps/web/src/custom/plugins/customPlugins.tsx`.
3. Provide:
   - `id`
   - `name`
   - `status`
   - `description`
   - optional `resource`
   - route `{ path, render }`
4. Ensure plugin status is enabled (for core toggles use `apps/web/src/plugins/plugin-config.ts`).
5. Do not edit `apps/web/src/core/plugins/corePlugins.tsx` for project customization.

### Example

```ts
{
  id: "analytics",
  name: "Analytics",
  status: "active",
  description: "Analytics dashboard views",
  resource: { name: "analytics", list: "/analytics" },
  route: {
    path: "/analytics",
    render: () => <AnalyticsPage />,
  },
}
```

## Backend Plugin Pattern

Recommended structure:

- `apps/api/src/custom/plugins/<plugin-id>/routes.ts`
- `apps/api/src/custom/plugins/<plugin-id>/service.ts`

Then register from `apps/api/src/custom/plugins/customPlugins.ts`:

```ts
import { analyticsRouter } from "./analytics/routes";

export const customApiPlugins = [
  {
    id: "analytics",
    mountPath: "/plugin/analytics",
    register: (app, context) => {
      app.use("/plugin/analytics", context.requireAuth, analyticsRouter);
    },
  },
];
```

Plugin context middleware template:
- `context.guards.auth`
- `context.guards.admin`
- `context.guards.permission("<key>")`
- `context.validateBody(validator, options)`

## Frontend + Backend Connection

1. Backend exposes endpoints for plugin data.
2. Frontend page fetches from API (`API_URL`).
3. Optional: add Refine resource in plugin registration.
4. Keep all project overrides in `custom/*` to stay update-safe.

Core plugin status flow:
- UI inventory/controls are in `/system/plugins`.
- Active/inactive status is persisted in API sqlite settings (`app_settings`) per config profile.
- Core dashboard plugin is treated as required and cannot be disabled from UI.

## Checklist For New Plugin

- Route appears in UI.
- Optional resource defined.
- API endpoint exists (if needed).
- Access control rules considered.
- Plugin documented in `docs/plugins.md` update section.

## Included Example

- Frontend plugin: `apps/web/src/custom/plugins/customPlugins.tsx`
- Frontend page: `apps/web/src/custom/pages/AutomationsPage.tsx`
- Backend plugin: `apps/api/src/custom/plugins/customPlugins.ts`
- Backend routes: `apps/api/src/custom/plugins/automations.ts`
- Webhook plugin docs: `docs/webhooks.md`
