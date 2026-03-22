# Database Migration Strategy

## Objectives

- Apply schema changes deterministically across environments.
- Keep rollback practical for sqlite deployments.
- Provide an operator-friendly runbook with minimum moving parts.

## Commands

Apply pending migrations:

```bash
npm run db:migrate
```

Rollback to the most recent backup:

```bash
npm run db:rollback
```

Default rollback selects the latest `pre-migrate-*` backup (or latest snapshot if no pre-migrate backup exists).

Rollback to a selected backup:

```bash
npm run db:rollback -- --backup=apps/api/data/backups/pre-migrate-YYYY-MM-DDTHH-mm-ss-sssZ.sqlite
```

## How It Works

- Migration SQL files live in `apps/api/migrations` and must follow `NNN_name.sql`.
- `db:migrate`:
  - loads `.env` (`SQLITE_PATH`, optional `DB_BACKUP_DIR`)
  - snapshots current database before applying migrations
  - applies each unapplied migration inside a transaction
  - records applied versions in `schema_migrations`
  - updates `PRAGMA user_version` to the latest migration version
- `db:rollback` restores a backup snapshot to `SQLITE_PATH` and snapshots current DB first.

## Authoring Rules

- Use additive/compatible SQL where possible.
- Keep one logical change per migration file.
- Never edit an already applied migration file; create a new migration.
- Test migration and rollback locally before merging:
  - `npm run db:migrate`
  - verify app boot + smoke tests
  - `npm run db:rollback`
  - verify recovery

## Operational Guidance

- Run migrations during controlled deployment windows.
- Keep backup snapshots until release validation completes.
- For production, copy snapshots to durable storage outside app host.
