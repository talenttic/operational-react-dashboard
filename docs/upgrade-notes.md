# Upgrade Notes And Extension Contract Policy

## Purpose

This document defines how core template updates remain compatible with project-owned extensions in `custom/*`.

## Extension Contract Version

- Current extension contract version: `1.0.0`
- Minimum supported extension contract version: `1.0.0`
- Deprecation window: `90 days`

Runtime source of truth:
- `GET /extensions/contracts`
- `packages/shared/src/extensions.ts`

## Change Types

1. Patch (`x.y.Z`)
- Backward-compatible fixes.
- No extension API/contract break.

2. Minor (`x.Y.z`)
- Backward-compatible extension features.
- New optional fields/behaviors allowed.

3. Major (`X.y.z`)
- Breaking extension contract changes.
- Requires migration notes and compatibility callouts.

## Deprecation Policy

1. Mark deprecated fields/endpoints in release notes and changelog.
2. Keep deprecated behavior for at least `90 days`.
3. Include replacement path and migration examples.
4. Remove only in a major version release.

## Required Release Notes Content

Every release touching extension behavior must include:

1. Impacted contract surface (API route, plugin definition, shared type).
2. Compatibility status (`compatible`, `deprecated`, `breaking`).
3. Required actions for custom code owners.
4. Target removal date for deprecations.

## Upgrade Checklist (Per Pull)

1. Pull/rebase core updates.
2. Run `npm run typecheck`.
3. Run `npm run build`.
4. Run API and web tests.
5. Verify custom plugins in `apps/*/src/custom/*`.
6. Review `CHANGELOG.md` and this file for contract-impacting changes.
