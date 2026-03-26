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
- `incidents:comment`
- Default seed behavior: `admin` includes all of the above; `user` and `viewer` do not.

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
