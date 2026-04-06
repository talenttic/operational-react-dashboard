# ARC Solution Pack - Manual QA Suite
feature: arc-solution-pack
date: 2026-03-31

## [architecture-agreement] Test architecture agreement
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify plugin/workflow/profile/run model is implemented correctly.
- Expected: Architecture follows canonical model with environment-agnostic workflows.
- Notes:
- FailureReason:
### Steps
- [ ] Open docs/workflow-pipelines/arc-campaign-workflow.md
- [ ] Verify plugin/workflow/profile/run model is documented
- [ ] Verify workflow definitions are environment-agnostic
- [ ] Verify profile bindings hold tenant/project specifics
- [ ] Verify correlation IDs are required for all runs
- [ ] Verify n8n integration is executor-style interop
- [ ] Verify policy + approval plugins are mandatory gate points
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [stage-a-brief-validation] Test Stage A brief submission and validation
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify Trello brief ingestion and validation.
- Expected: Brief is parsed, validated, and missing fields are reported.
- Notes:
- FailureReason:
### Steps
- [ ] Open /plugins/campaign-pipelines page
- [ ] Submit a Trello brief with missing required fields
- [ ] Verify validation errors are returned
- [ ] Verify Trello comment is posted with missing fields
- [ ] Submit a complete Trello brief
- [ ] Verify brief status is "validated"
- [ ] Verify brief moves to Stage B
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [stage-b-concept-creation] Test Stage B design concept creation
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify automated and manual concept creation paths.
- Expected: Bronze/silver use automated path, gold+ use manual path.
- Notes:
- FailureReason:
### Steps
- [ ] Create a bronze tier brief
- [ ] Verify automated concept is generated
- [ ] Verify concept status is "draft"
- [ ] Approve the concept
- [ ] Verify concept status is "approved"
- [ ] Verify brief moves to Stage C
- [ ] Create a gold tier brief
- [ ] Verify manual concept assignment is created
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [stage-b-concept-amend] Test Stage B concept amend loop
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify amend loop with max rounds and escalation.
- Expected: Max 2 amend rounds, then escalation to manual.
- Notes:
- FailureReason:
### Steps
- [ ] Create a bronze tier brief
- [ ] Generate concept
- [ ] Request amend (first round)
- [ ] Verify amend round is 1
- [ ] Request amend (second round)
- [ ] Verify amend round is 2
- [ ] Request amend (third round - should escalate)
- [ ] Verify concept status is "escalated_manual"
- [ ] Verify brief status is "failed"
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [stage-c-production] Test Stage C multi-format production
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify InDesign dispatch and production execution.
- Expected: Production job is dispatched and executed with format rules.
- Notes:
- FailureReason:
### Steps
- [ ] Create and approve a bronze tier concept
- [ ] Dispatch production job
- [ ] Verify job status is "queued"
- [ ] Execute production job
- [ ] Verify job status is "succeeded"
- [ ] Verify artifacts are generated for each format
- [ ] Verify format rules are applied (dimensions, color mode, etc.)
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [stage-d-qa-review] Test Stage D approval and QA
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify QA review creation and decision loop.
- Expected: QA review is created and can be approved or rework requested.
- Notes:
- FailureReason:
### Steps
- [ ] Complete production job
- [ ] Create QA review
- [ ] Verify review status is "pending_approval"
- [ ] Approve QA review
- [ ] Verify review status is "approved"
- [ ] Verify brief status is "distribution_in_progress"
- [ ] Create another brief and request rework
- [ ] Verify review status is "rework_required"
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [stage-e-distribution] Test Stage E asset distribution
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify Canto upload and metadata tagging.
- Expected: Assets are published to Canto with proper metadata.
- Notes:
- FailureReason:
### Steps
- [ ] Complete QA review
- [ ] Publish distribution
- [ ] Verify distribution status is "published"
- [ ] Verify folder path follows pattern {campaignId}_{campaignName}
- [ ] Verify assets are listed with storage refs
- [ ] Verify metadata includes campaign info
- [ ] Verify Trello notification is queued
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [stage-f-monitoring] Test Stage F monitoring and dashboard
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify campaign pipeline dashboard and health monitoring.
- Expected: Dashboard shows campaign status, health, and metrics.
- Notes:
- FailureReason:
### Steps
- [ ] Open /plugins/campaign-pipelines page
- [ ] Verify dashboard summary is displayed
- [ ] Verify campaigns by status counts
- [ ] Verify production job stats
- [ ] Verify QA review stats
- [ ] Verify distribution stats
- [ ] Verify system health connectors status
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [automation-worker] Test automation worker
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify automation worker processes briefs through stages.
- Expected: Worker advances briefs through stages automatically.
- Notes:
- FailureReason:
### Steps
- [ ] Enable automation worker in settings
- [ ] Create a validated brief
- [ ] Trigger worker tick
- [ ] Verify concept is generated
- [ ] Trigger worker tick again
- [ ] Verify concept is approved (auto-approve enabled)
- [ ] Trigger worker tick again
- [ ] Verify production is dispatched and executed
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses

## [profile-configuration] Test profile configuration
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify profile settings can be configured and validated.
- Expected: Profile settings are validated and applied correctly.
- Notes:
- FailureReason:
### Steps
- [ ] Open campaign pipeline settings
- [ ] Verify default profile (arc_default) is loaded
- [ ] Modify trigger policy settings
- [ ] Validate settings
- [ ] Verify validation passes
- [ ] Save settings
- [ ] Verify settings are persisted
- [ ] Test with invalid settings
- [ ] Verify validation errors are returned
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected responses