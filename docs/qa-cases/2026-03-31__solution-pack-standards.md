# Solution Pack Standards - Manual QA Suite
feature: solution-pack-standards
date: 2026-03-31

## [plugin-registration] Test plugin registration
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify plugins are registered in both frontend and backend.
- Expected: Plugins appear in both frontend sidebar and backend API.
- Notes:
- FailureReason:
### Steps
- [ ] Open apps/web/src/custom/plugins/customPlugins.tsx
- [ ] Verify plugins are registered with id, name, status, description, resource, route
- [ ] Open apps/api/src/custom/plugins/customPlugins.ts
- [ ] Verify corresponding backend plugins are registered
- [ ] Start the application and verify plugins appear in sidebar
- [ ] Verify plugin API endpoints are accessible
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [dependency-guardrails] Test dependency guardrails
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify dependency guardrails prevent invalid plugin state changes.
- Expected: Cannot activate plugin with inactive dependencies; cannot deactivate plugin with active dependents.
- Notes:
- FailureReason:
### Steps
- [ ] Open /system/plugins page
- [ ] Identify a plugin with dependencies (e.g., custom-notifications depends on custom-webhooks)
- [ ] Deactivate the dependency (custom-webhooks)
- [ ] Attempt to activate the dependent plugin (custom-notifications)
- [ ] Verify activation is blocked with error message about inactive dependencies
- [ ] Reactivate the dependency
- [ ] Attempt to deactivate a plugin that has active dependents
- [ ] Verify deactivation is blocked with error message about active dependents
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected error responses

## [rbac-permission-enforcement] Test RBAC permission enforcement
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify RBAC permissions are enforced on plugin endpoints.
- Expected: Users without proper permissions receive 403 errors.
- Notes:
- FailureReason:
### Steps
- [ ] Login as a user without plugin permissions (e.g., viewer role)
- [ ] Attempt to access /system/plugins page
- [ ] Verify access is denied or page shows no permission
- [ ] Attempt to call plugin API endpoints directly
- [ ] Verify 403 Forbidden responses for unauthorized requests
- [ ] Login as admin user
- [ ] Verify full access to plugin management
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify expected 403 responses

## [request-body-validation] Test request body validation
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify request body validation rejects invalid payloads.
- Expected: Invalid payloads receive 400 Bad Request responses.
- Notes:
- FailureReason:
### Steps
- [ ] Identify a plugin endpoint that accepts POST/PUT requests
- [ ] Send a request with invalid payload (missing required fields)
- [ ] Verify 400 Bad Request response with error details
- [ ] Send a request with invalid field types
- [ ] Verify 400 Bad Request response with error details
- [ ] Send a request with valid payload
- [ ] Verify 200/201 success response
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify expected validation responses

## [activity-audit-events] Test activity audit events
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify activity audit events are logged for plugin operations.
- Expected: All CRUD operations generate audit log entries.
- Notes:
- FailureReason:
### Steps
- [ ] Login as admin user
- [ ] Navigate to /admin or audit log page
- [ ] Perform a plugin activation
- [ ] Verify audit log entry is created for the action
- [ ] Perform a plugin deactivation
- [ ] Verify audit log entry is created for the action
- [ ] Check audit log entry contains actor, action, status, timestamp
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify audit API requests succeed

## [integration-tests-authorization] Test integration tests for authorization
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify integration tests cover authorization scenarios.
- Expected: Integration tests exist for deny/allow authorization behavior.
- Notes:
- FailureReason:
### Steps
- [ ] Check e2e/api/tests/ for authorization test files
- [ ] Verify tests exist for unauthorized access scenarios
- [ ] Verify tests exist for authorized access scenarios
- [ ] Run integration tests: npm run test -w @enterprise/api
- [ ] Verify all authorization tests pass
- [ ] Check test coverage for plugin endpoints
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls

## [contract-tests-response-payload] Test contract tests for response payload shapes
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify contract tests validate response payload shapes.
- Expected: Contract tests exist and validate response structures.
- Notes:
- FailureReason:
### Steps
- [ ] Check packages/shared/src/contracts.ts for response type guards
- [ ] Verify type guards exist for plugin-related responses
- [ ] Check for isApiErrorResponse and isApiSuccessEnvelope implementations
- [ ] Run type checking: npm run typecheck
- [ ] Verify no type errors in contract definitions
- [ ] Check frontend uses type guards for API responses
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests return expected shapes

## [frontend-states] Test frontend empty/loading/error states
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify frontend handles empty, loading, and error states properly.
- Expected: UI shows appropriate states for all conditions.
- Notes:
- FailureReason:
### Steps
- [ ] Open a plugin page with no data
- [ ] Verify empty state message is displayed
- [ ] Simulate slow network (DevTools Network throttling)
- [ ] Verify loading state is displayed during data fetch
- [ ] Simulate API error (block request in DevTools)
- [ ] Verify error state is displayed with retry option
- [ ] Verify role-aware action controls are shown/hidden based on permissions
- [ ] Open browser DevTools console and verify no JavaScript errors

## [plugin-info-ui] Test plugin information UI with dependency relationships
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Verify plugin information UI shows dependency relationships.
- Expected: Plugin info modal shows dependencies and dependents.
- Notes:
- FailureReason:
### Steps
- [ ] Open /system/plugins page
- [ ] Click the info button (i) for a plugin with dependencies
- [ ] Verify plugin information modal appears
- [ ] Verify dependencies are listed in the modal
- [ ] Verify plugin ID, name, status, route, resource, description are shown
- [ ] Close the modal and verify it disappears
- [ ] Test with a plugin that has no dependencies
- [ ] Verify "Standalone (no required plugin dependencies)" is shown
- [ ] Open browser DevTools console and verify no JavaScript errors
- [ ] Open browser network tab and verify API requests complete without failed calls