# Email Provider Manual QA Suite
feature: email-provider
date: 2026-04-05
run_status:
run_tester:
run_completed_at:
run_notes:

## [email-settings-load] Load Email Provider Settings
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin opens the Email Provider page to view current SMTP configuration.
- Expected: Settings load without errors and fields are populated with current values.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: navigate to Plugins → Email Provider.
- [ ] Functional flow: confirm SMTP fields load (host/port/from email) and password field shows stored state.
- [ ] Console check: verify no browser console errors during load.
- [ ] Network/API check: verify `GET /plugin/email/settings` returns 200.
- [ ] Expected result verification: confirm UI matches returned settings values.

## [email-settings-save] Save SMTP Settings
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin updates SMTP settings and saves changes.
- Expected: Settings persist and are returned on refresh.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: update host/port/from email and save settings.
- [ ] Functional flow: refresh the page to confirm saved values persist.
- [ ] Console check: verify no console errors during save.
- [ ] Network/API check: verify `PUT /plugin/email/settings` returns 200.
- [ ] Expected result verification: confirm success message and updated values.

## [email-test-send] Send Test Email
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin sends a test email to validate SMTP connectivity.
- Expected: Test email is delivered successfully.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: enter a recipient email, subject, body and click Send test.
- [ ] Functional flow: confirm the recipient receives the email.
- [ ] Console check: verify no console errors during test send.
- [ ] Network/API check: verify `POST /plugin/email/test` returns 200.
- [ ] Expected result verification: confirm UI shows success message.

## [email-permissions] Permission Guarding
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Non-privileged user cannot change SMTP settings or send test emails.
- Expected: Inputs are disabled and API requests are blocked.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: log in as a user without email permissions and open Email Provider.
- [ ] Functional flow: confirm save and send controls are disabled.
- [ ] Console check: verify no console errors or sensitive data leaks.
- [ ] Network/API check: verify settings update and test send requests return 403 when attempted.
- [ ] Expected result verification: confirm permission warnings are visible.
