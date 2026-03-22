# RBAC Bootstrap Recovery Runbook

This project now fails fast at API startup if baseline RBAC integrity is broken.

Failure examples:
- `RBAC bootstrap failed: missing required role 'admin'`
- `RBAC bootstrap failed: missing required permission 'logs:list'`
- `RBAC bootstrap failed: admin role missing permission 'rbac.roles:list'`

## What Triggers This

- Corrupted/deleted rows in `roles`, `permissions`, or `role_permissions`.
- Manual DB edits that removed baseline records.
- Partial/failed migrations in production.

## Recovery Steps

1. Stop API instances writing to the database.
2. Backup the current sqlite DB file before modifying it.
3. Restart one API instance against the same DB.
4. If startup still fails, inspect tables and restore required baseline rows:
   - roles: `admin`, `user`, `viewer`
   - permissions: seeded `resource:action` keys from `SqliteRbacStore`
   - role-permissions: admin role must include all seeded permissions
5. Re-run API startup and verify health endpoint:
   - `GET /health`
6. Re-validate authz:
   - login as admin
   - call `GET /auth/permissions`
   - call one protected route (`GET /logs`)

## Preventive Controls

- Avoid direct manual edits on RBAC tables in production.
- Keep automated DB backups and restore drills.
- Run integration tests in CI before deploy (`@enterprise/api` test suite).
