# Webhooks Plugin

## Purpose

Send outbound webhooks for activity events (for example Discord notifications on admin/auth actions).

## Web UI Navigation

Route base: `/plugins/webhooks`

- `Overview` (`/plugins/webhooks`): endpoint creation, endpoint table, and delivery history.
- `Settings` (`/plugins/webhooks/settings`): icon-led quick guidance for retries, signing secret, event filters, and provider profile.
- `App Info` (`/plugins/webhooks/info`): plugin capability summary, external app integration examples, and usage sample payload.

## API Routes

Base path: `/plugin/webhooks`

- `GET /endpoints` (permission: `webhooks:list`)
- `POST /endpoints` (permission: `webhooks:update`)
- `PUT /endpoints/:id` (permission: `webhooks:update`)
- `GET /deliveries` (permission: `webhooks:list`)
- `POST /test` (permission: `webhooks:update`)

## Event Source

Core activity events from API audit flow are forwarded to webhook delivery:
- `admin.config.update`
- `admin.config.export`
- `admin.session.revoke`
- `auth.login.direct`
- `auth.login.oidc`
- `auth.login.saml`
- `auth.logout`

Event filters are configured per endpoint (`eventFilters`).
Use `["*"]` to receive all webhook events.

## Delivery Behavior

1. Events are queued asynchronously (request path is not blocked).
2. Delivery retries with exponential backoff up to `maxAttempts`.
3. Delivery records are stored in sqlite (`webhook_deliveries`).

## Security

- Optional HMAC signature header:
  - `X-Webhook-Signature: sha256=<digest>`
- Signature is computed from raw JSON body using endpoint secret.
- Secrets are not returned in endpoint list responses (`hasSecret` only).

## Discord

Set provider to `discord` for Discord-friendly payload formatting.
Use your Discord incoming webhook URL as endpoint `url`.

## Workflow Interop Callback Signing

Workflow interop callbacks (`POST /plugin/workflow-interop/callbacks/:providerId`) use a signed callback contract.

- Required headers (or equivalent body fields):
  - `x-interop-timestamp`
  - `x-interop-signature`
- Skew window: callback timestamp must be within 5 minutes of server time.
- Signature material:
  - `${timestamp}.${dispatchId}.${status}.${providerRunId}.${checkpoint}`
- Signature algorithm:
  - `hex(hmac_sha256(providerSecret, signatureMaterial))`

Rejected callbacks are logged as `interop.callback.rejected`. Accepted callbacks are logged as `interop.callback.received`.

Workflow interop callback normalization:
- `providerRunId` is resolved from canonical and n8n-style fields (`providerRunId`, `executionId`, `runId`, nested execution IDs).
- callback statuses are normalized into canonical dispatch states (`acknowledged`, `running`, `completed`, `failed`, `dead_letter`).

## Workflow Interop Dispatch Idempotency

Workflow interop dispatch endpoint (`POST /plugin/workflow-interop/dispatch`) enforces at-least-once dedup semantics.

- Idempotency key precedence:
  1. explicit `idempotencyKey` request field (or `x-idempotency-key` header)
  2. `payload.idempotencyKey` / `payload.idempotency_key`
  3. deterministic fallback hash from provider/event/correlation/payload
- Duplicate requests for the same provider+idempotency key return the existing dispatch record (`meta.deduplicated=true`).

Workflow interop outbound delivery supports provider auth modes:
- `authMode=none` (no auth header)
- `authMode=bearer` (`Authorization: Bearer <secret>`)
- `authMode=api_key` (custom header from `authHeaderName`, default `x-api-key`)
