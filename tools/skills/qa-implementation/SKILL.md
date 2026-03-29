---
name: qa-implementation
description: "Use when implementing or changing product features and you need QA artifacts generated consistently: manual markdown suites in docs/qa-cases, Playwright test scaffolds, required data-testid hooks, and POM-first test structure."
---

# QA Implementation

## Overview
This skill standardizes feature-delivery QA outputs so each implementation ships with manual test cases and automation-ready scaffolds.
Use it whenever a feature, workflow, or UI interaction is added or changed.

## Trigger Conditions
Use this skill when the request includes any of the following:
- "implement feature" + need testing coverage
- "generate test cases" / "manual checklist" / "playwright tests"
- "add data-testid" / "fix flaky selectors" / "POM"
- "prepare QA before merge/release"

## Required Inputs
Collect these before generating artifacts:
1. Feature name and route(s)
2. User roles affected
3. Success criteria and failure criteria
4. Backend/API dependencies (if any)
5. Risk type: `ui_functional|integration_e2e|visual_regression|accessibility|security`

If any input is missing, infer with conservative defaults and document assumptions.

## Output Contract
For each feature, produce all of the following.

1. Manual suite markdown
- Path: `docs/qa-cases/YYYY-MM-DD__<feature-slug>.md`
- Include:
  - suite header metadata (`feature`, `date`)
  - case sections `## [case-key] Title`
  - required lines: `Use Case`, `Expected`, `Priority`, `Status`
  - steps under `### Steps` using checklist lines `- [ ] ...`
  - instruction coverage in steps: functional flow, console check, network/API check, expected-result verification

2. Playwright scaffolds (when automation is requested)
- Spec file under `e2e/ui/tests/...`
- POM file under `e2e/ui/pages/...`
- Use stable selectors (`getByTestId`) by default.
- Avoid text-only selectors for navigational or primary actions.

3. UI testability hooks
- Add `data-testid` to changed UI controls/states used by tests.
- Naming format: `<area>-<feature>-<element>` in kebab-case.

4. Developer note (short)
- List created/updated files
- List assumptions
- List follow-up risks not covered

## Guardrails
- Prefer POM-first structure for UI flows.
- Keep tests deterministic (no arbitrary timeouts unless justified).
- Keep manual and automated artifacts aligned to the same acceptance criteria.
- Do not generate broad snapshots as primary assertions; assert outcomes and behavior.
- When fixing flaky tests, prioritize selector stability and explicit waits on target state.

## Workflow
1. Determine feature slug and date.
2. Generate markdown suite in `docs/qa-cases`.
3. If UI touched, add `data-testid` hooks in app code.
4. Generate or update Playwright POM + spec.
5. Run relevant typecheck/tests if available.
6. Report artifacts and any validation failures.

## Quality Checklist
Before finishing, verify:
- Manual markdown file exists and passes schema expectations.
- Each case has `Use Case`, `Expected`, and checklist steps.
- Steps include console/network verification.
- Test selectors rely on `data-testid` for key actions.
- POM encapsulates locators and actions.

## References
- Manual case format: `references/manual-case-template.md`
