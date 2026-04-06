# Discovery Session Delete Confirm
feature: discovery-delete-confirm
date: 2026-04-06
run_status:
run_tester:
run_completed_at:
run_notes:

## [delete-confirm] Confirm Before Deleting Session
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin deletes a discovery session and must confirm the action.
- Expected: A confirmation prompt appears; cancel keeps the session; confirm deletes it.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open Discovery Sessions list and click Delete on a session.
- [ ] Functional flow: cancel the confirmation and verify the session remains in the list.
- [ ] Functional flow: click Delete again, confirm the prompt, and verify the session is removed.
- [ ] Console check: verify no browser console errors during delete flow.
- [ ] Network/API check: verify delete endpoint is called only after confirmation.
- [ ] Expected result verification: list updates and session no longer appears after confirm.
