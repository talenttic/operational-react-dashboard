# discovery-invite-reliability Manual QA Suite
feature: discovery-invite-reliability
date: 2026-04-06

## [discovery-invite-admin-toggle] Admin Toggle Controls Client Session Creation
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify the admin setting for allowing client session creation is visible and persists.
- Expected: Toggle state saves successfully and influences client-facing UI behavior.
- Notes:
- FailureReason:
### Steps
- [ ] Log in as an admin and open `Settings`.
- [ ] Locate the Discovery Studio toggle labeled for client session creation.
- [ ] Toggle the setting on, save, and refresh the page.
- [ ] Confirm the toggle retains the saved state after reload.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify the config update request succeeds with a 200 response.

## [discovery-invite-waiting-room] Invite Waiting Room When No Sessions
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate the waiting room experience when an invite has no active session.
- Expected: Client sees the waiting room messaging and cannot create sessions unless the admin toggle permits it.
- Notes:
- FailureReason:
### Steps
- [ ] Use a client invite link with no active session and open the invite page.
- [ ] Verify the waiting room message indicates eligibility and next steps.
- [ ] Confirm the create session CTA is hidden when the admin toggle is off.
- [ ] Enable the admin toggle and reload the invite page.
- [ ] Confirm the create session CTA appears when the toggle is on.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify invite read requests return successfully.

## [discovery-invite-rate-limit] Rate Limit Messaging and Retry
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate the friendly retry UI when the invite endpoint is rate limited.
- Expected: The UI displays a countdown and a retry button that works after the wait.
- Notes:
- FailureReason:
### Steps
- [ ] Trigger repeated invite access requests until a 429 is returned.
- [ ] Verify the rate-limit card appears with a countdown and retry button.
- [ ] Wait until the countdown reaches zero and click retry.
- [ ] Confirm the invite session loads after retry.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify the 429 response contains retry metadata and the retry request succeeds.

## [discovery-invite-verification-code-admin] Admin Verification Code Display
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Ensure admins can view and copy the active verification code.
- Expected: Active code is displayed with expiry and copy-to-clipboard works.
- Notes:
- FailureReason:
### Steps
- [ ] Generate a client invite and request access from the client view to create a verification code.
- [ ] Return to the admin Discovery Studio view and open the session.
- [ ] Verify the active code appears with an expiry timestamp.
- [ ] Click the copy button and confirm the code is copied to the clipboard.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify the verification-code endpoint returns 200.

## [discovery-client-updates] Client Status + Notes Visibility
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate client status and notes are captured internally and visible on the invite portal.
- Expected: Internal updates persist and appear on the client invite list and session view.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session and enter a client status and client notes.
- [ ] Save the session and refresh the page to confirm the values persist.
- [ ] Open the related client invite link in a separate session.
- [ ] Verify the status update card appears with the latest status and notes.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify session save and invite read requests succeed.

## [discovery-client-updates-updated-at] Invite List Shows Last Update
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Confirm the invite list displays last updated timestamps.
- Expected: Each session card shows a last updated date.
- Notes:
- FailureReason:
### Steps
- [ ] Open the discovery session list view (internal and client invite).
- [ ] Verify each session card displays an "Updated" date.
- [ ] Save a session and confirm the updated date changes.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify session save requests succeed.

## [discovery-collaborator-invite-toggle] Collaborator Invite Permission Toggle
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate the session-level toggle allowing collaborators to invite others.
- Expected: Collaborators can invite when enabled and are blocked when disabled.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session and enable "Allow collaborators to invite others".
- [ ] Save the session and open the client invite link as a collaborator.
- [ ] Confirm the invite collaborator form is visible for the collaborator role.
- [ ] Disable the toggle, save, refresh the invite, and confirm the form is hidden.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify collaborator invite requests are accepted/blocked as expected.

## [discovery-collaborator-last-active] Collaborator List Shows Last Active
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Confirm collaborator lists include last active and access outcome metadata.
- Expected: Last active timestamps and access outcomes are visible in both internal and client collaborator lists.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session and view the collaborator list.
- [ ] Confirm each collaborator shows last active and last access outcome when available.
- [ ] Open the client invite view and confirm the collaborator list shows the same metadata.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify collaborator list endpoints return last access metadata.

## [discovery-workbench-automation-fields] Step Automation Fields Persist
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Capture per-step automation type, tool, and notes in the internal workbench.
- Expected: Automation fields save and reload with the step.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session and add or edit a step.
- [ ] Set automation type to "Partially automated", enter a tool (e.g. n8n), set a tool category, add an optional config link, and add notes.
- [ ] Save the session and refresh the page.
- [ ] Re-open the same step and confirm the type, tool, category, link, and notes persist.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify the session save and fetch requests succeed.

## [discovery-workbench-automation-summary] Automation Summary Visible in Step List
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Ensure automation planning details are visible in the step list summary.
- Expected: The step list shows automation type and tool, and notes preview if provided.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session with at least one step containing automation data.
- [ ] Return to the step list view (not editing a specific step).
- [ ] Verify the automation summary displays type and tool, and notes preview if present.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify the session fetch request succeeds.

## [discovery-ai-step-automation] AI Suggests Step Automation (Feature Flag On)
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Generate a per-step automation suggestion and optionally apply it.
- Expected: AI suggestion returns and can be applied to the step fields.
- Notes:
- FailureReason:
### Steps
- [ ] Enable `DISCOVERY_AI_ASSIST_ENABLED=true` and restart the API.
- [ ] Open an internal discovery session and edit a step with systems populated.
- [ ] Click the "Suggest automation" action in the AI automation suggestion panel.
- [ ] Verify an AI suggestion card appears with type, tool, and notes.
- [ ] Click "Apply to step" and confirm the automation fields populate.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify the AI suggestion request returns 200.

## [discovery-ai-summary-workflow] AI Summary + Workflow Draft (Feature Flag On)
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Generate AI summaries and workflow drafts and apply to the report.
- Expected: AI summary and workflow draft appear and can be inserted into the report summary.
- Notes:
- FailureReason:
### Steps
- [ ] Enable `DISCOVERY_AI_ASSIST_ENABLED=true` and restart the API.
- [ ] Open an internal discovery session with decisions and pain points captured.
- [ ] Click "Generate summary" and verify a summary card appears.
- [ ] Click "Generate workflow" and verify a workflow draft appears.
- [ ] Click "Apply to report" and "Insert into report" to update the report summary field.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify AI suggestion requests return 200.

## [discovery-ai-disabled] AI Assistance Disabled State (Feature Flag Off)
- Priority: low
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Confirm AI assistance is hidden or disabled when the feature flag is off.
- Expected: AI section shows a disabled message and actions are unavailable.
- Notes:
- FailureReason:
### Steps
- [ ] Ensure `DISCOVERY_AI_ASSIST_ENABLED` is unset or false and restart the API.
- [ ] Open the internal discovery session edit view.
- [ ] Verify the AI assistance section shows a disabled message.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify no AI suggestion requests are sent.

## [discovery-comments-session] Threaded Session Comments
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Post and reply to session-level comments.
- Expected: Comments appear in a thread and are visible to collaborators.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session edit view.
- [ ] Add a session comment and post it.
- [ ] Reply to the comment thread using Ctrl+Enter.
- [ ] Open the session as another collaborator and confirm the thread is visible.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify comment create requests return 201.

## [discovery-comments-step] Threaded Step Comments
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Post and reply to step-level comments.
- Expected: Step comments appear under the step and remain threaded.
- Notes:
- FailureReason:
### Steps
- [ ] Open a discovery session and edit a step.
- [ ] Add a step comment and submit with Ctrl+Enter.
- [ ] Reply to the step comment thread with Ctrl+Enter.
- [ ] Save and reload the session to confirm comments persist.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
- [ ] Open network tab and verify comment create requests return 201.

## [discovery-comments-filter-panel] Unified Comments Panel Filter
- Priority: low
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Filter the unified comments panel by target type.
- Expected: Comments list updates to show only the selected target type.
- Notes:
- FailureReason:
### Steps
- [ ] Open an internal discovery session with comments on session, step, decision, and trigger targets.
- [ ] Locate the "Comments Overview" panel.
- [ ] Select "Steps" from the filter dropdown and verify only step comments are shown.
- [ ] Select "Decisions" and verify decision comments are shown.
- [ ] Select "All comments" and verify all comment types reappear.
- [ ] Open browser console and verify no JavaScript/runtime errors are logged.
