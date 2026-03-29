# rag-knowledge-plugin Manual QA Suite
feature: rag-knowledge-plugin
date: 2026-03-29

## [rag-smoke-routing] RAG Route and Navigation Smoke
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate that RAG plugin routes load and section navigation works for authorized users.
- Expected: `/plugins/rag`, `/plugins/rag/settings`, and `/plugins/rag/info` load without runtime failures and show expected navigation controls.
- Notes:
- FailureReason:
### Steps
- [ ] Login as admin and open `/plugins/rag`.
- [ ] Verify `Overview`, `Settings`, and `App Info` controls are visible and route switching works.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify route/API requests succeed with expected status codes.

## [rag-index-job-lifecycle] Index Job Submission and Status Tracking
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate enqueue/index status lifecycle through RAG and Queue Ops integration.
- Expected: A submitted index request creates a trackable job with deterministic status transitions (`pending` -> `running` -> `succeeded|failed`).
- Notes:
- FailureReason:
### Steps
- [ ] Submit a new index request from RAG UI or API (`POST /plugin/rag/index`).
- [ ] Open RAG Jobs tab and verify the new job appears with expected metadata.
- [ ] If failure is forced, verify retries/dead-letter behavior is visible in job detail.
- [ ] Open browser console and verify no unhandled exceptions are logged.
- [ ] Open network tab and verify job endpoints (`POST /index`, `GET /jobs/:id`) respond with expected payload shape.

## [rag-query-playground] Query Retrieval and Citation Rendering
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate semantic query flow and retrieval result rendering in Query Playground.
- Expected: Query responses include answer content plus source/citation metadata and trace context.
- Notes:
- FailureReason:
### Steps
- [ ] Open Query Playground and submit a valid query against an indexed collection.
- [ ] Verify response includes answer text and retrieved references/citations.
- [ ] Verify trace/correlation metadata is shown in UI or dev payload inspector.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify `POST /plugin/rag/query` succeeds and matches contract.

## [rag-records-chunks-inspection] Record and Chunk Inspection
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate inspection UX for collections, records, chunks, and detail views.
- Expected: Operators can inspect provenance metadata, extracted content preview, and chunk debug context across text/PDF/image/video/layout-package assets.
- Notes:
- FailureReason:
### Steps
- [ ] Open `Collections`, `Records`, and `Chunks` tabs and verify list data loads.
- [ ] Open a record detail view and confirm metadata/provenance and extracted content preview are present.
- [ ] Open a chunk detail view and confirm score, boundaries, and source linkage fields are present.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify list/detail endpoints return expected status and schema.

## [rag-multimodal-capabilities] Multimodal Capability-Based Ingestion
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate parser behavior by asset class (not vendor) for image, video, and layout-package content.
- Expected: Ingestion stores class-specific extraction artifacts and preserves source-to-chunk linkage for each supported asset class.
- Notes:
- FailureReason:
### Steps
- [ ] Ingest one image fixture and verify OCR/caption artifacts are stored and visible in record/chunk detail.
- [ ] Ingest one video fixture and verify transcript/frame-caption artifacts with timing metadata are stored.
- [ ] Ingest one layout-package fixture and verify extracted text-frame artifacts and parse diagnostics are stored.
- [ ] Verify unsupported components are tracked explicitly for partial layout/video extraction.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify multimodal ingestion payloads and artifact fields match API contracts.

## [rag-embedding-matrix-all-inputs] Embedding Matrix Coverage Across All Input Classes
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate embedding pipeline behavior for text/pdf/image/video/layout/audio/unknown inputs in one run.
- Expected: `POST /plugin/rag/embedding/test` returns per-input results with non-zero embedding counts and correct derived asset classes, including connector-mapped fixtures (`indesign`, `canva`).
- Notes:
- FailureReason:
### Steps
- [ ] Login as admin and call `POST /plugin/rag/embedding/test` with `{ "cleanupAfter": true }`.
- [ ] Verify response includes results for `text`, `pdf`, `image`, `video`, `layout_package`, `audio`, and `unknown`.
- [ ] Verify each result has `status=ok`, `embeddingCount > 0`, and provider/model fields populated.
- [ ] Verify at least one result includes `sourceType=connector:indesign` and one includes `sourceType=connector:canva`.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify response includes `usedDefaultFixtures=true` and stable payload shape.

## [rag-notification-failure] Failure Event Notification Visibility
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate failed embedding/index jobs emit RAG failure events visible in Notification Center.
- Expected: `rag.embedding.failed` and `rag.index.failed` events appear with useful diagnostics and correlation IDs.
- Notes:
- FailureReason:
### Steps
- [ ] Trigger an indexing failure path (for example unsupported payload or simulated provider failure).
- [ ] Open Notification Center delivery history and filter for RAG failure event types.
- [ ] Verify event payload includes error code, context, and correlation/trace identifiers.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify failure responses and event delivery APIs behave as expected.

## [rag-rbac-security] Authorization and Restricted Action Handling
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate RBAC enforcement for RAG list/query/index/update actions.
- Expected: Users without required permissions are denied in API and UI controls are hidden or disabled.
- Notes:
- FailureReason:
### Steps
- [ ] Login as restricted user and attempt query/index/update actions.
- [ ] Verify unauthorized actions are blocked with safe `403` handling UX.
- [ ] Attempt direct route/deep-link access to restricted operations and verify denial behavior.
- [ ] Open browser console and verify no sensitive stack traces or token data are exposed.
- [ ] Open network tab and verify unauthorized API calls return expected `401/403` responses.

## [rag-ui-degraded-states] Provider Down and Empty/Failure UI States
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate RAG UI behavior when dependencies are unhealthy and index data is missing.
- Expected: UI clearly shows provider-down warning, empty-index guidance, and failed-job remediation messaging.
- Notes:
- FailureReason:
### Steps
- [ ] Open `/plugins/rag` with provider/vector dependency marked unhealthy and verify degraded warning is visible.
- [ ] Verify empty collections state renders guidance to run indexing when no collections are present.
- [ ] Open Jobs tab with failed/dead-letter jobs and verify failure alert and retry guidance are visible.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify health/list/job APIs return expected status/payload for degraded states.

## [rag-connector-ingest] Connector Ingest to Indexed Visibility
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate Integration Hub connector sync events flow into RAG indexing and record visibility.
- Expected: Connector sync emits `create|update|delete` events, triggers reindex jobs, and indexed records appear in RAG records list.
- Notes:
- FailureReason:
### Steps
- [ ] Ensure a supported connector (`canto`, `indesign`, `canva`, or equivalent contract-compatible source) is connected in Integration Hub.
- [ ] Trigger connector sync from RAG (`Ingest from Connector`) or API (`POST /plugin/rag/connectors/:id/sync`).
- [ ] Verify sync events are emitted and visible from `GET /plugin/rag/connectors/:id/events`.
- [ ] Open RAG `Records` tab and verify connector-sourced records become visible with expected source refs.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify sync endpoints return expected payloads and reindex jobs are queued.

## [rag-governance-runtime-controls] Policy Gates, Correlation, and Runtime Settings
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate governance controls for sensitive RAG operations and runtime setting guardrails.
- Expected: Sensitive operations honor policy outcomes (`allow|warn|deny|require_approval`), correlation IDs propagate through jobs/events, and settings validation + kill-switch warnings behave correctly.
- Notes:
- FailureReason:
### Steps
- [ ] Trigger one sensitive action with `deny` policy and verify operation is blocked with safe error UX.
- [ ] Trigger one sensitive action with `require_approval` and verify approval request is created before execution.
- [ ] Submit action with `x-correlation-id` and verify the same ID appears in job and failure/event traces.
- [ ] Open `GET /plugin/rag/health/deep` and verify embedding/vector readiness status + reason fields are present.
- [ ] Open RAG settings and submit invalid values; verify validation errors are shown before save.
- [ ] Save settings with agentic mode enabled while kill-switch is off and verify warning/fallback behavior is visible.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify policy, approval, settings, and trace payloads match expected contracts.

## [rag-final-happy-path-export-trace] Final DoD Happy Path
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate final RAG critical path across indexing, querying, inspection, and trace export.
- Expected: Operator can execute index/ingest, run query, inspect record/chunk details, and export query trace from UI/API with stable payloads.
- Notes:
- FailureReason:
### Steps
- [ ] Submit index or multimodal ingest (`POST /plugin/rag/index` or `POST /plugin/rag/ingest`) and confirm job/record creation.
- [ ] Run query from Query Playground and verify answer + citations render.
- [ ] Open record/chunk inspection views and verify source linkage plus extracted metadata.
- [ ] Export query trace (`GET /plugin/rag/query-logs/:id/export`) and verify trace/log payload contains `id`, `query`, `retrievedRefs`, `trace`, and correlation ID.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify index/query/inspection/export requests return expected status and contract.

## [rag-final-failure-dead-letter-notification] Final DoD Failure Path
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate failure lifecycle from embedding/index failure through dead-letter and notification visibility.
- Expected: Forced failure can be retried to dead-letter, jobs view highlights failure state, and notification events include diagnostics.
- Notes:
- FailureReason:
### Steps
- [ ] Trigger forced embedding/index failure with retry limit conditions (`forceFailureCode`, `forceFailurePhase`, `forceFailureAttempts`).
- [ ] Retry the failed job until dead-letter state is reached and verify jobs view displays dead-letter status and remediation guidance.
- [ ] Verify notification delivery history contains `rag.embedding.failed` or `rag.index.failed` with relevant error fields.
- [ ] Verify correlation/trace ID continuity across request, job, and notification payloads.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify retry/dead-letter/notification endpoints return expected status and payload shape.

## [rag-orchestration-query-approval-dispatch] Orchestration Validation: Query to Scheduled Dispatch
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate orchestration example where RAG retrieval feeds a content brief that is policy/approval-gated before dispatch scheduling.
- Expected: Query trace is exported, policy/approval is enforced for sensitive actions, and dispatch is queued with correlation continuity.
- Notes:
- FailureReason:
### Steps
- [ ] Run `POST /plugin/rag/query` and capture `logId` + `correlationId`.
- [ ] Export trace from `GET /plugin/rag/query-logs/:id/export` and attach references to a generated content brief payload.
- [ ] Trigger sensitive dispatch path and verify policy result (`allow|warn|deny|require_approval`) and approval enforcement.
- [ ] Verify dispatch request is accepted by orchestrator and queued/runnable in job views.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify query/export/policy/dispatch endpoints return expected status and contracts.

## [rag-orchestration-connector-reindex-failure] Orchestration Validation: Connector Update to Failure Notification
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate orchestration example where connector sync triggers reindex, fails, and emits actionable notifications.
- Expected: Connector sync emits event, reindex is queued with trace ID, failure reaches dead-letter at retry limit, and notification payload includes diagnostics.
- Notes:
- FailureReason:
### Steps
- [ ] Trigger `POST /plugin/rag/connectors/:id/sync` with update event payload.
- [ ] Verify reindex job is created and correlated with the sync event trace ID.
- [ ] Force index/embedding failure and retry until dead-letter state is reached.
- [ ] Verify notification delivery history includes `rag.embedding.failed` or `rag.index.failed` with `jobId`, `errorCode`, and detail.
- [ ] Open browser console and verify no runtime errors are logged.
- [ ] Open network tab and verify sync/job/retry/notification endpoints return expected status and payload shape.
