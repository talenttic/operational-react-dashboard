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
