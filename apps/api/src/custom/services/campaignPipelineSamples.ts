// Extracted sample catalog for campaign pipeline bootstrap/run endpoints.
export type CampaignPipelineSampleDefinition = {
  id: string;
  name: string;
  profileId: string;
  description: string;
  dependencies: string[];
  composition: {
    pluginRefs: string[];
    integrationRefs: string[];
    dataFlow: string[];
  };
  integrations: {
    webhook: Record<string, unknown> | null;
    notifications: Record<string, unknown> | null;
    cron: Record<string, unknown> | null;
    approval: Record<string, unknown> | null;
    rules: Record<string, unknown> | null;
  };
  execution: {
    triggerType: "manual" | "webhook" | "cron";
    payload: Record<string, unknown>;
  };
};

export type CampaignWorkflowIntegrationsInput = CampaignPipelineSampleDefinition["integrations"];

export const sampleTag = (sampleId: string) => `[sample:${sampleId}]`;

export const campaignPipelineSamples: CampaignPipelineSampleDefinition[] = [
  {
    id: "sample-campaign-stage-af",
    name: "Sample Campaign Stage A-F",
    profileId: "arc_default",
    description: "Runnable sample for full campaign stage progression with policy + approval + outbound events.",
    dependencies: ["integration-hub", "queue-ops", "approval-workflows", "policy-engine", "notifications", "webhooks"],
    composition: {
      pluginRefs: ["campaign-pipelines", "approval-workflows", "policy-engine", "notifications", "integration-hub"],
      integrationRefs: ["trello", "indesign", "canto"],
      dataFlow: [
        "trello.brief -> campaign-pipelines.trigger",
        "campaign-pipelines -> policy-engine.evaluate",
        "campaign-pipelines -> approval-workflows.request",
        "campaign-pipelines -> indesign.dispatch",
        "campaign-pipelines -> notifications.dispatch",
        "campaign-pipelines -> canto.publish",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.step", "workflow.execution.action"],
      },
      notifications: {
        enabled: true,
        channel: "trello_comment",
        topic: "campaign.stage",
      },
      cron: {
        enabled: true,
        expression: "*/30 * * * *",
        queue: "workflow:campaign-stage-af",
      },
      approval: {
        required: true,
        workflowId: "default",
        mode: "manual_gate",
      },
      rules: {
        enabled: true,
        policyId: "campaign_default_policy",
        defaultOutcome: "require_approval",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        campaignId: "cmp_sample_stage_af",
        profileId: "arc_default",
        policyOutcome: "allow",
        approvalDecision: "approve",
        integrations: {
          connectorRefs: ["trello", "indesign", "canto"],
          pluginRefs: ["campaign-pipelines", "approval-workflows", "policy-engine"],
        },
      },
    },
  },
  {
    id: "sample-vendor-asset-ingest",
    name: "Sample Vendor Asset Ingest",
    profileId: "arc_default",
    description: "Sample ingest pipeline wiring integration-hub + rag + queue ops for enrichment and retrieval output.",
    dependencies: ["integration-hub", "rag-knowledge", "queue-ops", "policy-engine"],
    composition: {
      pluginRefs: ["integration-hub", "rag-knowledge", "queue-ops", "policy-engine", "notifications"],
      integrationRefs: ["trello", "vendor-drop", "rag-index"],
      dataFlow: [
        "vendor-drop.asset -> integration-hub.ingest",
        "integration-hub -> policy-engine.evaluate",
        "integration-hub -> queue-ops.enqueue",
        "queue-ops -> rag-knowledge.enrich",
        "rag-knowledge -> notifications.dispatch",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created"],
      },
      notifications: {
        enabled: true,
        channel: "ops_feed",
        topic: "asset.ingest",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:vendor-asset-ingest",
      },
      approval: {
        required: false,
        workflowId: "default",
      },
      rules: {
        enabled: true,
        policyId: "asset_ingest_policy",
        defaultOutcome: "allow",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        runType: "vendor-asset-ingest",
        policyOutcome: "allow",
        integrations: {
          connectorRefs: ["trello", "rag"],
          pluginRefs: ["integration-hub", "rag-knowledge", "queue-ops"],
        },
      },
    },
  },
  {
    id: "sample-summarize-contract",
    name: "Sample Summarize Contract",
    profileId: "arc_default",
    description: "Sample API-backed run for core summarize contract workflow.",
    dependencies: ["campaign-pipelines", "notifications"],
    composition: {
      pluginRefs: ["campaign-pipelines", "notifications"],
      integrationRefs: ["document-input", "summary-output"],
      dataFlow: [
        "document-input -> campaign-pipelines.trigger",
        "campaign-pipelines -> summary-output.dispatch",
        "campaign-pipelines -> notifications.dispatch",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.action"],
      },
      notifications: {
        enabled: true,
        channel: "ops_feed",
        topic: "summary",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:summarize-contract",
      },
      approval: {
        required: false,
        workflowId: "default",
      },
      rules: {
        enabled: true,
        policyId: "summary_policy",
        defaultOutcome: "allow",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        runType: "summarize-contract",
        prompt: "Summarize this document",
        policyOutcome: "allow",
      },
    },
  },
  {
    id: "sample-change-release",
    name: "Sample Change Release",
    profileId: "arc_default",
    description: "Sample API-backed run for core change release workflow with governed rollout.",
    dependencies: ["policy-engine", "approval-workflows", "notifications", "change-management"],
    composition: {
      pluginRefs: ["campaign-pipelines", "policy-engine", "approval-workflows", "notifications", "change-management"],
      integrationRefs: ["change-ticket", "release-window"],
      dataFlow: [
        "change-ticket -> campaign-pipelines.trigger",
        "campaign-pipelines -> policy-engine.evaluate",
        "campaign-pipelines -> approval-workflows.request",
        "campaign-pipelines -> change-management.dispatch",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.step", "workflow.execution.action"],
      },
      notifications: {
        enabled: true,
        channel: "change_control",
        topic: "release",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:change-release",
      },
      approval: {
        required: true,
        workflowId: "default",
      },
      rules: {
        enabled: true,
        policyId: "change_release_policy",
        defaultOutcome: "allow",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        runType: "change-release",
        changeId: "chg-001",
        riskLevel: "high",
        environment: "production",
        policyOutcome: "allow",
        approvalDecision: "approve",
      },
    },
  },
  {
    id: "sample-incident-recovery",
    name: "Sample Incident Recovery",
    profileId: "arc_default",
    description: "Sample API-backed run for core incident recovery workflow and runbook execution.",
    dependencies: ["incident-management", "policy-engine", "notifications", "queue-ops"],
    composition: {
      pluginRefs: ["campaign-pipelines", "incident-management", "policy-engine", "notifications", "queue-ops"],
      integrationRefs: ["incident-source", "runbook-executor"],
      dataFlow: [
        "incident-source -> campaign-pipelines.trigger",
        "campaign-pipelines -> incident-management.classify",
        "campaign-pipelines -> policy-engine.evaluate",
        "campaign-pipelines -> queue-ops.enqueue",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.step"],
      },
      notifications: {
        enabled: true,
        channel: "incident_feed",
        topic: "incident.recovery",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:incident-recovery",
      },
      approval: {
        required: false,
        workflowId: "default",
      },
      rules: {
        enabled: true,
        policyId: "incident_recovery_policy",
        defaultOutcome: "allow",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        runType: "incident-recovery",
        incidentId: "inc-001",
        severity: "critical",
        runbook: "restore-service",
        policyOutcome: "allow",
      },
    },
  },
  {
    id: "sample-access-offboarding",
    name: "Sample Access Offboarding",
    profileId: "arc_default",
    description: "Sample API-backed run for core access offboarding workflow with compliance evidence.",
    dependencies: ["tenancy", "credentials-health", "approval-workflows", "notifications"],
    composition: {
      pluginRefs: ["campaign-pipelines", "tenancy", "credentials-health", "approval-workflows", "notifications"],
      integrationRefs: ["hr-source", "identity-system"],
      dataFlow: [
        "hr-source -> campaign-pipelines.trigger",
        "campaign-pipelines -> tenancy.resolve",
        "campaign-pipelines -> credentials-health.evaluate",
        "campaign-pipelines -> approval-workflows.request",
        "campaign-pipelines -> notifications.dispatch",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.action"],
      },
      notifications: {
        enabled: true,
        channel: "identity_ops",
        topic: "offboarding",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:access-offboarding",
      },
      approval: {
        required: true,
        workflowId: "default",
      },
      rules: {
        enabled: true,
        policyId: "offboarding_policy",
        defaultOutcome: "allow",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        runType: "access-offboarding",
        batchId: "offboard-001",
        sourceSystem: "hr_event",
        policyOutcome: "allow",
        approvalDecision: "approve",
      },
    },
  },
  {
    id: "sample-onboarding-provisioning",
    name: "Sample Onboarding Provisioning",
    profileId: "arc_default",
    description: "Sample API-backed run for onboarding provisioning with policy, approval, and notifications.",
    dependencies: ["tenancy", "credentials-health", "approval-workflows", "notifications"],
    composition: {
      pluginRefs: ["campaign-pipelines", "tenancy", "credentials-health", "approval-workflows", "notifications"],
      integrationRefs: ["hr-source", "identity-system", "workspace-tools"],
      dataFlow: [
        "hr-source -> campaign-pipelines.trigger",
        "campaign-pipelines -> tenancy.resolve",
        "campaign-pipelines -> credentials-health.evaluate",
        "campaign-pipelines -> approval-workflows.request",
        "campaign-pipelines -> notifications.dispatch",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.action"],
      },
      notifications: {
        enabled: true,
        channel: "identity_ops",
        topic: "onboarding",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:onboarding-provisioning",
      },
      approval: {
        required: true,
        workflowId: "default",
      },
      rules: {
        enabled: true,
        policyId: "onboarding_policy",
        defaultOutcome: "allow",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        runType: "onboarding-provisioning",
        batchId: "onboard-001",
        sourceSystem: "hr_event",
        policyOutcome: "allow",
        approvalDecision: "approve",
      },
    },
  },
  {
    id: "sample-compliance-broadcast",
    name: "Sample Compliance Broadcast",
    profileId: "arc_default",
    description: "Sample governed broadcast pipeline using policy and approval gates before dispatch.",
    dependencies: ["policy-engine", "approval-workflows", "notifications", "compliance-center"],
    composition: {
      pluginRefs: ["campaign-pipelines", "policy-engine", "approval-workflows", "notifications", "compliance-center"],
      integrationRefs: ["trello", "broadcast-api", "compliance-archive"],
      dataFlow: [
        "campaign-pipelines.run -> policy-engine.evaluate",
        "campaign-pipelines -> approval-workflows.request",
        "campaign-pipelines -> notifications.dispatch",
        "campaign-pipelines -> broadcast-api.dispatch",
        "campaign-pipelines -> compliance-archive.record",
      ],
    },
    integrations: {
      webhook: {
        enabled: true,
        path: "/plugin/webhooks/test",
        provider: "generic",
        events: ["workflow.execution.created", "workflow.execution.action"],
      },
      notifications: {
        enabled: true,
        channel: "compliance_updates",
        topic: "broadcast",
      },
      cron: {
        enabled: false,
        expression: "",
        queue: "workflow:compliance-broadcast",
      },
      approval: {
        required: true,
        workflowId: "default",
        mode: "manual_gate",
      },
      rules: {
        enabled: true,
        policyId: "broadcast_policy",
        defaultOutcome: "require_approval",
      },
    },
    execution: {
      triggerType: "manual",
      payload: {
        source: "sample-pack",
        campaignId: "cmp_sample_broadcast",
        policyOutcome: "allow",
        approvalDecision: "approve",
        integrations: {
          connectorRefs: ["trello"],
          pluginRefs: ["policy-engine", "approval-workflows", "notifications", "compliance-center"],
        },
      },
    },
  },
];
