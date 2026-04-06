# Campaign Workflow Pipeline (Plugin-First, SOW A-F)

Goal: define executable workflow pipelines for brief intake through final asset distribution and monitoring.
Scope: implement as a reusable plugin/module with tenant/project profiles (no hardcoded ARC-only logic in dashboard or core flow code).

## Platform Interaction Architecture (Draft For Agreement)

This is the baseline architecture to align all modules before further implementation.

### 1) Component Model

- **Plugin (capability provider)**:
  - owns connector logic, health checks, settings schema, and typed actions/triggers.
  - examples: `integration-hub`, `rag`, `ai-workflows`, `approval-workflows`, `policy-engine`, `campaign-pipelines`.
- **Workflow (state machine definition)**:
  - owns stage graph and transition rules (`A->F`, retries, pause conditions, manual gates).
  - has no tenant/project secrets or connector endpoints embedded.
- **Pipeline Profile (runtime binding)**:
  - binds one workflow version to concrete plugin instances/config for a project/environment.
  - examples: Trello board IDs, Canto folder strategy, amend limits, approval policy IDs.
- **Run (execution record)**:
  - immutable execution timeline for one trigger event.
  - stores normalized input, step outputs, policy results, approvals, retries, terminal state.

### 2) Interaction Contract

All runtime interactions follow this sequence:

1. `trigger.received` (webhook/poll/manual)
2. `trigger.normalized` (common payload shape)
3. `profile.resolved` (which profile/workflow version applies)
4. `workflow.step.started` (stage action invocation)
5. `workflow.step.completed|failed|paused`
6. `workflow.action.dispatched` (connector/tool execution request)
7. `policy.evaluated` and optional `approval.required`
8. `workflow.run.completed|failed|paused`

Current implementation status:
- `campaign-pipelines` now emits this standardized sequence for workflow executions.
- Legacy `workflow.execution.*` events are still emitted in parallel for compatibility with existing timeline consumers.

### 3) Ownership Boundaries

- `campaign-pipelines`:
  - owns stage logic, campaign domain rules, stage statuses, and business transitions.
- `ai-workflows`:
  - owns AI settings, prompt/routing policy, brief analysis orchestration, and model guardrails.
- `rag`:
  - owns retrieval/index/query capabilities and provenance.
- `integration-hub`:
  - owns connector records and connectivity tests.
- `approval-workflows` and `policy-engine`:
  - own governance decisions (`allow/warn/deny/require_approval`).

### 4) n8n Interop Position

- n8n is treated as an external executor/orchestrator option, not the source of truth.
- This platform remains source of truth for:
  - RBAC and policy gates
  - approval decisions
  - run timeline/audit evidence
  - campaign domain states
- Interop patterns:
  - outbound webhook action to n8n
  - inbound callback/webhook from n8n with correlation/run IDs
- adapter plugin if bidirectional mapped actions become complex

## Runnable Sample Pack (Week 2)

The campaign pipelines plugin now exposes a runnable sample pack so teams can execute workflows immediately:

- `GET /plugin/campaign-pipelines/samples`
- `GET /plugin/campaign-pipelines/samples/runs`
- `GET /plugin/campaign-pipelines/samples/:sampleId`
- `POST /plugin/campaign-pipelines/samples/:sampleId/bootstrap`
- `POST /plugin/campaign-pipelines/samples/:sampleId/run`
- `GET /plugin/campaign-pipelines/samples/presets`
- `GET /plugin/campaign-pipelines/samples/presets/:presetId`
- `POST /plugin/campaign-pipelines/samples/presets/:presetId/bootstrap`
- `POST /plugin/campaign-pipelines/samples/presets/:presetId/run`
- `POST /plugin/campaign-pipelines/samples/presets/:presetId/run-with-qa`

What this enables:
- create or reuse a tagged sample workflow automatically
- apply integration bindings (webhook, notifications, cron, approval, policy rules)
- run an execution with sample payload defaults in one call
- inspect sample composition (plugin refs, integration refs, data-flow edges) before wiring into project-specific profiles
- override integration bindings and payload on a per-run basis for cross-plugin composition testing

Initial sample IDs:
- `sample-campaign-stage-af`
- `sample-vendor-asset-ingest`
- `sample-compliance-broadcast`
- `sample-onboarding-provisioning`

Starter preset IDs:
- `onboarding`
- `incident-response`
- `campaign-launch`

## Architecture Agreement Checklist

- [ ] Confirm plugin/workflow/profile/run model as the canonical architecture.
- [ ] Confirm that workflow definitions remain environment-agnostic.
- [ ] Confirm profile bindings hold all tenant/project specifics.
- [ ] Confirm all runs require correlation IDs and append-only timeline events.
- [ ] Confirm n8n integration is executor-style interop, not control-plane replacement.
- [ ] Confirm policy + approval plugins are mandatory gate points for high-risk steps.

## Architecture Direction

- Build a reusable plugin: `campaign-pipelines` (API + UI).
- Keep all project-specific behavior in profile configuration.
- ARC is the first profile (`profileId = arc_default`), not a special-case code path.
- Dashboard is generic and profile-filtered.

Profile-configured concerns:
- tier rules
- format defaults
- amend policies
- QA sample rates
- trigger semantics
- escalation routing
- storage naming patterns

## Workflow Variants

### 1) `campaign_tier_bronze_silver`
- Tier: `bronze | silver`
- Concept creation: automated
- Review/amends: up to 2 automated rounds, then manual design handoff
- Multi-format production: automated after concept approval

### 2) `campaign_tier_gold_plus`
- Tier: `gold | platinum | diamond`
- Concept creation: manual design team
- Multi-format production: automated after manual concept approval
- Complex amends: manual override path enabled

## Shared Data Contract (`CampaignBrief`)

Required fields:
- `campaignName`
- `campaignObjective`
- `dates` (`single | multi_date | range | ongoing`)
- `targetAudience`
- `locations` (single or list)
- `keyMessaging`
- `ctas`
- `assetTier` (`bronze | silver | gold | platinum | diamond`)
- `requiredFormats` (default from tier + optional bespoke)
- `brandAssets.cantoRef`
- `deadlines`

Optional fields:
- `mainSponsor`
- `referenceExample.cantoRef`
- `notes`

Derived fields:
- `isBespokeRequested`
- `isConceptAutoEligible`
- `mandatoryFieldsMissing[]`

## Format Rules and Resizing Rules (Required)

Yes: format-specific rules must be explicit and configurable per profile.

Suggested rule contract:
- `formatRules[formatKey].dimensions`: width, height, unit
- `formatRules[formatKey].safeZone`: top/right/bottom/left
- `formatRules[formatKey].bleed`: top/right/bottom/left
- `formatRules[formatKey].colorMode`: `rgb | cmyk`
- `formatRules[formatKey].resolutionDpi`
- `formatRules[formatKey].logoPolicy`: min size, placement zones, clearspace
- `formatRules[formatKey].textPolicy`: max lines, fallback font sizing, truncation/reflow strategy
- `formatRules[formatKey].imagePolicy`: crop mode, focal point strategy, min pixel quality
- `formatRules[formatKey].qaChecks`: required technical and brand checks

Tier-to-format mapping:
- `tierDefaults.bronze[]`
- `tierDefaults.silver[]`
- `tierDefaults.gold[]`
- `tierDefaults.platinum[]`
- `tierDefaults.diamond[]`

## Stage Pipeline (A-F)

### Stage A: Brief Submission and Validation
- Source: Trello card creation/update
- Owner: Marketing team
- System actions:
  - Parse Trello card fields/checklist/labels into `CampaignBrief`
  - Validate completeness and tier rules
  - Validate mandatory brand assets and CTA presence
- Outputs:
  - `brief.status = incomplete | validated`
  - Trello comment with missing fields or validation success
- Gate to Stage B:
  - Proceed only when `brief.status = validated`

### Stage B: Design Concept Creation
- Branch rule:
  - Bronze/Silver => automated concept
  - Gold/Platinum/Diamond => manual concept

Bronze/Silver automated concept:
- RAG retrieval:
  - query past design context using campaign/audience/message signals
  - include references from Canto-linked assets where available
- Template + composition:
  - select best matching template
  - apply copy/logo/imagery/brand rules
  - generate one concept variant initially
- Feedback loop:
  - accept natural-language Trello feedback
  - allow max 2 automated amend rounds
  - escalate to manual if still unresolved

Gold+ manual concept:
- Assign designer from Trello
- Manual concept produced and approved in Trello

Gate to Stage C:
- Concept approved in Trello
- Trigger acceptance policy:
  - Any of: label move, checklist completion, custom-field state, comment command
  - AI validation checks trigger consistency against card state before execution
  - If signals conflict, workflow pauses and posts a Trello clarification request

## Decision Tree (Execution)

1. Brief received from Trello.
2. Validate required fields.
3. If invalid:
   - set `validation_failed`
   - comment missing fields in Trello
   - stop.
4. If valid:
   - set `validated`
   - continue.
5. Evaluate tier.
6. If `bronze|silver`:
   - run automated concept path.
7. If `gold|platinum|diamond`:
   - assign manual concept path.
8. On concept approval signal:
   - AI-validate trigger consistency.
   - if conflict: pause and request clarification.
   - else continue.
9. Build target format set:
   - start from tier defaults.
   - merge Trello bespoke formats.
10. For each target format:
    - apply format rules.
    - dispatch InDesign execution (desktop bridge first, server executor later).
11. Run QA checks.
12. If QA fails:
    - emit issue payload + Trello comment.
    - route to amend/manual intervention based on config.
13. If QA passes:
    - publish to Canto and mark completion in Trello.

### Stage C: Multi-Format Production
- Owner: automated pipeline
- Inputs: approved master concept (auto or manual)
- Actions:
  - extract layout/content hierarchy and resizing constraints
  - generate production instructions
  - dispatch job to InDesign build executor (desktop bridge in phase-1, server mode in phase-2)
  - generate required formats and file names
- Validation:
  - dimensions, colour mode, resolution, file size, brand checks
  - failures commented back to Trello with issue codes
- Output:
  - complete asset set + contact sheet

### Stage D: Approval and QA
- Owner: stakeholders + design spot-check
- Actions:
  - upload contact sheet to Trello
  - stakeholder approve/reject
  - optional amends loop
  - designer sample spot-check (10-20%)
- Output:
  - `qa.status = approved | rework_required`

### Stage E: Asset Distribution and Storage
- Owner: automated pipeline
- Actions:
  - upload approved assets to Canto folder by campaign
  - apply metadata tags (campaign, tier, platform, dimensions, keywords, brand elements)
  - post links back to Trello
  - mark campaign complete

### Stage F: Monitoring and Dashboard
- Owner: design managers / ops
- Views:
  - campaign stage and state
  - asset generation progress/failures
  - system health (APIs, server, queue)
  - throughput and manual override metrics

## Runtime State Model

Campaign states:
- `submitted`
- `validation_failed`
- `validated`
- `concept_in_progress`
- `concept_approved`
- `production_in_progress`
- `qa_review`
- `qa_amend`
- `distribution_in_progress`
- `completed`
- `failed`

## Existing Endpoint Mapping (Current System)

Already available:
- Trello trigger entry: `POST /plugin/ai-workflows/triggers/trello`
- RAG query: `POST /plugin/rag/query`
- RAG trace export: `GET /plugin/rag/query-logs/:id/export`
- RAG connector sync: `POST /plugin/rag/connectors/:id/sync`
- Policy gate: `POST /plugin/policy-engine/evaluate`
- Approval requests/decisions:
  - `POST /plugin/approval-workflows/requests`
  - `POST /plugin/approval-workflows/requests/:id/decision`
- Dispatch framework:
  - `POST /plugin/ai-workflows/runs/:id/dispatch`
  - `POST /plugin/ai-workflows/dispatches/:id/retry`

Implementation gaps to close:
- RAG connector ingestion currently supports `canto | indesign` adapter path; Trello source sync for RAG is not wired in the same path.
- Dedicated InDesign build executor contract is not yet explicitly implemented for production output jobs.
- Automated Trello feedback ingestion for amend rounds needs explicit workflow state transitions and limits.
- Local testing bridge for desktop InDesign scripting is required before server executor rollout.
- Generic campaign-pipelines plugin scaffolding is required so this workflow is not ARC-hardcoded.

## Current Build Status (March 29, 2026)

Pipeline controls implemented:
- [x] Reusable `campaign-pipelines` plugin exists (API + UI).
- [x] Profile-configured behavior is implemented (`arc_default` baseline config).
- [x] Stage A validation endpoint and data contract parsing.
- [x] Stage B concept model + feedback/amend/escalation endpoints.
- [x] Stage C dispatch contract + desktop bridge stub execution.
- [x] Stage D QA review/decision loop.
- [x] Stage E distribution publish + metadata + completion state.
- [x] Stage F dashboard summary + health endpoints.
- [x] Trello write-back queue/sync endpoints for stage notifications.

Autonomous runtime not fully implemented yet:
- [x] Trello webhook ingress that auto-starts Stage A without manual UI action.
- [x] Poller fallback for missed Trello webhook events.
- [x] Workflow automation runner endpoints (plan/run) for deterministic stage advancement by rules.
- [x] Worker tick endpoint for deterministic batch advancement (`automation/worker/tick`).
- [x] Background scheduler hook (env-enabled interval runner + `run-due` endpoint) to invoke worker ticks.
- [ ] End-to-end run timeline view of each step/decision/retry per campaign brief.

## Execution Plan (Build Order)

### Phase 0: Pluginization and Profile Model
- [x] Scaffold `campaign-pipelines` plugin (API + UI).
- [x] Add profile model (for example `arc_default`) and runtime profile selector.
- [x] Move all ARC-specific choices into profile config tables/files.

### Phase 1: Stage A-B Foundations
- [x] Implement Trello brief parser/validator for full `CampaignBrief` contract.
- [x] Add validation result writer back to Trello card comments/checklist.
- [x] Add tier gate (`bronze|silver` auto concept, else manual concept).
- [x] Add Trello webhook ingest endpoint with idempotent brief intake.
- [x] Add Trello poller fallback ingest path for resilience.
- [x] Auto-run Stage A validation on ingest (without manual UI trigger).

### Phase 2: Stage B Automated Concept
- [ ] Add deterministic concept selection pipeline using RAG retrieval + template chooser.
- [x] Add max-2 amend loop with Trello feedback parsing and escalation flag.
- [x] Add workflow events/audit for concept creation and amend rounds.
- [ ] Add automatic transition from Stage B approval signal to Stage C dispatch worker.
- [x] Add deterministic automation run endpoint (`plan/run`) with pause reasons for manual gates.
- [x] Add automation run history endpoint per brief for timeline-style tracking (`automation/briefs/:id/runs`).

### Phase 3: Stage C InDesign Build
- [ ] Define InDesign build dispatch contract (`masterAsset`, `targets[]`, `rules`, `campaignContext`).
- [ ] Implement local desktop InDesign test bridge for script execution and result capture.
- [ ] Implement executor integration and retry/dead-letter policy (server mode after desktop validation).
- [ ] Implement quality validation result model and Trello failure reporting.

### Phase 4: Stage D-E QA and Distribution
- [ ] Implement contact-sheet generation and stakeholder approval checkpoint.
- [ ] Implement Canto upload + metadata tagging + Trello completion notification.
- [ ] Implement campaign completion/archive marker.

### Phase 5: Stage F Monitoring
- [ ] Add campaign pipeline dashboard API and UI summary cards (generic, profile-filtered).
- [ ] Add system health aggregation (RAG, InDesign executor, Canto, Trello, queues).
- [ ] Add metrics for manual overrides and failure reasons.

## Required Clarifications Before Build
1. Trello trigger semantics: resolved as multi-signal (`label | checklist | custom field | comment`) with AI signal validation and conflict handling.
2. Source of truth for tier and format defaults: Trello card payload.
3. InDesign integration starting point: desktop script bridge for testing, then server executor.
4. Canto folder naming: include both campaign ID and campaign name.
5. QA sampling: configurable by tier.
6. Amend handling: configuration-driven, with support for manual amend triggers.
7. Escalation owner: configurable target supporting tagged individual users and role/group tags (for example PMs).
8. Dashboard recommendation: create a dedicated Campaign Pipeline Dashboard page and link runs to/from AI Workflows detail pages.

## Default Configuration Decisions

- `triggerPolicy.acceptedSignals`: `["label", "checklist", "custom_field", "comment_command"]`
- `triggerPolicy.validationMode`: `ai_validated`
- `triggerPolicy.onConflict`: `pause_and_request_clarification`
- `distribution.cantoFolderPattern`: `"{campaignId}_{campaignName}"`
- `qa.sampleRateByTier`: configurable map per tier
- `amends.maxRoundsByTier`: configurable map per tier
- `amends.manualTriggerEnabled`: `true`
- `escalation.targetMode`: `user_or_role_tag`
- `dashboard.mode`: `dedicated_campaign_pipeline`
- `profile.default`: `arc_default`

## Orchestration Framework Choice

Do we need LangChain/LangGraph plugins?
- Short answer: no, not required to start.
- Recommendation:
  - Phase 1-3: deterministic workflow engine using existing plugin routes, policy gates, and queue/dispatch controls.
  - Introduce LangGraph only if you need complex graph orchestration with recoverable node state beyond current queue/workflow model.
  - Introduce LangChain only if you need model/tool abstraction features not already covered by current RAG + policy + dispatch services.

Default decision:
- `orchestration.framework = native_plugin_workflow` (now)
- `orchestration.framework = langgraph` (later, only if complexity justifies it)

## Enterprise Sample Workflow Catalog (Reference)

These examples are intentionally enterprise-grade and reusable across clients.

### Sample 1: Campaign Lifecycle (ARC A-F)

- Trigger: Trello brief created/updated.
- Core modules: `campaign-pipelines`, `ai-workflows`, `rag`, `approval-workflows`, `policy-engine`, `integration-hub`.
- Automated path: Stage A validation -> Stage B auto concept (tier-gated) -> Stage C production -> Stage D QA -> Stage E distribution -> Stage F monitoring.
- Manual gates: Gold+ concept creation, escalated amend rounds, final stakeholder approvals.

### Sample 2: Change Release Workflow

- Trigger: Change request opened.
- Core modules: `change-management`, `approval-workflows`, `policy-engine`, `notifications`, `cronjobs`.
- Stages:
  - validate change payload
  - policy evaluation (risk + environment)
  - required approvers by risk level
  - release window scheduling
  - execution and post-check
  - compliance logging/export
- Manual gates: high-risk prod changes always require explicit approvals.

### Sample 3: Incident Escalation and Recovery

- Trigger: incident created or severity upgraded.
- Core modules: `incident-management`, `notifications`, `approval-workflows`, `policy-engine`, `queue-ops`.
- Stages:
  - classify severity
  - notify on-call groups
  - execute runbook actions
  - apply policy gates for destructive actions
  - resolution + postmortem workflow
- Manual gates: destructive mitigation steps require approval tokens.

### Sample 4: Access Review and Offboarding

- Trigger: scheduled cron + HR event webhook.
- Core modules: `tenancy`, `credentials-health`, `approval-workflows`, `compliance`, `notifications`.
- Stages:
  - detect stale access/accounts
  - produce review tasks
  - enforce approval for revocation batches
  - execute revocations
  - produce compliance report
- Manual gates: privileged account revocations may require dual approval.

### Sample 5: Marketing Compliance Broadcast

- Trigger: campaign approved for distribution.
- Core modules: `campaign-pipelines`, `compliance`, `approval-workflows`, `notifications`, `integration-hub`.
- Stages:
  - validate legal/brand checklist completeness
  - evaluate compliance policy per region/channel
  - require legal approval for flagged channels
  - publish approved assets and metadata
  - generate immutable compliance evidence bundle
- Manual gates: legal approval mandatory for regulated channels or escalated policy outcomes.

### Sample 6: Vendor Asset Ingest and Enrichment

- Trigger: connector sync event from DAM/cloud drive.
- Core modules: `integration-hub`, `rag`, `policy-engine`, `approval-workflows`, `queue-ops`, `notifications`.
- Stages:
  - ingest vendor asset payload
  - classify asset type and run parser strategy
  - run policy checks (PII/IP/content class constraints)
  - approval gate for restricted asset classes
  - index accepted assets and emit retrieval-ready artifacts
- Manual gates: restricted content classes require explicit approval before indexing.

### Sample 7: Creative Performance Optimization Loop

- Trigger: scheduled analytics import (daily/weekly).
- Core modules: `campaign-pipelines`, `rag`, `ai-workflows`, `policy-engine`, `change-management`, `notifications`.
- Stages:
  - import campaign performance metrics
  - correlate with design variants and audience metadata
  - retrieve similar historical winners from RAG
  - generate optimization recommendations with guardrails
  - create change proposals and queue approvals
  - apply approved variant updates and monitor outcomes
- Manual gates: high-impact budget or messaging changes require approval workflow.

Implementation note:
- `/workflows` now defaults to API-backed sample execution for mapped core workflows and campaign workflows; local `workflowProvider` simulation is only used when `VITE_WORKFLOW_SIMULATION_ENABLED=true`.
- Core workflow mappings now include API-backed samples for `summarize-contract`, `change-release`, `incident-recovery`, `access-offboarding`, `marketing-compliance-broadcast`, `vendor-asset-ingest-enrichment`, and `creative-optimization-loop`.

## Next-Step Plan (After Architecture Sign-Off)

1. Lock shared contracts in `packages/shared`:
   - `PluginCapability`, `WorkflowDefinition`, `PipelineProfileBinding`, `WorkflowRunEvent`, `WorkflowRunState`.
2. Add capability registry endpoints:
   - list plugin triggers/actions/settings schema/health probes.
3. Refactor workflow runtime to execute only through capability contracts (no ad hoc plugin coupling).
4. Add profile binding UI for per-workflow connector mappings and gate policies.
5. Add unified run timeline view to close the final observability gap.
6. Add n8n adapter contract (`dispatch.n8n`, `callback.n8n`) with correlation ID enforcement.

### Contract Implementation Status

- [x] Shared contract module added in `packages/shared/src/workflowContracts.ts`.
- [x] Shared exports wired via `packages/shared/src/index.ts`.
- [x] Capability registry endpoint added: `GET /plugin/capabilities` and `GET /plugin/capabilities/:pluginId`.
- [~] API plugin modules migrated to consume shared contracts (typed alignment completed for `campaign-pipelines` and `ai-workflows`; broader endpoint payload normalization still in progress).
- [~] Workflow and pipeline UI bound to shared schema refs (capability cards + schema refs wired on Workflow, Campaign Pipelines, and AI Workflows pages; full form-level schema-driven validation still pending).
- [x] Workflow run observability expanded with execution debug detail panel, event diff chips, and trace copy/export actions.
- [x] Workflow run control actions support retry/resume for failed/paused campaign workflow executions.
