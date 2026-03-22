# Release v1 Runbook

## Preconditions

1. Run quality gates:
```bash
npm run lint
npm run typecheck
npm run test -w @enterprise/api
npm run test -w @enterprise/web
```
2. Ensure changelog/release docs are updated.
3. Ensure git working tree is clean.

## Validate Release Readiness

```bash
npm run release:check
```

## Create Release Tag

Create default `v1` tag:
```bash
npm run release:tag
```

Create explicit semver tag:
```bash
npm run release:tag -- v1.0.0 "Template release v1.0.0"
```

Push tag:
```bash
git push origin v1
# or
git push origin v1.0.0
```

## Post-Tag

1. Create GitHub release from the tag.
2. Copy key notes from `CHANGELOG.md`.
3. Link:
   - `docs/starter-packs.md`
   - `docs/clone-configure-deploy.md`
   - `docs/upgrade-notes.md`
