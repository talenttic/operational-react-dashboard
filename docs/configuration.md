# Configuration Model

## Goal

Support two runtime modes:
- `.env` only
- DB-backed config override

Profiles are supported via `CONFIG_PROFILE` and `CONFIG_PROFILES`.
Each profile keeps an isolated DB patch namespace.

## Precedence

1. Load base config from `.env`.
2. If `ENABLE_DB_CONFIG=false`, stop and use `.env`.
3. If `ENABLE_DB_CONFIG=true`, load patch from DB.
4. If DB patch has `dbConfigEnabled=false`, use `.env`.
5. Otherwise merge DB patch over `.env`.

Result is exposed by:
- `GET /config/public` (optional `?profile=<key>`)
- `GET /config/admin` (admin only, optional `?profile=<key>`)
- `GET /config/admin/export` (admin only, optional `?profile=<key>`)

## Write Flow

- Admin UI writes config via `PUT /config/admin` (optional `?profile=<key>`).
- Admin UI/import flow writes config via `POST /config/admin/import` (optional `?profile=<key>`).
- API stores patch in sqlite table `app_settings` under key `runtime_config_patch:<profile>`.
- For backward compatibility, `default` profile reads legacy key `runtime_config_patch` if needed.
- If `ALLOW_CONFIG_WRITES=false`, writes are rejected.

## Notes

- Local development defaults:
  - Frontend (Vite): `http://localhost:4173`
  - API (Express): `http://localhost:3001`
  - `apps/web` now uses `--strictPort`, so if `4173` is already occupied `npm run dev:all` will fail fast instead of moving to another port.
- API performs fail-fast startup validation for core env/runtime values (URLs, profile wiring, TTL/rate-limit/audit numeric bounds, port range).
- Invalid startup config prevents boot and reports all validation errors in one message.
- API runs startup secret validation policy (`SECRET_VALIDATION_MODE=off|warn|strict`) for direct auth password, OIDC client secret posture, and supabase service key presence.
- DB-backed config storage currently uses sqlite.
- `databaseProvider` in runtime config can be `sqlite`, `postgres`, or `supabase-direct`.
- Branding is part of runtime config (`branding.appName`, `logoUrl`, `primaryColor`, `navLabels.*`) and can be managed via Settings UI or `.env` defaults.
- Runtime payload includes `activeConfigProfile` and `availableConfigProfiles`.
- Rate limiting is environment-controlled via `RATE_LIMIT_*` variables (auth and admin route windows/thresholds).
- Structured request logging can be toggled with `HTTP_STRUCTURED_LOGS_ENABLED=true` (JSON lines to stdout).
- Prometheus-style metrics endpoint can be toggled with `HTTP_METRICS_ENABLED=true` (`GET /metrics`).
- Trace header propagation can be toggled with `HTTP_TRACE_HEADER_ENABLED=true` (`x-trace-id` response header).
- Optional app log external sink can be enabled with `APP_LOG_EXTERNAL_SINK_ENABLED=true` and configured using `APP_LOG_EXTERNAL_SINK_URL`, `APP_LOG_EXTERNAL_SINK_AUTH_TOKEN`, and `APP_LOG_EXTERNAL_SINK_TIMEOUT_MS`.
- AI workflow agentic guardrails are environment-controlled with:
  - `AI_WORKFLOWS_AGENTIC_MODE=disabled|bounded` (default `disabled`)
  - `AI_WORKFLOWS_AGENT_MIN_CONFIDENCE` (default `0.8`)
  - `AI_WORKFLOWS_REQUIRE_APPROVAL_FOR_HIGH_RISK=true|false` (default `true`)
- Use `.env.example` as the canonical environment variable reference with inline explanations.
- Use `.env.oidc.example` / `.env.saml.example` for copy-ready auth-specific bootstrap templates.
