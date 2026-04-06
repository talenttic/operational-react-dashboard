import { type ReactNode, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import type { AppPluginDefinition } from "../plugins/types";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

type StakeholderDocsPageProps = {
  activePlugins: AppPluginDefinition[];
};

const Pill = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex rounded-full border border-surface-200 bg-white px-3 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
    {children}
  </span>
);

const SectionTitle = ({ number, title }: { number: string; title: string }) => (
  <h2 className="text-xl font-bold text-ink-900 dark:text-white">
    {number}. {title}
  </h2>
);

const SubsectionTitle = ({ title }: { title: string }) => (
  <h3 className="text-base font-semibold text-ink-900 dark:text-white">{title}</h3>
);

const InfoBlock = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rounded-2xl border border-surface-200 bg-white/70 p-4 text-left dark:border-slate-700 dark:bg-slate-900/40">
    <SubsectionTitle title={title} />
    <div className="mt-3 text-sm text-ink-600 dark:text-slate-300">{children}</div>
  </div>
);

const BulletList = ({ items }: { items: string[] }) => (
  <ul className="space-y-2">
    {items.map((item, index) => (
      <li key={index} className="flex items-start gap-2">
        <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-brand-500" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const CodeBlock = ({ children }: { children: ReactNode }) => (
  <code className="rounded bg-surface-100 px-1.5 py-0.5 text-xs font-mono text-ink-800 dark:bg-slate-800 dark:text-slate-200">
    {children}
  </code>
);

export const StakeholderDocsPage = ({ activePlugins }: StakeholderDocsPageProps) => {
  const developerOnboardingRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();

  const presentSummary = useMemo(() => {
    const pluginCount = activePlugins.filter((plugin) => plugin.route.path.startsWith("/plugins")).length;
    const coreCount = activePlugins.length - pluginCount;
    const operationsCount = activePlugins.filter((plugin) =>
      [
        "incident",
        "approval",
        "policy",
        "queue",
        "change",
        "cron",
        "notification",
        "webhook",
      ].some((keyword) => plugin.id.includes(keyword)),
    ).length;
    const automationCount = activePlugins.filter((plugin) =>
      ["ai-workflow", "automations", "integration", "queue"].some((keyword) => plugin.id.includes(keyword)),
    ).length;

    return { pluginCount, coreCount, operationsCount, automationCount };
  }, [activePlugins]);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Enterprise Control Plane Template"
        subtitle="Comprehensive stakeholder documentation for leadership, engineering, and operations teams."
        badges={["Enterprise", "Production-Ready", "v1.0"]}
      />

      <SurfaceCard className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-600 dark:text-slate-300">Quick Links</span>
          <button
            type="button"
            onClick={() => developerOnboardingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white"
          >
            Developer Onboarding
          </button>
        </div>
      </SurfaceCard>

      {/* Section 1: Executive Summary */}
      <SurfaceCard className="p-6">
        <SectionTitle number="1" title="Executive Summary" />
        <div className="mt-4 space-y-4">
          <p className="text-sm text-ink-600 dark:text-slate-300">
            The Enterprise Control Plane Template is a production-oriented, cloneable admin console designed for
            enterprise-grade operations. It provides a secure, extensible foundation for building operational dashboards
            with built-in authentication, role-based access control, audit logging, and a plugin-based architecture.
          </p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <InfoBlock title="Target Audience">
              <BulletList items={[
                "Platform administrators",
                "Operations teams",
                "Engineering teams",
                "Security and compliance teams",
              ]} />
            </InfoBlock>
            <InfoBlock title="Key Differentiators">
              <BulletList items={[
                "Enterprise-grade security",
                "Plugin-based extensibility",
                "Multi-provider authentication",
                "Comprehensive audit logging",
              ]} />
            </InfoBlock>
            <InfoBlock title="Deployment Options">
              <BulletList items={[
                "On-premises",
                "Cloud (AWS, GCP, Azure)",
                "Hybrid deployments",
                "Containerized (Docker/K8s)",
              ]} />
            </InfoBlock>
            <InfoBlock title="Support Model">
              <BulletList items={[
                "Community support",
                "Professional services",
                "Training and onboarding",
                "Custom development",
              ]} />
            </InfoBlock>
          </div>
        </div>
      </SurfaceCard>

      {/* Section 2: Current Platform Status */}
      <SurfaceCard className="p-6">
        <SectionTitle number="2" title="Current Platform Status" />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Pill>{presentSummary.coreCount} core modules</Pill>
          <Pill>{presentSummary.pluginCount} active plugin modules</Pill>
          <Pill>{presentSummary.operationsCount} operations-focused modules</Pill>
          <Pill>{presentSummary.automationCount} automation/integration modules</Pill>
        </div>
        <p className="mt-4 text-sm text-ink-600 dark:text-slate-300">
          The platform includes enterprise controls across authentication, RBAC, audit logging, plugin lifecycle
          management, workflow orchestration, queue operations, and integrations. All modules are production-ready
          and follow enterprise security standards.
        </p>
      </SurfaceCard>

      {/* Section 3: Architecture Overview */}
      <SurfaceCard className="p-6">
        <SectionTitle number="3" title="Architecture Overview" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="System Architecture">
            <BulletList items={[
              "Monorepo structure with separate API and Web applications",
              "Shared contracts package for type safety",
              "Plugin-based extensibility system",
              "Core/Custom separation for upgrade safety",
            ]} />
          </InfoBlock>
          <InfoBlock title="Technology Stack">
            <div className="space-y-3">
              <div>
                <p className="font-semibold text-ink-800 dark:text-slate-200">Backend</p>
                <BulletList items={["Node.js", "Express", "TypeScript", "SQLite/PostgreSQL"]} />
              </div>
              <div>
                <p className="font-semibold text-ink-800 dark:text-slate-200">Frontend</p>
                <BulletList items={["React", "TypeScript", "Tailwind CSS", "Vite"]} />
              </div>
            </div>
          </InfoBlock>
          <InfoBlock title="Data Flow">
            <BulletList items={[
              "Client requests → API Gateway → Authentication → Authorization → Business Logic",
              "All operations logged to audit trail",
              "Session management with encrypted tokens",
              "RBAC enforcement at every endpoint",
            ]} />
          </InfoBlock>
          <InfoBlock title="Integration Points">
            <BulletList items={[
              "RESTful API with OpenAPI documentation",
              "Webhook support for external notifications",
              "Plugin hooks for custom integrations",
              "Database migrations for schema management",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 4: Security & Compliance */}
      <SurfaceCard className="p-6">
        <SectionTitle number="4" title="Security & Compliance" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Authentication">
            <BulletList items={[
              "Multi-provider support (Direct, OIDC, SAML)",
              "Secure session management with rotation",
              "CSRF protection with constant-time validation",
              "Rate limiting on authentication endpoints",
            ]} />
          </InfoBlock>
          <InfoBlock title="Authorization">
            <BulletList items={[
              "Role-Based Access Control (RBAC)",
              "Resource + Action permission model",
              "Route and UI action guards",
              "Permission inheritance and overrides",
            ]} />
          </InfoBlock>
          <InfoBlock title="Data Protection">
            <BulletList items={[
              "Password hashing with bcrypt",
              "Encrypted session tokens",
              "Sensitive data redaction in logs",
              "HTTPS enforcement in production",
            ]} />
          </InfoBlock>
          <InfoBlock title="Audit & Compliance">
            <BulletList items={[
              "Comprehensive audit logging",
              "User activity tracking",
              "RBAC change auditing",
              "Export-ready compliance reports",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 5: Deployment & Operations */}
      <SurfaceCard className="p-6">
        <SectionTitle number="5" title="Deployment & Operations" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Deployment Options">
            <BulletList items={[
              "Local development (SQLite)",
              "Production (PostgreSQL)",
              "Containerized (Docker)",
              "Kubernetes (Helm charts)",
            ]} />
          </InfoBlock>
          <InfoBlock title="Environment Configuration">
            <BulletList items={[
              "Environment-specific config profiles",
              "Runtime configuration updates",
              "Config export/import for migration",
              "Secret management integration",
            ]} />
          </InfoBlock>
          <InfoBlock title="Monitoring & Alerting">
            <BulletList items={[
              "Health and readiness endpoints",
              "Structured logging with correlation IDs",
              "Metrics hooks (Prometheus compatible)",
              "Alert integration (webhooks, email)",
            ]} />
          </InfoBlock>
          <InfoBlock title="Backup & Recovery">
            <BulletList items={[
              "Database migration strategy",
              "Rollback procedures",
              "RBAC bootstrap recovery",
              "Disaster recovery runbook",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 6: Plugin Ecosystem */}
      <SurfaceCard className="p-6">
        <SectionTitle number="6" title="Plugin Ecosystem" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Available Plugins">
            <BulletList items={[
              "Incident Management",
              "Approval Workflows",
              "Policy Engine",
              "Integration Hub",
              "AI Workflow Orchestrator",
              "RAG Knowledge",
              "Campaign Pipelines",
              "And 15+ more plugins",
            ]} />
          </InfoBlock>
          <InfoBlock title="Plugin Architecture">
            <BulletList items={[
              "Thin, composable plugin design",
              "Frontend and backend separation",
              "Dependency management",
              "Lifecycle hooks (activate/deactivate)",
            ]} />
          </InfoBlock>
          <InfoBlock title="Plugin Distribution">
            <BulletList items={[
              "Local plugins (plugins/ directory)",
              "npm packages (@refine-dashboard/plugin-*)",
              "Git submodules",
              "Dynamic loading from configuration",
            ]} />
          </InfoBlock>
          <InfoBlock title="Plugin Development">
            <BulletList items={[
              "Plugin generator CLI",
              "TypeScript interfaces",
              "Testing utilities",
              "Documentation templates",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 7: Integration Guide */}
      <SurfaceCard className="p-6">
        <SectionTitle number="7" title="Integration Guide" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="API Documentation">
            <BulletList items={[
              "RESTful API with consistent response format",
              "OpenAPI/Swagger documentation",
              "Authentication endpoints",
              "RBAC management endpoints",
              "Plugin-specific endpoints",
            ]} />
          </InfoBlock>
          <InfoBlock title="Webhook Integration">
            <BulletList items={[
              "Outbound webhook support",
              "Event-driven notifications",
              "Delivery tracking and retries",
              "Custom webhook endpoints",
            ]} />
          </InfoBlock>
          <InfoBlock title="External System Integration">
            <BulletList items={[
              "Trello integration (campaign workflows)",
              "Canto DAM integration (asset management)",
              "InDesign integration (production)",
              "n8n integration (workflow automation)",
            ]} />
          </InfoBlock>
          <InfoBlock title="Authentication Integration">
            <BulletList items={[
              "OIDC providers (Auth0, Okta, Azure AD)",
              "SAML providers (Okta, Azure AD, OneLogin)",
              "Custom authentication adapters",
              "Role mapping from IdP claims",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 8: Performance & Scalability */}
      <SurfaceCard className="p-6">
        <SectionTitle number="8" title="Performance & Scalability" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Performance Benchmarks">
            <BulletList items={[
              "API response time: < 200ms (95th percentile)",
              "Page load time: < 2 seconds (95th percentile)",
              "Database queries: < 100ms (95th percentile)",
              "Concurrent users: 100+ supported",
            ]} />
          </InfoBlock>
          <InfoBlock title="Scaling Strategies">
            <BulletList items={[
              "Horizontal scaling (load balancing)",
              "Database connection pooling",
              "Redis caching for sessions",
              "CDN for static assets",
            ]} />
          </InfoBlock>
          <InfoBlock title="Caching Strategies">
            <BulletList items={[
              "RBAC permission caching",
              "Configuration caching",
              "Session caching",
              "API response caching",
            ]} />
          </InfoBlock>
          <InfoBlock title="Database Optimization">
            <BulletList items={[
              "Indexed queries",
              "Query optimization",
              "Connection pooling",
              "Read replicas for scaling",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 9: Support & Maintenance */}
      <SurfaceCard className="p-6">
        <SectionTitle number="9" title="Support & Maintenance" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Support Channels">
            <BulletList items={[
              "GitHub Issues (bug reports)",
              "GitHub Discussions (community)",
              "Email support (enterprise)",
              "Slack channel (enterprise)",
            ]} />
          </InfoBlock>
          <InfoBlock title="Maintenance Schedule">
            <BulletList items={[
              "Monthly security updates",
              "Quarterly feature releases",
              "Annual major version releases",
              "Emergency patches as needed",
            ]} />
          </InfoBlock>
          <InfoBlock title="Upgrade Process">
            <BulletList items={[
              "Semantic versioning",
              "Migration guides for major versions",
              "Backward compatibility guarantees",
              "Rollback procedures documented",
            ]} />
          </InfoBlock>
          <InfoBlock title="Troubleshooting Guide">
            <BulletList items={[
              "Common issues and solutions",
              "Debug logging configuration",
              "Performance troubleshooting",
              "Security incident response",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 10: Roadmap & Future */}
      <SurfaceCard className="p-6">
        <SectionTitle number="10" title="Roadmap & Future" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Current Version (v1.0)">
            <BulletList items={[
              "Core authentication and RBAC",
              "Plugin architecture",
              "Audit logging",
              "Configuration management",
              "20+ production-ready plugins",
            ]} />
          </InfoBlock>
          <InfoBlock title="Planned Features (v1.1)">
            <BulletList items={[
              "Enhanced plugin marketplace",
              "Multi-tenant support",
              "Advanced analytics dashboard",
              "Mobile-responsive improvements",
            ]} />
          </InfoBlock>
          <InfoBlock title="Future Roadmap (v2.0)">
            <BulletList items={[
              "GraphQL API support",
              "Real-time collaboration",
              "AI-powered insights",
              "Advanced workflow automation",
            ]} />
          </InfoBlock>
          <InfoBlock title="Feedback Mechanism">
            <BulletList items={[
              "GitHub Issues for feature requests",
              "User surveys and interviews",
              "Community feedback sessions",
              "Enterprise customer advisory board",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 11: Contact & Resources */}
      <SurfaceCard className="p-6">
        <SectionTitle number="11" title="Contact & Resources" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <InfoBlock title="Team Contacts">
            <BulletList items={[
              "Product Owner: product@example.com",
              "Engineering Lead: engineering@example.com",
              "Security Lead: security@example.com",
              "Operations Lead: operations@example.com",
            ]} />
          </InfoBlock>
          <InfoBlock title="Documentation Links">
            <BulletList items={[
              "Quick Start Guide: /docs/quick-start.md",
              "Architecture Documentation: /docs/tech-doc.md",
              "API Documentation: /docs/api-route-authz.md",
              "Plugin Development: /docs/plugins.md",
            ]} />
          </InfoBlock>
          <InfoBlock title="Training Resources">
            <BulletList items={[
              "Video tutorials",
              "Interactive workshops",
              "Certification program",
              "Best practices guide",
            ]} />
          </InfoBlock>
          <InfoBlock title="Community Resources">
            <BulletList items={[
              "GitHub repository",
              "Community forum",
              "Stack Overflow tag",
              "Discord server",
            ]} />
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Section 12: Developer Onboarding */}
      <div ref={developerOnboardingRef}>
        <SurfaceCard className="p-6">
          <SectionTitle number="12" title="Developer Onboarding: First Workflow and Pipeline" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/system/plugins")}
              className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Open Plugin Status
            </button>
            <button
              type="button"
              onClick={() => navigate("/workflows")}
              className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white"
            >
              Open Workflows
            </button>
            <button
              type="button"
              onClick={() => navigate("/plugins/campaign-pipelines")}
              className="rounded-lg border border-brand-500 bg-brand-500 px-3 py-1.5 text-xs font-medium text-white"
            >
              Open Campaign Pipelines
            </button>
            <button
              type="button"
              onClick={() => navigate("/plugins/ai-workflows")}
              className="rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Open AI Workflows
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <InfoBlock title="After Clone and Bootstrap">
              <BulletList items={[
                "Run npm run bootstrap and npm run dev:all",
                "Sign in with seeded admin credentials",
                "Confirm plugin status in /system/plugins",
                "Use docs/quick-start.md as the operator checklist",
              ]} />
            </InfoBlock>
            <InfoBlock title="Create First Workflow">
              <BulletList items={[
                "Open /workflows and select campaign profile",
                "Create a workflow from Pipeline Link section",
                "Configure Workflow Integrations (webhook, notifications, cron, approval, rules)",
                "Run workflow and review execution/event timeline",
              ]} />
            </InfoBlock>
            <InfoBlock title="Complete First Pipeline (A-F)">
              <BulletList items={[
                "Open /plugins/campaign-pipelines",
                "Validate brief, evaluate signals, generate concept",
                "Dispatch and execute production, then QA decision",
                "Publish distribution and validate dashboard/health",
              ]} />
            </InfoBlock>
            <InfoBlock title="Integration Composition Model">
              <BulletList items={[
                "Workflow = execution definition",
                "Profile = runtime configuration and tier rules",
                "Integrations = webhook/notification/cron/approval/policy bindings",
                "Runs = immutable execution records with timeline events",
              ]} />
              <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
                Reference: <CodeBlock>docs/workflow-pipelines/arc-campaign-workflow.md</CodeBlock>
              </p>
            </InfoBlock>
          </div>
        </SurfaceCard>
      </div>

      {/* Section 13: Documentation and QA Coverage */}
      <SurfaceCard className="p-6">
        <SectionTitle number="13" title="Documentation and QA Coverage" />
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <InfoBlock title="Stakeholder Docs (This UI)">
            <p>
              This page provides comprehensive stakeholder alignment and implementation planning information.
              It is intended for leadership, engineering, and operations teams.
            </p>
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Source: <CodeBlock>apps/web/src/pages/StakeholderDocsPage.tsx</CodeBlock>
            </p>
          </InfoBlock>
          <InfoBlock title="UI QA Manual Testing">
            <p>
              End-to-end manual test steps for navigation, RBAC, plugins, and operational workflows are maintained in
              the plugin checklist.
            </p>
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Reference: <CodeBlock>docs/plugin-checklist.md</CodeBlock> → <CodeBlock>UI Manual Testing Checklist</CodeBlock>
            </p>
          </InfoBlock>
          <InfoBlock title="QA Runner Plugin">
            <p>
              The QA Runner plugin provides manual and AI-driven testing capabilities with Playwright integration.
              It is currently being converted from a core page to a standalone plugin.
            </p>
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Plan: <CodeBlock>docs/testing-plugin-conversion-plan.md</CodeBlock>
            </p>
          </InfoBlock>
          <InfoBlock title="Plugin Distribution">
            <p>
              Plugins can be installed via local directory, npm packages, git submodules, or dynamic loading.
              This provides flexible deployment options for different use cases.
            </p>
            <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
              Architecture: <CodeBlock>docs/plugin-distribution-architecture.md</CodeBlock>
            </p>
          </InfoBlock>
        </div>
      </SurfaceCard>

      {/* Footer */}
      <SurfaceCard className="p-6">
        <div className="text-center text-xs text-ink-500 dark:text-slate-400">
          <p>Enterprise Control Plane Template v1.0</p>
          <p className="mt-1">Last Updated: 2026-04-04</p>
          <p className="mt-1">For questions or feedback, contact the platform team.</p>
        </div>
      </SurfaceCard>
    </div>
  );
};
