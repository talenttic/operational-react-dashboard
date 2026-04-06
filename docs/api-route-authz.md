# API Route Authorization Matrix

Source of truth: [`apps/api/src/index.ts`](../apps/api/src/index.ts)

## Access Levels

- `public`: no token required
- `auth`: valid bearer token required (`requireAuth`)
- `permission:<key>`: token + specific permission required (`requirePermission("<key>")`)

## Route Matrix

| Method | Route | Access |
| --- | --- | --- |
| `GET` | `/health` | `public` |
| `GET` | `/database/status` | `public` |
| `GET` | `/metrics` | `public` |
| `GET` | `/extensions/contracts` | `public` |
| `GET` | `/config/public` | `public` |
| `POST` | `/auth/login` | `public` |
| `POST` | `/auth/sso/start` | `public` |
| `GET` | `/auth/oidc/callback` | `public` |
| `POST` | `/auth/saml/acs` | `public` |
| `POST` | `/auth/password-reset` | `public` |
| `GET` | `/logs` | `permission:logs:list` |
| `GET` | `/plugin/logging/export` | `permission:logs:list` |
| `GET` | `/plugin/logging/exports` | `permission:logs:list` |
| `GET` | `/plugin/logging/exports/all` | `permission:logs.exports:list` |
| `GET` | `/plugin/logging/saved-views` | `permission:logs:list` |
| `POST` | `/plugin/logging/saved-views` | `permission:logs:list` |
| `DELETE` | `/plugin/logging/saved-views/:id` | `permission:logs:list` |
| `GET` | `/plugin/logging/settings` | `permission:logs:list` |
| `GET` | `/plugin/logging/retention-preview` | `permission:logs.settings:update` |
| `PUT` | `/plugin/logging/settings` | `permission:logs.settings:update` |
| `GET` | `/auth/permissions` | `auth` |
| `GET` | `/config/admin` | `permission:settings:list` |
| `PUT` | `/config/admin` | `permission:settings:update` |
| `GET` | `/admin/users` | `permission:users:list` |
| `POST` | `/admin/users` | `permission:users:create` |
| `PUT` | `/admin/users/:id` | `permission:users:update` |
| `POST` | `/admin/users/:id/password-link` | `permission:users:update` |
| `DELETE` | `/admin/users/:id` | `permission:users:delete` |
| `GET` | `/plugins/status` | `permission:plugins:list` |
| `PUT` | `/plugins/status/:pluginId` | `permission:plugins:update` |
| `GET` | `/auth/diagnostics` | `permission:settings:list` |
| `GET` | `/auth/me` | `auth` |
| `POST` | `/auth/logout` | `auth` |
| `GET` | `/rbac/roles` | `permission:rbac.roles:list` |
| `POST` | `/rbac/roles` | `permission:rbac.roles:create` |
| `PUT` | `/rbac/roles/:id` | `permission:rbac.roles:update` |
| `DELETE` | `/rbac/roles/:id` | `permission:rbac.roles:delete` |
| `GET` | `/rbac/permissions` | `permission:rbac.permissions:list` |
| `GET` | `/rbac/roles/:id/permissions` | `permission:rbac.permissions:list` |
| `PUT` | `/rbac/roles/:id/permissions` | `permission:rbac.permissions:update` |
| `GET` | `/rbac/users/:userId/roles` | `permission:rbac.permissions:list` |
| `PUT` | `/rbac/users/:userId/roles` | `permission:rbac.assignments:update` |
| `GET` | `/rbac/files/access` | `permission:files:list` |
| `PUT` | `/rbac/files/access` | `permission:files:share` |
| `GET` | `/rbac/audit` | `permission:rbac.permissions:list` |

## Notes

- Core API authorization now relies only on DB-backed RBAC assignments (`user_roles` + `role_permissions`); legacy role-to-permission fallback has been removed.
- API startup now validates baseline RBAC seeds (roles/permissions/admin role links) and fails fast if bootstrap integrity is broken.
- Plugin routes registered through `registerApiPlugins(...)` are not listed here; each plugin must document and enforce its own route-level authorization.
- Current plugin examples (tested in API integration suite):
  - `GET /plugin/incident-center/health` -> `permission:workflows:list`
  - `POST /plugin/automations/jobs/:id/run` -> `permission:workflows:create`
  - `GET /plugin/webhooks/endpoints` -> `permission:webhooks:list`
  - `POST /plugin/webhooks/endpoints` -> `permission:webhooks:update`
  - `GET /plugin/webhooks/deliveries` -> `permission:webhooks:list`
  - `POST /plugin/webhooks/test` -> `permission:webhooks:update`
- This matrix should be updated whenever new core routes are added or permission keys are changed.
