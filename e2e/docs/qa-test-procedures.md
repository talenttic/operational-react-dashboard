# QA Test Procedures - Refine React Dashboard

This document provides step-by-step testing procedures for QA testers. Each section includes manual UI testing steps and expected results.

## Table of Contents
1. [Authentication Testing](#1-authentication-testing)
2. [Dashboard Testing](#2-dashboard-testing)
3. [RBAC Testing](#3-rbac-testing)
4. [Settings Testing](#4-settings-testing)
5. [Logs Testing](#5-logs-testing)
6. [Plugin Testing](#6-plugin-testing)

---

## 1. Authentication Testing

### 1.1 Direct Login Flow

**Objective:** Verify users can login with email and password

**Prerequisites:**
- Application is running
- User has valid credentials

**Steps:**
1. Navigate to the login page (`/login`)
2. Verify the login form is displayed with:
   - Email input field
   - Password input field
   - "Sign in with Direct Login" button
3. Enter valid email: `admin@enterprise.local`
4. Enter valid password: `admin123!`
5. Click "Sign in with Direct Login"
6. Verify redirect to dashboard (`/`)
7. Verify user information is displayed in the header

**Expected Results:**
- Login form displays correctly
- User is authenticated successfully
- Redirect to dashboard occurs
- User session is established

**Pass/Fail Criteria:**
- ✅ PASS: User successfully logs in and reaches dashboard
- ❌ FAIL: Error message displayed or user cannot login

---

### 1.2 Invalid Login Flow

**Objective:** Verify system rejects invalid credentials

**Steps:**
1. Navigate to login page
2. Enter valid email: `admin@enterprise.local`
3. Enter invalid password: `wrong-password`
4. Click "Sign in with Direct Login"
5. Verify error message is displayed
6. Verify user remains on login page

**Expected Results:**
- Error message: "Invalid credentials"
- User remains on login page
- No session is created

---

### 1.3 Logout Flow

**Objective:** Verify users can logout successfully

**Steps:**
1. Login with valid credentials
2. Locate logout button in header/navigation
3. Click logout button
4. Verify redirect to login page
5. Try to access protected page (dashboard)
6. Verify redirect back to login page

**Expected Results:**
- User is logged out
- Session is cleared
- Protected pages are not accessible

---

### 1.4 SSO Buttons Display

**Objective:** Verify SSO options are displayed when enabled

**Steps:**
1. Navigate to login page
2. Verify "Continue with OIDC" button is visible
3. Verify "Continue with SAML" button is visible
4. Click OIDC button
5. Verify SSO flow initiates (redirect or popup)

**Expected Results:**
- SSO buttons are visible
- Clicking buttons initiates SSO flow

---

## 2. Dashboard Testing

### 2.1 Dashboard Load

**Objective:** Verify dashboard loads correctly for authenticated users

**Steps:**
1. Login as admin user
2. Verify dashboard page loads
3. Verify "Operations Home" header is displayed
4. Verify KPI cards are visible:
   - Failed Automations
   - Webhook Failures
   - Security/Admin Failures
   - Active Sessions
5. Verify time range selector is present (24h, 7d, 30d)
6. Verify view mode toggle is present (Operations, Security, Delivery)

**Expected Results:**
- Dashboard loads without errors
- All KPI cards display values
- Time range and view mode controls are functional

---

### 2.2 Time Range Selection

**Objective:** Verify time range filter works correctly

**Steps:**
1. On dashboard, click "24h" button
2. Verify data updates to show last 24 hours
3. Click "7d" button
4. Verify data updates to show last 7 days
5. Click "30d" button
6. Verify data updates to show last 30 days

**Expected Results:**
- KPI values change based on selected range
- Recent activity table updates
- No errors occur

---

### 2.3 View Mode Toggle

**Objective:** Verify view mode switching works

**Steps:**
1. Click "Operations" button
2. Verify Operational Modules table is visible
3. Click "Security" button
4. Verify Security Queue is displayed
5. Verify Operational Modules table is hidden
6. Click "Delivery" button
7. Verify Delivery Queue is displayed

**Expected Results:**
- View changes correctly
- Appropriate content displays for each mode
- No errors occur

---

### 2.4 Quick Actions

**Objective:** Verify quick action links work correctly

**Steps:**
1. Locate "Quick Actions" section
2. Click "Settings" link
3. Verify navigation to `/settings`
4. Return to dashboard
5. Click "Admin" link
6. Verify navigation to `/admin`
7. Return to dashboard
8. Click "RBAC" link
9. Verify navigation to `/admin/rbac`

**Expected Results:**
- All quick action links are visible (based on permissions)
- Links navigate to correct pages
- No broken links

---

### 2.5 Recent Activity Table

**Objective:** Verify activity table displays correctly

**Steps:**
1. Scroll to "Recent Activity" section
2. Verify table headers are present:
   - Time
   - Type
   - Action/Path
   - Actor/Method
   - Status
3. Verify activity entries are displayed
4. Verify status indicators (success/failure) are color-coded

**Expected Results:**
- Table displays correctly
- Data is readable
- Status colors are appropriate (green for success, red for failure)

---

## 3. RBAC Testing

### 3.1 Roles Management

**Objective:** Verify role CRUD operations work correctly

**Steps:**
1. Navigate to `/admin/rbac`
2. Verify roles list is displayed
3. Click "Create Role" button
4. Enter role name: "Test Role"
5. Enter description: "Test role description"
6. Click save/submit
7. Verify new role appears in list
8. Click edit button for the new role
9. Modify description
10. Save changes
11. Verify changes are saved
12. Click delete button for the role
13. Confirm deletion
14. Verify role is removed from list

**Expected Results:**
- Role is created successfully
- Role can be edited
- Role can be deleted
- Changes persist

---

### 3.2 Permission Assignment

**Objective:** Verify permissions can be assigned to roles

**Steps:**
1. Navigate to `/admin/rbac`
2. Select a role (e.g., "Test Role")
3. Navigate to permissions section
4. Toggle "logs:list" permission ON
5. Toggle "settings:list" permission ON
6. Save changes
7. Verify permissions are saved
8. Toggle "logs:list" permission OFF
9. Save changes
10. Verify permission is removed

**Expected Results:**
- Permissions can be toggled
- Changes are saved correctly
- Permission list updates

---

### 3.3 User Role Assignment

**Objective:** Verify roles can be assigned to users

**Steps:**
1. Navigate to user management section
2. Select a user
3. View current role assignments
4. Add "Test Role" to user
5. Save changes
6. Verify role is assigned
7. Remove "Test Role" from user
8. Save changes
9. Verify role is removed

**Expected Results:**
- Roles can be assigned to users
- Roles can be removed from users
- Changes persist

---

## 4. Settings Testing

### 4.1 Configuration Display

**Objective:** Verify settings page displays current configuration

**Steps:**
1. Navigate to `/settings`
2. Verify configuration sections are displayed
3. Verify current values are shown
4. Verify configuration source indicator (env/db)

**Expected Results:**
- Settings page loads
- Current configuration is displayed
- Source is indicated

---

### 4.2 Configuration Update

**Objective:** Verify configuration can be updated

**Steps:**
1. Navigate to `/settings`
2. Modify a setting value (e.g., app name)
3. Save changes
4. Verify success message
5. Refresh page
6. Verify new value persists

**Expected Results:**
- Settings can be modified
- Changes are saved
- Changes persist after refresh

---

### 4.3 Configuration Export/Import

**Objective:** Verify config export and import work

**Steps:**
1. Navigate to `/settings`
2. Click "Export Configuration"
3. Verify JSON file is downloaded
4. Modify a setting
5. Save changes
6. Click "Import Configuration"
7. Select previously exported file
8. Verify configuration is restored

**Expected Results:**
- Export downloads valid JSON
- Import restores configuration
- No data loss

---

## 5. Logs Testing

### 5.1 Logs Display

**Objective:** Verify logs page displays log entries

**Steps:**
1. Navigate to `/logs`
2. Verify log table is displayed
3. Verify columns are present:
   - Timestamp
   - Level
   - Direction
   - Method
   - Path
   - Status Code
   - Actor
4. Verify log entries are visible

**Expected Results:**
- Logs page loads
- Table displays correctly
- Log entries are readable

---

### 5.2 Log Filtering

**Objective:** Verify log filtering works

**Steps:**
1. On logs page, select level filter: "error"
2. Verify only error logs are displayed
3. Clear filter
4. Select direction filter: "in"
5. Verify only incoming requests are displayed
6. Enter path filter: "/auth"
7. Verify only auth-related logs are displayed
8. Clear all filters
9. Verify all logs are displayed again

**Expected Results:**
- Filters work correctly
- Results update immediately
- Filters can be cleared

---

### 5.3 Log Export

**Objective:** Verify logs can be exported

**Steps:**
1. Navigate to logs page
2. Apply some filters
3. Click "Export" button
4. Select JSON format
5. Verify file downloads
6. Click "Export" button again
7. Select CSV format
8. Verify file downloads

**Expected Results:**
- Export works for both formats
- Downloaded files contain filtered data
- Files are valid format

---

## 6. Plugin Testing

### 6.1 Automations Plugin

**Objective:** Verify automations plugin functionality

**Steps:**
1. Navigate to `/automations`
2. Verify job list is displayed
3. Click "Create Job" button
4. Enter job name: "Test Automation"
5. Configure schedule (e.g., hourly)
6. Select action type
7. Save job
8. Verify job appears in list
9. Toggle job enabled/disabled
10. Click "Run Now" button
11. Verify job execution status

**Expected Results:**
- Job list displays
- Jobs can be created
- Jobs can be enabled/disabled
- Manual execution works

---

### 6.2 Incident Management Plugin

**Objective:** Verify incident management functionality

**Steps:**
1. Navigate to `/plugins/incident-management`
2. Verify incident list is displayed
3. Click "Create Incident" button
4. Enter title: "Test Incident"
5. Enter description: "Test incident description"
6. Select severity: "high"
7. Save incident
8. Verify incident appears in list
9. Click on incident to view details
10. Update status to "investigating"
11. Add a comment
12. Assign incident to a user
13. Verify all changes are saved

**Expected Results:**
- Incidents can be created
- Incidents can be updated
- Comments can be added
- Assignments work
- Status changes are tracked

---

### 6.3 Approval Workflows Plugin

**Objective:** Verify approval workflow functionality

**Steps:**
1. Navigate to `/plugins/approval-workflows`
2. Verify workflow list is displayed
3. Click "Create Workflow" button
4. Enter workflow name: "Test Approval"
5. Add approval steps
6. Configure approvers
7. Save workflow
8. Submit a test approval request
9. Login as approver
10. Approve or reject request
11. Verify status updates

**Expected Results:**
- Workflows can be created
- Approval steps work
- Approvers can approve/reject
- Status updates correctly

---

### 6.4 Policy Engine Plugin

**Objective:** Verify policy engine functionality

**Steps:**
1. Navigate to `/plugins/policy-engine`
2. Verify policy list is displayed
3. Click "Create Policy" button
4. Enter policy name: "Test Policy"
5. Configure policy rules
6. Set policy gates
7. Save policy
8. Test policy evaluation
9. Enable/disable policy
10. Verify policy enforcement

**Expected Results:**
- Policies can be created
- Rules can be configured
- Evaluation works
- Policies can be toggled

---

### 6.5 Webhooks Plugin

**Objective:** Verify webhook functionality

**Steps:**
1. Navigate to `/plugins/webhooks`
2. Verify endpoint list is displayed
3. Click "Add Endpoint" button
4. Enter endpoint URL: `https://example.com/webhook`
5. Select event types to subscribe
6. Save endpoint
7. Verify endpoint appears in list
8. Trigger a test event
9. Check delivery history
10. Verify delivery status

**Expected Results:**
- Endpoints can be created
- Events are delivered
- Delivery history is tracked
- Status is recorded

---

### 6.6 Notifications Plugin

**Objective:** Verify notification functionality

**Steps:**
1. Navigate to `/plugins/notifications`
2. Verify notification rules list
3. Click "Create Rule" button
4. Configure notification conditions
5. Select notification channels
6. Save rule
7. Trigger test notification
8. Verify notification is sent
9. Check notification history

**Expected Results:**
- Rules can be created
- Notifications are sent
- History is tracked

---

### 6.7 Retention Plugin

**Objective:** Verify retention policy functionality

**Steps:**
1. Navigate to `/plugins/retention`
2. Verify retention policies list
3. Click "Create Policy" button
4. Configure retention rules (e.g., 30 days)
5. Save policy
6. Click "Dry Run" button
7. Verify preview of data to be purged
8. Click "Execute Purge" button
9. Verify data is purged according to policy

**Expected Results:**
- Policies can be created
- Dry run shows preview
- Purge executes correctly
- Data is removed per policy

---

## Test Execution Checklist

### Pre-Test Setup
- [ ] Application is running (API on port 3001, Web on port 4173)
- [ ] Database is initialized with seed data
- [ ] Test user credentials are available
- [ ] Browser is ready (Chrome/Firefox/Safari)

### Test Execution
- [ ] Authentication tests completed
- [ ] Dashboard tests completed
- [ ] RBAC tests completed
- [ ] Settings tests completed
- [ ] Logs tests completed
- [ ] Plugin tests completed

### Post-Test
- [ ] All test results documented
- [ ] Bugs reported with steps to reproduce
- [ ] Screenshots captured for failures
- [ ] Test summary report created

---

## Bug Reporting Template

When reporting bugs, include:

1. **Title:** Brief description of the issue
2. **Steps to Reproduce:**
   - Step 1
   - Step 2
   - Step 3
3. **Expected Result:** What should happen
4. **Actual Result:** What actually happened
5. **Screenshots:** If applicable
6. **Environment:**
   - Browser: Chrome 120
   - OS: Windows 11
   - User Role: Admin
7. **Severity:** Critical/High/Medium/Low

---

## Contact Information

For questions or issues with testing procedures:
- Development Team: [dev-team@company.com]
- QA Lead: [qa-lead@company.com]
- Documentation: [docs/README.md]
