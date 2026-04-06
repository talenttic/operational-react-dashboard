# AI Discovery Studio for Enterprise Automation (Private)

This document is the authoritative plan for Discovery Studio inside the dashboard. Proprietary strategy details remain in the private repository, but this file tracks delivery scope and implementation checklists for shared work.

## Collaboration, Security, and Activity Plan (Additions)

### Client Collaboration
- [x] Client invite admin settings panel (invite)
- [x] Client roles: `owner`, `collaborator`, `viewer`
- [x] Invite link scoped by session + collaborator role
- [x] Client list view: show current collaborators and access level
- [x] Allow client owner to invite collaborators by email
- [x] Allow client owner to remove collaborators

### Per-Step Commenting
- [x] Comments on each manual step (not just session-level comments)
- [x] Comments on decisions
- [x] Comments on trigger entries
- [x] Chat-style threaded comments (inline replies per comment)
- [x] Comments visible to internal + client collaborators (based on role)

### Logging and Audit (via logging plugin)
- [x] Log every invite creation, revoke, accept, and expiry
- [x] Log collaborator add/remove and role changes
- [x] Log comment creation/edit/delete (per-step and decision)
- [x] Log session edits and auto-save changes (sampled)
- [x] Log invite access attempts (IP + UA + token)

### Public Invite Security (Phase 1)
- [x] Email verification code on first access
- [x] Rate limiting per token + IP
- [x] Access logging per attempt
- [x] Short-lived access token after verification

### Deliverables
- [x] Admin settings UI for collaboration controls
- [x] Client collaborator invite UX (email verification flow)
- [x] Comment system by step/decision/trigger
- [x] Audit log entries integrated with existing logging/audit UI

## Updated UX Plan (Ease of Use)

### Capture First, Model Later
- Focus each session on **one process** at a time
- Capture in a single direction: Start → Steps → Decisions → Outputs
- Only show visual mapping after capture is complete

### Process Focus Selector
- Suggested teams: Support, Sales, Marketing, Operations, Finance, HR, IT, Customer Success
- Always include “Other” with a custom description input
- Allow multi-select teams with a required primary owner when more than one team is selected
- Provide an auto-assign primary owner toggle for faster setup

## Admin + Invite Access Plan (New)

### Invite Access Reliability
- Handle invite rate-limits explicitly (429) with a friendly wait + retry UI
- Ensure verification flow never blocks legitimate invitees indefinitely

### Resume-First Client Flow
- If no sessions are available on the invite, show a **Resume/Waiting Room** page
- The page should clearly state eligibility and next steps
- Invitee should not be able to create sessions unless admin settings allow it

### Admin-Controlled Session Creation
- Add an admin setting: **Allow clients to create new sessions** (default: OFF)
- Default behavior: clients can only resume sessions created in the admin dashboard

### Admin Copyable Verification Code
- In the admin dashboard, show the current verification code (length configurable; default 6-digit)
- Provide a **Copy code** button for the admin to share securely

## Implementation Checklist (New)

### Client Resume/Waiting Room
- [x] If invite has no sessions, show Resume/Waiting Room UI
- [x] Provide status text: eligible + waiting for admin to start session

### Admin Settings
- [x] Add “Allow client session creation” toggle (default OFF)
- [x] Enforce toggle in invite flow UI (disable Create Session)
- [x] Add verification policy controls (code length, max attempts, lock duration)

### Invite Verification Support
- [x] Expose active verification code in admin settings panel (length configurable)
- [x] Copy-to-clipboard control
- [x] Handle 429 responses with retry guidance and countdown

### Manual Step Capture (One Step at a Time)
- Each step includes: action title, description, actor, systems used
- Each step captures: who receives it (team + Other)
- Each step captures approvals (required + approver role)
- Each step captures outputs (created by + approval per output)
- Each step captures decisions (IF / THEN) and step-level pain points
- “Add New Step” action explicitly creates the next step

### Outputs & Approvals Summary
- Aggregate outputs from all steps
- Allow additional outputs not tied to a step

### Pain Points Summary
- Aggregate pain points from each step
- Allow additional overall pain points

### Final Submit
- Provide a “Submit Discovery” action to mark the session ready for review

## Implementation Checklist (Current)

### Manual Steps
- [x] Per-step approval capture (required + approver)
- [x] Per-step outputs with created-by and approval metadata
- [x] Per-step pain point capture (multi-entry)
- [x] Add New Step action (explicitly creates next step)

### Summary Sections
- [x] Outputs summary includes step outputs + additional outputs
- [x] Pain points summary includes step pain points + additional pain points

### Submission
- [x] Submit Discovery action (status -> review)

## Collaboration + Resume Enhancements (Requested)

### Session‑Scoped Collaboration on Public Route
- [x] Collaboration settings live inside each session (not global)
- [x] First invitee is session owner
- [x] Owner can invite collaborators (email + role)
- [x] Optional toggle: collaborators can invite others
- [x] Each collaborator has a password/code gate + session‑scoped access token
- [x] Show collaborator list with role, status, last active, and access log
- [x] Full audit log for invite creation, access, revoke, role changes

### Public Route Resume + Status
- [x] Invite route lists resumable sessions with status and last update
- [x] “Resume” button per session
- [x] Client sees admin‑provided notes (architecture plan, implementation plan, decisions)
- [x] Client sees any status changes set by internal team

### Internal Discovery Workbench
- [x] Internal dashboard view to work directly on discovery data
- [x] Per‑step “How we will automate this” notes
- [x] Ability to mark each step: manual vs automated vs partially automated
- [x] Attach proposed tool/connector per step (n8n, email, CRM, etc.)

### AI Assistance (Optional)
- [x] AI suggestions for step automation mapping
- [x] AI summary of decisions and pain points
- [x] AI proposed workflow draft (non‑binding)

### Comments
- [x] Threaded comments everywhere (session, step, decision, trigger)
- [x] Comment threads visible to all session collaborators

## Public Access UX + Privacy Plan (New)

### Goals
- Provide a discovery-specific logout experience on public invite routes.
- Clarify data privacy, GDPR posture, and NDA coverage for invitees.
- Keep public access flows clear and separate from internal admin auth.

### Experience Decisions (To Implement)
- Discovery public route uses a dedicated logout path (not the main admin logout).
- Discovery public route uses a dedicated login or entry page (or the sessions list acts as the “login” landing).
- Add a privacy + data protection page that is reachable from all discovery public screens.
- Privacy page explains:
  - Data privacy / NDA coverage (if already signed, it applies here).
  - Hosting region and applicable regulations (e.g., GDPR for Germany).
  - Clear non-legal summary plus a link to the formal policy if needed.

### Implementation Checklist (New)

#### Backend
- [x] Add dedicated public discovery logout endpoint (invalidate invite access token + cookie).
- [x] Confirm discovery sessions list serves as the public entry (no separate endpoint).
- [x] Add privacy policy content source (static page content).
- [x] Add admin-only endpoint to generate a verification code without email.

#### Frontend
- [x] Create discovery-specific logout route/page for invite users.
- [x] Decide and implement discovery-specific login/entry UX:
- [x] Option B: discovery sessions list doubles as entry with access validation.
- [x] Add privacy + data protection page for discovery invite flows.
- [x] Add footer/header links to privacy page on all discovery public screens.
- [x] Add admin “Generate code” action in the verification code panel.

#### Content
- [x] Draft concise privacy + data protection copy for invitees.
- [x] Include NDA coverage statement and hosting region (Germany) GDPR note.
- [x] Add a disclaimer that this is not legal advice.

#### Tests
- [ ] UI tests: logout clears access and returns to discovery entry page.
- [ ] UI tests: privacy page reachable from invite flow and renders content.
- [ ] UI tests: admin can generate a verification code without email.

## Implementation Plan (Detailed)

This section expands the remaining work into concrete steps across backend, frontend, data model, and testing. It is ordered to reduce rework and unblock downstream features.

### Phase 1: Access + Invite Reliability

#### Backend
- [ ] Add admin setting `discovery.allow_client_session_creation` (default `false`) in config storage and runtime config.
- [ ] Enforce toggle in invite session creation endpoints: return `403` when disabled for invite-based creation.
- [ ] Expose active invite verification code (admin-only, short-lived) via `GET /plugin/discovery-studio/invites/:id/verification-code`.
- [ ] Add rate-limit handling for invite verification endpoints; return structured `429` with `retryAfterSeconds`.

#### Frontend
- [ ] Add admin toggle in Discovery Studio settings panel for "Allow client session creation".
- [ ] Disable invite-side "Create Session" CTA when toggle is off (and show reason).
- [ ] Admin: show active verification code (configurable length) + copy to clipboard.
- [ ] Invite: handle `429` responses with countdown + retry.
- [ ] Invite: "Resume/Waiting Room" page when no sessions exist.

#### Data + Logging
- [ ] Log invite verification failures (including `429`) and refresh attempts with IP + UA.
- [ ] Track access token usage and last-used timestamp on every invite access.

#### Tests
- [ ] API tests: toggle enforcement for invite session creation.
- [ ] API tests: verification code exposure is admin-only and masked after expiry.
- [ ] UI tests: waiting room state and `429` retry UI.

### Phase 2: Public Route Resume + Status

#### Backend
- [ ] Extend invite read endpoint to include resumable sessions with `status`, `updated_at`, and `client_notes`.
- [ ] Add session-level `client_notes` and `client_status` fields to `discovery_sessions`.

#### Frontend
- [ ] Invite route lists resumable sessions with status and last update.
- [ ] Resume button per session and status badge.
- [ ] Display admin-provided notes and status changes for invitee.

#### Tests
- [ ] API tests: invite read payload includes resumable sessions for valid token.
- [ ] UI tests: resume list renders with status + last update.

### Phase 3: Session-Scoped Collaboration (Public Route)

#### Backend
- [ ] Move collaboration settings to session scope; extend invites table with `session_id` ownership rules.
- [ ] First invitee becomes session owner; enforce role for invite-generated access tokens.
- [ ] Add `collaborator_can_invite` boolean on session or per-invite.
- [ ] Ensure session-scoped access tokens are validated per session.
- [ ] Expose collaborator list with role, status, last active, access log summary.
- [ ] Emit audit logs for invite create/access/revoke/role changes at session scope.

#### Frontend
- [ ] Session-level collaboration panel for owners.
- [ ] Collaborator list shows role, status, last active, access log link.
- [ ] Optional toggle: collaborators can invite others.
- [ ] Enforce role-based access for invite management on public route.

#### Tests
- [ ] API tests: session-scoped access token validation and role enforcement.
- [ ] UI tests: collaborator management visibility per role.

### Phase 4: Internal Discovery Workbench

#### Backend
- [x] Add per-step automation fields: `automation_notes`, `automation_type`, `automation_tool`.
- [ ] Store tool/connector metadata (name, category, optional config link).

#### Frontend
- [x] Internal dashboard view to edit discovery data.
- [x] Per-step automation notes editor.
- [x] Step classification controls: manual / automated / partially automated.
- [x] Tool/connector selector per step.

#### Tests
- [x] API tests: save/retrieve automation fields.
- [x] UI tests: edit + persist workbench fields.

### Phase 5: AI Assistance (Optional)

#### Backend
- [x] Add non-blocking AI suggestion endpoints (behind feature flag).
- [x] Store AI output separately from canonical discovery data.

#### Frontend
- [x] "Suggest automations" action per step (non-binding).
- [x] AI summary for decisions and pain points.
- [x] AI draft workflow view with accept/ignore controls.

#### Tests
- [x] Contract tests for AI endpoints and feature flag behavior.

### Phase 6: Comments Everywhere

#### Backend
- [x] Ensure threaded comments support target types: session, step, decision, trigger.
- [x] Validate role-based access to comment threads for all collaborators.
- [x] Log comment create/edit/delete with target metadata.

#### Frontend
- [x] Threaded comment UI for all targets.
- [x] Unified comment panel filtering by target type.

#### Tests
- [x] API tests: comment CRUD for each target type.
- [x] UI tests: thread rendering + permissions.
