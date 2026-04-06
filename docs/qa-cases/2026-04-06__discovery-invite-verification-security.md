# Discovery Invite Verification Security
feature: discovery-invite-verification-security
date: 2026-04-06
run_status:
run_tester:
run_completed_at:
run_notes:

## [six-digit] 6-Digit Verification Code
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Invitee receives a six-digit access code for verification.
- Expected: UI prompts for a 6-digit code and accepts valid codes.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: request access for an invite and confirm the prompt references a 6-digit code.
- [ ] Console check: verify no browser console errors during verification flow.
- [ ] Network/API check: verify `/plugin/discovery-studio/invite/:token/verify` accepts the 6-digit code.
- [ ] Expected result verification: successful verification unlocks the session list.

## [lockout] Verification Lockout After Failed Attempts
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Invitee repeatedly enters invalid codes and gets temporarily locked out.
- Expected: After 5 failed attempts in 10 minutes, verification is blocked with a retry timer message.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: enter an invalid code 5 times and confirm the next attempt returns a lockout message.
- [ ] Console check: verify no browser console errors during lockout handling.
- [ ] Network/API check: verify API returns 429 with `verification_locked` and retryAfterSeconds.
- [ ] Expected result verification: lockout message appears and no access token is granted.
