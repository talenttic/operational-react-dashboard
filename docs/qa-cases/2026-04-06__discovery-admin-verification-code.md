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
