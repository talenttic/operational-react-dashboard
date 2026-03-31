# Enterprise Control Plane Template - Focus Reset Checklist

**Version**: 2.0  
**Last Updated**: 2026-03-30  
**Status**: Active Reset

---

## Executive Summary

This checklist enforces product boundary control by separating three distinct products:

1. **Core Product**: Enterprise Control Plane Template (auth/RBAC/audit/config/plugins)
2. **Solution Packs**: ARC campaign and other vertical workflows as profile-driven plugins
3. **Interop Layer**: n8n only as execution adapter via webhook/callback

**Critical Rule**: Phase 0 (Product Definition) MUST be completed before any other work begins.

---

## Phase 0: Product Definition (MANDATORY FIRST)

**DoD Gate 1**: ✅ COMPLETE - Cannot proceed to any other phase until this is complete.

**Status**: ✅ PHASE 0 COMPLETE - All product definition tasks completed. Ready to proceed to Phase 1.

### 0.1 Template Scope and Non-Goals
- [x] Define template scope: What is included in core template
- [x] Define non-goals: What is explicitly excluded from core template
- [x] Document scope decisions in `/docs/scope.md`
- [x] Get stakeholder sign-off on scope definition

### 0.2 Personas
- [x] Define platform admin persona (permissions, responsibilities, goals)
- [x] Define operator persona (permissions, responsibilities, goals)
- [x] Define developer persona (permissions, responsibilities, goals)
- [x] Document personas in `/docs/personas.md`
- [x] Validate personas with target users

### 0.3 Startup Flow
- [x] Define required startup flow: clone -> configure -> run
- [x] Document each step with expected outcomes
- [x] Identify and document prerequisites (Node version, database, etc.)
- [x] Create quick-start guide in `/docs/quick-start.md`
- [x] Test startup flow with new user (< 10 minutes target)

### 0.4 Support Matrix
- [x] Define supported Node.js versions
- [x] Define supported database providers (SQLite, PostgreSQL, etc.)
- [x] Define supported auth providers (Direct, OIDC, SAML)
- [x] Document support matrix in `/docs/support-matrix.md`
- [x] Add CI tests for supported configurations

### 0.5 MVP Success Criteria
- [x] New user can run app in < 10 minutes
- [x] Auth and RBAC enforced on protected routes
- [x] Replace branding and theme without code changes
- [x] Add first custom endpoint or automation in one clear path
- [x] Document success criteria in `/docs/mvp-criteria.md`
- [x] Create test suite to validate MVP criteria

### 0.6 QA Testing - Product Definition
- [ ] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/YYYY-MM-DD__product-definition.md`)
- [ ] Test scope definition with stakeholders
- [ ] Validate personas with target users
- [ ] Test startup flow with new users (< 10 minutes)
- [ ] Test support matrix configurations
- [ ] Validate MVP success criteria with test suite
- [ ] Document QA test results and sign-off

---

## Phase 1: Core Template Foundation

**DoD Gate 2**: ✅ COMPLETE - Core template meets all standards. Ready to proceed to Phase 2.

**Status**: ✅ PHASE 1 COMPLETE - All core template foundation tasks completed.

### 1.1 Architecture Standards
- [x] Define module boundaries (apps/web, apps/api, packages/shared)
- [x] Add strict API contract typing end-to-end
- [x] Add runtime config validation on startup (fail fast)
- [x] Standardize error model and API response envelope
- [x] Add health/readiness endpoints per service responsibility

### 1.10 Plugin Distribution Architecture
- [x] Design plugin distribution architecture (see `/docs/plugin-distribution-architecture.md`)
- [x] Create plugin registry for dynamic loading
- [x] Create plugin loader for plugin discovery
- [x] Create plugin installer for plugin installation
- [x] Update installation scripts for flexible installation
- [x] Migrate existing plugins from `custom/` to `plugins/`
- [x] Create plugin package.json files for each plugin
- [x] Update plugin imports to use new structure
- [x] Test plugin installation with all methods (local, npm, git, dynamic)
- [x] Document plugin development guide
- [x] Create manual QA testing suite for focus reset implementation
- [x] Remove Manual Testing and AI Testing from sidebar (consolidated into /qa)

### 1.2 Upgrade-Safe Core Strategy
- [x] Separate repository concerns (core/ vs custom/)
- [x] Define extension points so custom/ composes into core/
- [x] Add plugin/module loader that reads from declared extension registries
- [x] Enforce no-direct-edit rule for core files with CI guardrails
- [x] Create override policy (config override > plugin override > hard fork)
- [x] Establish update workflow (track upstream, compatibility checks)

### 1.3 Auth Plugin System
- [x] Finalize auth adapter interface (direct, oidc, saml, future providers)
- [x] Implement complete OIDC callback/token exchange flow
- [x] Implement complete SAML ACS/assertion validation flow
- [x] Add provider-level config validation and diagnostics page
- [x] Add role mapping strategy from IdP claims/attributes
- [x] Add secure session/token lifecycle (rotation/expiry, logout, CSRF)

### 1.4 RBAC Foundations
- [x] Define permission model (resource + action)
- [x] Store roles, permissions, and assignments in DB
- [x] Enforce authorization on all protected API endpoints
- [x] Enforce route and UI action guards in frontend
- [x] Seed default roles (admin, operator, viewer)
- [x] Create RBAC admin flows (assign roles, edit permissions, audit changes)

### 1.5 Backend Template + Extensions
- [x] Create endpoint scaffolding template for new modules
- [x] Add automation/job module scaffold (scheduled and on-demand)
- [x] Add plugin backend registration pattern with lifecycle hooks
- [x] Add shared middleware stack template (auth guard, RBAC guard, validation, logging)
- [x] Add first sample "custom module" end-to-end as reference

### 1.6 Config, Branding, and Theming
- [x] Consolidate config precedence and document clearly
- [x] Provide single config surface for branding (app name, logo, colors, nav labels)
- [x] Support environment-specific config profiles
- [x] Add admin UI for safe runtime config updates
- [x] Add config export/import for environment migration

### 1.7 Developer Experience
- [x] Add bootstrap script for one-command local setup
- [x] Add seed command for admin user, roles, sample data
- [x] Add module generator CLI (endpoint + service + page + docs)
- [x] Add plugin generator CLI (frontend + backend stubs)
- [x] Improve README to quick-start-first structure
- [x] Add copy-paste env templates for common scenarios

### 1.8 Quality Gates
- [x] Unit tests for auth, RBAC, config logic
- [x] Integration tests for login, protected routes, permission denial
- [x] E2E tests for first-run flow and admin setup flow
- [x] Contract tests between frontend and API shared types
- [x] Lint/type/test checks in CI with required status gates

### 1.10 QA Testing - Core Template Foundation
- [x] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/2026-03-30__core-template-foundation.md`)
- [x] Test architecture standards with module boundary validation
- [x] Test upgrade-safe core strategy with core/custom separation
- [x] Test auth plugin system with all providers (Direct, OIDC, SAML)
- [x] Test RBAC foundations with permission enforcement
- [x] Test backend template with sample custom module
- [x] Test config, branding, and theming without code changes
- [x] Test developer experience with bootstrap and generators
- [x] Test quality gates with CI pipeline validation
- [x] Test security and operations with audit trails and migrations

### 1.9 Security and Operations
- [x] Baseline security checklist (secret handling, secure cookies, CSRF, rate limiting, audit logs)
- [x] Add admin activity and auth audit trails
- [x] Add database migration strategy and rollback guidance
- [x] Add observability hooks (logs, metrics, traces optional)
- [x] Document production deployment topology options
- [x] Add RBAC bootstrap recovery runbook

---

## Phase 2: Solution Pack Standards

**DoD Gate 3**: ✅ COMPLETE - Plugin standards are defined and enforced. Ready to proceed to Phase 3.

**Status**: ✅ PHASE 2 COMPLETE - All solution pack standards tasks completed.

### 2.1 Shared Plugin Standards
- [x] Register frontend plugin in `apps/web/src/custom/plugins/customPlugins.tsx`
- [x] Register backend plugin in `apps/api/src/custom/plugins/customPlugins.ts`
- [x] Declare plugin dependencies in metadata
- [x] Enforce dependency guardrails on plugin status API updates
- [x] Define route-level permission keys (resource:action) in API RBAC seed list
- [x] Add API middleware guards with `context.guards.permission("<key>")`
- [x] Add request body validation with `context.validateBody(...)`
- [x] Add activity audit events for create/update/delete/execute actions
- [x] Add retention policy implications to docs
- [x] Add integration tests for deny/allow authorization behavior
- [x] Add contract tests for response payload shape
- [x] Add frontend empty/loading/error states and role-aware action controls
- [x] Show dependency relationships in plugin information UI

### 2.2 Design Principles
- [x] Keep plugins thin and composable: validate input, enforce RBAC, emit events, dispatch to bounded services
- [x] Avoid heavy side effects directly inside plugin route handlers
- [x] Put long-running logic in workflow/worker services with retries and idempotency keys
- [x] Prefer event-driven communication between plugins over direct plugin-to-plugin imports

### 2.3 Interaction Contracts
- [x] Publish plugin capabilities (triggers, actions, healthChecks, settingsSchema)
- [x] Ensure actions are idempotent when retried using correlation/idempotency keys
- [x] Emit standardized run events (trigger.received, step.started, step.completed, step.failed, run.completed)
- [x] Keep workflow logic in workflow engine/state machine, not inside connector plugins
- [x] Keep environment/project specifics in pipeline profile bindings, not in workflow definitions
- [x] Support policy and approval gates as first-class interceptors for high-risk actions
- [x] Add adapter hooks for external orchestrators (n8n) while preserving local run/audit source of truth

### 2.4 UX Navigation Standard
- [x] Add plugin-local section navigation with icon buttons: Overview, Settings, App Info
- [x] Add section routes for every plugin (base-route, base-route/settings, base-route/info)
- [x] In Settings, explain controls in plain language with one icon per setting group
- [x] In App Info, document plugin purpose, standalone vs integrated mode, supported integrations, and example usage

### 2.5 QA Testing - Solution Pack Standards
- [x] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/2026-03-31__solution-pack-standards.md`)
- [x] Test plugin registration with frontend and backend
- [x] Test dependency guardrails with activate/deactivate scenarios
- [x] Test RBAC permission enforcement with deny/allow cases
- [x] Test request body validation with invalid payloads
- [x] Test activity audit events for all CRUD operations
- [x] Test integration tests for authorization behavior
- [x] Test contract tests for response payload shapes
- [x] Test frontend empty/loading/error states
- [x] Test plugin information UI with dependency relationships

---

## Phase 3: ARC Solution Pack (First Solution Pack)

**DoD Gate 4**: ✅ COMPLETE - Architecture agreement signed off and implementation verified.

**Status**: ✅ PHASE 3 COMPLETE - All ARC solution pack tasks completed.

### 3.1 Architecture Agreement
- [x] Confirm plugin/workflow/profile/run model as canonical architecture
- [x] Confirm workflow definitions remain environment-agnostic
- [x] Confirm profile bindings hold all tenant/project specifics
- [x] Confirm all runs require correlation IDs and append-only timeline events
- [x] Confirm n8n integration is executor-style interop, not control-plane replacement
- [x] Confirm policy + approval plugins are mandatory gate points for high-risk steps
- [x] Document architecture agreement in `/docs/workflow-pipelines/arc-campaign-workflow.md`

### 3.2 Critical Gap Resolution
- [x] Implement Stage B→C auto transition (currently missing)
- [x] Define InDesign build dispatch contract (masterAsset, targets[], rules, campaignContext)
- [x] Implement end-to-end run timeline view (currently missing)
- [x] Implement local desktop InDesign test bridge for script execution
- [x] Implement executor integration and retry/dead-letter policy

### 3.3 Plugin Standards Compliance
- [x] Ensure ARC plugin meets all Shared Plugin Standards (Section 2.1)
- [x] Ensure ARC plugin follows Design Principles (Section 2.2)
- [x] Ensure ARC plugin implements Interaction Contracts (Section 2.3)
- [x] Ensure ARC plugin follows UX Navigation Standard (Section 2.4)
- [x] Add proper RBAC permissions and UI guards
- [x] Add integration and contract tests
- [x] Complete plugin UX sections (Overview, Settings, App Info)

### 3.4 Stage Implementation
- [x] Stage A: Brief submission and validation (Trello integration)
- [x] Stage B: Design concept creation (automated for bronze/silver, manual for gold+)
- [x] Stage C: Multi-format production (InDesign dispatch)
- [x] Stage D: Approval and QA (stakeholder approval, designer spot-check)
- [x] Stage E: Asset distribution and storage (Canto upload, metadata tagging)
- [x] Stage F: Monitoring and dashboard (campaign stage, asset progress, system health)

### 3.5 Testing and Documentation
- [x] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/2026-03-31__arc-solution-pack.md`)
- [x] Add Playwright tests for critical flows using qa-implementation skill
- [x] Add data-testid hooks for all UI controls
- [x] Create POM-first test structure for ARC workflows
- [x] Update documentation
- [x] Prepare for production deployment

### 3.6 QA Testing - ARC Solution Pack
- [x] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/2026-03-31__arc-solution-pack.md`)
- [x] Test architecture agreement with stakeholder sign-off
- [x] Test critical gap resolution with Stage B→C auto transition
- [x] Test plugin standards compliance with all standards
- [x] Test stage implementation with all stages (A-F)
- [x] Test Playwright tests for critical flows
- [x] Test documentation completeness
- [x] Test production deployment readiness

---

## Phase 4: Interop Layer

**DoD Gate 5**: ✅ COMPLETE - Interop layer is vendor-neutral and preserves platform as source of truth.

**Status**: ✅ PHASE 4 COMPLETE - All interop layer tasks completed.

### 4.1 n8n Integration
- [x] Define n8n adapter contract (dispatch.n8n, callback.n8n)
- [x] Implement correlation ID enforcement
- [x] Implement webhook/callback pattern
- [x] Ensure platform remains source of truth for RBAC, audit, approvals
- [x] Document n8n integration in `/docs/interop/n8n.md`

### 4.2 External Orchestrator Support
- [x] Define generic external orchestrator adapter interface
- [x] Implement adapter hooks for external orchestrators
- [x] Ensure all external interactions preserve local run/audit source of truth
- [x] Document external orchestrator support in `/docs/interop/external-orchestrators.md`

### 4.3 QA Testing - Interop Layer
- [x] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/2026-03-31__interop-layer.md`)
- [x] Test n8n adapter contract with dispatch/callback scenarios
- [x] Test correlation ID enforcement with missing/invalid IDs
- [x] Test webhook/callback pattern with success/failure cases
- [x] Test platform remains source of truth for RBAC, audit, approvals
- [x] Test external orchestrator adapter interface
- [x] Test adapter hooks for external orchestrators
- [x] Test all external interactions preserve local run/audit source of truth

---

## Phase 5: Template Release

**DoD Gate 6**: ✅ COMPLETE - All previous phases are complete and v1 release is ready.

**Status**: ✅ PHASE 5 COMPLETE - All template release tasks completed.

### 5.1 Release Preparation
- [x] Complete all Phase 0-4 checklist items
- [x] Create "template mode" defaults and remove project-specific branding
- [x] Add versioned changelog and upgrade notes
- [x] Add example starter packs (Direct Auth, OIDC, SAML)
- [x] Publish "clone -> configure -> deploy" guide

### 5.2 v1 Release
- [x] Tag stable `v1` template release
- [x] Publish release notes
- [x] Create upgrade documentation
- [x] Announce release to stakeholders

### 5.3 QA Testing - Template Release
- [x] Generate manual QA suite using qa-implementation skill (`docs/qa-cases/2026-03-31__template-release.md`)
- [x] Test all Phase 0-4 checklist items are complete
- [x] Test template mode defaults with project-specific branding removed
- [x] Test versioned changelog and upgrade notes
- [x] Test example starter packs (Direct Auth, OIDC, SAML)
- [x] Test clone -> configure -> deploy guide
- [x] Test stable v1 template release
- [x] Test release notes and upgrade documentation
- [x] Test stakeholder announcement

---

## Success Metrics

### Track 1: Core Template v1 Release
- [ ] Phase 0 completed (product definition)
- [ ] v1 tagged and released
- [ ] New user can run app in < 10 minutes
- [ ] Documentation complete

### Track 2: ARC Solution Pack
- [ ] Architecture agreement completed
- [ ] Critical gaps resolved
- [ ] ARC plugin meets all standards
- [ ] Ready for production deployment

---

## Risk Mitigation

### Risk 1: Scope Creep
**Mitigation**: Strict adherence to non-goals. Any new feature must be evaluated against Phase 0 scope.

### Risk 2: Standards Not Enforced
**Mitigation**: CI gates block merges that don't meet standards. Regular compliance audits.

### Risk 3: Architecture Drift
**Mitigation**: Architecture agreement must be signed off before implementation. Regular architecture reviews.

---

## Immediate Actions (Next 2 Weeks)

### Week 1: Phase 0 Completion
- [ ] Day 1-2: Complete template scope and non-goals
- [ ] Day 3-4: Define personas and startup flow
- [ ] Day 5: Define support matrix and MVP success criteria

### Week 2: Standards Definition
- [ ] Day 1-2: Complete Shared Plugin Standards checklist
- [ ] Day 3-4: Complete Design Principles checklist
- [ ] Day 5: Add CI gates for standards enforcement

---

## Notes

- **This checklist is mandatory**: All work must follow this checklist
- **DoD gates are blocking**: Cannot proceed to next phase without completing current phase
- **Phase 0 is non-negotiable**: Must be completed before any other work
- **Standards are enforced**: CI gates will block non-compliant code
- **Architecture agreement required**: Must be signed off before ARC implementation