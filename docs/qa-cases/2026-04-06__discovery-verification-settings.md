# Discovery Verification Settings
feature: discovery-verification-settings
date: 2026-04-06
run_status:
run_tester:
run_completed_at:
run_notes:

## [discovery-verify-001] Update Verification Policy Via Admin Settings
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin updates discovery verification policy settings.
- Expected: Settings save successfully and persist on reload.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: Navigate to `Settings` -> `Runtime settings`, set verification code length to 7, max attempts to 6, lockout to 12, then click Save.
- [ ] Console check: Verify no browser console errors during save.
- [ ] Network/API check: Confirm `PUT /config/admin?profile=<profile>` responds with 200 and payload includes updated discovery verification fields.
- [ ] Expected result verification: Success message is shown, values persist after reload of the settings page.

## [discovery-verify-002] Invite Flow Reflects Configured Code Length
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Invitee sees verification prompt that matches configured code length.
- Expected: Verification prompt and input reflect configured digit length and accept only that length.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: Set verification code length to 8, open a discovery invite link, trigger verification, and confirm the prompt text and input placeholder mention 8 digits.
- [ ] Console check: Verify no browser console errors during verification prompt display.
- [ ] Network/API check: Confirm verification send endpoint (`POST /plugin/discovery-studio/invite/:token/verify/send`) succeeds and response includes `expiresAt`.
- [ ] Expected result verification: Input enforces 8-digit max length and an incorrect-length code shows a validation error.
