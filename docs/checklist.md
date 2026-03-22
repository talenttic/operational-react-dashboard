# Implementation Checklist

Goal: a cloneable admin template that is production-oriented by default, with minimal noise, configurable branding, pluggable auth, RBAC, and backend extension points.

## Phase 0: Product Definition

- [ ] Define template scope and non-goals.
- [ ] Define baseline personas (platform admin, operator, developer).
- [ ] Define required startup flow: clone -> configure -> run.
- [ ] Define support matrix (Node version, database providers, auth providers).
- [ ] Lock MVP success criteria:
  - [ ] New user can run app in < 10 minutes.
  - [ ] Auth and RBAC enforced on protected routes.
  - [ ] Replace branding and theme without code changes.
  - [ ] Add first custom endpoint or automation in one clear path.

## Phase 1: UX Reset (Remove Noise)

- [x] Replace infographic-heavy dashboard with minimal "Operations Home".
- [x] Keep only high-value default widgets:
  - [x] System health
  - [x] Recent activity/logs
  - [x] Quick links (Users/Roles/Settings)
  - [x] Enabled modules
- [x] Remove placeholder charts and fake metrics from core pages.
- [x] Ensure empty states are explicit and useful.
- [x] Add a "Starter Mode" layout that is clean and content-light.

## Phase 2: App Architecture Baseline

- [x] Define module boundaries:
  - [x] `apps/web` for UI and route composition
  - [x] `apps/api` for auth/config/rbac/plugins
  - [x] `packages/shared` for contracts and schemas
- [x] Add strict API contract typing end-to-end.
- [x] Add runtime config validation on startup (fail fast).
- [x] Standardize error model and API response envelope.
- [x] Add health/readiness endpoints per service responsibility.

## Phase 2.5: Upgrade-Safe Core Strategy

- [x] Separate repository concerns:
  - [x] `core/` holds framework/template internals (upstream-owned)
  - [x] `custom/` holds project-specific pages, endpoints, automations (team-owned)
- [x] Define extension points so `custom/` composes into `core/` without editing core files.
- [x] Add plugin/module loader that only reads from declared extension registries.
- [x] Enforce no-direct-edit rule for core files with CI guardrails.
- [ ] Create override policy:
  - [x] config override (preferred)
  - [x] plugin override (second)
  - [ ] hard fork (last resort)
- [ ] Establish update workflow:
  - [ ] track upstream template remote
  - [x] run `git pull` / rebase for core updates
  - [x] run compatibility checks (types, tests, migration checks)
  - [x] release notes call out breaking extension API changes
- [x] Version extension APIs/contracts and publish deprecation windows.

## Phase 3: Auth Plugin System

- [x] Finalize auth adapter interface (`direct`, `oidc`, `saml`, future providers).
- [x] Implement complete OIDC callback/token exchange flow.
- [x] Implement complete SAML ACS/assertion validation flow.
- [x] Add provider-level config validation and diagnostics page.
- [x] Add role mapping strategy from IdP claims/attributes.
- [ ] Add secure session/token lifecycle:
  - [x] rotation/expiry
  - [x] logout invalidation
  - [x] CSRF/session hardening as applicable

## Phase 4: RBAC Foundations

- [x] Define permission model (resource + action).
- [x] Store roles, permissions, and assignments in DB.
- [x] Enforce authorization on all protected API endpoints.
- [x] Enforce route and UI action guards in frontend.
- [x] Seed default roles (`admin`, `operator`, `viewer`).
- [x] Create RBAC admin flows:
  - [x] assign roles to users
  - [x] edit role permissions
  - [x] audit role changes

## Phase 5: Backend Template + Extensions

- [x] Create endpoint scaffolding template for new modules.
- [x] Add automation/job module scaffold (scheduled and on-demand).
- [x] Add plugin backend registration pattern with lifecycle hooks.
- [x] Add shared middleware stack template:
  - [x] auth guard
  - [x] RBAC guard
  - [x] request validation
  - [x] structured logging
- [x] Add first sample "custom module" end-to-end as reference.

## Phase 6: Config, Branding, and Theming

- [x] Consolidate config precedence and document clearly.
- [ ] Provide single config surface for branding:
  - [x] app name
  - [x] logo/icon URLs
  - [x] color tokens
  - [x] navigation labels
- [x] Support environment-specific config profiles.
- [x] Add admin UI for safe runtime config updates.
- [x] Add config export/import for environment migration.

## Phase 7: Developer Experience

- [x] Add `bootstrap` script for one-command local setup.
- [x] Add `seed` command for admin user, roles, sample data.
- [x] Add module generator CLI (endpoint + service + page + docs).
- [x] Add plugin generator CLI (frontend + backend stubs).
- [x] Improve README to quick-start-first structure.
- [x] Add copy-paste env templates for common scenarios.

## Phase 8: Quality Gates

- [x] Unit tests for auth, RBAC, config logic.
- [x] Integration tests for login, protected routes, permission denial.
- [x] E2E tests for first-run flow and admin setup flow.
- [x] Contract tests between frontend and API shared types.
- [x] Lint/type/test checks in CI with required status gates.

## Phase 9: Security and Operations

- [ ] Baseline security checklist:
  - [x] secret handling
  - [x] secure cookies/token storage
  - [x] CSRF protection for cookie-authenticated write routes
  - [x] optional trusted-client CSRF bypass with audit logging
  - [x] CSRF bypass token strength warnings + rotation guidance
  - [x] rate limiting
  - [x] audit logs
  - [x] retention policy for RBAC audit logs
- [x] Add admin activity and auth audit trails.
- [x] Add database migration strategy and rollback guidance.
- [x] Add observability hooks (logs, metrics, traces optional).
- [x] Document production deployment topology options.
- [x] Add RBAC bootstrap recovery runbook for fail-fast startup integrity errors.

## Phase 10: Release as Template

- [x] Create "template mode" defaults and remove project-specific branding.
- [x] Add versioned changelog and upgrade notes.
- [x] Add example starter packs (Direct Auth, OIDC, SAML).
- [ ] Tag stable `v1` template release.
- [x] Publish "clone -> configure -> deploy" guide.

## Immediate Execution Sprint (Recommended)

- [x] Sprint 1: UI de-noise + minimal dashboard + cleanup demo charts.
- [x] Sprint 2: complete OIDC/SAML callbacks + DB-backed users/roles.
- [x] Sprint 3: RBAC enforcement hardening + tests + CI gates.
- [x] Sprint 4: module/plugin generators + branding config + docs polish.
- [x] Sprint 4 (partial): module generator + docs updates completed.
- [x] Sprint 4 (partial): runtime branding config surface added (app name/logo/primary color/nav labels) via admin settings + env defaults.
- [x] Sprint 4 (partial): profile-aware runtime config (`CONFIG_PROFILE` / `CONFIG_PROFILES`) with per-profile admin/public config reads and writes.
- [x] Sprint 4 (partial): settings config export/import JSON flow with profile-aware API endpoints.
- [x] Sprint 4 (partial): shared runtime contract validators added and asserted by API integration tests + web runtime/auth parsing.
- [x] Sprint 4 (partial): API E2E test coverage for first-run bootstrap and admin setup/migration flow.
- [x] Sprint 4 (partial): CI quality gates now run lint + typecheck + API/web tests with branch protection guidance.
- [x] Sprint 4 (partial): config runtime helpers extracted and unit-tested (`normalize`, `sanitize`, `merge`, `apply`, import-patch parsing).
- [x] Sprint 4 (partial): auth role-mapping helpers extracted and unit-tested (OIDC claim parsing + SAML role hint/email mapping).
- [x] Sprint 4 (partial): integration coverage expanded for config export/import auth guards and profile-isolated patch behavior.
- [x] Sprint 4 (partial): fixed-window rate limiting added for auth/admin routes with env controls and integration tests.
- [x] Sprint 4 (partial): DB-backed session store added (`app_sessions`) with hashed token storage + current/all-session revocation.
- [x] Sprint 4 (partial): admin session management endpoints/UI added (list/revoke by session id with RBAC permissions).
- [x] Sprint 2 (partial): OIDC callback + DB-backed user store implemented.
- [x] Sprint 2 (partial): auth diagnostics + SAML ACS integration modes + session TTL.
- [x] Sprint 2 (partial): IdP role-claim mapping + logout all-session invalidation.
- [x] Sprint 2 (partial): provider adapter registry (`direct`/`oidc`/`saml`) wired into auth routes.
- [x] Sprint 2 (partial): signed SAML assertion validation mode with cert/issuer/audience/time checks.
- [x] Sprint 2 (partial): API auth integration tests for direct login, OIDC callback flows, session invalidation, and SAML start-mode guard.
- [x] Sprint 2 (partial): seed command added for baseline admin/operator/viewer users with RBAC role assignments.
- [x] Sprint 2 (partial): one-command bootstrap script added (`npm run bootstrap`) for env setup + optional install + seed.
- [x] Sprint 3 (partial): API integration tests for RBAC authorization allow/deny behavior on protected endpoints.
- [x] Sprint 3 (partial): GitHub Actions CI workflow for typecheck + API integration tests on push/PR.
- [x] Sprint 3 (partial): branch protection + required status checks documented (`docs/ci.md`).
- [x] Sprint 3 (partial): frontend RBAC subroute guards tightened by section (`roles`, `users`, `files`) + web access-control tests added.
- [x] Sprint 3 (partial): RBAC UI action controls now permission-aware (read-only/disabled when missing update/share permissions).
- [x] Sprint 3 (partial): persistent RBAC audit logging + `GET /rbac/audit` endpoint for mutation traceability.
- [x] Sprint 3 (partial): RBAC audit UI route/page added (`/admin/rbac/audit`, `/settings/rbac/audit`) with filtering + refresh.
- [x] Sprint 3 (partial): server-side RBAC audit filters added (`action`, `actor`, `entity`, `from/to`, `limit`) and wired in UI refresh.
- [x] Sprint 3 (partial): RBAC audit log retention scheduler implemented (startup + interval purge with env-configurable retention days).
- [x] Sprint 3 (partial): `/logs` endpoint and UI route hardened with `logs:list` permission + authenticated dashboard activity fetch.
- [x] Sprint 3 (partial): API integration tests expanded for protected-route permission boundaries (`/config/admin`, `/auth/diagnostics`, `/rbac/audit` deny/allow cases).
- [x] Sprint 3 (partial): core API route authorization matrix documented (`docs/api-route-authz.md`) and `/auth/permissions` auth-path integration tests added.
- [x] Sprint 3 (partial): frontend route-permission checks covered for `/logs`, `/settings`, `/admin` via access-control tests.
- [x] Sprint 3 (partial): plugin endpoint authorization contract tests added (`incident-center` and `automations` deny/allow flows).
- [x] Sprint 3 (partial): legacy API role-permission fallback removed; RBAC permissions now resolve only from DB role assignments.
- [x] Sprint 3 (partial): RBAC bootstrap startup guard added (fail-fast when baseline roles/permissions/admin links are missing) + unit coverage.
- [x] Sprint 3 (partial): frontend authz no longer depends on role labels for permission resolution/file role grants.
- [x] Sprint 4 (partial): activity audit trail added (`/audit/activity`) with auth/admin event logging for login/logout/SSO/session revoke/config flows.
- [x] Sprint 4 (partial): CI core guardrail added to block direct edits under `apps/*/src/core/*` (customization must stay in `custom/*`).
- [x] Sprint 4 (partial): extension contract versioning published (`GET /extensions/contracts`) with deprecation window + changelog/upgrade note policy.
- [x] Sprint 4 (partial): shared API middleware template published for plugin routes (`context.guards.*`, `context.validateBody`) + optional structured request logs.
- [x] Sprint 4 (partial): observability baseline extended with opt-in structured HTTP logs (`HTTP_STRUCTURED_LOGS_ENABLED`).
- [x] Sprint 4 (partial): metrics + trace observability hooks added (`/metrics`, `x-trace-id`) with production topology guide.
- [x] Sprint 4 (partial): template mode defaults added (`TEMPLATE_MODE`, `VITE_TEMPLATE_MODE`) with starter packs + clone/configure/deploy guides.
- [x] Sprint 4 (partial): release tooling added (`release:check`, `release:tag`) and `docs/release-v1.md` runbook prepared for final tagging.
- [x] Sprint 4 (partial): webhook extension plugin added (Discord/generic endpoints, async delivery retries, delivery logs, Webhooks UI).
- [x] Sprint 4 (partial): System plugin management added (`/system/plugins`) with persisted active/inactive toggles and dedicated RBAC permissions (`plugins:list`, `plugins:update`).
- [x] Sprint 4 (partial): Logging Center hardened with sqlite app log persistence, saved views, CSV/JSON export + export history, runtime settings (`/plugin/logging/*`), sensitive-field redaction, and scheduled retention purge.
