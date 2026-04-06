# Authentication

## Supported Providers

- `direct`: email/password to `POST /auth/login`
- `oidc`: starts from `POST /auth/sso/start` with `{ "provider": "oidc" }`
- `saml`: starts from `POST /auth/sso/start` with `{ "provider": "saml" }`

Backend implementation uses an auth adapter registry (`direct`, `oidc`, `saml`) so provider-specific login/start/callback logic is isolated behind a common interface for easier extension.

The login screen shows only providers enabled by runtime config.

## Direct Login

Defaults:
- `DIRECT_AUTH_EMAIL=admin@enterprise.local`
- `DIRECT_AUTH_PASSWORD=admin123!`
- `DIRECT_AUTH_ROLE=admin`

Direct users are persisted in sqlite (`app_users`) with hashed passwords.
On startup, the env direct user is upserted as the bootstrap admin/user account.

On success API returns token + user, and also sets an HttpOnly session cookie.
Frontend stores only user identity in localStorage and authenticates API calls via cookie (`credentials: include`).
For state-changing requests (`POST/PUT/PATCH/DELETE`), API enforces double-submit CSRF validation when auth source is cookie.
For trusted internal clients, optional bypass tokens can be configured and passed as `x-csrf-bypass-token` (every bypass is audit logged).
When bypass tokens are configured, API emits startup warnings for weak token quality and exposes non-sensitive bypass status in `/auth/diagnostics`.

Server-side sessions are persisted in sqlite (`app_sessions`) with:
- hashed token storage (`token_hash`, not raw token)
- session expiry (`expires_at`)
- revocation metadata (`revoked_at`, `revoked_reason`)

This enables durable logout/revocation behavior across API restarts.

## OIDC and SAML

- Provider options are exposed by runtime config.
- `POST /auth/sso/start`:
  - `oidc`: resolves discovery metadata and returns authorization `redirectUrl`.
  - `saml`: currently returns configured SAML entrypoint `redirectUrl`.
- `GET /auth/oidc/callback`:
  - exchanges authorization code for tokens
  - reads user claims (userinfo or id_token payload)
  - maps roles from configured claim keys:
    - `OIDC_ROLE_CLAIMS` (default `role,roles,groups`)
    - `OIDC_ADMIN_ROLE_VALUES` (default `admin`)
  - upserts user in `app_users`
  - creates app session, sets session cookie, and redirects to web login with user payload
- `POST /auth/saml/acs`:
  - supports signed assertion/response validation using `@node-saml/node-saml`
  - validates signature using `SAML_IDP_CERT` (or `SAML_IDP_CERT_PATH`)
  - validates issuer/audience/time conditions (`SAML_IDP_ISSUER`, `SAML_AUDIENCE`, clock skew / max age)
  - supports trusted-upstream mode (`SAML_TRUST_PROXY_ASSERTION=true`)
  - supports unsigned assertion parsing mode (`SAML_ALLOW_UNSIGNED_ASSERTION=true`) for development/testing only
  - trusted-upstream header mode expects:
    - `x-saml-email` (required)
    - `x-saml-name` (optional)
    - `x-saml-role` (optional, `admin`/`user`)
  - unsigned assertion mode expects POSTed `SAMLResponse` (base64 XML) and optional `RelayState`
  - role mapping uses:
    - `SAML_ROLE_ATTRIBUTES` (default `role,roles,http://schemas.microsoft.com/ws/2008/06/identity/claims/role`)
    - `SAML_ADMIN_ROLE_VALUES` (default `admin`)
  - upserts user in `app_users`, creates expiring session, sets session cookie, redirects to web login

Required OIDC env vars:
- `OIDC_DISCOVERY_URL`
- `OIDC_CLIENT_ID`
- `OIDC_CLIENT_SECRET` (if provider requires confidential client)
- `OIDC_REDIRECT_URI` (defaults to `http://localhost:3001/auth/oidc/callback`)
- Optional role mapping helper: `OIDC_ADMIN_EMAILS` (comma-separated)
- Optional role claim mapping:
  - `OIDC_ROLE_CLAIMS` (comma-separated, supports dot paths)
  - `OIDC_ADMIN_ROLE_VALUES` (comma-separated values treated as admin)

SAML runtime env vars:
- `SAML_IDP_CERT` or `SAML_IDP_CERT_PATH` (required for signed validation mode)
- `SAML_CALLBACK_URL` (default `http://localhost:3001/auth/saml/acs`)
- `SAML_AUDIENCE` (defaults to `SAML_ENTITY_ID` when empty)
- `SAML_IDP_ISSUER` (optional, recommended)
- `SAML_ACCEPTED_CLOCK_SKEW_MS` (default `60000`)
- `SAML_MAX_ASSERTION_AGE_MS` (default `300000`)
- `SAML_TRUST_PROXY_ASSERTION` (default `false`)
- `SAML_ALLOW_UNSIGNED_ASSERTION` (default `false`, dev/testing only)
- `SAML_ADMIN_EMAILS` (comma-separated)
- `SAML_ROLE_ATTRIBUTES` (comma-separated)
- `SAML_ADMIN_ROLE_VALUES` (comma-separated values treated as admin)
- `SAML_POST_LOGIN_REDIRECT_URL` (default `http://localhost:4173/login`)

Session env var:
- `SESSION_TTL_MINUTES` (default `480`)
- `SECRET_VALIDATION_MODE` (default `warn`, values: `off|warn|strict`)
- `SESSION_COOKIE_NAME` (default `enterprise_session`)
- `SESSION_CSRF_COOKIE_NAME` (default `enterprise_csrf`)
- `SESSION_CSRF_BYPASS_TOKENS` (default empty, comma-separated trusted bypass tokens)
  - Use high-entropy random values (>=24 chars) and rotate periodically.
- `SESSION_COOKIE_SECURE` (default `false`, set `true` in HTTPS production)
- `SESSION_COOKIE_SAMESITE` (default `lax`, supported: `lax|strict|none`)
- `POST /auth/logout` revokes current token by default.
- `POST /auth/logout` with `{ "allSessions": true }` revokes all active sessions for the authenticated user.
- `GET /auth/sessions` (requires `auth.sessions:list`) lists recent sessions.
- `POST /auth/sessions/:id/revoke` (requires `auth.sessions:update`) revokes one session by id.

Diagnostics endpoint:
- `GET /auth/diagnostics` (requires `settings:list`)
- surfaces provider readiness checks and redirect/runtime state.
- includes non-sensitive security posture data (CSRF bypass status and secret validation issue counts).

Response model:
- success JSON payloads include `ok: true`
- error JSON payloads include `ok: false`, `error` (string), and `errorInfo` (`code`, `message`, optional `details`)

## Admin User Management

Administrative user lifecycle is handled by dedicated endpoints (see the Admin → Users screen) guarded by `users:*` permissions:
- `GET /admin/users` (requires `users:list`) supports pagination and `search`.
- `POST /admin/users` (requires `users:create`) creates a direct user with email/password.
- `PUT /admin/users/:id` (requires `users:update`) updates name/role and optionally resets password.
- `POST /admin/users/:id/password-link` (requires `users:update`) generates a one-time password reset link for direct users.
- `DELETE /admin/users/:id` (requires `users:delete`) deletes the user and revokes active sessions.

Notes:
- Password resets are only allowed for `direct` users.
- Deleting the currently authenticated user is blocked.
- Created users are assigned the RBAC role that matches the app role (`admin` or `user`) by default.
- Password reset links expire after 60 minutes by default.
- Public reset endpoint: `POST /auth/password-reset` with `{ token, password }`.
- Password link generation supports `{ sendEmail: true }` to deliver via Email Provider when configured.
- Activity audit events emitted: `admin.user.created`, `admin.user.updated`, `admin.user.password_reset`, `admin.user.password_link`, `admin.user.deleted`, `auth.password_reset`.

## Route Protection

Frontend guarded routes:
- `/` dashboard
- `/workflows`
- `/logs`
- `/settings`
- `/admin` (requires `admin:list`)

Public route:
- `/login`
- `/reset-password`
