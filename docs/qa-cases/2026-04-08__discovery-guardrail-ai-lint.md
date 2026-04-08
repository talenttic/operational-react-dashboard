# Discovery Guardrail AI Lint
feature: discovery-guardrail-ai-lint
date: 2026-04-08
run_status:
run_tester:
run_completed_at:
run_notes:

## [ai-lint] Generate Guardrail AI Lint
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin requests AI lint suggestions for guardrail gaps.
- Expected: AI lint card appears with notes and items for missing guardrails.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open a session in internal edit mode and locate the Guardrail checks panel.
- [ ] Functional flow: click the `AI lint` button and wait for results.
- [ ] Console check: verify no browser console errors during AI lint generation.
- [ ] Network/API check: verify POST `/plugin/discovery-studio/sessions/:id/ai/guardrails` returns 200.
- [ ] Expected result verification: AI lint notes render and include suggested guardrail fixes.

## [override-cleared] Guardrail Override Cleared Audit Log
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin disables a guardrail override and the action is audited.
- Expected: Audit log shows `discovery.guardrail.override_cleared`.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: enable a guardrail override with a reason, then save.
- [ ] Functional flow: disable the override and save again.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` returns 200 for both saves.
- [ ] Expected result verification: audit log lists `discovery.guardrail.override_cleared` with session metadata.

## [guardrail-report] Insert Guardrail Lint Into Report
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin inserts AI guardrail lint notes into the Discovery Report.
- Expected: Guardrail lint block appears in report summary.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: generate guardrail AI lint and click `Insert Guardrail Lint` in the report section.
- [ ] Console check: verify no browser console errors during insertion.
- [ ] Expected result verification: report summary contains a `Guardrail Lint:` block with lint items.

## [guardrail-list-badge] Guardrail Warning Badge On Session List
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin sees guardrail warning counts on the session list.
- Expected: Sessions with guardrail warnings show a warning badge with count.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: ensure a session has guardrail warnings by leaving planning notes minimal.
- [ ] Functional flow: return to the Discovery Studio list view.
- [ ] Expected result verification: the session card shows `Guardrails <count>`.

## [audit-ui-label] Guardrail Override Label In Audit UI
- Priority: low
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin sees friendly labels for guardrail override events in audit/compliance UI.
- Expected: Audit UI displays `Discovery guardrail override cleared` for the cleared action.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: clear a guardrail override and open the audit/compliance UI.
- [ ] Expected result verification: action label is human-readable (not raw action string).

## [guardrail-prerun] Pre-run Guardrail Validation
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin runs pre-run guardrail validation and optionally approves an override.
- Expected: Pre-run status updates, warnings are logged, and overrides require a reason.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open a session in internal edit mode and locate the Pre-run validation card.
- [ ] Functional flow: click `Run pre-check` and confirm status updates to `warn` when issues exist.
- [ ] Functional flow: enter an override reason and click `Approve override`.
- [ ] Console check: verify no browser console errors during pre-run validation.
- [ ] Network/API check: verify POST `/plugin/discovery-studio/sessions/:id/guardrails/validate` returns 200.
- [ ] Expected result verification: status shows `overridden` and last run time is updated.

## [runtime-guardrails] Runtime Guardrail Fields
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin captures runtime guardrail settings for execution limits.
- Expected: Runtime guardrail fields save and persist.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open Planning & Design and fill timeout, max runtime, retry count, backoff, concurrency, and fail-fast.
- [ ] Functional flow: save the session and reopen it.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes runtime guardrail fields.
- [ ] Expected result verification: runtime guardrail fields persist after reload.

## [debug-trace] Debug & Trace Requirements
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin specifies trace level and correlation ID requirement.
- Expected: Debug & Trace fields save and persist.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: set trace level, enable correlation ID, add trace notes.
- [ ] Functional flow: save and reopen session.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes debug/trace fields.
- [ ] Expected result verification: debug/trace fields persist after reload.

## [ai-patch-preview] AI Patch Preview
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin reviews AI lint patch preview before applying changes.
- Expected: Patch preview renders with proposed additions and can be dismissed.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: generate guardrail AI lint.
- [ ] Expected result verification: patch preview panel renders with `+` lines.
- [ ] Functional flow: click Dismiss and confirm the AI lint card disappears.

## [design-pack-select] Select Design Pack Template
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin selects a design pack template to render planning fields.
- Expected: Selected template fields render and persist after save.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open Planning & Design and select a Design Pack (e.g., `RAG Stack`).
- [ ] Functional flow: enter values in at least two template fields.
- [ ] Console check: verify no browser console errors during template edits.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes `designPackId` and `designPackData`.
- [ ] Expected result verification: values render after refresh.

## [design-pack-ignore] Ignore And Restore Template Fields
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin hides an unneeded system-generated template field and restores it if needed.
- Expected: Ignored fields disappear, appear in the ignored list, and can be restored.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: select a Design Pack and click `Remove` on a template field.
- [ ] Functional flow: confirm the field disappears and shows in the `Ignored fields` list.
- [ ] Functional flow: click `Restore` on the ignored field.
- [ ] Console check: verify no browser console errors while removing/restoring.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes `designPackIgnoredFields`.
- [ ] Expected result verification: restored field reappears with prior content (if any).

## [global-guardrails] Configure Global Guardrails
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin configures global guardrail prompts and rules in Settings.
- Expected: Global guardrails persist and appear in Discovery sessions.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open Settings → Discovery Studio and add a global guardrail rule plus a prompt line.
- [ ] Functional flow: save settings and refresh the page.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /config/admin` includes `discovery.customGuardrailRules` and `discovery.customGuardrailPrompts`.
- [ ] Expected result verification: new guardrails appear in Planning & Design for a session.

## [session-guardrails] Per-Session Custom Guardrails
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin adds per-session guardrail rules and evidence.
- Expected: Rules persist and influence guardrail warnings and pre-run validation.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open a session and add a custom guardrail rule with status `Pending`.
- [ ] Functional flow: observe guardrail warnings update to include the custom rule.
- [ ] Functional flow: set the rule to `Addressed` and add evidence, then save.
- [ ] Console check: verify no browser console errors during save.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes `customGuardrailRules`.
- [ ] Expected result verification: rule persists after reload and guardrail warnings clear.
