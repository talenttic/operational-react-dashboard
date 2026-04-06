# User Management Manual QA Suite
feature: user-management
date: 2026-04-05
run_status:
run_tester:
run_completed_at:
run_notes:

## [users-create] Create Direct User
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin creates a new direct user with email/password.
- Expected: User appears in directory and can authenticate with provided credentials.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open RBAC Users, create a user with email/name/password and role.
- [ ] Functional flow: confirm user appears in the directory list.
- [ ] Console check: verify no browser console errors during create flow.
- [ ] Network/API check: verify `POST /admin/users` succeeds with 201.
- [ ] Expected result verification: confirm success message and new row data match input.

## [users-update] Update User Profile + Password Reset
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin edits an existing user name/role and resets password.
- Expected: User record updates and password reset is accepted for direct users.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: select a user, update name/role, and submit save.
- [ ] Functional flow: enter a new password for a direct user and save.
- [ ] Console check: verify no console errors during update.
- [ ] Network/API check: verify `PUT /admin/users/:id` returns 200.
- [ ] Expected result verification: confirm UI shows updated name/role and success message.

## [users-password-link] Generate Password Reset Link
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin generates a password reset link for a direct user and the user resets their password.
- Expected: A reset link is displayed with expiry and the user can set a new password via the link.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: select a direct user and click "Generate password link".
- [ ] Functional flow: open the reset link and submit a new password.
- [ ] Console check: verify no console errors during link generation or reset.
- [ ] Network/API check: verify `POST /admin/users/:id/password-link` returns 200 and `POST /auth/password-reset` returns 200.
- [ ] Expected result verification: confirm success message is shown and user can log in with new password.

## [users-delete] Delete User
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin deletes a user and confirms the removal.
- Expected: User is removed from directory and cannot be loaded via search.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: delete a selected user via confirmation dialog.
- [ ] Console check: verify no console errors during deletion.
- [ ] Network/API check: verify `DELETE /admin/users/:id` returns 200.
- [ ] Expected result verification: confirm user no longer appears in list.

## [users-rbac] RBAC Role Assignment
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Admin assigns RBAC roles to a user from the Users section.
- Expected: Selected roles persist and are reflected on reload.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: load user roles, toggle role selection, and save assignments.
- [ ] Console check: verify no console errors during role assignment.
- [ ] Network/API check: verify `PUT /rbac/users/:userId/roles` returns 200.
- [ ] Expected result verification: reload roles and confirm selection persists.

## [users-security] Permission and Safety Checks
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify restricted users cannot manage other users.
- Expected: Missing permissions disable controls and API responses are handled safely.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: login as non-admin user and open RBAC Users.
- [ ] Functional flow: confirm create/update/delete actions are disabled.
- [ ] Console check: verify no sensitive data leaks or console errors.
- [ ] Network/API check: verify forbidden responses are handled gracefully.
- [ ] Expected result verification: confirm permission warnings are visible.
