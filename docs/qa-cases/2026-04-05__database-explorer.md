# Database Explorer Manual QA Suite
feature: database-explorer
date: 2026-04-05
run_status:
run_tester:
run_completed_at:
run_notes:

## [dbex-navigation] Navigation and Section States
- Priority: medium
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate overview/settings/info navigation for the Database Explorer plugin.
- Expected: Each section renders without errors and retains navigation state.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: navigate between Overview, Settings, and Info routes and confirm correct section content.
- [ ] Console check: verify no console errors during navigation.
- [ ] Network/API check: verify navigation does not trigger failed API calls.
- [ ] Expected result verification: confirm URL and visible section headers match the selected section.

## [dbex-connectors] Connector CRUD and Testing
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Create, test, and delete connectors for SQLite/MySQL/Postgres.
- Expected: Connectors persist, tests report status, and deletes remove entries.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: create a connector, refresh list, and verify it appears with correct engine/target.
- [ ] Functional flow: run connection test and verify status badge + history entry.
- [ ] Functional flow: delete connector and verify it disappears from the list.
- [ ] Console check: verify no runtime errors during connector lifecycle.
- [ ] Network/API check: verify connector endpoints return 2xx and test history fetches succeed.
- [ ] Expected result verification: confirm toast messages and list state reflect each action.

## [dbex-browse] Schema/Table Browsing
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Browse schemas and tables for a selected connector.
- Expected: Schemas and tables load, search filters work, and selection drives row loading.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: select connector, load schemas, select schema and table.
- [ ] Functional flow: use table search to filter list and select a filtered table.
- [ ] Console check: verify no console errors during schema/table browsing.
- [ ] Network/API check: verify schema/table endpoints return expected payloads.
- [ ] Expected result verification: confirm table selection updates row grid.

## [dbex-row-crud] Row CRUD and Audit Visibility
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Create, update, and delete rows while validating audit events.
- Expected: Rows mutate correctly and audit events reflect operations.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: open create row modal, submit new data, and verify row appears.
- [ ] Functional flow: edit a row and verify updates persist in the grid.
- [ ] Functional flow: delete a row and confirm it is removed.
- [ ] Functional flow: verify row audit events list updates for create/update/delete.
- [ ] Console check: verify no unhandled errors during row operations.
- [ ] Network/API check: verify row CRUD endpoints return expected status codes.
- [ ] Expected result verification: confirm toasts and row grid reflect actions.

## [dbex-permissions] RBAC and Error Handling
- Priority: high
- Status: not_started
- Tester:
- CompletedAt:
- Use Case: Validate permission-based gating and error surfaces.
- Expected: Restricted actions are disabled/hidden and errors are surfaced safely.
- Notes:
- FailureReason:
### Steps
- [ ] Functional flow: login with limited permissions and verify create/update/delete/test controls are disabled.
- [ ] Functional flow: attempt a restricted action and verify the UI blocks or responds with safe error messaging.
- [ ] Console check: verify no stack traces or sensitive data leak to console.
- [ ] Network/API check: verify forbidden responses are handled and do not crash the UI.
- [ ] Expected result verification: confirm warning text reflects missing permissions.
