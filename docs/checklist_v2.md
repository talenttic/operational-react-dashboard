# Enterprise Control Plane Template - Focus Reset Checklist

**Version**: 2.1  
**Last Updated**: 2026-04-02  
**Status**: Active Reset + Hardening Execution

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

## Phase 6: Boilerplate Hardening and Workflow Pipeline Consolidation

**DoD Gate 7**: 🚧 IN PROGRESS - Runtime architecture must match documented plugin/workflow model.

**Status**: 🚧 PHASE 6 ACTIVE - Focused on post-v1 maintainability, pipeline reliability, and upgrade-safe extensibility.

### 6.0 Baseline Guardrails and Drift Control
- [x] Add architecture conformance checks in CI:
  - [x] Block TS source sibling JS files under `apps/web/src` and `packages/shared/src`.
  - [x] Block direct plugin-to-plugin imports except approved adapter paths.
- [x] Align runtime, scripts, and docs for startup/bootstrap defaults.
- [x] Update this checklist and related docs to reflect active post-v1 execution plan.

### 6.1 Quick Wins for Boilerplate Reliability (Week 1)
- [x] Remove or relocate duplicate `*.js` files generated alongside TS source files.
- [x] Reconcile quick-start and bootstrap behavior across:
  - [x] `/README.md`
  - [x] `/docs/quick-start.md`
  - [x] `/scripts/bootstrap.mjs`
- [x] Enhance scaffold generators to support dual targets:
  - [x] `--target=custom` (current behavior)
  - [x] `--target=package` (plugin package scaffolding under `plugins/<id>/`)

### 6.2 Plugin Manifest and Runtime Loader (Week 2-3)
- [x] Introduce plugin manifest contract as runtime source for plugin inventory and load intent.
- [x] Implement loader path in:
  - [x] `apps/api/src/plugins/registry.ts`
  - [x] `apps/web/src/plugins/registry.tsx`
- [x] Keep static registry arrays as backward-compatible fallback.
- [x] Replace "all custom plugins disabled in template mode" with minimal starter plugin pack defaults.
- [x] Add runnable campaign pipeline sample-pack endpoints for quick bootstrap and execution.
- [x] Add sample composition contract (plugin refs, integration refs, data-flow edges) for fast pipeline wiring.
- [x] Add per-run sample override contract for trigger/integration/payload composition testing.
- [x] Add global sample run history endpoint for multi-workflow visibility (`GET /plugin/campaign-pipelines/samples/runs`).
- [x] Add named quick-run preset endpoints for starter workflows (`onboarding`, `incident-response`, `campaign-launch`) with list/detail/bootstrap/run routes under `/plugin/campaign-pipelines/samples/presets/*`.
- [x] Add one-call preset execution + QA generation endpoint (`POST /plugin/campaign-pipelines/samples/presets/:presetId/run-with-qa`) for fast runnable pipeline + test artifacts.

### 6.3 Shared Workflow Run Engine (Week 4-5)
- [x] Introduce shared workflow engine modules (run store, event emitter, step executor).
  - [x] Introduce shared workflow event emitter helpers in `apps/api/src/custom/services/workflowRunEventEmitter.ts` for canonical trigger/profile/step/action/terminal event emission.
  - [x] Introduce shared workflow run-event store module boundary in `apps/api/src/custom/services/workflowRunEventStore.ts` and reuse it in `ai-workflows` + `queue-ops`.
  - [x] Introduce shared workflow step-executor module boundary in `apps/api/src/custom/services/workflowStepExecutor.ts` and rewire `ai-workflows` dispatch + dispatch_guardrails step lifecycle emission through executor helpers.
- [x] Emit standardized run events in `campaign-pipelines` as reference implementation (legacy `workflow.execution.*` retained for compatibility).
- [x] Migrate `ai-workflows` to emit standardized run events and expose run timeline endpoint (`GET /plugin/ai-workflows/runs/:id/events`).
- [x] Migrate `queue-ops` to emit standardized run events and expose queue job timeline endpoint (`GET /plugin/queue-ops/jobs/:id/events`).
- [x] Surface standardized run timelines in web UI (`/plugins/ai-workflows`, `/plugins/queue-ops`) for direct operator visibility.
- [x] Consolidate run timeline rendering behind shared web primitives (`WorkflowTimelinePanel`, `useWorkflowTimeline`) and apply to core workflow timeline view.
- [x] Enforce one standardized event sequence across workflow-capable plugins:
  - [x] `queue-ops` now emits trigger/profile/step-started before terminal step + run events across create/retry lifecycle paths.
  - [x] `ai-workflows` dispatch path now emits `dispatch_guardrails` and `dispatch` step lifecycle events (`workflow.step.started` -> policy/approval checks -> `workflow.step.completed|paused|failed`) before/around `workflow.action.dispatched`.
  - [x] Add campaign/ai/queue sequence validation tests to lock ordering regressions.
    - [x] Added AI dispatch lifecycle ordering assertion in API integration tests (`auth.integration.test.ts`).
    - [x] Added queue retry lifecycle ordering assertion in API integration tests (`auth.integration.test.ts`).
    - [x] Added campaign execution lifecycle ordering assertion for paused runs (`auth.integration.test.ts`).
  - [x] `trigger.received`
  - [x] `trigger.normalized`
  - [x] `profile.resolved`
  - [x] `workflow.step.started|completed|failed|paused`
  - [x] `workflow.action.dispatched`
  - [x] `policy.evaluated`
  - [x] `approval.required`
  - [x] `workflow.run.completed|failed|paused`
- [x] Switch web workflow execution default to API-backed run execution (simulation only via explicit dev flag).
- [x] Ensure append-only run timelines and correlation ID enforcement across all workflow runs.

### 6.4 Queue and Worker Hardening (Week 6)
- [x] Replace placeholder queue worker handlers with production handler registry.
- [x] Add deterministic retry, dead-letter, and idempotency controls.
- [x] Add structured telemetry and operational diagnostics for queue processing.
- [x] Validate queue operations UI against real worker state transitions.

### 6.5 Modular Decomposition and Maintainability (Week 7-8)
- [ ] Split oversized modules into bounded units (`routes`, `services`, `stores`, `validators`, `contracts`, `events`).
- [x] Extract first bounded helper slice from `campaignPipelines.ts` into `custom/services/campaignPipelinesPrimitives.ts` (shared parse/normalization primitives).
- [x] Extract workflow input/stage parsing from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkflowParsing.ts`.
- [x] Extract profile config parse/validate logic from `campaignPipelines.ts` into `custom/services/campaignPipelineConfig.ts`.
- [x] Extract production dispatch rule/payload parsing from `campaignPipelines.ts` into `custom/services/campaignPipelineProduction.ts`.
- [x] Extract workflow execution event emission sequence from `campaignPipelines.ts` into `custom/services/campaignPipelineEvents.ts`.
- [x] Extract campaign event persistence/query helpers from `campaignPipelines.ts` into `custom/services/campaignPipelineEventStore.ts`.
- [x] Extract sample workflow catalog + sample metadata helpers from `campaignPipelines.ts` into `custom/services/campaignPipelineSamples.ts`.
- [x] Extract profile/settings store operations from `campaignPipelines.ts` into `custom/services/campaignPipelineProfileStore.ts`.
- [x] Extract workflow CRUD/integration store operations from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkflowStore.ts`.
- [x] Extract workflow execution persistence/query operations from `campaignPipelines.ts` into `custom/services/campaignPipelineExecutionStore.ts`.
- [x] Extract dashboard summary + connector health diagnostics queries from `campaignPipelines.ts` into `custom/services/campaignPipelineDiagnosticsStore.ts`.
- [x] Extract automation result builders from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationResult.ts` and normalize branch return typing.
- [x] Extract automation run persistence/list operations from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationStore.ts`.
- [x] Extract worker config persistence/scheduling operations from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkerStore.ts`.
- [x] Extract worker tick candidate selection + result aggregation from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkerTickStore.ts`.
- [x] Extract sample route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineSampleRoutes.ts`.
- [x] Extract settings/profile route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineSettingsRoutes.ts`.
- [x] Extract campaign router assembly/composition from `campaignPipelines.ts` into `custom/services/campaignPipelineRouter.ts` and keep plugin register focused on store/bootstrap wiring.
- [x] Extract workflow/execution/event route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkflowRoutes.ts`.
- [x] Extract automation route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationRoutes.ts`.
- [x] Extract brief validation/concept/trello route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineBriefRoutes.ts`.
- [x] Extract production/QA/distribution route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineProductionQaRoutes.ts`.
- [x] Extract signals evaluation route handler from `campaignPipelines.ts` into `custom/services/campaignPipelineSignalsRoutes.ts`.
- [x] Extract connectors/dashboard/health/ingest route handlers from `campaignPipelines.ts` into `custom/services/campaignPipelineOpsRoutes.ts`.
- [x] Extract campaign contract references (`settingsSchema` / `triggers` / `actions`) from `campaignPipelines.ts` into `custom/services/campaignPipelineContracts.ts` and reuse shared type across route registrars.
- [x] Extract concept lifecycle persistence/query operations from `campaignPipelines.ts` into `custom/services/campaignPipelineConceptStore.ts`.
- [x] Extract production job persistence/transition operations from `campaignPipelines.ts` into `custom/services/campaignPipelineProductionStore.ts`.
- [x] Extract QA review persistence/query transition operations from `campaignPipelines.ts` into `custom/services/campaignPipelineQaStore.ts`.
- [x] Extract distribution persistence/query operations from `campaignPipelines.ts` into `custom/services/campaignPipelineDistributionStore.ts`.
- [x] Extract signal evaluation side-effect helpers (brief status update + diagnostics/notification builders) from `campaignPipelines.ts` into `custom/services/campaignPipelineSignalEffects.ts`.
- [x] Extract automation planning decision tree from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationPlanning.ts`.
- [x] Extract automation terminal result/run-record finalization from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationRunFinalize.ts` and route `runAutomationForBrief(...)` terminal branches through the shared finalizer.
- [x] Extract automation suggested-action execution branches from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationExecution.ts` and route `runAutomationForBrief(...)` through shared execution deps.
- [x] Extract automation plan+run loop orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineAutomationOrchestration.ts` and route `planAutomationForBrief(...)` / `runAutomationForBrief(...)` through injected orchestration dependencies.
- [x] Extract worker tick orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkerTickExecution.ts` and route `runAutomationWorkerTick(...)` through shared execution deps.
- [x] Extract QA review creation/decision orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineQaOrchestration.ts` and route `createQaReview(...)` + `decideQaReview(...)` through explicit orchestration deps.
- [x] Extract distribution publish orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineDistributionOrchestration.ts` and route `publishDistribution(...)` through explicit orchestration deps.
- [x] Extract worker scheduler gating/execution orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkerScheduler.ts` and route `runWorkerIfDue(...)` through scheduler deps.
- [x] Extract plugin worker scheduler bootstrap/env timer wiring from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkerBootstrap.ts` and keep plugin register flow composition-only.
- [x] Extract workflow execution decision/dispatch orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkflowExecutionOrchestration.ts` and route `runWorkflowExecution(...)` through orchestration deps before persistence/event emission.
- [x] Extract workflow execution + QA generation orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineWorkflowExecutionQaOrchestration.ts` and route `runWorkflowExecutionWithQa(...)` through injected QA/dependency adapters.
- [x] Extract connector dispatch adapters (`approval`/`webhook`/`notifications`/`cron`) from `campaignPipelines.ts` into `custom/services/campaignPipelineDispatchAdapters.ts` and route workflow execution orchestration deps through shared adapter functions.
- [x] Extract brief payload parsing + validation from `campaignPipelines.ts` into `custom/services/campaignPipelineBriefParsing.ts` and route `createValidatedBrief(...)` through shared parsing/validation functions with injected normalizers.
- [x] Extract concept generation + feedback orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineConceptOrchestration.ts` and route `generateConcept(...)` + `applyConceptFeedback(...)` through explicit orchestration deps.
- [x] Extract signal evaluation decision/side-effect orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineSignalEvaluation.ts` and route `evaluateSignals(...)` through explicit evaluation deps.
- [x] Extract production dispatch/execution orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineProductionExecution.ts` and route `dispatchProductionJob(...)` + `executeProductionJob(...)` through explicit execution deps.
- [x] Extract brief creation parse/validate/persist orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineBriefCreation.ts` and route `createValidatedBrief(...)` through explicit creation deps.
- [x] Extract brief/concept lifecycle facade wiring from `campaignPipelines.ts` into `custom/services/campaignPipelineBriefConceptFacade.ts` and route `createValidatedBrief(...)`, `generateConcept(...)`, and `applyConceptFeedback(...)` through facade dependency adapters.
- [x] Extract Trello update persistence/query/sync operations from `campaignPipelines.ts` into `custom/services/campaignPipelineTrelloStore.ts` and route `queueTrelloUpdate(...)`, `listTrelloUpdates(...)`, and `syncPendingTrelloUpdates(...)` through shared store helpers.
- [x] Extract Trello ingest idempotency event/cursor persistence operations from `campaignPipelines.ts` into `custom/services/campaignPipelineIngestStore.ts` and route `ingestTrelloBrief(...)`, `getTrelloPollerState(...)`, and `pollTrelloIngest(...)` store calls through shared helpers.
- [x] Extract Trello poll ingest loop orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineIngestOrchestration.ts` and route `pollTrelloIngest(...)` through injected ingest/cursor/event dependencies.
- [x] Extract Trello brief ingest orchestration from `campaignPipelines.ts` into `custom/services/campaignPipelineIngestOrchestration.ts` and route `ingestTrelloBrief(...)` through injected profile/idempotency/brief/create/event dependencies.
- [x] Extract Trello poller state normalization from `campaignPipelines.ts` into `custom/services/campaignPipelineIngestStore.ts` via `getCampaignPipelineTrelloPollerState(...)` and reduce `getTrelloPollerState(...)` to direct store delegation.
- [x] Extract Trello ingest/poll return contracts from inline plugin method signatures into shared orchestration result types (`CampaignPipelineIngestTrelloBriefResult`, `CampaignPipelinePollIngestResult`) and apply them in `campaignPipelines.ts`.
- [x] Extract Trello update list/sync return contracts from inline plugin method signatures into shared store result types (`CampaignPipelineTrelloUpdatesListResult`, `CampaignPipelineTrelloUpdatesSyncResult`) and apply them in `campaignPipelines.ts`.
- [x] Extract shared Trello queue-update command input contract (`CampaignPipelineQueueTrelloUpdateInput`) into `custom/services/campaignPipelineTrelloStore.ts` and apply it across plugin + brief/concept facade orchestration deps.
- [x] Extract shared Trello stage-key contract (`CampaignPipelineTrelloStageKey`) into `custom/services/campaignPipelineTrelloStore.ts` and apply it across queue/list/sync contracts + call-site payloads to prevent stage string drift.
- [x] Extract Trello queue update message/payload builders from inline flow logic into `custom/services/campaignPipelineTrelloMessages.ts` and route brief/concept/signal/QA/distribution queue-update calls through shared builders.
- [x] Add unit contract tests for Trello message/payload builders in `custom/services/campaignPipelineTrelloMessages.test.ts` to lock stage mapping and payload shape expectations.
- [x] Remove redundant Trello queue-update passthrough object remapping in `campaignPipelines.ts` and route facade dependency adapters directly through shared `CampaignPipelineQueueTrelloUpdateInput`.
- [x] Extract shared campaign event-type constants into `custom/services/campaignPipelineEventTypes.ts` and replace frequent inline `eventType` literals in `campaignPipelines.ts` + `campaignPipelineBriefConceptFacade.ts`.
- [x] Add event-type compatibility lock test in `custom/services/campaignPipelineEventTypes.test.ts` for critical event constant values.
- [x] Extract interop dispatch/callback event emission from `campaignPipelines.ts` into `custom/services/campaignPipelineInteropEvents.ts` and route interop methods through shared timeline-aware helpers.
- [x] Add interop event helper contract tests in `custom/services/campaignPipelineInteropEvents.test.ts` (dispatch event emission, callback reconcile emission, and terminal-status mapping behavior).
- [x] Extract interop dispatch/callback orchestration logic from `campaignPipelines.ts` into `custom/services/campaignPipelineInteropOrchestration.ts` and route interop plugin methods through injected execution/event/timeline deps.
- [x] Add interop orchestration contract tests in `custom/services/campaignPipelineInteropOrchestration.test.ts` for dispatch/callback validation and success branches.
- [x] Extract queue job lifecycle event orchestration from `queueOps.ts` into `custom/services/queueOpsWorkflowEvents.ts` and route plugin lifecycle emission through shared workflow event-emitter primitives.
- [x] Rewire plugin run-event persistence to shared run-event store service (`custom/services/workflowRunEventStore.ts`) for `ai-workflows` (`ai_workflow_run_events`) and `queue-ops` (`workflow_queue_run_events`).
- [x] Start `qaRunner.ts` decomposition by extracting core JSON/normalization primitives into `custom/services/qaRunnerPrimitives.ts` and routing `qaRunner.ts` helpers through shared primitives.
- [x] Extract foundational QA row mappers from `qaRunner.ts` into `custom/services/qaRunnerRowMappers.ts` (suite/case/step/run/result/check row normalization).
- [x] Extract QA generation/AI execution mapper block from `qaRunner.ts` into `custom/services/qaRunnerGenerationMappers.ts` (`mapGenerationJobRow`, `mapAiExecutionJobRow`).
- [x] Extract QA payload contracts + request validators from `qaRunner.ts` into `custom/services/qaRunnerPayloadValidators.ts` and import guards/types into router registration.
- [x] Extract QA runtime/env parsing + Playwright command builders from `qaRunner.ts` into `custom/services/qaRunnerRuntimeConfig.ts`, including centralized `readQaRunnerRuntimeConfig(process.env)` registration wiring.
- [x] Extract `createQaRunnerRouter(...)` (+ actor-id request helper) from `qaRunner.ts` into `custom/services/qaRunnerRouter.ts` and mount via imported router factory.
- [x] Split QA router registration into route-group registrars (`qaRunnerRoutesSuites.ts`, `qaRunnerRoutesRuns.ts`, `qaRunnerRoutesGeneration.ts`, `qaRunnerRoutesAi.ts`) with `qaRunnerRouter.ts` reduced to assembly-only wiring.
- [x] Extract manual QA run report build/render logic from `qaRunner.ts` into `custom/services/qaRunnerManualReports.ts` and route service methods through shared helpers.
- [x] Extract run query/detail helpers (`getRun`, `listRuns`, `getRunDetail`) from `qaRunner.ts` into `custom/services/qaRunnerRunQueries.ts` and delegate via thin service wrappers.
- [x] Extract AI execution normalization/finalization helpers from `qaRunner.ts` into `custom/services/qaRunnerAiExecution.ts` and delegate `importPlaywrightExecution(...)` / `executeAiRun(...)` paths.
- [x] Extract AI execution job retrieval/artifact query helpers (`getAiExecutionJobById`, `getAiExecutionJob`, `getPlaywrightArtifacts`) from `qaRunner.ts` into `custom/services/qaRunnerAiJobs.ts`.
- [x] Extract QA shell execution bridge from `qaRunner.ts` into `custom/services/qaRunnerExecutionShell.ts` and wire AI finalize callbacks through shared `runQaShellCommand(...)`.
- [x] Extract Playwright import persistence/upsert flow from `qaRunner.ts` into `custom/services/qaRunnerPlaywrightImport.ts` while keeping route/event orchestration in plugin service.
- [x] Extract AI prepare queue-insert/result helpers from `qaRunner.ts` into `custom/services/qaRunnerAiPrepare.ts` and delegate `prepareAiRun(...)` response assembly.
- [x] Extract AI execute running-transition/result builders from `qaRunner.ts` into `custom/services/qaRunnerAiExecute.ts` and delegate `executeAiRun(...)` update/response shaping.
- [x] Extract generation job read query from `qaRunner.ts` into `custom/services/qaRunnerGenerationQueries.ts` and rewire run retrieval methods to shared `mapRunRow` mapper.
- [x] Extract generated-test loading flow from `qaRunner.ts` into `custom/services/qaRunnerGeneratedTests.ts` and delegate `loadGeneratedTests(...)` orchestration/event emission via injected dependencies.
- [x] Extract generation test-job orchestration/event helper from `qaRunner.ts` into `custom/services/qaRunnerGenerationTestsJob.ts` and delegate `createGenerationTestsJob(...)` through shared helper deps.
- [x] Extract generation create/update/event lifecycle from `qaRunner.ts` into `custom/services/qaRunnerGenerationJobCreate.ts` and delegate `createGenerationJob(...)` through injected generator/build/query dependencies.
- [x] Extract prompt-to-case generation + selected-test-type normalization + generated-test artifact builders from `qaRunner.ts` into `custom/services/qaRunnerGeneratedArtifacts.ts` with thin plugin wrappers.
- [x] Extract existing-Playwright discovery/quality-scan/generation persistence flow from `qaRunner.ts` into `custom/services/qaRunnerExistingTestsGeneration.ts` and delegate `createExistingTestsGenerationJob(...)` via injected deps.
- [x] Extract suggestion-model metadata parsing + intelligent review suggestion builder from `qaRunner.ts` into `custom/services/qaRunnerIntelligentReview.ts` and delegate `createIntelligentReview(...)`.
- [x] Extract intelligent fix diff/proposal builders from `qaRunner.ts` into `custom/services/qaRunnerIntelligentFixProposals.ts` and delegate `createIntelligentFixProposals(...)`.
- [x] Extract selector-stability fix apply/update/event flow from `qaRunner.ts` into `custom/services/qaRunnerIntelligentFixApply.ts` and delegate `applyIntelligentFixProposal(...)`.
- [x] Extract intelligent fix retest execution/update/event flow from `qaRunner.ts` into `custom/services/qaRunnerIntelligentFixRetest.ts` and delegate `retestIntelligentFixProposal(...)`.
- [ ] Prioritize decomposition of:
  - [ ] `apps/api/src/custom/plugins/campaignPipelines.ts`
  - [ ] `apps/api/src/custom/plugins/qaRunner.ts`
  - [ ] `apps/api/src/index.ts`
- [x] Extract auth HTTP cookie/session/CSRF helper boundary from `apps/api/src/index.ts` into `apps/api/src/auth/httpSession.ts` and route auth middleware/login/logout call-sites through shared helpers.
- [x] Extract SSO parsing helpers from `apps/api/src/index.ts` into `apps/api/src/auth/ssoParsing.ts` (OIDC id_token payload decode, SAML XML/profile attribute extraction, and unsigned assertion identity parsing) and rewire OIDC/SAML callback branches through shared helpers.
- [x] Extract SSO identity mapping helpers from `apps/api/src/index.ts` into `apps/api/src/auth/ssoIdentity.ts` (OIDC claim mapping, SAML proxy header mapping, SAML signed profile identity mapping) and route callback branches through shared identity resolvers.
- [x] Extract OIDC discovery + callback token/claims resolution from `apps/api/src/index.ts` into `apps/api/src/auth/oidcCallback.ts` and route OIDC start/callback handlers through shared orchestration helpers.
- [x] Extract SAML ACS identity resolution orchestration from `apps/api/src/index.ts` into `apps/api/src/auth/samlAcs.ts` and route `handleSamlAcs(...)` identity branches through shared resolver outcomes.
- [x] Extract SAML callback relay-state lifecycle + signed-assertion validator from `apps/api/src/index.ts` into `apps/api/src/auth/samlCallback.ts` and route `handleSamlStart(...)` / `handleSamlAcs(...)` through shared helpers.
- [x] Extract shared SSO success completion flow from `apps/api/src/index.ts` into `apps/api/src/auth/ssoLoginSuccess.ts` and route OIDC/SAML callback success branches through shared login/audit/redirect payload builder.
- [x] Extract shared SSO callback failure mapping from `apps/api/src/index.ts` into `apps/api/src/auth/ssoFailure.ts` and route OIDC/SAML callback failure branches through shared audit+redirect message resolvers.
- [x] Extract SSO callback request/guard parsing from `apps/api/src/index.ts` into `apps/api/src/auth/ssoRequestGuards.ts` (OIDC callback query parsing, SAML ACS mode resolution, SAML ACS payload parsing) and route callback/start handlers through shared guard helpers.
- [x] Extract SSO callback handler composition from `apps/api/src/index.ts` into `apps/api/src/auth/ssoHandlers.ts` and route OIDC/SAML callback handlers through injected dependency factories.
- [x] Extract SSO start handler composition from `apps/api/src/index.ts` into `apps/api/src/auth/ssoHandlers.ts` and route OIDC/SAML start handlers through injected dependency factories.
- [x] Extract direct-login handler composition from `apps/api/src/index.ts` into `apps/api/src/auth/ssoHandlers.ts` and route direct provider login through injected dependency factory wiring.
- [x] Extract auth adapter registry composition from `apps/api/src/index.ts` into `apps/api/src/auth/adapterRegistry.ts` and route provider adapter wiring through shared registry factory.
- [x] Extract auth adapter route registration (`/auth/login`, `/auth/sso/start`, `/auth/oidc/callback`, `/auth/saml/acs`) from `apps/api/src/index.ts` into `apps/api/src/auth/authAdapterRoutes.ts` and wire route composition through shared registrar.
- [x] Extract auth diagnostics payload builder from `apps/api/src/index.ts` into `apps/api/src/auth/authDiagnostics.ts` and route `/auth/diagnostics` response assembly through shared helper.
- [x] Extract auth session route composition (`/auth/sessions`, `/auth/sessions/:id/revoke`, `/auth/logout`) from `apps/api/src/index.ts` into `apps/api/src/auth/authSessionRoutes.ts` and wire middleware/store/audit dependencies through shared registrar.
- [x] Extract auth identity route composition (`/auth/permissions`, `/auth/me`) from `apps/api/src/index.ts` into `apps/api/src/auth/authIdentityRoutes.ts` and route role/permission identity responses through shared registrar wiring.
- [x] Extract auth activity-audit writer boundary from `apps/api/src/index.ts` into `apps/api/src/auth/activityAudit.ts` and route activity store + webhook emission through shared audit writer factory.
- [x] Extract auth rate-limit route classification from `apps/api/src/index.ts` into `apps/api/src/auth/rateLimitRoutes.ts` and route auth-rate-limit middleware matching through shared helper.
- [x] Extract admin rate-limit route classification from `apps/api/src/index.ts` into `apps/api/src/auth/rateLimitRoutes.ts` and route admin-rate-limit middleware matching through shared helper.
- [x] Extract shared HTTP parameter parsing helpers (`readParam`, `readQueryParam`) from `apps/api/src/index.ts` into `apps/api/src/httpParams.ts` and route query/param parsing call-sites through shared utility.
- [x] Extract shared ISO date normalization helper (`toIsoDateString`) from `apps/api/src/index.ts` into `apps/api/src/httpParams.ts` and route filter parsing call-sites through shared utility.
- [x] Extract requested config-profile resolution helper from `apps/api/src/index.ts` into `apps/api/src/configProfile.ts` and route config/public/admin/plugin profile selection through shared reader factory.
- [x] Extract app-log filter parsing/snapshot helpers (`readAppLogFilters`, `toFilterSnapshot`) from `apps/api/src/index.ts` into `apps/api/src/appLogFilters.ts` and route logging/export endpoints through shared utility.
- [x] Extract shared HTTP error helpers (`buildErrorInfo`, `sendError`) from `apps/api/src/index.ts` into `apps/api/src/httpErrors.ts` and route API error responses through shared utility contract.
- [x] Extract shared API JSON response normalization helper (`normalizeApiJsonBody`) from `apps/api/src/index.ts` into `apps/api/src/httpResponseNormalization.ts` and route outbound response logging normalization through shared utility.
- [x] Extract shared source-IP request helper (`getSourceIp`) from `apps/api/src/index.ts` into `apps/api/src/httpRequest.ts` and route middleware/audit source-ip resolution through shared utility.
- [x] Extract shared CSV escaping helper (`escapeCsvValue`) from `apps/api/src/index.ts` into `apps/api/src/csv.ts` and route log-export CSV formatting through shared utility.
- [x] Extract shared redaction helper (`redactSensitiveData`) from `apps/api/src/index.ts` into `apps/api/src/redaction.ts` and route request/response log redaction through shared utility.
- [x] Extract CSRF bypass guard helper (`canBypassCsrf`) from `apps/api/src/index.ts` into `apps/api/src/auth/csrfBypass.ts` and route auth middleware bypass checks through shared helper.
- [x] Extract shared unsafe-HTTP-method helper (`isUnsafeMethod`) from `apps/api/src/index.ts` into `apps/api/src/httpMethod.ts` and route auth CSRF method checks through shared utility.
- [x] Extract permission guard helpers (`getEffectivePermissionKeys`, `hasPermission`, `requirePermission`) from `apps/api/src/index.ts` into `apps/api/src/auth/permissionGuard.ts` and route permission middleware through shared factories.
- [x] Extract admin guard middleware (`requireAdmin`) from `apps/api/src/index.ts` into `apps/api/src/auth/permissionGuard.ts` and route admin-access middleware through shared factory wiring.
- [x] Extract auth session guard middleware (`requireAuth`) from `apps/api/src/index.ts` into `apps/api/src/auth/permissionGuard.ts` and route token/session/CSRF validation through shared factory wiring.
- [x] Extract RBAC audit writer helper (`writeRbacAudit`) from `apps/api/src/index.ts` into `apps/api/src/rbacAuditWriter.ts` and route RBAC mutation audit emission through shared writer factory.
- [x] Extract fixed-window rate limiter helper (`FixedWindowRateLimiter`) from `apps/api/src/index.ts` into `apps/api/src/rateLimiter.ts` and route auth/admin limiter construction through shared utility.
- [x] Extract SSO redirect URL helpers (`createSsoRedirectUrl`, `createSsoErrorRedirectUrl`) from `apps/api/src/index.ts` into `apps/api/src/auth/ssoRedirect.ts` and route callback redirect composition through shared helper module.
- [x] Extract env configuration loader + parser helpers (`loadEnvConfig` and parsing/cert reader helpers) from `apps/api/src/index.ts` into `apps/api/src/envConfig.ts` and route API bootstrap env wiring through shared loader module.
- [x] Extract runtime security helper utilities (`analyzeCsrfBypassTokens`, request-origin allowlist helpers) from `apps/api/src/index.ts` into `apps/api/src/securityRuntime.ts` and route startup/cors checks through shared utility wiring.
- [x] Extract startup validation + secret validation bootstrap flow from `apps/api/src/index.ts` into `apps/api/src/startupValidation.ts` and route startup error/warning behavior through shared bootstrap helper.
- [x] Extract runtime database status resolver (`resolveDatabaseStatus`) from `apps/api/src/index.ts` into `apps/api/src/dbStatus.ts` and route system/runtime endpoint status checks through shared resolver factory.
- [x] Extract SQLite-backed runtime config store + plugin-status sanitization (`SqliteConfigStore`, `sanitizePluginStatusMap`) from `apps/api/src/index.ts` into `apps/api/src/configStore.ts` and route config/plugin status persistence through shared store module.
- [x] Extract env bootstrap helpers (`loadEnvFromKnownRoots`, `projectRoot` resolution) from `apps/api/src/index.ts` into `apps/api/src/envBootstrap.ts` and route startup env-loading sequence through shared bootstrap utility.
- [x] Extract runtime config resolver (`resolveRuntimeConfig`) from `apps/api/src/index.ts` into `apps/api/src/runtimeConfigResolver.ts` and route profile/patch merge resolution through shared resolver factory wiring.
- [x] Extract startup CSRF bypass warning notifier from `apps/api/src/index.ts` into `apps/api/src/startupWarnings.ts` and route startup warning emission through shared notifier helper.
- [x] Extract CORS/allowed-origin middleware from `apps/api/src/index.ts` into `apps/api/src/middleware/cors.ts` and route preflight/origin header handling through shared middleware factory.
- [x] Extract API auth/admin rate-limit middleware from `apps/api/src/index.ts` into `apps/api/src/middleware/rateLimit.ts` and route limiter enforcement through shared middleware factory wiring.
- [x] Extract request/response correlation + app-log middleware from `apps/api/src/index.ts` into `apps/api/src/middleware/requestResponseLogging.ts` and route inbound/outbound log interception through shared middleware factory.
- [x] Extract API root status HTML renderer from `apps/api/src/index.ts` into `apps/api/src/apiHomePage.ts` and route `/` rendering through shared page-render helper.
- [x] Extract API status payload builders (`/health`, `/database/status`) from `apps/api/src/index.ts` into `apps/api/src/apiStatus.ts` and route status response shaping through shared helpers.
- [x] Extract app-log export route handler (`GET /plugin/logging/export`) from `apps/api/src/index.ts` into `apps/api/src/appLogExportRoute.ts` and route filter parsing/export-event audit/export-response wiring through shared helper orchestration.
- [x] Extract app-log export response formatter (csv/json payload + download headers) from `apps/api/src/index.ts` into `apps/api/src/appLogExportResponse.ts` and route `/plugin/logging/export` formatting through shared helper.
- [x] Extract app-log export-events list route handlers (`GET /plugin/logging/exports*`) from `apps/api/src/index.ts` into `apps/api/src/appLogExportEventsRoute.ts` and route owner/all list query wiring through shared helpers.
- [x] Extract saved-view filter normalization helper from `apps/api/src/index.ts` into `apps/api/src/appLogSavedViews.ts` and route `/plugin/logging/saved-views` filter parsing through shared helper.
- [x] Extract logging saved-views route handlers (`GET/POST/DELETE /plugin/logging/saved-views*`) from `apps/api/src/index.ts` into `apps/api/src/appLogSavedViewsRoute.ts` and route auth/validation/store wiring through shared helpers.
- [x] Extract logging settings route handlers (`GET /plugin/logging/settings`, `GET /plugin/logging/retention-preview`, `PUT /plugin/logging/settings`) from `apps/api/src/index.ts` into `apps/api/src/appLogSettingsRoute.ts` and route preview validation/config-write guard/update/audit wiring through shared helpers.
- [x] Extract RBAC role route handlers (`GET/POST/PUT/DELETE /rbac/roles*`) from `apps/api/src/index.ts` into `apps/api/src/rbacRolesRoute.ts` and route role CRUD validation/audit wiring through shared helpers.
- [x] Extract RBAC permission/assignment route handlers (`GET/PUT /rbac/roles/:id/permissions`, `GET/PUT /rbac/users/:userId/roles`, `GET /rbac/permissions`) from `apps/api/src/index.ts` into `apps/api/src/rbacAssignmentsRoute.ts` and route permission/assignment list+update audit wiring through shared helpers.
- [x] Extract RBAC file-access route handlers (`GET/PUT /rbac/files/access`) from `apps/api/src/index.ts` into `apps/api/src/rbacFileAccessRoute.ts` and route file-grant query/upsert validation+audit wiring through shared helpers.
- [x] Extract RBAC/activity audit-list route handlers (`GET /rbac/audit`, `GET /audit/activity`) from `apps/api/src/index.ts` into `apps/api/src/auditListRoute.ts` and route audit query-parser/list-store wiring through shared helpers.
- [x] Extract app-log list route handler (`GET /logs`) from `apps/api/src/index.ts` into `apps/api/src/appLogListRoute.ts` and route filter-parser/list-store wiring through shared helper.
- [x] Extract extension-contract route handler (`GET /extensions/contracts`) from `apps/api/src/index.ts` into `apps/api/src/extensionsContractsRoute.ts` and route static contract payload shaping through shared helper.
- [x] Extract auth diagnostics route handler (`GET /auth/diagnostics`) from `apps/api/src/index.ts` into `apps/api/src/auth/authDiagnosticsRoute.ts` and route runtime/env diagnostics payload composition through shared helper.
- [ ] Add tests per extracted module boundary to reduce regression risk.
  - [x] Add service contract tests for QA generation lifecycle extraction (`create -> complete|fail -> load`) in `apps/api/src/custom/services/qaRunnerGenerationLifecycle.test.ts`.
  - [x] Add service contract tests for QA intelligent lifecycle extraction (`review -> fix proposals -> retest`) in `apps/api/src/custom/services/qaRunnerIntelligentLifecycle.test.ts`.
  - [x] Add shared workflow event-emitter contract tests in `apps/api/src/custom/services/workflowRunEventEmitter.test.ts`.
  - [x] Add queue lifecycle event orchestration contract tests in `apps/api/src/custom/services/queueOpsWorkflowEvents.test.ts`.
  - [x] Add shared workflow run-event store contract tests in `apps/api/src/custom/services/workflowRunEventStore.test.ts` (explicit correlation, correlation reuse, payload-derived correlation).
  - [x] Add shared workflow step-executor contract tests in `apps/api/src/custom/services/workflowStepExecutor.test.ts` (start/custom/action/terminal emission + status mapping).
  - [x] Add auth HTTP session helper contract tests in `apps/api/src/auth/httpSession.test.ts` (cookie serialization, auth cookie set/clear, bearer-vs-cookie resolution, CSRF validation).
  - [x] Add SSO parsing helper contract tests in `apps/api/src/auth/ssoParsing.test.ts` (id_token payload parsing, XML/attribute extraction, profile value normalization, unsigned assertion identity extraction).
  - [x] Add SSO identity mapping helper contract tests in `apps/api/src/auth/ssoIdentity.test.ts` (OIDC claim mapping, SAML proxy extraction, SAML signed profile mapping).
  - [x] Add OIDC callback orchestration contract tests in `apps/api/src/auth/oidcCallback.test.ts` (discovery validation, token exchange failure, nonce mismatch, userinfo claim resolution).
  - [x] Add SAML ACS identity resolver contract tests in `apps/api/src/auth/samlAcs.test.ts` (proxy path, signed assertion validation path, unsigned fallback, and failure-code mapping).
  - [x] Add SAML callback helper contract tests in `apps/api/src/auth/samlCallback.test.ts` (relay-state register/consume behavior and signed-validator config/guard behavior).
  - [x] Add shared SSO success helper contract tests in `apps/api/src/auth/ssoLoginSuccess.test.ts` (OIDC/SAML audit action mapping, redirect payload shaping, and finalized token wiring).
  - [x] Add shared SSO failure helper contract tests in `apps/api/src/auth/ssoFailure.test.ts` (OIDC/SAML failure-code to audit/redirect mapping, including token-status and signed-validation message payloads).
  - [x] Add shared SSO request/guard helper contract tests in `apps/api/src/auth/ssoRequestGuards.test.ts` (OIDC callback param parsing, SAML ACS mode resolution, SAML ACS payload extraction).
  - [x] Add SSO callback handler factory contract tests in `apps/api/src/auth/ssoHandlers.test.ts` (OIDC missing-state redirect mapping and SAML invalid-relay redirect mapping with failure audit emission).
  - [x] Extend SSO handler factory contract tests in `apps/api/src/auth/ssoHandlers.test.ts` for OIDC/SAML start flow handler behavior (OIDC redirect payload/state registration, SAML mode guard failure).
  - [x] Extend SSO handler factory contract tests in `apps/api/src/auth/ssoHandlers.test.ts` for direct-login behavior (provider-disabled guard, invalid-credential failure audit, success cookie+payload wiring).
  - [x] Add auth adapter registry factory contract test in `apps/api/src/auth/adapterRegistry.test.ts` (direct/OIDC/SAML handler delegation through provider adapter shape).
  - [x] Add auth adapter route registrar contract tests in `apps/api/src/auth/authAdapterRoutes.test.ts` (route wiring, SSO provider validation, provider-enabled/start-support guard paths, callback delegation).
  - [x] Add auth diagnostics helper contract tests in `apps/api/src/auth/authDiagnostics.test.ts` (provider readiness/check mapping and runtime diagnostics shaping including sink URL/config state).
  - [x] Add auth session route registrar contract tests in `apps/api/src/auth/authSessionRoutes.test.ts` (session listing current marker, revoke id/not-found guard paths, revoke success, logout-all invalidation + cookie clear audit flow).
  - [x] Add auth identity route registrar contract tests in `apps/api/src/auth/authIdentityRoutes.test.ts` (permissions route role/effective-permission mapping and `/auth/me` user payload wiring).
  - [x] Add auth activity-audit writer contract tests in `apps/api/src/auth/activityAudit.test.ts` (explicit-vs-fallback actor resolution, source-ip/correlation propagation, and webhook payload mapping).
  - [x] Add auth rate-limit route helper contract tests in `apps/api/src/auth/rateLimitRoutes.test.ts` (auth endpoint method/path inclusion and non-auth exclusion coverage).
  - [x] Extend auth rate-limit route helper contract tests in `apps/api/src/auth/rateLimitRoutes.test.ts` for admin-sensitive path inclusion (`/config/admin*`, `/rbac*`) and non-admin exclusion coverage.
  - [x] Add shared HTTP parameter helper contract tests in `apps/api/src/httpParams.test.ts` (`readParam` array/scalar normalization and `readQueryParam` trim/type guard behavior).
  - [x] Extend shared HTTP parameter helper contract tests in `apps/api/src/httpParams.test.ts` for ISO date normalization behavior (`toIsoDateString` valid/invalid handling).
  - [x] Add shared config-profile reader contract tests in `apps/api/src/configProfile.test.ts` (default fallback and normalized-request profile resolution behavior).
  - [x] Add shared app-log filter helper contract tests in `apps/api/src/appLogFilters.test.ts` (query parsing/normalization, limit+status/date fallback behavior, and snapshot stringification rules).
  - [x] Add shared HTTP error helper contract tests in `apps/api/src/httpErrors.test.ts` (error info shape with optional details and standardized `sendError` response payload behavior).
  - [x] Add shared API response normalization helper contract tests in `apps/api/src/httpResponseNormalization.test.ts` (explicit `ok` passthrough, standardized error wrapping, and default success wrapping behavior).
  - [x] Add shared source-IP request helper contract tests in `apps/api/src/httpRequest.test.ts` (`x-forwarded-for` first-hop precedence, request-ip fallback, and empty-source fallback behavior).
  - [x] Add shared CSV escaping helper contract tests in `apps/api/src/csv.test.ts` (string quoting/escaping and nullish/non-string normalization behavior).
  - [x] Add shared redaction helper contract tests in `apps/api/src/redaction.test.ts` (sensitive-key recursive masking and depth-limit fallback behavior).
  - [x] Add CSRF bypass helper contract tests in `apps/api/src/auth/csrfBypass.test.ts` (configured-token guard, missing-header guard, and string/array header match behavior).
  - [x] Add shared HTTP method helper contract tests in `apps/api/src/httpMethod.test.ts` (unsafe verb inclusion and safe verb exclusion behavior).
  - [x] Add permission guard helper contract tests in `apps/api/src/auth/permissionGuard.test.ts` (effective-permission resolution, wildcard/direct checks, and middleware unauthorized/forbidden/success behavior).
  - [x] Extend permission guard helper contract tests in `apps/api/src/auth/permissionGuard.test.ts` for shared admin-guard middleware behavior (non-admin rejection and admin pass-through).
  - [x] Extend permission guard helper contract tests in `apps/api/src/auth/permissionGuard.test.ts` for shared auth-guard middleware behavior (token/session guards, unsafe-cookie CSRF rejection, CSRF bypass audit path, and auth-context assignment).
  - [x] Add RBAC audit writer helper contract tests in `apps/api/src/rbacAuditWriter.test.ts` (authenticated request audit emission and no-auth no-op behavior).
  - [x] Add fixed-window rate-limiter helper contract tests in `apps/api/src/rateLimiter.test.ts` (max-in-window deny behavior with retry-after and independent key tracking).
  - [x] Add SSO redirect helper contract tests in `apps/api/src/auth/ssoRedirect.test.ts` (ssoUser payload encoding and ssoError query propagation behavior).
  - [x] Add env-config loader contract tests in `apps/api/src/envConfig.test.ts` (auth-provider defaults, config-profile normalization, and SAML cert raw/path resolution behavior).
  - [x] Add runtime security helper contract tests in `apps/api/src/securityRuntime.test.ts` (CSRF bypass strength analysis and request-origin allowlist behavior across non-prod/prod modes).
  - [x] Add startup validation helper contract tests in `apps/api/src/startupValidation.test.ts` (startup config error throw, warn-mode secret issue warnings, and strict-mode failure throw behavior).
  - [x] Add runtime database-status resolver contract tests in `apps/api/src/dbStatus.test.ts` (sqlite ready status and postgres/supabase missing-config readiness behavior).
  - [x] Add runtime config-store contract tests in `apps/api/src/configStore.test.ts` (plugin-status sanitization, config patch read/write with legacy default-profile fallback, and plugin status persistence behavior).
  - [x] Add env bootstrap helper contract tests in `apps/api/src/envBootstrap.test.ts` (project-root precedence, env-file candidate ordering, and first-success load fallback behavior).
  - [x] Add runtime config resolver contract tests in `apps/api/src/runtimeConfigResolver.test.ts` (db-config disabled env fallback, enabled no-patch db-source behavior, and patch/toggle merge behavior).
  - [x] Add startup warning notifier contract tests in `apps/api/src/startupWarnings.test.ts` (no-op when disabled and enabled+weak warning emission behavior).
  - [x] Add CORS middleware contract tests in `apps/api/src/middleware/cors.test.ts` (allowed-origin header emission, disallowed-origin base header behavior, and OPTIONS preflight short-circuit behavior).
  - [x] Add API rate-limit middleware contract tests in `apps/api/src/middleware/rateLimit.test.ts` (disabled no-op, auth/admin denial retry-after+error behavior, and allowed pass-through behavior).
  - [x] Add request/response logging middleware contract tests in `apps/api/src/middleware/requestResponseLogging.test.ts` (correlation/trace headers, in/out log emission, normalization flow, and `/logs` recursion-safe payload behavior).
  - [x] Add API home page renderer contract test in `apps/api/src/apiHomePage.test.ts` (runtime status metadata interpolation for web URL/config source/database readiness).
  - [x] Add API status payload helper contract tests in `apps/api/src/apiStatus.test.ts` (health payload shape and database-status passthrough behavior).
  - [x] Add app-log export route-helper contract tests in `apps/api/src/appLogExportRoute.test.ts` (actor/no-actor export flow, export-event + admin-audit emission, and export response header/body wiring).
  - [x] Add app-log export response helper contract tests in `apps/api/src/appLogExportResponse.test.ts` (csv header/body shaping and json payload/header shaping behavior).
  - [x] Add app-log export query parser helper contract tests in `apps/api/src/appLogExportQueries.test.ts` (owner/admin export-list limit defaults, owner/format/date normalization, and invalid-value fallback behavior).
  - [x] Add app-log settings route-helper contract tests in `apps/api/src/appLogSettingsRoute.test.ts` (settings read payload, retention-preview validation/result counts, and settings update denied/invalid/success flow wiring).
  - [x] Add RBAC role route-helper contract tests in `apps/api/src/rbacRolesRoute.test.ts` (list/create required-field+success, update not-found, and delete success audit/response wiring).
  - [x] Add RBAC permission/assignment route-helper contract tests in `apps/api/src/rbacAssignmentsRoute.test.ts` (permissions list, role-permission read/update filtering+audit, and user-role read/update filtering+audit wiring).
  - [x] Add RBAC file-access route-helper contract tests in `apps/api/src/rbacFileAccessRoute.test.ts` (optional filePath list query forwarding, upsert required-field guard, and successful file-grant audit/response wiring).
  - [x] Add RBAC/activity audit-list route-helper contract tests in `apps/api/src/auditListRoute.test.ts` (rbac/activity filter-parser delegation and list-response wiring).
  - [x] Add app-log list route-helper contract test in `apps/api/src/appLogListRoute.test.ts` (filter-parser delegation and list-response wiring for `GET /logs`).
  - [x] Add extension-contract route-helper contract tests in `apps/api/src/extensionsContractsRoute.test.ts` (stable payload builder shape and route response wiring for `GET /extensions/contracts`).
  - [x] Add auth diagnostics route-helper contract test in `apps/api/src/auth/authDiagnosticsRoute.test.ts` (runtime/env diagnostics payload composition and response wiring for `GET /auth/diagnostics`).
  - [x] Add app-log retention-preview query parser helper contract tests in `apps/api/src/appLogSettingsQueries.test.ts` (runtime-default fallback, override parsing, and invalid-number pass-through for route-level validation behavior).
  - [x] Add app-log settings update payload validator helper contract tests in `apps/api/src/appLogSettingsUpdate.test.ts` (numeric/boolean normalization and route-aligned validation error ordering/codes/messages).
  - [x] Add plugin status update helper contract tests in `apps/api/src/pluginStatusUpdate.test.ts` (path/body validation plus required-plugin, inactive-dependency, and active-dependent transition guards).
  - [x] Add config admin transfer helper contract tests in `apps/api/src/configAdminTransfer.test.ts` (export payload shaping and import patch resolution from nested/direct request bodies).
  - [x] Add config admin update helper contract tests in `apps/api/src/configAdminUpdate.test.ts` (request-body patch sanitization and deep-merge behavior with existing profile patch state).
  - [x] Add config admin read helper contract test in `apps/api/src/configAdminRead.test.ts` (admin payload construction with runtime config passthrough plus allow-config-writes flag binding).
  - [x] Add config-write guard helper contract tests in `apps/api/src/configWriteGuard.test.ts` (enabled-path no-op and disabled-path audit+error callback sequencing for shared write-protection enforcement).
  - [x] Add admin activity-audit success helper contract tests in `apps/api/src/activityAuditEvents.test.ts` (fixed admin-success envelope and optional actor/target passthrough behavior).
  - [x] Extend admin activity-audit helper contract tests in `apps/api/src/activityAuditEvents.test.ts` for admin-failure envelope behavior and reuse across config-write-denied/plugin-transition failure paths.
  - [x] Add config-write error helper contract test in `apps/api/src/configWriteErrors.test.ts` (standardized `config_writes_disabled` 403 payload emission for guarded write endpoints).
  - [x] Add plugin-transition failure audit payload helper contract tests in `apps/api/src/pluginStatusAuditPayload.test.ts` (reason-specific optional dependency/dependent fields with consistent base payload shape).
  - [x] Add plugin-status response helper contract tests in `apps/api/src/pluginStatusResponses.test.ts` (success audit payload and HTTP response shaping for plugin status updates).
  - [x] Add config-profile access helper contract tests in `apps/api/src/configProfileAccess.test.ts` (requested-profile resolver delegation and profile-patch read fallback behavior).
  - [x] Extend plugin-status response helper contract tests in `apps/api/src/pluginStatusResponses.test.ts` for list response shaping used by `GET /plugins/status`.
  - [x] Add config admin response helper contract tests in `apps/api/src/configAdminResponses.test.ts` (stable success payload shaping for admin update and import endpoints).
  - [x] Add config admin export route-helper contract test in `apps/api/src/configAdminExport.test.ts` (profile normalization, success audit dispatch, and export payload emission wiring).
  - [x] Add config admin import route-helper contract test in `apps/api/src/configAdminImport.test.ts` (patch resolution/persistence, success audit dispatch, and import response emission wiring).
  - [x] Extend config admin update helper contract tests in `apps/api/src/configAdminUpdate.test.ts` for full route-helper flow (patch read/merge/save, success audit, and response emission).
  - [x] Extend config admin read helper contract tests in `apps/api/src/configAdminRead.test.ts` for full route-helper flow (profile resolution, success audit dispatch, and admin config response emission).
  - [x] Add plugin status update route-helper contract tests in `apps/api/src/pluginStatusRoute.test.ts` (parse validation, transition failure audit+error flow, and successful save/audit/response wiring).
  - [x] Add plugin status list route-helper contract test in `apps/api/src/pluginStatusListRoute.test.ts` (profile resolution and list response emission wiring for `GET /plugins/status`).
  - [x] Add config public route-helper contract test in `apps/api/src/configPublicRoute.test.ts` (profile resolution and runtime config response emission wiring for `GET /config/public`).
  - [x] Add app-log export-events list route-helper contract tests in `apps/api/src/appLogExportEventsRoute.test.ts` (owner unauthorized guard plus owner/all list response/filter/limit wiring).
  - [x] Add saved-view filter normalization helper contract tests in `apps/api/src/appLogSavedViews.test.ts` (invalid filter-object guard and string-key/value normalization behavior).
  - [x] Add logging saved-views route-helper contract tests in `apps/api/src/appLogSavedViewsRoute.test.ts` (unauthorized guard, create validation+normalization, and delete success/not-found response wiring).
  - [x] Add audit list query parser helper contract tests in `apps/api/src/auditQueryFilters.test.ts` (RBAC/activity limit defaults, filter normalization, ISO date parsing, and invalid-value fallback behavior).

### 6.6 Interop Contract Hardening (Week 9)
- [x] Formalize n8n/external executor adapter contract:
  - [x] outbound dispatch payload contract
  - [x] callback payload contract
  - [x] correlation/run identifier requirements
- [x] Enforce platform as source of truth for RBAC, policy, approval, audit, and run history.
- [x] Validate callback reconciliation into local run timeline and audit trails.

### 6.7 QA Testing - Boilerplate Hardening
- [ ] Generate manual QA suite (`docs/qa-cases/YYYY-MM-DD__boilerplate-hardening.md`).
- [ ] Validate loader/manifest behavior across starter pack and custom/plugin package modes.
- [ ] Validate workflow standardized events and append-only run timeline consistency.
- [ ] Validate worker failure/retry/dead-letter operational scenarios.
- [x] Validate interop callbacks preserve local source-of-truth records.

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

### Track 3: Post-v1 Hardening (Phase 6)
- [x] Runtime plugin loading matches documented architecture
- [x] TS source tree has no duplicate generated JS siblings
- [x] Workflow execution defaults to API-backed engine with standardized events
- [x] Queue worker handlers are production-grade (no placeholder processing path)
- [x] n8n/external interop contract is formalized and tested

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

### Week 1: Reliability Quick Wins
- [x] Add CI checks for TS/JS sibling drift and restricted plugin import boundaries
- [x] Align bootstrap and quick-start docs with real runtime behavior
- [x] Add `--target=package` mode to scaffold generators

### Week 2: Loader Foundation
- [x] Define plugin manifest schema and migration path from static registries
- [x] Implement manifest-aware API and web plugin registry loading (with compatibility fallback)
- [x] Define minimal starter plugin pack defaults for template mode
- [x] Expose runnable sample pipeline composition details (`GET /plugin/campaign-pipelines/samples/:sampleId`)
- [x] Support sample run-time overrides to combine integrations/plugins without code edits
- [x] Expose named quick-run sample presets (`/plugin/campaign-pipelines/samples/presets/:presetId/*`) for `onboarding`, `incident-response`, and `campaign-launch`
- [x] Expose one-call preset execution + QA generation route (`/plugin/campaign-pipelines/samples/presets/:presetId/run-with-qa`)

---

## Notes

- **This checklist is mandatory**: All work must follow this checklist
- **DoD gates are blocking**: Cannot proceed to next phase without completing current phase
- **Phase 0 is non-negotiable**: Must be completed before any other work
- **Standards are enforced**: CI gates will block non-compliant code
- **Architecture agreement required**: Must be signed off before ARC implementation
- **Phase 6 is now active**: Post-v1 hardening work is required before broad scaling and distribution
