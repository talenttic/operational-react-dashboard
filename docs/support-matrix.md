# Enterprise Control Plane Template - Support Matrix

**Version**: 1.0  
**Last Updated**: 2026-03-30  
**Status**: Draft - Pending Validation

---

## Executive Summary

This document defines the supported platforms, software versions, and configurations for the Enterprise Control Plane Template. It establishes clear compatibility boundaries and testing requirements.

**Critical Rule**: All supported configurations must be tested in CI before release.

---

## Supported Platforms

### Operating Systems

#### macOS
- **Versions**: macOS 12 (Monterey), macOS 13 (Ventura), macOS 14 (Sonoma)
- **Architecture**: Intel x86_64, Apple Silicon (M1/M2/M3)
- **Status**: ✅ Fully Supported

#### Linux
- **Distributions**: Ubuntu 20.04 LTS, Ubuntu 22.04 LTS, Ubuntu 24.04 LTS
- **Architecture**: x86_64, ARM64
- **Status**: ✅ Fully Supported

#### Windows
- **Versions**: Windows 10, Windows 11
- **Architecture**: x86_64
- **WSL2**: Required for development
- **Status**: ⚠️ Supported via WSL2 only

---

## Supported Software Versions

### Node.js

| Version | Status | Notes |
|---------|--------|-------|
| v18.x LTS | ✅ Fully Supported | Recommended for production |
| v20.x LTS | ✅ Fully Supported | Recommended for development |
| v22.x | ⚠️ Experimental | May have compatibility issues |
| v16.x | ❌ Not Supported | End of Life |
| v14.x | ❌ Not Supported | End of Life |

**Recommendation**: Use Node.js v20.x LTS for development, v18.x LTS for production.

### npm

| Version | Status | Notes |
|---------|--------|-------|
| v10.x | ✅ Fully Supported | Recommended |
| v9.x | ✅ Fully Supported | Minimum required |
| v8.x | ⚠️ Experimental | May have issues |
| v7.x | ❌ Not Supported | Too old |

**Recommendation**: Use npm v10.x or v9.x.

### Git

| Version | Status | Notes |
|---------|--------|-------|
| v2.x | ✅ Fully Supported | Any v2.x version |
| v1.x | ⚠️ Experimental | May have issues |

**Recommendation**: Use Git v2.30 or higher.

---

## Supported Databases

### SQLite

| Version | Status | Notes |
|---------|--------|-------|
| v3.x | ✅ Fully Supported | Default for development |
| v2.x | ❌ Not Supported | Too old |

**Use Case**: Development, testing, small deployments  
**Pros**: No setup required, file-based, zero configuration  
**Cons**: Not suitable for production, limited concurrency

### PostgreSQL

| Version | Status | Notes |
|---------|--------|-------|
| v15.x | ✅ Fully Supported | Recommended for production |
| v14.x | ✅ Fully Supported | Minimum for production |
| v13.x | ⚠️ Experimental | May have compatibility issues |
| v12.x | ❌ Not Supported | End of Life |

**Use Case**: Production, multi-user deployments  
**Pros**: Production-ready, high concurrency, ACID compliant  
**Cons**: Requires setup and maintenance

**Recommendation**: Use PostgreSQL v15.x for production.

---

## Supported Authentication Providers

### Direct Authentication

| Provider | Status | Notes |
|----------|--------|-------|
| Email/Password | ✅ Fully Supported | Default provider |
| Username/Password | ✅ Fully Supported | Alternative to email |

**Use Case**: Simple deployments, development  
**Pros**: No external dependencies, easy setup  
**Cons**: No SSO, manual user management

### OIDC (OpenID Connect)

| Provider | Status | Notes |
|----------|--------|-------|
| Auth0 | ✅ Fully Supported | Tested and validated |
| Okta | ✅ Fully Supported | Tested and validated |
| Azure AD | ✅ Fully Supported | Tested and validated |
| Google | ✅ Fully Supported | Tested and validated |
| Custom OIDC | ⚠️ Experimental | May require configuration |

**Use Case**: Enterprise SSO, multi-provider support  
**Pros**: SSO, centralized user management, industry standard  
**Cons**: Requires external provider setup

### SAML

| Provider | Status | Notes |
|----------|--------|-------|
| Okta | ✅ Fully Supported | Tested and validated |
| Azure AD | ✅ Fully Supported | Tested and validated |
| OneLogin | ✅ Fully Supported | Tested and validated |
| Custom SAML | ⚠️ Experimental | May require configuration |

**Use Case**: Enterprise SSO, legacy systems  
**Pros**: SSO, enterprise integration  
**Cons**: Complex setup, XML-based

---

## Supported Browsers

### Desktop Browsers

| Browser | Version | Status | Notes |
|---------|---------|--------|-------|
| Chrome | v100+ | ✅ Fully Supported | Recommended |
| Firefox | v100+ | ✅ Fully Supported | Recommended |
| Safari | v15+ | ✅ Fully Supported | macOS only |
| Edge | v100+ | ✅ Fully Supported | Windows recommended |

### Mobile Browsers

| Browser | Version | Status | Notes |
|---------|---------|--------|-------|
| Chrome Mobile | v100+ | ✅ Fully Supported | Android |
| Safari Mobile | v15+ | ✅ Fully Supported | iOS |
| Firefox Mobile | v100+ | ⚠️ Experimental | Limited testing |

**Recommendation**: Use Chrome or Firefox for development, test in all supported browsers.

---

## Supported Deployment Environments

### Development

| Environment | Status | Notes |
|-------------|--------|-------|
| Local Machine | ✅ Fully Supported | macOS, Linux, Windows WSL2 |
| Docker | ✅ Fully Supported | Optional for PostgreSQL |
| Codespaces | ⚠️ Experimental | GitHub Codespaces |
| Gitpod | ⚠️ Experimental | Gitpod cloud IDE |

### Staging

| Environment | Status | Notes |
|-------------|--------|-------|
| VPS (DigitalOcean, Linode) | ✅ Fully Supported | Recommended |
| AWS EC2 | ✅ Fully Supported | Production-grade |
| Google Cloud Compute | ✅ Fully Supported | Production-grade |
| Azure VM | ✅ Fully Supported | Production-grade |

### Production

| Environment | Status | Notes |
|-------------|--------|-------|
| VPS (DigitalOcean, Linode) | ✅ Fully Supported | Small-medium scale |
| AWS (EC2, ECS, EKS) | ✅ Fully Supported | Enterprise scale |
| Google Cloud (GCE, GKE) | ✅ Fully Supported | Enterprise scale |
| Azure (VM, AKS) | ✅ Fully Supported | Enterprise scale |
| Heroku | ⚠️ Experimental | May have limitations |
| Railway | ⚠️ Experimental | May have limitations |

---

## CI/CD Support

### GitHub Actions

| Feature | Status | Notes |
|---------|--------|-------|
| Ubuntu Runner | ✅ Fully Supported | Primary CI platform |
| macOS Runner | ✅ Fully Supported | For macOS testing |
| Windows Runner | ⚠️ Experimental | Limited testing |
| Docker | ✅ Fully Supported | Container testing |

### Other CI/CD

| Platform | Status | Notes |
|----------|--------|-------|
| GitLab CI | ⚠️ Experimental | May require configuration |
| CircleCI | ⚠️ Experimental | May require configuration |
| Jenkins | ⚠️ Experimental | May require configuration |

**Recommendation**: Use GitHub Actions for CI/CD.

---

## Testing Matrix

### Required Tests (Must Pass)

| Configuration | Node.js | Database | Auth | Browser |
|---------------|---------|----------|------|---------|
| Development | v20.x | SQLite | Direct | Chrome |
| Production | v18.x | PostgreSQL | OIDC | Chrome |
| Production | v18.x | PostgreSQL | SAML | Firefox |

### Optional Tests (Should Pass)

| Configuration | Node.js | Database | Auth | Browser |
|---------------|---------|----------|------|---------|
| Development | v22.x | SQLite | Direct | Firefox |
| Production | v20.x | PostgreSQL | Direct | Safari |
| Development | v18.x | SQLite | OIDC | Edge |

---

## Version Compatibility

### Breaking Changes Policy

1. **Major Version**: Breaking changes allowed
2. **Minor Version**: Backward compatible features
3. **Patch Version**: Bug fixes only

### Deprecation Policy

1. **Announcement**: 6 months before deprecation
2. **Warning**: 3 months before removal
3. **Removal**: In next major version

### Upgrade Path

1. **Patch**: Direct upgrade, no changes required
2. **Minor**: Direct upgrade, review changelog
3. **Major**: Follow upgrade guide, test thoroughly

---

## Unsupported Configurations

### Explicitly Unsupported

| Configuration | Reason |
|---------------|--------|
| Node.js v16.x or older | End of Life |
| npm v7.x or older | Too old |
| PostgreSQL v12.x or older | End of Life |
| SQLite v2.x | Too old |
| Internet Explorer | End of Life |
| Windows without WSL2 | Not tested |

### Experimental (Use at Own Risk)

| Configuration | Notes |
|---------------|-------|
| Node.js v22.x | May have compatibility issues |
| PostgreSQL v13.x | May have compatibility issues |
| Custom OIDC providers | May require configuration |
| Custom SAML providers | May require configuration |
| GitLab CI | May require configuration |
| Heroku deployment | May have limitations |

---

## Plugin Provider Capability Matrix

### `api-gateway-manager` providers

| Provider | Maturity | Connection Test | API Inventory | Policy Upsert | Publish | Route Test | Notes |
|----------|----------|-----------------|---------------|---------------|---------|------------|-------|
| `azure-apim` | Beta | ✅ | ✅ | ✅ | ✅ | ✅ | First-class adapter target; canonical APIs exposed through provider-neutral routes |
| `kong` | Planned | ❌ | ❌ | ❌ | ❌ | ❌ | Extension point reserved |
| `apigee` | Planned | ❌ | ❌ | ❌ | ❌ | ❌ | Extension point reserved |
| `aws-api-gateway` | Planned | ❌ | ❌ | ❌ | ❌ | ❌ | Extension point reserved |

### `workflow-interop` providers

| Provider | Maturity | Dispatch | Signed Callback | Retry/Replay | Dead-letter | Notes |
|----------|----------|----------|-----------------|-------------|-------------|-------|
| `n8n` | Beta | ✅ | ✅ (HMAC + timestamp skew check) | ✅ | ✅ | Initial supported adapter |
| `generic-webhook` | Planned | ❌ | ❌ | ❌ | ❌ | Placeholder contract for future provider expansion |

### Staged rollout guidance

Use plugin flags to stage rollout by environment:
- API: `ENABLE_PLUGIN_DATABASE_EXPLORER`, `ENABLE_PLUGIN_API_GATEWAY_MANAGER`, `ENABLE_PLUGIN_WORKFLOW_INTEROP`
- Web: `VITE_ENABLE_PLUGIN_DATABASE_EXPLORER`, `VITE_ENABLE_PLUGIN_API_GATEWAY_MANAGER`, `VITE_ENABLE_PLUGIN_WORKFLOW_INTEROP`

Recommended order:
1. Enable in non-production with admin-only RBAC assignments.
2. Validate connection tests, audit emissions, and failure handling.
3. Enable in production with monitoring on callback/retry/dead-letter volume.

---

## Validation Checklist

Before release, verify:

- [ ] All required tests pass on supported configurations
- [ ] CI runs on Ubuntu, macOS, and Windows (WSL2)
- [ ] Database tests pass for SQLite and PostgreSQL
- [ ] Auth tests pass for Direct, OIDC, and SAML
- [ ] Browser tests pass for Chrome, Firefox, Safari, Edge
- [ ] Documentation updated for supported configurations
- [ ] Unsupported configurations documented

---

## Support Policy

### Full Support
- All required tests pass
- Documentation available
- Bug fixes provided
- Security updates provided

### Limited Support
- Some tests may fail
- Documentation may be incomplete
- Best-effort bug fixes
- Security updates provided

### No Support
- Configuration not tested
- No documentation
- No bug fixes
- No security updates

---

## Notes

- **Test all supported configurations**: CI must test all supported configurations
- **Document unsupported configurations**: Clearly document what's not supported
- **Version compatibility**: Follow semantic versioning
- **Deprecation warnings**: Provide advance notice of deprecations
- **Upgrade guides**: Provide clear upgrade paths
