# Core Template Foundation - Manual QA Suite
feature: core-template-foundation
date: 2026-03-30

## [architecture-standards] Validate architecture standards
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify module boundaries and API contract typing.
- Expected: Module boundaries are clear and API contracts are strictly typed.
- Notes:
- FailureReason:
### Steps
- [ ] Open apps/web/src, apps/api/src, packages/shared/src
- [ ] Verify module boundaries are documented and enforced
- [ ] Check API contract typing in packages/shared/src/contracts.ts
- [ ] Verify runtime config validation in apps/api/src/configValidation.ts
- [ ] Check error model standardization in apps/api/src/index.ts
- [ ] Verify health/readiness endpoints exist (/health, /database/status)
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [upgrade-safe-strategy] Validate upgrade-safe core strategy
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify core/custom separation and extension points.
- Expected: Core and custom directories are properly separated with clear extension points.
- Notes:
- FailureReason:
### Steps
- [ ] Verify apps/api/src/core/ and apps/api/src/custom/ separation
- [ ] Verify apps/web/src/core/ and apps/web/src/custom/ separation
- [ ] Check plugin/module loader in apps/api/src/plugins/registry.ts
- [ ] Verify CI guardrail blocks direct edits to core files
- [ ] Check override policy documentation in docs/upgrade-notes.md
- [ ] Verify update workflow is documented
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [auth-plugin-system] Validate auth plugin system
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify auth adapter interface and provider implementations.
- Expected: Auth system supports Direct, OIDC, and SAML providers with proper validation.
- Notes:
- FailureReason:
### Steps
- [ ] Check auth adapter interface in apps/api/src/auth/adapters.ts
- [ ] Verify OIDC callback flow in apps/api/src/index.ts
- [ ] Verify SAML ACS validation flow in apps/api/src/index.ts
- [ ] Check provider config validation in /auth/diagnostics
- [ ] Verify role mapping strategy in apps/api/src/authRoleMapping.ts
- [ ] Check session/token lifecycle in apps/api/src/sessions.ts
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [rbac-foundations] Validate RBAC foundations
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify permission model and authorization enforcement.
- Expected: RBAC system enforces permissions on all protected endpoints.
- Notes:
- FailureReason:
### Steps
- [ ] Check permission model in apps/api/src/rbac.ts
- [ ] Verify roles/permissions stored in DB
- [ ] Check authorization enforcement on protected API endpoints
- [ ] Verify route and UI action guards in frontend
- [ ] Check default roles (admin, operator, viewer) are seeded
- [ ] Verify RBAC admin flows in /admin/rbac
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [backend-template] Validate backend template and extensions
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify endpoint scaffolding and plugin registration patterns.
- Expected: Backend template provides clear patterns for new modules and plugins.
- Notes:
- FailureReason:
### Steps
- [ ] Check endpoint scaffolding template in scripts/create-module.mjs
- [ ] Verify automation/job module scaffold in apps/api/src/custom/plugins/automations.ts
- [ ] Check plugin backend registration pattern in apps/api/src/plugins/registry.ts
- [ ] Verify shared middleware stack in apps/api/src/middleware/
- [ ] Check first sample custom module reference
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [config-branding] Validate config, branding, and theming
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify config precedence and branding customization.
- Expected: Config system supports environment profiles and branding customization.
- Notes:
- FailureReason:
### Steps
- [ ] Check config precedence documentation in docs/configuration.md
- [ ] Verify branding config surface in runtime config
- [ ] Check environment-specific config profiles support
- [ ] Verify admin UI for runtime config updates in /settings
- [ ] Check config export/import functionality
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [developer-experience] Validate developer experience
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify bootstrap script and developer tools.
- Expected: Developer experience provides quick setup and scaffolding tools.
- Notes:
- FailureReason:
### Steps
- [ ] Check bootstrap script in scripts/bootstrap.mjs
- [ ] Verify seed command in apps/api/src/seed.ts
- [ ] Check module generator CLI in scripts/create-module.mjs
- [ ] Verify plugin generator CLI in scripts/create-plugin.mjs
- [ ] Check README quick-start structure
- [ ] Verify env templates exist (.env.example, .env.oidc.example, .env.saml.example)
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [quality-gates] Validate quality gates
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify unit, integration, and E2E tests exist.
- Expected: Quality gates enforce code quality and functionality.
- Notes:
- FailureReason:
### Steps
- [ ] Check unit tests for auth, RBAC, config logic
- [ ] Verify integration tests for login, protected routes, permission denial
- [ ] Check E2E tests for first-run flow and admin setup flow
- [ ] Verify contract tests between frontend and API shared types
- [ ] Check CI configuration in .github/workflows/ci.yml
- [ ] Verify lint/type/test checks in CI
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [security-operations] Validate security and operations
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify security checklist and operational procedures.
- Expected: Security measures and operational procedures are documented and implemented.
- Notes:
- FailureReason:
### Steps
- [ ] Check baseline security checklist (secret handling, secure cookies, CSRF, rate limiting, audit logs)
- [ ] Verify admin activity and auth audit trails
- [ ] Check database migration strategy in docs/database-migrations.md
- [ ] Verify observability hooks in apps/api/src/observability.ts
- [ ] Check production deployment topology in docs/deployment-topology.md
- [ ] Verify RBAC bootstrap recovery runbook in docs/rbac-recovery.md
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls