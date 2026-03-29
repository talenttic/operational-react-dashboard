# Internal QA Module Checklist

Status legend:
- [x] implemented
- [ ] pending / partial / not verified

## 1. Purpose and Scope
- [x] Build internal QA Runner as plugin-scoped feature.
- [x] Support manual tester-driven mode.
- [x] Support AI-assisted mode with generation + execution pipeline.
- [x] Keep execution traceable with auditable events.
- [x] Keep Playwright as mandatory execution engine for AI runs.
- [x] Keep guardrails to prevent uncontrolled command execution.

## 2. Product Decision
- [x] Implement as plugin-scoped capability (not core module).
- [x] Keep environment-based enable/disable controls.
- [x] Keep extraction path open for separate service/repo.

## 3. Mandatory Execution Modes
### 3.1 Manual Mode
- [x] Suite selection and run creation.
- [x] Step checkbox execution.
- [x] Case status updates (`not_started|in_progress|passed|failed|blocked`).
- [x] Notes and evidence attachment.
- [x] Run finalization.

### 3.2 AI Mode
- [x] Prompt-driven checklist/test generation.
- [x] Existing Playwright suite loading.
- [x] Intelligent review suggestions.
- [x] Intelligent fix proposals.
- [x] Proposal apply/retest loop.
- [x] AI execution job lifecycle (`queued|running|completed|failed|cancelled`).
- [x] Semi-autonomous strategies (`continuous_fix`, `alert_only`).

## 4. Feature Flags and Access
### 4.1 Frontend/API flags
- [x] `VITE_ENABLE_MANUAL_TEST_DOCS`
- [x] `VITE_QA_RUNNER_AI_ENABLED`
- [x] `QA_RUNNER_ENABLED`
- [x] `QA_RUNNER_AI_ENABLED`
- [x] `QA_RUNNER_PLAYWRIGHT_UI_ENABLED` fully wired as behavior switch
- [x] `QA_RUNNER_PLAYWRIGHT_EXECUTION_MODE`
- [x] `QA_RUNNER_PLAYWRIGHT_TIMEOUT_MS`
- [x] `QA_RUNNER_WORKSPACE_ROOT`
- [x] `QA_RUNNER_POM_RULE_MODE`
- [x] `QA_RUNNER_POM_DIRECT_LOCATOR_THRESHOLD`
- [x] `E2E_EMAIL` / `E2E_PASSWORD`
- [x] `PW_MANAGED_WEBSERVERS` (default off; use existing running servers)
- [x] `PW_REUSE_EXISTING_SERVER` (default on when managed servers are enabled)

### 4.2 RBAC permissions
- [x] `qa:list`
- [x] `qa:execute`
- [x] `qa:evidence`
- [x] `qa:generate`
- [x] `qa:run-ai`
- [x] `qa:admin` (permission key seeded)

## 5. Data Model
### 5.1 Core entities
- [x] `qa_suites`
- [x] `qa_cases`
- [x] `qa_case_steps`
- [x] `qa_runs`
- [x] `qa_case_run_results`
- [x] `qa_step_run_checks`
- [x] `qa_generation_jobs`
- [x] `qa_ai_execution_jobs`

### 5.2 Status rules
- [x] Case aggregate status derivation implemented.
- [x] Run aggregate status derivation implemented.

## 6. API Checklist
Base path: `/plugin/qa`

### 6.1 Read APIs
- [x] `GET /plugin/qa/suites`
- [x] `GET /plugin/qa/suites/files`
- [x] `GET /plugin/qa/suites/:suiteId/cases`
- [x] `GET /plugin/qa/runs?limit=&suiteId=&status=&mode=`
- [x] `GET /plugin/qa/runs/:runId`
- [x] `GET /plugin/qa/runtime`
- [x] `GET /plugin/qa/runs/:runId/report?format=json|markdown`

### 6.2 Manual run APIs
- [x] `POST /plugin/qa/runs`
- [x] `PUT /plugin/qa/runs/:runId/cases/:caseId`
- [x] `PUT /plugin/qa/runs/:runId/cases/:caseId/steps/:stepId`
- [x] `POST /plugin/qa/runs/:runId/cases/:caseId/evidence`
- [x] `POST /plugin/qa/runs/:runId/finalize`
- [x] `POST /plugin/qa/runs/:runId/report/webhook`

### 6.3 AI generation + suite loading
- [x] `POST /plugin/qa/generate`
- [x] `GET /plugin/qa/generate/:jobId`
- [x] `POST /plugin/qa/generate/tests`
- [x] `POST /plugin/qa/tests/load-existing`
- [x] `POST /plugin/qa/tests/load`

### 6.4 Intelligent review and fix APIs
- [x] `POST /plugin/qa/tests/review-intelligent`
- [x] `POST /plugin/qa/tests/suggest-fixes`
- [x] `POST /plugin/qa/tests/apply-fix`
- [x] `POST /plugin/qa/tests/retest-fix`
- [x] `POST /plugin/qa/tests/automation/run`

### 6.5 AI execution bridge
- [x] `POST /plugin/qa/runs/:runId/ai/prepare`
- [x] `POST /plugin/qa/runs/:runId/ai/execute`
- [x] `GET /plugin/qa/runs/:runId/ai/executions/:executionJobId`
- [x] `POST /plugin/qa/runs/:runId/playwright/import`
- [x] `GET /plugin/qa/runs/:runId/playwright/artifacts`

### 6.6 Admin APIs
- [x] `POST /plugin/qa/suites`
- [x] `PUT /plugin/qa/suites/:suiteId`
- [x] `POST /plugin/qa/cases`
- [x] `PUT /plugin/qa/cases/:caseId`
- [x] `PUT /plugin/qa/cases/:caseId/mapping`

## 7. Frontend UX
### 7.1 Route split
- [x] `/manual-testing` page exists.
- [x] `/ai-testing` page exists.
- [x] Sidebar entries split for manual and AI testing.

### 7.2 Manual UX capabilities
- [x] Suite picker.
- [x] Run creation.
- [x] Case list + status chips.
- [x] Step checkbox panel.
- [x] Notes + evidence.
- [x] Finalize run action.

### 7.3 AI UX capabilities
- [x] Prompt editor.
- [x] Test-type selection.
- [x] Existing suite load controls.
- [x] Intelligent review panel.
- [x] Fix proposals panel.
- [x] Proposal apply/retest actions.
- [x] Automation actions (`continuous_fix`, `alert_only`).
- [x] Runtime configuration visibility (execution mode/timeouts/workspace/POM rules).

## 8. POM and Selector Governance
- [x] POM rule mode configurable (`off|warn|strict`).
- [x] Direct locator threshold configurable.
- [x] Review emits `architecture.missing_page_object_model`.
- [x] Review emits `architecture.excessive_inline_locators`.
- [x] Intelligent review maps architecture findings to `test_architecture` suggestions.

## 9. Logging and Audit
- [x] Log run created.
- [x] Log run finalized.
- [x] Log case updates.
- [x] Log step toggles.
- [x] Log evidence attachment.
- [x] Log generation completed.
- [x] Log tests loaded.
- [x] Log intelligent review/fix/retest events.
- [x] Log automation completion summary.

## 10. Testing Coverage Checklist
### 10.1 Playwright E2E
- [x] AI generation route E2E spec exists (`e2e/ui/tests/plugins/ai-testing-generation.spec.ts`).
- [x] Manual route execution E2E spec after split.
- [x] Console/network error assertions included in manual E2E flow.

### 10.2 API integration
- [x] Full endpoint authz matrix verified in QA-specific integration tests.
- [x] Import/export flow tests (markdown/json).
- [x] Tester attribution tests.

## 11. Skill-Driven Development
- [x] Create `qa-implementation` skill.
- [x] Define skill I/O contract (feature intent -> manual cases/tests/fix actions).
- [x] Enforce testability hook generation (`data-testid` policy).
- [x] Enforce POM-first test generation policy.
- [x] Persist model/provider metadata for generated suggestions.

### 11.1 Skill Usage
- [x] Skill canonical path in repo: `tools/skills/qa-implementation/SKILL.md`
- [x] Skill install command: `npm run setup:qa-skill` (installs to `$CODEX_HOME/skills` or `~/.codex/skills`)
- [x] Invocation pattern documented for feature implementation:
  - `Use qa-implementation workflow for this feature: <feature-name>, routes: <routes>, acceptance criteria: <criteria>, risk types: <types>.`
- [x] Expected outputs documented:
  - Manual markdown suite in `docs/qa-cases/YYYY-MM-DD__feature-slug.md`
  - Playwright POM + spec scaffold where automation is requested
  - Required `data-testid` additions for touched UI surfaces

## 12. File-Backed Case Workflow (Planned)
- [x] Define canonical case folder (example: `docs/qa-cases/`).
- [x] Implement folder scanner that reads all `*.md` files from the canonical folder.
- [x] Enforce dated filename convention (`YYYY-MM-DD__feature-slug.md`).
- [x] Parse markdown case schema (frontmatter + checklist steps + metadata).
- [x] Add API to list available case files/features from folder scan.
- [x] Add API to load parsed cases directly from markdown files (no upload/import flow).
- [x] Add sync/index strategy: markdown as source of truth, DB as operational index.
- [x] Add conflict handling/locking strategy for concurrent updates.
- [x] Add validation report for malformed markdown files (line-level errors).
- [x] Ensure all manual QA interactions are persisted back to markdown source files.

## 13. Tester Attribution and Completion
- [x] Add tester name to run completion.
- [x] Add tester name to case completion.
- [x] Add explicit “mark done” workflow with timestamp + actor.
- [x] On “Done”, write status updates back to the source `.md` file.
- [x] On “Done”, append tester + completed timestamp in markdown metadata.
- [x] Persist evidence/notes references back into markdown file sections.
- [x] Persist step checkbox toggles back to markdown file.
- [x] Persist case status changes (`in_progress|passed|failed|blocked`) back to markdown file.
- [x] Persist run-level notes/status summary back to markdown file.

## 14. E2E Instruction Quality Rules
- [x] Case template requires functional flow check.
- [x] Case template requires browser console check.
- [x] Case template requires network/API failure check.
- [x] Case template requires expected result verification.
- [x] Validation rule flags cases missing required instruction blocks.

## 14.1 Markdown Test-Case Lifecycle (Planned)
- [x] Add suite duplication flow that creates a new dated markdown suite and resets completion state.
- [x] Add API/UI action to delete old markdown case files.
- [x] Require confirmation flow before permanent delete.
- [x] Add soft-delete/archive option (move to `docs/qa-cases/archive/`) as default safer path.
- [x] Record deletion/archive action in audit logs (actor, timestamp, file path, reason).
- [x] Validate no active run references the file before delete/archive.
- [x] Add restore flow for archived markdown case files.

## 15. Semi-Autonomous Operations
- [x] Development flow: `continuous_fix` available.
- [x] Trigger-style alert flow: `alert_only` available.
- [x] Scheduler/cron branch integration for unattended alert-only runs.

## 16. Open Decisions
- [x] Evidence storage strategy decided: metadata-only (reference URIs only; no binary payload storage in QA runner DB).
- [x] Execution isolation model decided: local worker (same host process context for QA command execution).
- [x] Profile scope for QA data decided: global (not config-profile partitioned).
- [x] Extraction timing decided: keep QA runner plugin in-repo through v1 template release; evaluate service/repo extraction post-v1.

## 17. Immediate Next Tasks
- [x] Implement `qa-implementation` skill (first priority).
- [x] Implement folder-based markdown scanner and parser flow.
- [x] Define and enforce dated markdown filename convention.
- [x] Implement markdown write-back on manual “Done”.
- [x] Add tester attribution and mark-done.
- [x] Add manual route E2E with console/network assertions.
- [x] Add scheduled alert-only execution path.

## 18. Self-Healing and Suite Management (New Feature)
### 18.1 Self-healing tests
- [ ] Add failing-test ingestion from Playwright report/trace artifacts.
- [ ] Add root-cause classifier (selector drift, timing, auth/session, environment, assertion mismatch).
- [ ] Add deterministic self-heal proposal generator per failure category.
- [ ] Add safe auto-apply scope (`test_only` by default, app-code changes require approval).
- [ ] Add retry/retest loop with iteration cap and stop conditions.
- [ ] Add rollback for failed auto-applied proposals.
- [ ] Add audit log events for each heal attempt/result (`proposed`, `applied`, `retested`, `rolled_back`).

### 18.2 Test-id suggestion assistant
- [ ] Add analyzer for unstable selectors and missing stable hooks.
- [ ] Add `data-testid` naming rule engine (`<area>-<feature>-<element>` kebab-case).
- [ ] Add code-mod suggestion payloads for frontend files (diff previews).
- [ ] Add one-click patch generation for `data-testid` additions with manual approval gate.
- [ ] Add validation to prevent duplicate/conflicting `data-testid` values.
- [ ] Add rule coverage in intelligent review output and fix proposals.

### 18.3 Complete test suite management
- [ ] Add suite registry view (manual markdown suites + Playwright suites + generated suites).
- [ ] Add suite health dashboard (pass rate, flake rate, last run, owner, risk level).
- [ ] Add suite ownership and review workflow (owner, approver, status transitions).
- [ ] Add tag-based execution plans (`smoke`, `regression`, `security`, `release`).
- [ ] Add dependency graph view between suites/features/plugins.
- [ ] Add lifecycle actions: archive, restore, deprecate, and replacement mapping.
- [ ] Add scheduled execution policies (on commit, nightly, pre-release) with alert routing.
- [ ] Add exportable reports (JSON/Markdown) and webhook notifications for run outcomes.
