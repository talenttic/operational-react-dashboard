# Plugin Development Guide

## Purpose

Plugins extend frontend routes and (optionally) backend capabilities.
To keep upgrades safe, add project-specific plugins in `custom/` files only.
This template includes a sample custom module: `custom-automations`.
When `TEMPLATE_MODE=true` and `VITE_TEMPLATE_MODE=true`, bundled sample custom plugins are disabled by default.

Extension compatibility baseline:
- Contract endpoint: `GET /extensions/contracts`
- Policy guide: `docs/upgrade-notes.md`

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

Queue/workflow ops provider configuration:
- `QUEUE_PROVIDER=sqlite` (default): local sqlite-backed queue ops store for bootstrap/dev.
- `QUEUE_PROVIDER=bullmq`: enables Redis-backed BullMQ queue operations.
- `REDIS_URL=<redis-connection-url>` is required when `QUEUE_PROVIDER=bullmq`.
- Worker runtime: run `npm run worker:queues -w @enterprise/api` to process `workflow:*` queues.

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
- Decision validation: dispatch requests reject invalid decision payloads with `422` unless `action`, `destination`, `confidence` (0..1), `rationale`, and `requiresHumanApproval` are valid.
- Workflow audit events: internal app logs include `workflow.triggered`, `workflow.assessed`, `workflow.dispatched`, and `workflow.failed` with source `plugin.ai-workflows`.
- Policy binding: AI dispatch now evaluates active `policy_rules` (resourceType `ai_workflow_dispatch`) and blocks (`403`) when matched actions include `deny`; `require_approval` yields `202`.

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
