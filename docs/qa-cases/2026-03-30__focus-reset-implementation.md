# Focus Reset Implementation - Manual QA Suite
feature: focus-reset-implementation
date: 2026-03-30

**Tester**: _______________  
**Status**: not_started

---

## [scope-definition] Template Scope and Non-Goals Definition

- Priority: high
- Status: not_started
- Use Case: Verify that template scope is clearly defined and non-goals are documented.
- Expected: Scope document exists and clearly separates core template from solution packs.

### Steps
- [ ] Open `/docs/scope.md` file
- [ ] Verify "Template Scope" section lists all core capabilities (auth, RBAC, audit, config, plugins)
- [ ] Verify "Non-Goals" section lists excluded items (vertical workflows, vendor integrations, business logic)
- [ ] Verify "Boundary Clarifications" section explains core vs plugins separation
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify scope document is complete and professional

---

## [personas-definition] Personas Definition

- Priority: high
- Status: not_started
- Use Case: Verify that all three personas are defined with permissions, responsibilities, and goals.
- Expected: Personas document exists with Platform Admin, Operator, and Developer personas.

### Steps
- [ ] Open `/docs/personas.md` file
- [ ] Verify Platform Admin persona is defined with permissions and goals
- [ ] Verify Operator persona is defined with permissions and goals
- [ ] Verify Developer persona is defined with permissions and goals
- [ ] Verify "Persona Interactions" section explains relationships
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify personas are comprehensive and professional

---

## [quick-start-guide] Quick Start Guide

- Priority: high
- Status: not_started
- Use Case: Verify that quick-start guide exists and is under 10 minutes.
- Expected: Quick-start guide provides clear setup instructions.

### Steps
- [ ] Open `/docs/quick-start.md` file
- [ ] Verify "Quick Start (5 Minutes)" section exists
- [ ] Verify step-by-step instructions are clear
- [ ] Verify prerequisites are documented
- [ ] Verify troubleshooting section exists
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify guide is complete and professional

---

## [support-matrix] Support Matrix

- Priority: high
- Status: not_started
- Use Case: Verify that support matrix defines all supported platforms and versions.
- Expected: Support matrix document exists with clear compatibility boundaries.

### Steps
- [ ] Open `/docs/support-matrix.md` file
- [ ] Verify Node.js versions are defined (v18.x, v20.x)
- [ ] Verify database providers are defined (SQLite, PostgreSQL)
- [ ] Verify auth providers are defined (Direct, OIDC, SAML)
- [ ] Verify browsers are defined (Chrome, Firefox, Safari, Edge)
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify support matrix is complete and professional

---

## [mvp-criteria] MVP Success Criteria

- Priority: high
- Status: not_started
- Use Case: Verify that MVP success criteria are defined and measurable.
- Expected: MVP criteria document exists with clear success metrics.

### Steps
- [ ] Open `/docs/mvp-criteria.md` file
- [ ] Verify "Quick Setup (< 10 Minutes)" criterion exists
- [ ] Verify "Auth and RBAC Enforcement" criterion exists
- [ ] Verify "Branding Customization" criterion exists
- [ ] Verify "Custom Extension Path" criterion exists
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify MVP criteria are measurable and professional

---

## [agent-md] AGENT.md Rules and Standards

- Priority: high
- Status: not_started
- Use Case: Verify that AGENT.md exists with file size limits and coding standards.
- Expected: AGENT.md provides comprehensive development guidelines.

### Steps
- [ ] Open `/AGENT.md` file
- [ ] Verify "File Size Limits" section exists (500 lines max)
- [ ] Verify "Coding Standards" section exists
- [ ] Verify "Plugin Architecture Standards" section exists
- [ ] Verify "Forbidden Patterns" section exists
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify AGENT.md is complete and professional

---

## [plugin-distribution-architecture] Plugin Distribution Architecture

- Priority: high
- Status: not_started
- Use Case: Verify that plugin distribution architecture is documented.
- Expected: Architecture document explains core vs plugins separation.

### Steps
- [ ] Open `/docs/plugin-distribution-architecture.md` file
- [ ] Verify "Architecture Overview" section exists
- [ ] Verify "Installation Methods" section lists all 5 methods
- [ ] Verify "Plugin Package Structure" section exists
- [ ] Verify "Migration Guide" section exists
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify architecture document is complete and professional

---

## [stakeholder-docs] Stakeholder Documentation

- Priority: high
- Status: not_started
- Use Case: Verify that stakeholder docs page is professional and comprehensive.
- Expected: Stakeholder docs page displays all 12 sections.

### Steps
- [ ] Navigate to `/stakeholder-docs` in the browser
- [ ] Verify "Executive Summary" section is displayed
- [ ] Verify "Architecture Overview" section is displayed
- [ ] Verify "Security & Compliance" section is displayed
- [ ] Verify "Deployment & Operations" section is displayed
- [ ] Verify "Plugin Ecosystem" section is displayed
- [ ] Verify "Integration Guide" section is displayed
- [ ] Verify "Performance & Scalability" section is displayed
- [ ] Verify "Support & Maintenance" section is displayed
- [ ] Verify "Roadmap & Future" section is displayed
- [ ] Verify "Contact & Resources" section is displayed
- [ ] Verify "Documentation and QA Coverage" section is displayed
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify page loads without errors
- [ ] Verify all sections are readable and professional

---

## [qa-runner-plugin] QA Runner Plugin

- Priority: high
- Status: not_started
- Use Case: Verify that QA Runner plugin is registered and accessible.
- Expected: QA Runner plugin appears in navigation and is accessible.

### Steps
- [ ] Navigate to `/qa` in the browser
- [ ] Verify "QA Runner" page loads
- [ ] Verify "Manual Mode" button is displayed
- [ ] Verify "AI Mode" button is displayed
- [ ] Click "Manual Mode" button
- [ ] Verify mode switches to Manual
- [ ] Click "AI Mode" button
- [ ] Verify mode switches to AI
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify page loads without errors
- [ ] Verify plugin is accessible from navigation

---

## [plugin-registry] Plugin Registry

- Priority: medium
- Status: not_started
- Use Case: Verify that QA Runner plugin is registered in the plugin system.
- Expected: QA Runner plugin appears in system plugins list.

### Steps
- [ ] Navigate to `/system/plugins` in the browser
- [ ] Verify "QA Runner" plugin appears in the list
- [ ] Verify plugin status is "active"
- [ ] Verify plugin description is displayed
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify plugin can be toggled active/inactive

---

## [testing-plugin-conversion-plan] Testing Plugin Conversion Plan

- Priority: medium
- Status: not_started
- Use Case: Verify that testing plugin conversion plan is documented.
- Expected: Conversion plan exists with clear implementation steps.

### Steps
- [ ] Open `/docs/testing-plugin-conversion-plan.md` file
- [ ] Verify "Current State Analysis" section exists
- [ ] Verify "Plugin Conversion Plan" section exists
- [ ] Verify "Implementation Steps" section exists with 8 weeks
- [ ] Verify "Benefits" section exists
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify conversion plan is complete and professional

---

## [checklist-v2] Focus Reset Checklist

- Priority: high
- Status: not_started
- Use Case: Verify that checklist v2 exists with all phases and QA sections.
- Expected: Checklist v2 provides comprehensive implementation roadmap.

### Steps
- [ ] Open `/docs/checklist_v2.md` file
- [ ] Verify "Phase 0: Product Definition" section exists
- [ ] Verify "Phase 1: Core Template Foundation" section exists
- [ ] Verify "Phase 2: Solution Pack Standards" section exists
- [ ] Verify "Phase 3: ARC Solution Pack" section exists
- [ ] Verify "Phase 4: Interop Layer" section exists
- [ ] Verify "Phase 5: Template Release" section exists
- [ ] Verify QA Testing sections exist for each phase
- [ ] Verify browser console has no errors
- [ ] Verify network/API requests succeed (check Network tab for failed requests)
- [ ] Verify checklist is complete and professional

