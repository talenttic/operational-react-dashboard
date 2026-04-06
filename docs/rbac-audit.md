# RBAC Audit (Refine + Current Backend)

## 1) How RBAC Works in Refine (in this project)

Refine authorization is enforced by `accessControlProvider.can({ resource, action, params })`.

- Frontend gate: [`apps/web/src/providers/accessControlProvider.ts`](../apps/web/src/providers/accessControlProvider.ts)
- Refine wiring: [`apps/web/src/app/App.tsx`](../apps/web/src/app/App.tsx)

Current behavior:
- Permission checks use `${resource}:${action}` keys fetched from `GET /auth/permissions`.
- Route protection is partly outside Refine RBAC:
  - `/admin` is protected by `RequirePermission("admin","list")`.
  - `/settings` is protected by `RequirePermission("settings","list")`.
  - `/logs` is protected by `RequirePermission("logs","list")`.
  - Other plugin routes are protected by `RequireAuth`.

## 2) Current Role Model

Shared user types:
- `UserRole = "admin" | "user"` in [`packages/shared/src/config.ts`](../packages/shared/src/config.ts)
- User payload includes only one role field: [`packages/shared/src/auth.ts`](../packages/shared/src/auth.ts)

Backend RBAC persistence exists in sqlite (`roles`, `permissions`, `role_permissions`, `user_roles`).

## 3) Current Permission Matrix (effective)

`accessControlProvider` resolves permissions from `GET /auth/permissions` and checks canonical `resource:action` keys.

File-level checks:
- global permission gate first (`files:<action>`)
- then optional file grant check against:
  - user grants (`subjectType=user`, `subjectId=user.id`)
  - role grants (`subjectType=role`, `subjectId` in API-returned `roles[]`)

### Resources currently registered in Refine

From plugin registry [`apps/web/src/plugins/registry.tsx`](../apps/web/src/plugins/registry.tsx):
- `dashboard` (`/`)
- `workflows` (`/workflows`)
- `logs` (`/logs`)

Not registered as Refine resources (but routed and protected manually):
- `settings` (`/settings`)
- `admin` (`/admin`)

## 4) Backend Authorization Reality (current)

Backend auth/authorization is token-session + permission checks from DB-backed RBAC assignments:

- Authenticated endpoints:
  - `GET /auth/me`
  - `POST /auth/logout`
- Admin-only endpoints:
  - `GET /config/admin`
  - `PUT /config/admin`
- Permission-gated endpoints include:
  - `/logs` (`logs:list`)
  - `/config/admin` (`settings:list`)
  - `PUT /config/admin` (`settings:update`)
  - `/rbac/*` mutation/list endpoints (role/permission-specific checks)

- Public endpoints include:
  - `/health`, `/database/status`, `/config/public`, `/auth/login`, `/auth/sso/start`

Source: [`apps/api/src/index.ts`](../apps/api/src/index.ts)

Gap closed:
- `/logs` now requires `logs:list` on both API and frontend route guard.
- Legacy role-permission fallback has been removed; users without role assignments have no effective permissions.
- RBAC bootstrap now includes startup integrity validation for baseline roles/permissions/admin role links.

## 5) Data Provider / Action Surface

Refine data provider supports actions:
- `getList`, `getOne`, `create`, `update`, `deleteOne`, `custom`, `getMany`

Source: [`apps/web/src/providers/buildDataProvider.ts`](../apps/web/src/providers/buildDataProvider.ts)

Current pages mostly call explicit fetch APIs (`/config/admin`, `/logs`, etc.) and do not consistently use `useCan`/`CanAccess` for element-level authorization.

## 6) File Access Management Status

There is currently no file entity model or file ACL model in backend/frontend.

To support “manage access to files”, we need:
- `files` domain object (or map to existing asset/document entities)
- file-level permission model (owner, role grants, explicit user grants, optional scope)
- backend checks on file endpoints
- UI for per-file grants

## 7) Gaps to Close Before Full RBAC UI

1. Persisted RBAC model is missing (roles/permissions/assignments).
2. Endpoint-by-endpoint API authorization audit is not fully complete/documented.
3. Refine RBAC checks are still frontend-side checks and must stay aligned with backend middleware.
4. Route/resource permission naming still mixes `resource_action` (frontend map) and `resource:action` (API).
5. File ACL model exists but needs expansion for real file entities and lifecycle.

## 8) Canonical Permission Key Proposal (for implementation)

Use `resource:action` canonical keys (store + API), map to Refine `resource`/`action` at runtime.

Initial set:
- `dashboard:list`
- `workflows:list`
- `workflows:create`
- `logs:list`
- `settings:list`
- `settings:update`
- `admin:list`
- `rbac.roles:list|create|update|delete`
- `rbac.permissions:list|update`
- `rbac.assignments:update`
- `files:list|read|create|update|delete|share`
- `db.connectors:list|create|update|delete|test`
- `db.explorer:list|read|create|update|delete`
- `apigw:list|read|create|update|delete|publish|test`
- `interop:list|read|dispatch|retry|replay|admin`

## 9) Current Audit Trail Implementation

RBAC mutation events are now persisted in sqlite table:
- `rbac_audit_logs`

Stored fields:
- actor identity (`actor_user_id`, `actor_email`, `actor_role`)
- action (`rbac.role.create`, `rbac.role.update`, `rbac.role.delete`, `rbac.role_permissions.update`, `rbac.user_roles.update`, `rbac.file_grant.upsert`)
- entity type/id
- payload (JSON with before/after or created data)
- source IP
- timestamp

API endpoint:
- `GET /rbac/audit?limit=100` (requires `rbac.permissions:list`)
- Supported query params:
  - `limit` (1-500)
  - `action` (contains match)
  - `actor` (matches `actor_email` or `actor_user_id`)
  - `entity` (matches `entity_type` or `entity_id`)
  - `entityType` (contains match)
  - `entityId` (contains match)
  - `from` / `to` (ISO or parseable datetime)

Retention and purge:
- `RBAC_AUDIT_PURGE_ENABLED` (default `true`)
- `RBAC_AUDIT_RETENTION_DAYS` (default `90`)
- `RBAC_AUDIT_PURGE_INTERVAL_MINUTES` (default `60`)
- Purge runs at API startup and then on a fixed interval.

Mutation endpoints that emit audit events:
- `POST /rbac/roles`
- `PUT /rbac/roles/:id`
- `DELETE /rbac/roles/:id`
- `PUT /rbac/roles/:id/permissions`
- `PUT /rbac/users/:userId/roles`
- `PUT /rbac/files/access`

Plugin activity audit events now emitted from workflow interop lifecycle:
- `admin.user.created`
- `admin.user.updated`
- `admin.user.password_reset`
- `admin.user.deleted`
- `db.connector.created`
- `db.connector.updated`
- `db.connector.deleted`
- `db.connector.tested`
- `db.row.created`
- `db.row.updated`
- `db.row.deleted`
- `apigw.connection.created`
- `apigw.connection.updated`
- `apigw.connection.deleted`
- `apigw.connection.tested`
- `apigw.api.imported`
- `apigw.api.published`
- `apigw.policy.updated`
- `apigw.route.tested`
- `interop.profile.created`
- `interop.profile.updated`
- `interop.profile.deleted`
- `interop.connection.tested`
- `interop.dispatch.requested`
- `interop.dispatch.sent`
- `interop.dispatch.failed`
- `interop.dispatch.dead_lettered`
- `interop.dispatch.retried`
- `interop.dispatch.replayed`
- `interop.callback.received`
- `interop.callback.rejected`

## 10) Next Build Step

Complete endpoint-by-endpoint authorization hardening and least-privilege defaults:
- audit every non-public API route for explicit permission middleware
- align frontend route guards with backend permission keys
- add permission-denied regression tests for each newly-protected route
