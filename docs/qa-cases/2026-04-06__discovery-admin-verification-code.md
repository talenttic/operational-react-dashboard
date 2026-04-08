# Discovery Admin Verification Code
feature: discovery-admin-verification-code
date: 2026-04-06
run_status:
run_tester:
run_completed_at:
run_notes:

## [generate-code] Admin Generates Verification Code
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin needs a 6-digit verification code without sending email.
- Expected: Generate action produces a code + expiry and allows copy.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open a session with an active invite and locate the verification code card.
- [ ] Functional flow: click "Generate code" and confirm a 6-digit code appears with an expiry time.
- [ ] Functional flow: click "Copy code" and confirm the copied state appears.
- [ ] Console check: verify no browser console errors during code generation.
- [ ] Network/API check: verify POST `/plugin/discovery-studio/invites/:id/verification-code` returns 200.
- [ ] Expected result verification: generated code can be used by the invitee to verify access.

## [planning-design] Admin Captures Planning & Design Notes
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin documents architecture decisions, workflow design, and guardrails for the discovery session.
- Expected: Planning & Design fields save and persist on reload for internal users.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open a Discovery Studio session in internal edit mode and locate the Planning & Design section.
- [ ] Functional flow: fill Architecture platform, constraints, decisions, workflow design, and guardrail notes fields.
- [ ] Functional flow: click Save Session and reopen the session to confirm values persist.
- [ ] Console check: verify no browser console errors during save or reload.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes the planning/design fields.
- [ ] Expected result verification: all Planning & Design fields render with saved content.

## [guardrail-warnings] Guardrail Warnings + Override Reason
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin sees guardrail warnings and can override only with a reason.
- Expected: Guardrail warnings render when notes are missing; override requires a reason and persists.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: clear workflow design and guardrail notes, then confirm guardrail warnings appear.
- [ ] Functional flow: enable "Override guardrail warnings" and confirm the reason field appears.
- [ ] Functional flow: attempt to save with an empty reason and confirm save is blocked with an error.
- [ ] Functional flow: enter an override reason, save, and reopen the session to confirm it persists.
- [ ] Console check: verify no browser console errors during override save.
- [ ] Network/API check: verify `PUT /plugin/discovery-studio/sessions/:id` includes guardrail override fields.
- [ ] Expected result verification: override status and reason remain visible after reload.

## [guardrail-api] Guardrail Warnings in API Responses
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Internal API responses include guardrail warnings for discovery sessions.
- Expected: `GET /plugin/discovery-studio/sessions` and `GET /plugin/discovery-studio/sessions/:id` return `guardrailWarnings`.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open a session with minimal planning notes so guardrail warnings are expected.
- [ ] Network/API check: call `GET /plugin/discovery-studio/sessions` and confirm each session includes `guardrailWarnings`.
- [ ] Network/API check: call `GET /plugin/discovery-studio/sessions/:id` and confirm `guardrailWarnings` is present.
- [ ] Expected result verification: warnings list includes entries for missing guardrails (e.g., logging, timeouts).
