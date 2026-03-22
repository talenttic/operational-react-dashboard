# Changelog

All notable changes to this template are documented in this file.

## [Unreleased]

### Added
- CI guardrail to block direct edits under `apps/*/src/core/*`.
- Activity audit trail endpoint and auth/admin activity logging.
- Extension contract endpoint: `GET /extensions/contracts`.
- Extension contract versioning constants in shared package.
- Upgrade policy documentation in `docs/upgrade-notes.md`.
- Template mode toggles (`TEMPLATE_MODE`, `VITE_TEMPLATE_MODE`) to disable bundled sample custom plugins by default.
- Starter pack guide (`docs/starter-packs.md`) for Direct/OIDC/SAML setup.
- Clone/configure/deploy guide (`docs/clone-configure-deploy.md`).
- Release runbook (`docs/release-v1.md`) and release helper scripts (`release:check`, `release:tag`).

### Contract Notes
- Extension contract version: `1.0.0`
- Minimum supported: `1.0.0`
- Deprecation window: `90 days`
- Compatibility: `compatible`
