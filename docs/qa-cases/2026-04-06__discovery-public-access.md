# Discovery Public Access UX
feature: discovery-public-access
date: 2026-04-06
run_status:
run_tester:
run_completed_at:
run_notes:

## [privacy-page] Privacy Page Visibility
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Invitee or stakeholder reviews privacy and data protection details before sharing discovery data.
- Expected: Privacy page loads with NDA/GDPR messaging and is reachable from public discovery screens.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open `/discovery/privacy` and verify the privacy content renders in the client shell.
- [ ] Console check: verify no browser console errors on the privacy page.
- [ ] Network/API check: verify no failed API calls are required to render the privacy page.
- [ ] Expected result verification: confirm NDA coverage and Germany/GDPR statements are visible.

## [logout-page] Public Logout Flow
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Invitee signs out from a discovery invite and sees a dedicated logout page.
- Expected: Access token is cleared, logout page renders, and the invite return action is present.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: visit an invite, click the discovery Sign out button, and confirm redirect to the logout page.
- [ ] Console check: verify no browser console errors during logout.
- [ ] Network/API check: verify the logout API call returns 200 (or handled gracefully) and no other failed calls.
- [ ] Expected result verification: confirm the logout page shows the return-to-invite button.
