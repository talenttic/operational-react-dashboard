# Observability Hooks

## Available Hooks

1. Persisted API logs (sqlite-backed)
- `GET /logs` (permission: `logs:list`)
- Includes correlation and trace identifiers.
- Retention controls:
  - `APP_LOG_RETENTION_DAYS`
  - `APP_LOG_EXPORT_RETENTION_DAYS`
  - `APP_LOG_PURGE_INTERVAL_MINUTES`
  - `APP_LOG_PURGE_ENABLED`
  - `APP_LOG_REDACTION_ENABLED`
- Runtime settings API:
  - `GET /plugin/logging/export?format=csv|json` (`logs:list`)
  - `GET /plugin/logging/exports` (`logs:list`)
  - `GET /plugin/logging/exports/all` (`logs.exports:list`)
  - `GET /plugin/logging/saved-views` (`logs:list`)
  - `POST /plugin/logging/saved-views` (`logs:list`)
  - `DELETE /plugin/logging/saved-views/:id` (`logs:list`)
  - `GET /plugin/logging/settings` (`logs:list`)
  - `GET /plugin/logging/retention-preview` (`logs.settings:update`)
  - `PUT /plugin/logging/settings` (`logs.settings:update`)

2. Structured request logs
- Env: `HTTP_STRUCTURED_LOGS_ENABLED=true`
- Output: JSON lines to stdout per request.

3. Metrics endpoint
- Env: `HTTP_METRICS_ENABLED=true`
- Route: `GET /metrics`
- Format: Prometheus text exposition.
- Metrics:
  - `enterprise_http_requests_total`
  - `enterprise_http_request_duration_ms_sum`
  - `enterprise_http_request_duration_ms_count`

4. Trace header propagation
- Env: `HTTP_TRACE_HEADER_ENABLED=true`
- Request header accepted: `x-trace-id`
- Response header emitted: `x-trace-id`
- If request header is missing, API falls back to generated correlation id.

## Recommended Production Defaults

- `HTTP_STRUCTURED_LOGS_ENABLED=true`
- `HTTP_METRICS_ENABLED=true`
- `HTTP_TRACE_HEADER_ENABLED=true`
- `APP_LOG_REDACTION_ENABLED=true`
- `APP_LOG_PURGE_ENABLED=true`
