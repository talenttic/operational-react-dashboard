# Database Configuration

## Provider Options

- `sqlite` (default for local)
- `postgres`
- `supabase-direct`

Set provider through:
- `.env`: `DATABASE_PROVIDER=...`
- or DB runtime config patch from Settings page.

## Environment Variables

### sqlite

```bash
DATABASE_PROVIDER=sqlite
SQLITE_PATH=apps/api/data/app.sqlite
DB_BACKUP_DIR=apps/api/data/backups
```

### postgres

```bash
DATABASE_PROVIDER=postgres
POSTGRES_URL=postgres://user:pass@host:5432/db
```

### supabase-direct

```bash
DATABASE_PROVIDER=supabase-direct
SUPABASE_URL=https://<project>.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

## Status Endpoint

Use `GET /database/status`:
- Returns selected provider.
- Returns readiness status based on required env variables.

## Current Scope

- Runtime config patch storage is sqlite-backed.
- Provider readiness is implemented for postgres/supabase-direct.
- Full application data persistence adapter can be added behind the same provider contract.

## Database Explorer Plugin Connectors

`database-explorer` supports per-connector engine settings for `sqlite`, `mysql`, and `postgres`.

**SQLite path requirement**:
- Use an **absolute path on the API host**, not a relative path.
- Example (local dev): `/root/refine-react-dashboard/apps/api/data/app.sqlite`
- Do not repeat path segments (avoid `apps/api/apps/api/...`).

Connector fields:
- `sqlite`: `path`
- `mysql`/`postgres`: `host`, `port`, `databaseName`, `username`, optional `sslMode` (`disable` or `require`)
- Secret fields (`password`) are encrypted at rest and never returned in API responses.

Operational limits and guardrails:
- Row browse endpoint hard cap: `limit <= 200`
- Row mutation payload limit: `<= 100` fields and `<= 32 KB` JSON payload
- Row mutation rate limit: `40` writes per actor+connector per `60s`
- Connection test timeout baseline: `8s`

Recommended SSL posture:
- Production `mysql`/`postgres` connectors should use `sslMode=require`.
- Keep connector accounts least-privileged to required schemas/tables only.

## Seed Data

Use the seed command to initialize baseline users/roles in sqlite:

```bash
npm run seed
```

Behavior:
- upserts direct auth admin user from `DIRECT_AUTH_*`
- assigns RBAC role `admin` to that user
- optionally seeds sample operator/viewer users (controlled by `SEED_SAMPLE_USERS`)

## Migrations and Rollback

Use migration scripts for schema changes:

```bash
npm run db:migrate
```

Rollback to the latest backup snapshot:

```bash
npm run db:rollback
```

Rollback to a specific backup file:

```bash
npm run db:rollback -- --backup=apps/api/data/backups/pre-migrate-YYYY-MM-DDTHH-mm-ss-sssZ.sqlite
```

Notes:
- Migrations are loaded from `apps/api/migrations/*.sql` in filename order.
- Applied versions are tracked in `schema_migrations`.
- Pre-migration and pre-rollback snapshots are written to `apps/api/data/backups` by default.
- Override backup location with `DB_BACKUP_DIR`.
