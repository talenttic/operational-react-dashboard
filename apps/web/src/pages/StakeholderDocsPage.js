import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { SectionHeader, SurfaceCard } from "../components/Infographic";
const Pill = ({ children }) => (_jsx("span", { className: "inline-flex rounded-full border border-surface-200 bg-white px-3 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: children }));
const SectionTitle = ({ number, title }) => (_jsxs("h2", { className: "text-xl font-bold text-ink-900 dark:text-white", children: [number, ". ", title] }));
const SubsectionTitle = ({ title }) => (_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: title }));
const InfoBlock = ({ title, children }) => (_jsxs("div", { className: "rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40", children: [_jsx(SubsectionTitle, { title: title }), _jsx("div", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: children })] }));
const BulletList = ({ items }) => (_jsx("ul", { className: "space-y-2", children: items.map((item, index) => (_jsxs("li", { className: "flex items-start gap-2", children: [_jsx("span", { className: "mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-brand-500" }), _jsx("span", { children: item })] }, index))) }));
const CodeBlock = ({ children }) => (_jsx("code", { className: "rounded bg-surface-100 px-1.5 py-0.5 text-xs font-mono text-ink-800 dark:bg-slate-800 dark:text-slate-200", children: children }));
export const StakeholderDocsPage = ({ activePlugins }) => {
    const developerOnboardingRef = useRef(null);
    const navigate = useNavigate();
    const presentSummary = useMemo(() => {
        const pluginCount = activePlugins.filter((plugin) => plugin.route.path.startsWith("/plugins")).length;
        const coreCount = activePlugins.length - pluginCount;
        const operationsCount = activePlugins.filter((plugin) => [
            "incident",
            "approval",
            "policy",
            "queue",
            "change",
            "cron",
            "notification",
            "webhook",
        ].some((keyword) => plugin.id.includes(keyword))).length;
        const automationCount = activePlugins.filter((plugin) => ["ai-workflow", "automations", "integration", "queue"].some((keyword) => plugin.id.includes(keyword))).length;
        return { pluginCount, coreCount, operationsCount, automationCount };
    }, [activePlugins]);
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Enterprise Control Plane Template", subtitle: "Comprehensive stakeholder documentation for leadership, engineering, and operations teams.", badges: ["Enterprise", "Production-Ready", "v1.0"] }), _jsx(SurfaceCard, { className: "p-4", children: _jsxs("div", { className: "flex flex-wrap items-center gap-2", children: [_jsx("span", { className: "text-xs font-semibold uppercase tracking-wide text-ink-600 dark:text-slate-300", children: "Quick Links" }), _jsx("button", { type: "button", onClick: () => developerOnboardingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white", children: "Developer Onboarding" })] }) }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "1", title: "Executive Summary" }), _jsxs("div", { className: "mt-4 space-y-4", children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "The Enterprise Control Plane Template is a production-oriented, cloneable admin console designed for enterprise-grade operations. It provides a secure, extensible foundation for building operational dashboards with built-in authentication, role-based access control, audit logging, and a plugin-based architecture." }), _jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4", children: [_jsx(InfoBlock, { title: "Target Audience", children: _jsx(BulletList, { items: [
                                                "Platform administrators",
                                                "Operations teams",
                                                "Engineering teams",
                                                "Security and compliance teams",
                                            ] }) }), _jsx(InfoBlock, { title: "Key Differentiators", children: _jsx(BulletList, { items: [
                                                "Enterprise-grade security",
                                                "Plugin-based extensibility",
                                                "Multi-provider authentication",
                                                "Comprehensive audit logging",
                                            ] }) }), _jsx(InfoBlock, { title: "Deployment Options", children: _jsx(BulletList, { items: [
                                                "On-premises",
                                                "Cloud (AWS, GCP, Azure)",
                                                "Hybrid deployments",
                                                "Containerized (Docker/K8s)",
                                            ] }) }), _jsx(InfoBlock, { title: "Support Model", children: _jsx(BulletList, { items: [
                                                "Community support",
                                                "Professional services",
                                                "Training and onboarding",
                                                "Custom development",
                                            ] }) })] })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "2", title: "Current Platform Status" }), _jsxs("div", { className: "mt-4 flex flex-wrap justify-center gap-2", children: [_jsxs(Pill, { children: [presentSummary.coreCount, " core modules"] }), _jsxs(Pill, { children: [presentSummary.pluginCount, " active plugin modules"] }), _jsxs(Pill, { children: [presentSummary.operationsCount, " operations-focused modules"] }), _jsxs(Pill, { children: [presentSummary.automationCount, " automation/integration modules"] })] }), _jsx("p", { className: "mt-4 text-sm text-ink-600 dark:text-slate-300", children: "The platform includes enterprise controls across authentication, RBAC, audit logging, plugin lifecycle management, workflow orchestration, queue operations, and integrations. All modules are production-ready and follow enterprise security standards." })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "3", title: "Architecture Overview" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "System Architecture", children: _jsx(BulletList, { items: [
                                        "Monorepo structure with separate API and Web applications",
                                        "Shared contracts package for type safety",
                                        "Plugin-based extensibility system",
                                        "Core/Custom separation for upgrade safety",
                                    ] }) }), _jsx(InfoBlock, { title: "Technology Stack", children: _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-800 dark:text-slate-200", children: "Backend" }), _jsx(BulletList, { items: ["Node.js", "Express", "TypeScript", "SQLite/PostgreSQL"] })] }), _jsxs("div", { children: [_jsx("p", { className: "font-semibold text-ink-800 dark:text-slate-200", children: "Frontend" }), _jsx(BulletList, { items: ["React", "TypeScript", "Tailwind CSS", "Vite"] })] })] }) }), _jsx(InfoBlock, { title: "Data Flow", children: _jsx(BulletList, { items: [
                                        "Client requests → API Gateway → Authentication → Authorization → Business Logic",
                                        "All operations logged to audit trail",
                                        "Session management with encrypted tokens",
                                        "RBAC enforcement at every endpoint",
                                    ] }) }), _jsx(InfoBlock, { title: "Integration Points", children: _jsx(BulletList, { items: [
                                        "RESTful API with OpenAPI documentation",
                                        "Webhook support for external notifications",
                                        "Plugin hooks for custom integrations",
                                        "Database migrations for schema management",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "4", title: "Security & Compliance" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Authentication", children: _jsx(BulletList, { items: [
                                        "Multi-provider support (Direct, OIDC, SAML)",
                                        "Secure session management with rotation",
                                        "CSRF protection with constant-time validation",
                                        "Rate limiting on authentication endpoints",
                                    ] }) }), _jsx(InfoBlock, { title: "Authorization", children: _jsx(BulletList, { items: [
                                        "Role-Based Access Control (RBAC)",
                                        "Resource + Action permission model",
                                        "Route and UI action guards",
                                        "Permission inheritance and overrides",
                                    ] }) }), _jsx(InfoBlock, { title: "Data Protection", children: _jsx(BulletList, { items: [
                                        "Password hashing with bcrypt",
                                        "Encrypted session tokens",
                                        "Sensitive data redaction in logs",
                                        "HTTPS enforcement in production",
                                    ] }) }), _jsx(InfoBlock, { title: "Audit & Compliance", children: _jsx(BulletList, { items: [
                                        "Comprehensive audit logging",
                                        "User activity tracking",
                                        "RBAC change auditing",
                                        "Export-ready compliance reports",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "5", title: "Deployment & Operations" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Deployment Options", children: _jsx(BulletList, { items: [
                                        "Local development (SQLite)",
                                        "Production (PostgreSQL)",
                                        "Containerized (Docker)",
                                        "Kubernetes (Helm charts)",
                                    ] }) }), _jsx(InfoBlock, { title: "Environment Configuration", children: _jsx(BulletList, { items: [
                                        "Environment-specific config profiles",
                                        "Runtime configuration updates",
                                        "Config export/import for migration",
                                        "Secret management integration",
                                    ] }) }), _jsx(InfoBlock, { title: "Monitoring & Alerting", children: _jsx(BulletList, { items: [
                                        "Health and readiness endpoints",
                                        "Structured logging with correlation IDs",
                                        "Metrics hooks (Prometheus compatible)",
                                        "Alert integration (webhooks, email)",
                                    ] }) }), _jsx(InfoBlock, { title: "Backup & Recovery", children: _jsx(BulletList, { items: [
                                        "Database migration strategy",
                                        "Rollback procedures",
                                        "RBAC bootstrap recovery",
                                        "Disaster recovery runbook",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "6", title: "Plugin Ecosystem" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Available Plugins", children: _jsx(BulletList, { items: [
                                        "Incident Management",
                                        "Approval Workflows",
                                        "Policy Engine",
                                        "Integration Hub",
                                        "AI Workflow Orchestrator",
                                        "RAG Knowledge",
                                        "Campaign Pipelines",
                                        "And 15+ more plugins",
                                    ] }) }), _jsx(InfoBlock, { title: "Plugin Architecture", children: _jsx(BulletList, { items: [
                                        "Thin, composable plugin design",
                                        "Frontend and backend separation",
                                        "Dependency management",
                                        "Lifecycle hooks (activate/deactivate)",
                                    ] }) }), _jsx(InfoBlock, { title: "Plugin Distribution", children: _jsx(BulletList, { items: [
                                        "Local plugins (plugins/ directory)",
                                        "npm packages (@refine-dashboard/plugin-*)",
                                        "Git submodules",
                                        "Dynamic loading from configuration",
                                    ] }) }), _jsx(InfoBlock, { title: "Plugin Development", children: _jsx(BulletList, { items: [
                                        "Plugin generator CLI",
                                        "TypeScript interfaces",
                                        "Testing utilities",
                                        "Documentation templates",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "7", title: "Integration Guide" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "API Documentation", children: _jsx(BulletList, { items: [
                                        "RESTful API with consistent response format",
                                        "OpenAPI/Swagger documentation",
                                        "Authentication endpoints",
                                        "RBAC management endpoints",
                                        "Plugin-specific endpoints",
                                    ] }) }), _jsx(InfoBlock, { title: "Webhook Integration", children: _jsx(BulletList, { items: [
                                        "Outbound webhook support",
                                        "Event-driven notifications",
                                        "Delivery tracking and retries",
                                        "Custom webhook endpoints",
                                    ] }) }), _jsx(InfoBlock, { title: "External System Integration", children: _jsx(BulletList, { items: [
                                        "Trello integration (campaign workflows)",
                                        "Canto DAM integration (asset management)",
                                        "InDesign integration (production)",
                                        "n8n integration (workflow automation)",
                                    ] }) }), _jsx(InfoBlock, { title: "Authentication Integration", children: _jsx(BulletList, { items: [
                                        "OIDC providers (Auth0, Okta, Azure AD)",
                                        "SAML providers (Okta, Azure AD, OneLogin)",
                                        "Custom authentication adapters",
                                        "Role mapping from IdP claims",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "8", title: "Performance & Scalability" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Performance Benchmarks", children: _jsx(BulletList, { items: [
                                        "API response time: < 200ms (95th percentile)",
                                        "Page load time: < 2 seconds (95th percentile)",
                                        "Database queries: < 100ms (95th percentile)",
                                        "Concurrent users: 100+ supported",
                                    ] }) }), _jsx(InfoBlock, { title: "Scaling Strategies", children: _jsx(BulletList, { items: [
                                        "Horizontal scaling (load balancing)",
                                        "Database connection pooling",
                                        "Redis caching for sessions",
                                        "CDN for static assets",
                                    ] }) }), _jsx(InfoBlock, { title: "Caching Strategies", children: _jsx(BulletList, { items: [
                                        "RBAC permission caching",
                                        "Configuration caching",
                                        "Session caching",
                                        "API response caching",
                                    ] }) }), _jsx(InfoBlock, { title: "Database Optimization", children: _jsx(BulletList, { items: [
                                        "Indexed queries",
                                        "Query optimization",
                                        "Connection pooling",
                                        "Read replicas for scaling",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "9", title: "Support & Maintenance" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Support Channels", children: _jsx(BulletList, { items: [
                                        "GitHub Issues (bug reports)",
                                        "GitHub Discussions (community)",
                                        "Email support (enterprise)",
                                        "Slack channel (enterprise)",
                                    ] }) }), _jsx(InfoBlock, { title: "Maintenance Schedule", children: _jsx(BulletList, { items: [
                                        "Monthly security updates",
                                        "Quarterly feature releases",
                                        "Annual major version releases",
                                        "Emergency patches as needed",
                                    ] }) }), _jsx(InfoBlock, { title: "Upgrade Process", children: _jsx(BulletList, { items: [
                                        "Semantic versioning",
                                        "Migration guides for major versions",
                                        "Backward compatibility guarantees",
                                        "Rollback procedures documented",
                                    ] }) }), _jsx(InfoBlock, { title: "Troubleshooting Guide", children: _jsx(BulletList, { items: [
                                        "Common issues and solutions",
                                        "Debug logging configuration",
                                        "Performance troubleshooting",
                                        "Security incident response",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "10", title: "Roadmap & Future" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Current Version (v1.0)", children: _jsx(BulletList, { items: [
                                        "Core authentication and RBAC",
                                        "Plugin architecture",
                                        "Audit logging",
                                        "Configuration management",
                                        "20+ production-ready plugins",
                                    ] }) }), _jsx(InfoBlock, { title: "Planned Features (v1.1)", children: _jsx(BulletList, { items: [
                                        "Enhanced plugin marketplace",
                                        "Multi-tenant support",
                                        "Advanced analytics dashboard",
                                        "Mobile-responsive improvements",
                                    ] }) }), _jsx(InfoBlock, { title: "Future Roadmap (v2.0)", children: _jsx(BulletList, { items: [
                                        "GraphQL API support",
                                        "Real-time collaboration",
                                        "AI-powered insights",
                                        "Advanced workflow automation",
                                    ] }) }), _jsx(InfoBlock, { title: "Feedback Mechanism", children: _jsx(BulletList, { items: [
                                        "GitHub Issues for feature requests",
                                        "User surveys and interviews",
                                        "Community feedback sessions",
                                        "Enterprise customer advisory board",
                                    ] }) })] })] }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "11", title: "Contact & Resources" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "Team Contacts", children: _jsx(BulletList, { items: [
                                        "Product Owner: product@example.com",
                                        "Engineering Lead: engineering@example.com",
                                        "Security Lead: security@example.com",
                                        "Operations Lead: operations@example.com",
                                    ] }) }), _jsx(InfoBlock, { title: "Documentation Links", children: _jsx(BulletList, { items: [
                                        "Quick Start Guide: /docs/quick-start.md",
                                        "Architecture Documentation: /docs/tech-doc.md",
                                        "API Documentation: /docs/api-route-authz.md",
                                        "Plugin Development: /docs/plugins.md",
                                    ] }) }), _jsx(InfoBlock, { title: "Training Resources", children: _jsx(BulletList, { items: [
                                        "Video tutorials",
                                        "Interactive workshops",
                                        "Certification program",
                                        "Best practices guide",
                                    ] }) }), _jsx(InfoBlock, { title: "Community Resources", children: _jsx(BulletList, { items: [
                                        "GitHub repository",
                                        "Community forum",
                                        "Stack Overflow tag",
                                        "Discord server",
                                    ] }) })] })] }), _jsx("div", { ref: developerOnboardingRef, children: _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "12", title: "Developer Onboarding: First Workflow and Pipeline" }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => navigate("/system/plugins"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Open Plugin Status" }), _jsx("button", { type: "button", onClick: () => navigate("/workflows"), className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white", children: "Open Workflows" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/campaign-pipelines"), className: "rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white", children: "Open Campaign Pipelines" }), _jsx("button", { type: "button", onClick: () => navigate("/plugins/ai-workflows"), className: "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200", children: "Open AI Workflows" })] }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2", children: [_jsx(InfoBlock, { title: "After Clone and Bootstrap", children: _jsx(BulletList, { items: [
                                            "Run npm run bootstrap and npm run dev:all",
                                            "Sign in with seeded admin credentials",
                                            "Confirm plugin status in /system/plugins",
                                            "Use docs/quick-start.md as the operator checklist",
                                        ] }) }), _jsx(InfoBlock, { title: "Create First Workflow", children: _jsx(BulletList, { items: [
                                            "Open /workflows and select campaign profile",
                                            "Create a workflow from Pipeline Link section",
                                            "Configure Workflow Integrations (webhook, notifications, cron, approval, rules)",
                                            "Run workflow and review execution/event timeline",
                                        ] }) }), _jsx(InfoBlock, { title: "Complete First Pipeline (A-F)", children: _jsx(BulletList, { items: [
                                            "Open /plugins/campaign-pipelines",
                                            "Validate brief, evaluate signals, generate concept",
                                            "Dispatch and execute production, then QA decision",
                                            "Publish distribution and validate dashboard/health",
                                        ] }) }), _jsxs(InfoBlock, { title: "Integration Composition Model", children: [_jsx(BulletList, { items: [
                                                "Workflow = execution definition",
                                                "Profile = runtime configuration and tier rules",
                                                "Integrations = webhook/notification/cron/approval/policy bindings",
                                                "Runs = immutable execution records with timeline events",
                                            ] }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Reference: ", _jsx(CodeBlock, { children: "docs/workflow-pipelines/arc-campaign-workflow.md" })] })] })] })] }) }), _jsxs(SurfaceCard, { className: "p-6", children: [_jsx(SectionTitle, { number: "13", title: "Documentation and QA Coverage" }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(InfoBlock, { title: "Stakeholder Docs (This UI)", children: [_jsx("p", { children: "This page provides comprehensive stakeholder alignment and implementation planning information. It is intended for leadership, engineering, and operations teams." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Source: ", _jsx(CodeBlock, { children: "apps/web/src/pages/StakeholderDocsPage.tsx" })] })] }), _jsxs(InfoBlock, { title: "UI QA Manual Testing", children: [_jsx("p", { children: "End-to-end manual test steps for navigation, RBAC, plugins, and operational workflows are maintained in the plugin checklist." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Reference: ", _jsx(CodeBlock, { children: "docs/plugin-checklist.md" }), " \u2192 ", _jsx(CodeBlock, { children: "UI Manual Testing Checklist" })] })] }), _jsxs(InfoBlock, { title: "QA Runner Plugin", children: [_jsx("p", { children: "The QA Runner plugin provides manual and AI-driven testing capabilities with Playwright integration. It is currently being converted from a core page to a standalone plugin." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Plan: ", _jsx(CodeBlock, { children: "docs/testing-plugin-conversion-plan.md" })] })] }), _jsxs(InfoBlock, { title: "Plugin Distribution", children: [_jsx("p", { children: "Plugins can be installed via local directory, npm packages, git submodules, or dynamic loading. This provides flexible deployment options for different use cases." }), _jsxs("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: ["Architecture: ", _jsx(CodeBlock, { children: "docs/plugin-distribution-architecture.md" })] })] })] })] }), _jsx(SurfaceCard, { className: "p-6", children: _jsxs("div", { className: "text-center text-xs text-ink-500 dark:text-slate-400", children: [_jsx("p", { children: "Enterprise Control Plane Template v1.0" }), _jsx("p", { className: "mt-1", children: "Last Updated: 2026-04-04" }), _jsx("p", { className: "mt-1", children: "For questions or feedback, contact the platform team." })] }) })] }));
};
