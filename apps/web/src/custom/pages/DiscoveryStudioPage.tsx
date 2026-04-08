import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL, fetchPublicRuntimeConfig } from "../../config/runtime";
import type { RuntimePublicConfig, DiscoveryGuardrailRuleTemplate } from "@shared";

type DiscoveryTriggerChannel = "email" | "whatsapp" | "telegram" | "phone" | "form" | "spreadsheet" | "other";

type DiscoveryTrigger = {
  channel: DiscoveryTriggerChannel;
  description: string;
};
interface DiscoveryEvidence {
  id: string;
  label: string;
  type: "screenshot" | "message_sample" | "document" | "other";
  dataUrl?: string;
}

interface DiscoveryStep {
  id: string;
  title: string;
  description: string;
  actor: string;
  systems: string[];
  recipientTeam: string;
  recipientOther: string;
  approvalRequired: boolean;
  approverRole: string;
  existingAutomation: boolean;
  existingAutomationDetails: string;
  automationNotes: string;
  automationType: "manual" | "partial" | "automated";
  automationTool: string;
  automationToolCategory: string;
  automationToolLink: string;
  decisions: DiscoveryDecision[];
  outputs: DiscoveryOutputItem[];
  painPoints: string[];
}

interface DiscoveryDecision {
  id: string;
  condition: string;
  outcome: string;
  parentId?: string | null;
  branchLabel?: string;
  positionX?: number | null;
  positionY?: number | null;
}

type DiscoverySessionStatus = "draft" | "requested" | "in_progress" | "review" | "completed" | "archived";
type DiscoveryCollaboratorRole = "owner" | "collaborator" | "viewer";

interface DiscoveryComment {
  id: string;
  sessionId: string;
  targetType: "session" | "step" | "decision" | "trigger";
  targetId: string | null;
  threadId: string;
  parentId: string | null;
  authorUserId: string | null;
  authorEmail: string | null;
  body: string;
  createdAt: string;
}

type DiscoveryInviteMeta = {
  inviteId: string;
  sessionId: string;
  recipientEmail: string | null;
  role: DiscoveryCollaboratorRole;
  expiresAt: string | null;
  lastSentAt: string | null;
  verifiedAt: string | null;
  accessTokenExpiresAt: string | null;
};

type DiscoveryCollaborator = {
  inviteId: string;
  email: string | null;
  role: DiscoveryCollaboratorRole;
  status: "pending" | "active" | "expired" | "revoked";
  createdAt: string;
  lastSentAt: string | null;
  verifiedAt: string | null;
  lastActiveAt?: string | null;
  lastAccessAt?: string | null;
  lastAccessOutcome?: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
};

type DiscoveryListResult = {
  sessions: DiscoverySession[];
  invite?: DiscoveryInviteMeta;
  rateLimitRetryAfterSeconds?: number;
};

interface DiscoverySession {
  id: string;
  name: string;
  companyName: string;
  companyDisplayName: string;
  companyVisibleToClient: boolean;
  clientStatus: string;
  clientNotes: string;
  collaboratorsCanInvite: boolean;
  introDismissedAt: string | null;
  processFocusTeams: string[];
  processFocusPrimary: string;
  processFocusAutoPrimary: boolean;
  processFocusOther: string;
  projectHandlerName: string;
  projectHandlerAddress: string;
  projectHandlerEmail: string;
  projectHandlerPhone: string;
  projectHandlerVisibleToClient: boolean;
  automationDescription: string;
  automationVisibleToClient: boolean;
  reportSummary: string;
  reportSummaryVisibleToClient: boolean;
  architectureTool: string;
  architectureDecisions: string;
  architectureConstraints: string;
  workflowDesign: string;
  guardrailNotes: string;
  customGuardrailNotes: string;
  customGuardrailRules: CustomGuardrailRule[];
  designPackId: string;
  designPackData: Record<string, string>;
  designPackIgnoredFields: string[];
  guardrailOverrideReason: string;
  guardrailOverrideAt: string | null;
  guardrailOverrideEnabled: boolean;
  guardrailPreRunStatus: "pass" | "warn" | "overridden" | "";
  guardrailPreRunAt: string | null;
  guardrailPreRunOverrideReason: string;
  runtimeTimeoutMinutes: number | null;
  runtimeMaxRuntimeMinutes: number | null;
  runtimeRetryCount: number | null;
  runtimeBackoffStrategy: string;
  runtimeFailFast: boolean;
  runtimeConcurrencyLimit: number | null;
  debugTraceLevel: string;
  debugTraceCorrelationId: boolean;
  debugTraceNotes: string;
  status: DiscoverySessionStatus;
  triggers: DiscoveryTrigger[];
  steps: DiscoveryStep[];
  decisions: DiscoveryDecision[];
  outputs: string[];
  outputsDetailed: DiscoveryOutputItem[];
  painPoints: string[];
  evidence: DiscoveryEvidence[];
  createdAt: string;
  updatedAt: string;
  guardrailWarnings?: Array<{ id: string; label: string; detail: string }>;
}

type CustomGuardrailSeverity = "low" | "medium" | "high";
type CustomGuardrailStatus = "pending" | "addressed" | "waived";

type CustomGuardrailRule = {
  id: string;
  label: string;
  description: string;
  severity: CustomGuardrailSeverity;
  required: boolean;
  status: CustomGuardrailStatus;
  evidence: string;
  source: "session" | "global";
};

type DesignPackField = {
  id: string;
  label: string;
  placeholder?: string;
  helper?: string;
  type?: "text" | "textarea" | "select";
  options?: string[];
};

type DesignPackSection = {
  id: string;
  title: string;
  description?: string;
  fields: DesignPackField[];
};

type DesignPack = {
  id: string;
  label: string;
  description: string;
  sections: DesignPackSection[];
};

const DESIGN_PACKS: DesignPack[] = [
  {
    id: "rag",
    label: "RAG Stack",
    description: "Design a full-stack retrieval-augmented generation system.",
    sections: [
      {
        id: "rag-scope",
        title: "Scope",
        description: "Clarify the problem, users, and success criteria.",
        fields: [
          { id: "rag_problem", label: "Problem statement", placeholder: "What question(s) does the RAG system solve?" },
          { id: "rag_users", label: "Primary users", placeholder: "Who will use the system?" },
          { id: "rag_success", label: "Success metrics", placeholder: "Accuracy, latency, adoption, cost targets." },
        ],
      },
      {
        id: "rag-data",
        title: "Data & Ingestion",
        description: "Define sources, refresh cadence, and access method.",
        fields: [
          { id: "rag_sources", label: "Source systems", placeholder: "Docs, tickets, CRM, internal wikis." },
          { id: "rag_ingestion", label: "Ingestion strategy", placeholder: "Batch, streaming, delta syncs." },
          { id: "rag_refresh", label: "Refresh cadence", placeholder: "Hourly, nightly, on-demand." },
        ],
      },
      {
        id: "rag-retrieval",
        title: "Retrieval Pipeline",
        description: "Outline embeddings, vector store, and ranking.",
        fields: [
          { id: "rag_embeddings", label: "Embedding model", placeholder: "Model family, dimensionality." },
          { id: "rag_vector_store", label: "Vector store", placeholder: "Pinecone, pgvector, Weaviate." },
          { id: "rag_ranking", label: "Ranking strategy", placeholder: "Hybrid search, reranker model." },
        ],
      },
      {
        id: "rag-generation",
        title: "Generation & Safety",
        description: "Define response formatting and guardrails.",
        fields: [
          { id: "rag_prompting", label: "Prompting strategy", placeholder: "System + retrieval + user prompt format." },
          { id: "rag_citations", label: "Citation policy", placeholder: "How to cite sources and handle uncertainty." },
          { id: "rag_safety", label: "Safety controls", placeholder: "PII redaction, policy checks." },
        ],
      },
      {
        id: "rag-eval",
        title: "Evaluation & Monitoring",
        description: "Plan for testing and operations.",
        fields: [
          { id: "rag_eval", label: "Evaluation plan", placeholder: "Golden sets, human review, regression." },
          { id: "rag_monitoring", label: "Monitoring signals", placeholder: "Latency, answer quality, cost." },
          { id: "rag_feedback", label: "User feedback loop", placeholder: "Thumbs, annotations, ticketing." },
        ],
      },
    ],
  },
  {
    id: "n8n",
    label: "n8n Workflow",
    description: "Design an automation workflow with nodes, triggers, and retries.",
    sections: [
      {
        id: "n8n-triggers",
        title: "Trigger & Inputs",
        description: "Specify entry points and input payloads.",
        fields: [
          { id: "n8n_trigger", label: "Trigger type", placeholder: "Webhook, cron, app event." },
          { id: "n8n_inputs", label: "Input payload shape", placeholder: "Required fields and validation." },
        ],
      },
      {
        id: "n8n-flow",
        title: "Workflow Design",
        description: "Map the core steps and external integrations.",
        fields: [
          { id: "n8n_nodes", label: "Key nodes", placeholder: "List of nodes and purpose." },
          { id: "n8n_integrations", label: "External systems", placeholder: "APIs, databases, SaaS." },
          { id: "n8n_branching", label: "Branching logic", placeholder: "IF/ELSE, loops, routing." },
        ],
      },
      {
        id: "n8n-guardrails",
        title: "Guardrails & Reliability",
        description: "Capture error handling, retries, and observability.",
        fields: [
          { id: "n8n_errors", label: "Error handling", placeholder: "Error nodes, fallback paths." },
          { id: "n8n_retries", label: "Retry strategy", placeholder: "Backoff, max attempts." },
          { id: "n8n_logging", label: "Logging/alerts", placeholder: "Logs, alerts, debug." },
        ],
      },
    ],
  },
  {
    id: "chatbot",
    label: "Chatbot Experience",
    description: "Define channels, tone, and human handoff.",
    sections: [
      {
        id: "chatbot-channel",
        title: "Channels & Access",
        description: "Where the bot lives and who can access it.",
        fields: [
          { id: "chatbot_channels", label: "Channels", placeholder: "Web, Slack, WhatsApp, SMS." },
          { id: "chatbot_auth", label: "Authentication", placeholder: "SSO, invite-only, public." },
        ],
      },
      {
        id: "chatbot-personality",
        title: "Personality & UX",
        description: "Define tone, UI, and escalation behavior.",
        fields: [
          { id: "chatbot_tone", label: "Tone of voice", placeholder: "Formal, friendly, concise." },
          { id: "chatbot_handoff", label: "Human handoff", placeholder: "Escalation triggers, routing." },
          { id: "chatbot_fallback", label: "Fallback behavior", placeholder: "When to refuse or ask clarifying questions." },
        ],
      },
      {
        id: "chatbot-knowledge",
        title: "Knowledge & Context",
        description: "Identify knowledge sources and context retention.",
        fields: [
          { id: "chatbot_sources", label: "Knowledge sources", placeholder: "FAQ, docs, CRM, tickets." },
          { id: "chatbot_context", label: "Context window", placeholder: "Session memory and retention." },
        ],
      },
    ],
  },
  {
    id: "wordpress",
    label: "WordPress Automation",
    description: "Capture the setup for a WordPress workflow or migration.",
    sections: [
      {
        id: "wp-site",
        title: "Site Setup",
        description: "Access, hosting, and core configuration.",
        fields: [
          { id: "wp_access", label: "Site access", placeholder: "Admin access, staging, SSH." },
          { id: "wp_hosting", label: "Hosting environment", placeholder: "Managed hosting, VPS, shared." },
          { id: "wp_themes", label: "Themes & builders", placeholder: "Theme, page builder, child themes." },
        ],
      },
      {
        id: "wp-content",
        title: "Content & Migration",
        description: "Define content sources and migration needs.",
        fields: [
          { id: "wp_content", label: "Content inventory", placeholder: "Posts, pages, media, custom types." },
          { id: "wp_migration", label: "Migration strategy", placeholder: "Manual, plugin, API export." },
        ],
      },
      {
        id: "wp-automation",
        title: "Automation & Integrations",
        description: "List automation or integration requirements.",
        fields: [
          { id: "wp_integrations", label: "Integrations", placeholder: "CRM, analytics, email, payments." },
          { id: "wp_security", label: "Security & backups", placeholder: "Plugins, backups, monitoring." },
        ],
      },
    ],
  },
  {
    id: "custom",
    label: "Custom Blueprint",
    description: "Use a lightweight template for other automation types.",
    sections: [
      {
        id: "custom-core",
        title: "Core Requirements",
        description: "Capture the essentials for any automation build.",
        fields: [
          { id: "custom_outcome", label: "Desired outcome", placeholder: "What should the automation achieve?" },
          { id: "custom_dependencies", label: "Dependencies", placeholder: "APIs, teams, access requirements." },
          { id: "custom_risks", label: "Risks & constraints", placeholder: "Compliance, latency, cost." },
        ],
      },
    ],
  },
];

interface DiscoveryOutputItem {
  id: string;
  label: string;
  createdBy: string;
  requiresApproval: boolean;
  approverRole: string;
}

type DiscoveryAiSuggestionKind = "step_automation" | "session_summary" | "workflow_draft" | "guardrail_lint";

interface DiscoveryAiSuggestionPayload {
  generatedAt: string;
  source: "heuristic";
  summary?: string;
  workflowDraft?: string;
  lintNotes?: string;
  lintItems?: string[];
  automation?: {
    automationType: "manual" | "partial" | "automated";
    automationTool: string;
    automationNotes: string;
    rationale?: string;
  };
}

interface DiscoveryAiSuggestion {
  id: string;
  sessionId: string;
  stepId: string | null;
  kind: DiscoveryAiSuggestionKind;
  payload: DiscoveryAiSuggestionPayload;
  createdAt: string;
  updatedAt: string;
  createdByUserId: string | null;
  updatedByUserId: string | null;
}

type CronJob = {
  id: string;
  name: string;
  targetPath: string;
  scheduleType: "cron" | "interval";
  cronExpression: string | null;
  intervalMinutes: number | null;
  timezone: string;
  enabled: boolean;
  nextRunAt: string | null;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};


const triggerOptions: Array<{ id: DiscoveryTriggerChannel; label: string }> = [
  { id: "email", label: "Email" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "telegram", label: "Telegram" },
  { id: "phone", label: "Phone" },
  { id: "form", label: "Form" },
  { id: "spreadsheet", label: "Spreadsheet" },
  { id: "other", label: "Other" },
];

const triggerLabel = (channel: DiscoveryTriggerChannel) =>
  triggerOptions.find((option) => option.id === channel)?.label ?? channel;

const focusOptions = [
  "Support team",
  "Sales team",
  "Marketing team",
  "Operations team",
  "Finance team",
  "HR team",
  "IT team",
  "Customer success",
  "Other",
] as const;

const outputSuggestions = ["Invoice", "Quote", "CAD file", "Report", "Approval email"] as const;

const resolveServerHost = () => {
  if (typeof window === "undefined") {
    return "dashboard server";
  }
  return window.location.host || "dashboard server";
};

const parseCommaList = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const stringifyCommaList = (items: string[]) => items.join(", ");

const shortenText = (value: string, max = 42) => {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
};

const splitText = (value: string, maxPerLine = 22) => {
  const trimmed = value.trim();
  if (!trimmed) return ["..."];
  if (trimmed.length <= maxPerLine) return [trimmed];
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxPerLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
    if (lines.length === 2) break;
  }
  if (lines.length < 2 && current) lines.push(current);
  if (lines.length === 0) lines.push(trimmed.slice(0, maxPerLine));
  if (trimmed.length > lines.join(" ").length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > maxPerLine - 1 ? `${last.slice(0, maxPerLine - 1)}…` : `${last}…`;
  }
  return lines.slice(0, 2);
};

type GuardrailIssue = {
  id: string;
  label: string;
  detail: string;
};

const mergeCustomGuardrailRules = (
  sessionRules: CustomGuardrailRule[],
  globalRules: DiscoveryGuardrailRuleTemplate[],
): CustomGuardrailRule[] => {
  const seen = new Set(sessionRules.map((rule) => rule.id));
  const merged = [...sessionRules];
  globalRules.forEach((rule) => {
    if (seen.has(rule.id)) {
      return;
    }
    merged.push({
      id: rule.id,
      label: rule.label,
      description: rule.description,
      severity: rule.severity,
      required: rule.required,
      status: "pending",
      evidence: "",
      source: "global",
    });
  });
  return merged;
};

const collectGuardrailIssues = (
  session: DiscoverySession,
  globalRules: DiscoveryGuardrailRuleTemplate[],
  globalPrompts: string[],
): GuardrailIssue[] => {
  const text = [
    session.architectureDecisions,
    session.architectureConstraints,
    session.workflowDesign,
    session.guardrailNotes,
    session.customGuardrailNotes,
    ...session.customGuardrailRules.map((rule) => rule.evidence ?? ""),
  ]
    .join(" ")
    .toLowerCase();
  const hasErrorHandling = /(error|exception|failure|on error|error path|error node)/.test(text);
  const hasLogging = /(log|logging|debug|trace|audit)/.test(text);
  const hasTimeout = /(timeout|time out|time-out|deadline)/.test(text) || Boolean(session.runtimeTimeoutMinutes);
  const hasRetry = /(retry|re-try|backoff)/.test(text) || Boolean(session.runtimeRetryCount);
  const hasLoopLimit = /(loop limit|max iterations|iteration limit|exit condition|stop condition)/.test(text);
  const hasConcurrency = /(concurrency|rate limit|throttle|queue|parallel)/.test(text) || Boolean(session.runtimeConcurrencyLimit);
  const hasFailFast = /(fail-fast|fail fast)/.test(text) || session.runtimeFailFast;
  const issues: GuardrailIssue[] = [];
  if (!hasErrorHandling) {
    issues.push({
      id: "error-handling",
      label: "Missing error handling",
      detail: "Describe the error path or error node for failed steps.",
    });
  }
  if (!hasLogging) {
    issues.push({
      id: "logging",
      label: "Missing logging or debug trail",
      detail: "Specify log/trace output for critical steps.",
    });
  }
  if (!hasTimeout) {
    issues.push({
      id: "timeout",
      label: "Missing timeout policy",
      detail: "Define timeouts for network or long-running steps.",
    });
  }
  if (!hasRetry) {
    issues.push({
      id: "retry",
      label: "Missing retry/backoff",
      detail: "Define retry and backoff behavior for transient failures.",
    });
  }
  if (!hasLoopLimit) {
    issues.push({
      id: "loop-limit",
      label: "Missing loop or exit limits",
      detail: "Define max iterations or explicit exit conditions.",
    });
  }
  if (!hasConcurrency) {
    issues.push({
      id: "concurrency",
      label: "Missing concurrency/rate limits",
      detail: "Define concurrency caps or rate limits.",
    });
  }
  if (!hasFailFast) {
    issues.push({
      id: "fail-fast",
      label: "Missing fail-fast policy",
      detail: "Specify fail-fast behavior for critical failures.",
    });
  }

  if (globalPrompts.length > 0 && !session.customGuardrailNotes.trim()) {
    issues.push({
      id: "custom-guardrail-notes",
      label: "Missing custom guardrail notes",
      detail: "Document the global guardrail prompts in the custom guardrail notes.",
    });
  }

  const mergedRules = mergeCustomGuardrailRules(session.customGuardrailRules, globalRules);
  mergedRules.forEach((rule) => {
    if (rule.required && rule.status === "pending") {
      issues.push({
        id: `custom-${rule.id}`,
        label: `Guardrail pending: ${rule.label}`,
        detail: rule.description || "Address or waive this custom guardrail.",
      });
    }
    if (rule.status === "waived" && !rule.evidence.trim()) {
      issues.push({
        id: `custom-waiver-${rule.id}`,
        label: "Waived guardrail missing reason",
        detail: `Provide a waiver reason for "${rule.label}".`,
      });
    }
  });
  return issues;
};

const buildDecisionLayout = (decisions: DiscoveryDecision[]) => {
  const nodeWidth = 180;
  const nodeHeight = 90;
  const outcomeWidth = 220;
  const outcomeHeight = 60;
  const outcomeGap = 120;
  const columnGap = 220;
  const rowGap = 130;
  const startX = 200;
  const startY = 40;
  const indexById = new Map(decisions.map((decision, index) => [decision.id, index]));
  const byId = new Map(decisions.map((decision) => [decision.id, decision]));
  const depthCache = new Map<string, number>();
  const visiting = new Set<string>();

  const resolveDepth = (id: string): number => {
    if (depthCache.has(id)) return depthCache.get(id) ?? 0;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const node = byId.get(id);
    let depth = 0;
    if (node?.parentId && byId.has(node.parentId)) {
      depth = resolveDepth(node.parentId) + 1;
    }
    visiting.delete(id);
    depthCache.set(id, depth);
    return depth;
  };

  const levels = new Map<number, DiscoveryDecision[]>();
  decisions.forEach((decision) => {
    const depth = resolveDepth(decision.id);
    const list = levels.get(depth) ?? [];
    list.push(decision);
    levels.set(depth, list);
  });

  levels.forEach((list) => {
    list.sort((a, b) => (indexById.get(a.id) ?? 0) - (indexById.get(b.id) ?? 0));
  });

  const nodes = decisions.map((decision) => {
    const depth = resolveDepth(decision.id);
    const rowIndex = levels.get(depth)?.findIndex((item) => item.id === decision.id) ?? 0;
    const x = typeof decision.positionX === "number" ? decision.positionX : startX + depth * columnGap;
    const y = typeof decision.positionY === "number" ? decision.positionY : startY + rowIndex * rowGap;
    return { decision, x, y, depth };
  });

  const nodeById = new Map(nodes.map((node) => [node.decision.id, node]));
  const edges = decisions
    .filter((decision) => decision.parentId && nodeById.has(decision.parentId))
    .map((decision) => {
      const from = nodeById.get(decision.parentId ?? "");
      const to = nodeById.get(decision.id);
      return from && to ? { from, to, label: decision.branchLabel } : null;
    })
    .filter((edge): edge is NonNullable<typeof edge> => Boolean(edge));

  const maxDepth = Math.max(0, ...nodes.map((node) => node.depth));
  const maxRows = Math.max(1, ...Array.from(levels.values()).map((list) => list.length));
  const minX = Math.min(...nodes.map((node) => node.x - nodeWidth / 2), startX - nodeWidth / 2);
  const minY = Math.min(...nodes.map((node) => node.y - nodeHeight / 2), startY - nodeHeight / 2);
  const maxX = Math.max(
    ...nodes.map((node) => node.x + nodeWidth / 2 + outcomeGap + outcomeWidth),
    startX + maxDepth * columnGap + nodeWidth / 2 + outcomeGap + outcomeWidth,
  );
  const maxY = Math.max(...nodes.map((node) => node.y + nodeHeight / 2), startY + maxRows * rowGap);
  const width = Math.max(720, maxX - minX + 120);
  const height = Math.max(200, maxY - minY + 120);

  return {
    nodes,
    edges,
    width,
    height,
    nodeWidth,
    nodeHeight,
    outcomeWidth,
    outcomeHeight,
    outcomeGap,
    boundsMinX: minX,
    boundsMaxX: maxX,
    boundsMinY: minY,
    boundsMaxY: maxY,
  };
};

const progressChecklist = (session: DiscoverySession) => [
  {
    key: "trigger",
    label: "Describe the trigger",
    done: session.triggers.some((trigger) => trigger.description.trim().length > 0),
  },
  { key: "steps", label: "Add manual steps", done: session.steps.length > 0 },
  {
    key: "decisions",
    label: "Capture decisions",
    done: session.decisions.length > 0 || session.steps.some((step) => (step.decisions ?? []).length > 0),
  },
  {
    key: "outputs",
    label: "Define outputs",
    done: session.outputs.length > 0 || session.steps.some((step) => (step.outputs ?? []).length > 0),
  },
  {
    key: "painPoints",
    label: "List pain points",
    done: session.painPoints.length > 0 || session.steps.some((step) => (step.painPoints ?? []).length > 0),
  },
  { key: "evidence", label: "Upload example evidence", done: session.evidence.length > 0 },
];

const computeProgressPercent = (session: DiscoverySession) => {
  const list = progressChecklist(session);
  const completed = list.filter((item) => item.done).length;
  return Math.round((completed / list.length) * 100);
};

const statusOptions: Array<{ id: DiscoverySessionStatus; label: string }> = [
  { id: "draft", label: "Draft" },
  { id: "requested", label: "Requested" },
  { id: "in_progress", label: "In Progress" },
  { id: "review", label: "Review" },
  { id: "completed", label: "Completed" },
  { id: "archived", label: "Archived" },
];

const renderMarkdownBlocks = (markdown: string) => {
  const lines = markdown.split(/\r?\n/);
  const blocks: Array<{ type: "heading" | "paragraph" | "list"; content: string | string[]; level?: number }> = [];
  let listBuffer: string[] = [];

  const flushList = () => {
    if (listBuffer.length === 0) return;
    blocks.push({ type: "list", content: listBuffer });
    listBuffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      flushList();
      continue;
    }
    if (line.startsWith("#")) {
      flushList();
      const match = line.match(/^(#+)\s+(.*)$/);
      if (match) {
        blocks.push({ type: "heading", content: match[2], level: Math.min(match[1].length, 3) });
        continue;
      }
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      listBuffer.push(line.slice(2).trim());
      continue;
    }
    flushList();
    blocks.push({ type: "paragraph", content: line });
  }
  flushList();

  return blocks.map((block, index) => {
    if (block.type === "heading") {
      const level = block.level ?? 2;
      const className =
        level === 1
          ? "text-lg font-semibold text-slate-900 dark:text-white"
          : level === 2
            ? "text-base font-semibold text-slate-800 dark:text-slate-100"
            : "text-sm font-semibold text-slate-700 dark:text-slate-200";
      return (
        <div key={`heading-${index}`} className={className}>
          {block.content as string}
        </div>
      );
    }
    if (block.type === "list") {
      return (
        <ul key={`list-${index}`} className="list-disc pl-5 text-sm text-slate-600 dark:text-slate-300">
          {(block.content as string[]).map((item, itemIndex) => (
            <li key={`${index}-${itemIndex}`}>{item}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={`paragraph-${index}`} className="text-sm text-slate-600 dark:text-slate-300">
        {block.content as string}
      </p>
    );
  });
};

const emptySession = (): DiscoverySession => {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: "",
    companyName: "",
    companyDisplayName: "",
    companyVisibleToClient: false,
    clientStatus: "",
    clientNotes: "",
    collaboratorsCanInvite: false,
    introDismissedAt: null,
    processFocusTeams: [],
    processFocusPrimary: "",
    processFocusAutoPrimary: true,
    processFocusOther: "",
    projectHandlerName: "",
    projectHandlerAddress: "",
    projectHandlerEmail: "",
    projectHandlerPhone: "",
    projectHandlerVisibleToClient: false,
    automationDescription: "",
    automationVisibleToClient: false,
    reportSummary: "",
    reportSummaryVisibleToClient: false,
    architectureTool: "",
    architectureDecisions: "",
    architectureConstraints: "",
    workflowDesign: "",
    guardrailNotes: "",
    customGuardrailNotes: "",
    customGuardrailRules: [],
    designPackId: "",
    designPackData: {},
    designPackIgnoredFields: [],
    guardrailOverrideReason: "",
    guardrailOverrideAt: null,
    guardrailOverrideEnabled: false,
    guardrailPreRunStatus: "",
    guardrailPreRunAt: null,
    guardrailPreRunOverrideReason: "",
    runtimeTimeoutMinutes: null,
    runtimeMaxRuntimeMinutes: null,
    runtimeRetryCount: null,
    runtimeBackoffStrategy: "",
    runtimeFailFast: false,
    runtimeConcurrencyLimit: null,
    debugTraceLevel: "",
    debugTraceCorrelationId: false,
    debugTraceNotes: "",
    status: "draft",
    triggers: [{ channel: "email", description: "" }],
    steps: [],
    decisions: [],
    outputs: [],
    outputsDetailed: [],
    painPoints: [],
    evidence: [],
    createdAt: now,
    updatedAt: now,
  };
};

const useDiscoveryApi = (
  inviteToken?: string,
  accessToken?: string | null,
  onAccessToken?: (token: string) => void,
) => {
  const list = async (): Promise<DiscoveryListResult> => {
    if (inviteToken) {
      const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}`, {
        headers: accessToken ? { "x-discovery-access-token": accessToken } : undefined,
      });
      if (!response.ok) {
        if (response.status === 429) {
          const json = (await response.json().catch(() => ({}))) as {
            errorInfo?: { code?: string; retryAfterSeconds?: number };
          };
          if (json.errorInfo?.code === "rate_limited") {
            return { sessions: [], rateLimitRetryAfterSeconds: json.errorInfo.retryAfterSeconds ?? 30 };
          }
        }
        if (response.status === 410) {
          throw new Error("Invite expired");
        }
        if (response.status === 403) {
          const json = (await response.json().catch(() => ({}))) as { errorInfo?: { code?: string } };
          if (json.errorInfo?.code === "verification_required") {
            throw new Error("Verification required");
          }
          if (json.errorInfo?.code === "access_token_required") {
            throw new Error("Access token required");
          }
          if (json.errorInfo?.code === "access_token_expired") {
            throw new Error("Access token expired");
          }
          if (json.errorInfo?.code === "access_token_idle") {
            throw new Error("Session locked");
          }
        }
        if (response.status === 404) {
          const json = (await response.json().catch(() => ({}))) as { error?: string };
          if (json.error === "Session not found") {
            return { sessions: [] };
          }
        }
        throw new Error(`Failed to load invite (${response.status})`);
      }
      const json = (await response.json()) as { data?: DiscoverySession | null; meta?: DiscoveryInviteMeta };
      return { sessions: json.data ? [json.data] : [], invite: json.meta };
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/sessions`);
    if (!response.ok) {
      throw new Error(`Failed to load sessions (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoverySession[] };
    return { sessions: Array.isArray(json.data) ? json.data : [] };
  };

  const get = async (id: string): Promise<DiscoverySession | null> => {
    if (inviteToken) {
      const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}`, {
        headers: accessToken ? { "x-discovery-access-token": accessToken } : undefined,
      });
      if (!response.ok) {
        if (response.status === 429) {
          const json = (await response.json().catch(() => ({}))) as {
            errorInfo?: { code?: string; retryAfterSeconds?: number };
          };
          if (json.errorInfo?.code === "rate_limited") {
            const retryAfterSeconds = json.errorInfo.retryAfterSeconds ?? 30;
            throw new Error(`Rate limited (${retryAfterSeconds}s)`);
          }
        }
        if (response.status === 410) {
          throw new Error("Invite expired");
        }
        if (response.status === 403) {
          const json = (await response.json().catch(() => ({}))) as { errorInfo?: { code?: string } };
          if (json.errorInfo?.code === "verification_required") {
            throw new Error("Verification required");
          }
          if (json.errorInfo?.code === "access_token_required") {
            throw new Error("Access token required");
          }
          if (json.errorInfo?.code === "access_token_expired") {
            throw new Error("Access token expired");
          }
          if (json.errorInfo?.code === "access_token_idle") {
            throw new Error("Session locked");
          }
        }
        if (response.status === 404) {
          return null;
        }
        throw new Error(`Failed to load invite (${response.status})`);
      }
      const json = (await response.json()) as { data?: DiscoverySession | null };
      return json.data ?? null;
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(id)}`);
    if (!response.ok) {
      if (response.status === 404) {
        return null;
      }
      throw new Error(`Failed to load session (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoverySession };
    return json.data ?? null;
  };

  const save = async (
    session: DiscoverySession,
    options?: { autosave?: boolean },
  ): Promise<DiscoverySession> => {
    if (inviteToken) {
      const response = await apiFetch(
        `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/sessions/${encodeURIComponent(session.id)}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { "x-discovery-access-token": accessToken } : {}),
          },
          body: JSON.stringify(session),
        },
      );
      if (!response.ok) {
        throw new Error(`Failed to save session (${response.status})`);
      }
      const json = (await response.json()) as { data?: DiscoverySession };
      if (!json.data) {
        throw new Error("Invalid save response");
      }
      return json.data;
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(session.id)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...(options?.autosave ? { "x-discovery-autosave": "1" } : {}),
      },
      body: JSON.stringify(session),
    });
    if (!response.ok) {
      throw new Error(`Failed to save session (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoverySession };
    if (!json.data) {
      throw new Error("Invalid save response");
    }
    return json.data;
  };

  const remove = async (id: string): Promise<void> => {
    if (inviteToken) {
      throw new Error("Invite sessions cannot be deleted");
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      throw new Error(`Failed to delete session (${response.status})`);
    }
  };

  const listComments = async (sessionId: string): Promise<DiscoveryComment[]> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/sessions/${encodeURIComponent(sessionId)}/comments`
      : `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/comments`;
    const response = await apiFetch(url, {
      headers: inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : undefined,
    });
    if (!response.ok) {
      throw new Error(`Failed to load comments (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryComment[] };
    return Array.isArray(json.data) ? json.data : [];
  };

  const createComment = async (
    sessionId: string,
    payload: { body: string; targetType?: "session" | "step" | "decision" | "trigger"; targetId?: string | null; parentId?: string | null },
  ): Promise<DiscoveryComment> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/sessions/${encodeURIComponent(sessionId)}/comments`
      : `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/comments`;
    const response = await apiFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error(`Failed to create comment (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryComment };
    if (!json.data) {
      throw new Error("Invalid comment response");
    }
    return json.data;
  };

  const updateComment = async (sessionId: string, commentId: string, body: string): Promise<DiscoveryComment> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/sessions/${encodeURIComponent(sessionId)}/comments/${encodeURIComponent(commentId)}`
      : `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/comments/${encodeURIComponent(commentId)}`;
    const response = await apiFetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : {}),
      },
      body: JSON.stringify({ body }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to update comment (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryComment };
    if (!json.data) {
      throw new Error("Invalid comment response");
    }
    return json.data;
  };

  const deleteComment = async (sessionId: string, commentId: string): Promise<void> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/sessions/${encodeURIComponent(sessionId)}/comments/${encodeURIComponent(commentId)}`
      : `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/comments/${encodeURIComponent(commentId)}`;
    const response = await apiFetch(url, {
      method: "DELETE",
      headers: inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : undefined,
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to delete comment (${response.status})`);
    }
  };

  const listCollaborators = async (sessionId?: string): Promise<DiscoveryCollaborator[]> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/collaborators`
      : sessionId
        ? `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/collaborators`
        : "";
    if (!url) {
      return [];
    }
    const response = await apiFetch(url, {
      headers: inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : undefined,
    });
    if (!response.ok) {
      throw new Error(`Failed to load collaborators (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryCollaborator[] };
    return Array.isArray(json.data) ? json.data : [];
  };

  const inviteCollaborator = async (payload: {
    email: string;
    role: DiscoveryCollaboratorRole;
    sessionId?: string;
  }): Promise<{ collaborator: DiscoveryCollaborator; inviteUrl: string }> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/collaborators`
      : payload.sessionId
        ? `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(payload.sessionId)}/collaborators`
        : "";
    if (!url) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : {}),
      },
      body: JSON.stringify({ email: payload.email, role: payload.role }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to invite collaborator (${response.status})`);
    }
    const json = (await response.json()) as { data?: { collaborator: DiscoveryCollaborator; inviteUrl: string } };
    if (!json.data) {
      throw new Error("Invalid collaborator response");
    }
    return json.data;
  };

  const revokeCollaborator = async (inviteId: string, sessionId?: string): Promise<void> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/collaborators/${encodeURIComponent(inviteId)}`
      : sessionId
        ? `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/collaborators/${encodeURIComponent(inviteId)}`
        : "";
    if (!url) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(url, {
      method: "DELETE",
      headers: inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : undefined,
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to revoke collaborator (${response.status})`);
    }
  };

  const updateCollaboratorRole = async (
    inviteId: string,
    role: DiscoveryCollaboratorRole,
    sessionId?: string,
  ): Promise<void> => {
    const url = inviteToken
      ? `${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/collaborators/${encodeURIComponent(inviteId)}`
      : sessionId
        ? `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/collaborators/${encodeURIComponent(inviteId)}`
        : "";
    if (!url) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(url, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(inviteToken && accessToken ? { "x-discovery-access-token": accessToken } : {}),
      },
      body: JSON.stringify({ role }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to update role (${response.status})`);
    }
  };

  const createInvite = async (
    sessionId: string,
    ttlDays = 14,
  ): Promise<{ url: string; expiresAt: string | null; inviteId: string }> => {
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, ttlDays }),
    });
    if (!response.ok) {
      throw new Error(`Failed to create invite (${response.status})`);
    }
    const json = (await response.json()) as { data?: { url: string; expiresAt: string | null; inviteId: string } };
    if (!json.data) {
      throw new Error("Invalid invite response");
    }
    return json.data;
  };

  const sendDiscoveryRequest = async (
    sessionId: string,
    payload: { email: string; message?: string; ttlDays?: number },
  ): Promise<{ inviteUrl: string; expiresAt: string | null; inviteId: string; session: DiscoverySession }> => {
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to send request (${response.status})`);
    }
    const json = (await response.json()) as {
      data?: { inviteUrl: string; expiresAt: string | null; inviteId: string; session: DiscoverySession };
    };
    if (!json.data) {
      throw new Error("Invalid request response");
    }
    return json.data;
  };

  const sendInviteReminder = async (inviteId: string, message?: string): Promise<void> => {
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invites/${encodeURIComponent(inviteId)}/remind`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to send reminder (${response.status})`);
    }
  };

  const revokeInvite = async (inviteId: string): Promise<void> => {
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invites/${encodeURIComponent(inviteId)}/revoke`, {
      method: "POST",
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to revoke invite (${response.status})`);
    }
  };

  const fetchInviteVerificationCode = async (
    inviteId: string,
  ): Promise<{ code: string; expiresAt: string } | null> => {
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/invites/${encodeURIComponent(inviteId)}/verification-code`,
    );
    if (!response.ok) {
      if (response.status === 404 || response.status === 410) {
        return null;
      }
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to load verification code (${response.status})`);
    }
    const json = (await response.json()) as { data?: { code: string; expiresAt: string } };
    return json.data ?? null;
  };

  const generateInviteVerificationCode = async (
    inviteId: string,
  ): Promise<{ code: string; expiresAt: string }> => {
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/invites/${encodeURIComponent(inviteId)}/verification-code`,
      { method: "POST" },
    );
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to generate verification code (${response.status})`);
    }
    const json = (await response.json()) as { data?: { code: string; expiresAt: string } };
    if (!json.data) {
      throw new Error("Invalid verification code response");
    }
    return json.data;
  };

  const refreshInvite = async (): Promise<void> => {
    if (!inviteToken) return;
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/refresh`, {
      method: "POST",
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to refresh invite (${response.status})`);
    }
  };

  const requestInviteAccess = async (): Promise<{ expiresAt: string }> => {
    if (!inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/request-access`, {
      method: "POST",
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to send verification code (${response.status})`);
    }
    const json = (await response.json()) as { data?: { expiresAt: string } };
    if (!json.data) {
      throw new Error("Invalid verification response");
    }
    return json.data;
  };

  const verifyInviteAccess = async (code: string): Promise<void> => {
    if (!inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/invite/${encodeURIComponent(inviteToken)}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as {
        error?: string;
        errorInfo?: { code?: string; retryAfterSeconds?: number };
      };
      if (json.errorInfo?.code === "verification_locked") {
        const retryAfter = json.errorInfo.retryAfterSeconds ?? 0;
        throw new Error(
          retryAfter > 0
            ? `Too many attempts. Try again in ${retryAfter} seconds.`
            : "Too many attempts. Try again later.",
        );
      }
      throw new Error(json.error ?? `Verification failed (${response.status})`);
    }
    const json = (await response.json()) as { data?: { accessToken: string; expiresAt: string } };
    if (!json.data?.accessToken) {
      throw new Error("Invalid verification response");
    }
    const key = `discovery_access_${inviteToken}`;
    try {
      window.localStorage.setItem(key, json.data.accessToken);
    } catch {
      // Ignore storage errors.
    }
    onAccessToken?.(json.data.accessToken);
  };

  const getAiStatus = async (): Promise<boolean> => {
    if (inviteToken) {
      return false;
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/ai/status`);
    if (!response.ok) {
      return false;
    }
    const json = (await response.json()) as { data?: { enabled?: boolean } };
    return Boolean(json.data?.enabled);
  };

  const listAiSuggestions = async (sessionId: string): Promise<DiscoveryAiSuggestion[]> => {
    if (inviteToken) {
      return [];
    }
    const response = await apiFetch(`${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/ai`);
    if (!response.ok) {
      if (response.status === 404) {
        return [];
      }
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to load AI suggestions (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryAiSuggestion[] };
    return Array.isArray(json.data) ? json.data : [];
  };

  const suggestStepAutomation = async (
    sessionId: string,
    stepId: string,
  ): Promise<DiscoveryAiSuggestion> => {
    if (inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/ai/steps/${encodeURIComponent(stepId)}/automation`,
      { method: "POST" },
    );
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to generate automation suggestion (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryAiSuggestion };
    if (!json.data) {
      throw new Error("Invalid AI suggestion response");
    }
    return json.data;
  };

  const suggestSessionSummary = async (sessionId: string): Promise<DiscoveryAiSuggestion> => {
    if (inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/ai/summary`,
      { method: "POST" },
    );
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to generate summary (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryAiSuggestion };
    if (!json.data) {
      throw new Error("Invalid AI summary response");
    }
    return json.data;
  };

  const suggestWorkflowDraft = async (sessionId: string): Promise<DiscoveryAiSuggestion> => {
    if (inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/ai/workflow`,
      { method: "POST" },
    );
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to generate workflow draft (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryAiSuggestion };
    if (!json.data) {
      throw new Error("Invalid AI workflow response");
    }
    return json.data;
  };

  const suggestGuardrailLint = async (sessionId: string): Promise<DiscoveryAiSuggestion> => {
    if (inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/ai/guardrails`,
      { method: "POST" },
    );
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to generate guardrail lint (${response.status})`);
    }
    const json = (await response.json()) as { data?: DiscoveryAiSuggestion };
    if (!json.data) {
      throw new Error("Invalid AI guardrail response");
    }
    return json.data;
  };

  const runGuardrailPrecheck = async (sessionId: string, overrideReason?: string): Promise<{
    status: "pass" | "warn" | "overridden";
    warnings: Array<{ id: string; label: string; detail: string }>;
    session: DiscoverySession;
  }> => {
    if (inviteToken) {
      throw new Error("Invite token missing");
    }
    const response = await apiFetch(
      `${API_URL}/plugin/discovery-studio/sessions/${encodeURIComponent(sessionId)}/guardrails/validate`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ overrideReason }),
      },
    );
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to run guardrail precheck (${response.status})`);
    }
    const json = (await response.json()) as {
      data?: { status?: "pass" | "warn" | "overridden"; warnings?: Array<{ id: string; label: string; detail: string }>; session?: DiscoverySession };
    };
    if (!json.data?.status || !json.data?.session) {
      throw new Error("Invalid guardrail precheck response");
    }
    return { status: json.data.status, warnings: json.data.warnings ?? [], session: json.data.session };
  };

  return {
    list,
    get,
    save,
    remove,
    listComments,
    createComment,
    updateComment,
    deleteComment,
    listCollaborators,
    inviteCollaborator,
    revokeCollaborator,
    updateCollaboratorRole,
    createInvite,
    sendDiscoveryRequest,
    sendInviteReminder,
    revokeInvite,
    fetchInviteVerificationCode,
    generateInviteVerificationCode,
    refreshInvite,
    requestInviteAccess,
    verifyInviteAccess,
    getAiStatus,
    listAiSuggestions,
    suggestStepAutomation,
    suggestSessionSummary,
    suggestWorkflowDraft,
    suggestGuardrailLint,
    runGuardrailPrecheck,
  };
};

const useCronApi = () => {
  const listJobs = async (): Promise<CronJob[]> => {
    const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs`);
    if (!response.ok) {
      throw new Error(`Failed to load cron jobs (${response.status})`);
    }
    const json = (await response.json()) as { data?: CronJob[] };
    return Array.isArray(json.data) ? json.data : [];
  };

  const createJob = async (payload: {
    name: string;
    targetPath: string;
    scheduleType: "cron" | "interval";
    cronExpression?: string;
    intervalMinutes?: number;
    timezone: string;
  }): Promise<CronJob> => {
    const response = await apiFetch(`${API_URL}/plugin/cronjobs/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to create cron job (${response.status})`);
    }
    const json = (await response.json()) as { data?: CronJob };
    if (!json.data) {
      throw new Error("Invalid cron job response");
    }
    return json.data;
  };

  return { listJobs, createJob };
};

const usePdfApi = () => {
  const renderDiscoveryPdf = async (session: DiscoverySession): Promise<{ id: string; fileName: string }> => {
    const response = await apiFetch(`${API_URL}/plugin/pdf/render`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId: "discovery.summary",
        output: "store",
        title: session.name || "Discovery Summary",
        source: { type: "discovery-session", id: session.id },
        metadata: {
          company: session.companyDisplayName || session.companyName,
        },
        data: session,
      }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to render PDF (${response.status})`);
    }
    const json = (await response.json()) as { data?: { id: string; fileName: string } };
    if (!json.data) {
      throw new Error("Invalid PDF response");
    }
    return json.data;
  };

  const downloadPdf = async (id: string, fileName: string) => {
    const response = await apiFetch(`${API_URL}/plugin/pdf/files/${encodeURIComponent(id)}`);
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to download PDF (${response.status})`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName || "discovery-summary.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return { renderDiscoveryPdf, downloadPdf };
};

export const DiscoveryStudioPage = ({
  variant = "internal",
  inviteToken,
  allowClientSessionCreation = false,
  aiAssistEnabled: aiAssistEnabledProp,
  verificationCodeLength: verificationCodeLengthProp,
}: {
  variant?: "internal" | "client";
  inviteToken?: string;
  allowClientSessionCreation?: boolean;
  aiAssistEnabled?: boolean;
  verificationCodeLength?: number;
}) => {
  const [sessions, setSessions] = useState<DiscoverySession[]>([]);
  const [activeSession, setActiveSession] = useState<DiscoverySession | null>(null);
  const [view, setView] = useState<"list" | "edit" | "detail">("list");
  const [error, setError] = useState("");
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimePublicConfig | null>(null);
  const [runtimeConfigError, setRuntimeConfigError] = useState("");
  const [comments, setComments] = useState<DiscoveryComment[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [commentEditingId, setCommentEditingId] = useState<string | null>(null);
  const [commentEditValue, setCommentEditValue] = useState("");
  const [commentSavingId, setCommentSavingId] = useState<string | null>(null);
  const [commentDeletingId, setCommentDeletingId] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState("");
  const [inviteExpiresAt, setInviteExpiresAt] = useState<string | null>(null);
  const [inviteId, setInviteId] = useState<string | null>(null);
  const [inviteSessionId, setInviteSessionId] = useState<string | null>(null);
  const [inviteExpired, setInviteExpired] = useState(false);
  const [rateLimitRetryAt, setRateLimitRetryAt] = useState<number | null>(null);
  const [rateLimitSecondsRemaining, setRateLimitSecondsRemaining] = useState(0);
  const [refreshSending, setRefreshSending] = useState(false);
  const [refreshSent, setRefreshSent] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const [verificationExpiresAt, setVerificationExpiresAt] = useState<string | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [inviteRole, setInviteRole] = useState<DiscoveryCollaboratorRole | null>(null);
  const [inviteRecipientEmail, setInviteRecipientEmail] = useState<string | null>(null);
  const [adminVerificationCode, setAdminVerificationCode] = useState<string | null>(null);
  const [adminVerificationExpiresAt, setAdminVerificationExpiresAt] = useState<string | null>(null);
  const [adminVerificationLoading, setAdminVerificationLoading] = useState(false);
  const [adminVerificationGenerating, setAdminVerificationGenerating] = useState(false);
  const [adminVerificationError, setAdminVerificationError] = useState("");
  const [adminVerificationCopied, setAdminVerificationCopied] = useState(false);
  const [collaborators, setCollaborators] = useState<DiscoveryCollaborator[]>([]);
  const [collaboratorEmail, setCollaboratorEmail] = useState("");
  const [collaboratorRole, setCollaboratorRole] = useState<DiscoveryCollaboratorRole>("collaborator");
  const [collaboratorSending, setCollaboratorSending] = useState(false);

  useEffect(() => {
    void fetchPublicRuntimeConfig()
      .then(setRuntimeConfig)
      .catch((err: Error) => setRuntimeConfigError(err.message));
  }, []);
  const [collaboratorRevoking, setCollaboratorRevoking] = useState<string | null>(null);
  const [collaboratorUpdating, setCollaboratorUpdating] = useState<string | null>(null);
  const [showDecisionMap, setShowDecisionMap] = useState(true);
  const [decisionLayoutMode, setDecisionLayoutMode] = useState<"auto" | "manual">("auto");
  const [draggingDecisionId, setDraggingDecisionId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const decisionMapRef = useRef<SVGSVGElement | null>(null);
  const [lastAddedStepId, setLastAddedStepId] = useState<string | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);
  const [stepPainPointDrafts, setStepPainPointDrafts] = useState<Record<string, string>>({});
  const [sessionPainPointDraft, setSessionPainPointDraft] = useState("");
  const [commentFilter, setCommentFilter] = useState<"all" | "session" | "step" | "decision" | "trigger">("all");
  const [aiAssistEnabled, setAiAssistEnabled] = useState<boolean>(aiAssistEnabledProp ?? false);
  const [aiStatusLoading, setAiStatusLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiStepSuggestions, setAiStepSuggestions] = useState<Record<string, DiscoveryAiSuggestionPayload | null>>({});
  const [aiStepBusy, setAiStepBusy] = useState<Record<string, boolean>>({});
  const [aiSummarySuggestion, setAiSummarySuggestion] = useState<DiscoveryAiSuggestionPayload | null>(null);
  const [aiWorkflowSuggestion, setAiWorkflowSuggestion] = useState<DiscoveryAiSuggestionPayload | null>(null);
  const [aiGuardrailSuggestion, setAiGuardrailSuggestion] = useState<DiscoveryAiSuggestionPayload | null>(null);
  const [aiSummaryBusy, setAiSummaryBusy] = useState(false);
  const [aiWorkflowBusy, setAiWorkflowBusy] = useState(false);
  const [aiGuardrailBusy, setAiGuardrailBusy] = useState(false);
  const [guardrailPrecheckBusy, setGuardrailPrecheckBusy] = useState(false);
  const [guardrailPrecheckError, setGuardrailPrecheckError] = useState("");
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!activeStepId || !activeSession) return;
      if (!event.metaKey && !event.ctrlKey) return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const index = activeSession.steps.findIndex((step) => step.id === activeStepId);
      if (index < 0) return;
      if (event.key === "ArrowUp" && index > 0) {
        setActiveStepId(activeSession.steps[index - 1]?.id ?? null);
      }
      if (event.key === "ArrowDown" && index < activeSession.steps.length - 1) {
        setActiveStepId(activeSession.steps[index + 1]?.id ?? null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [activeStepId, activeSession?.steps]);
  const api = useMemo(
    () => useDiscoveryApi(inviteToken, accessToken, setAccessToken),
    [inviteToken, accessToken],
  );
  const cronApi = useMemo(() => useCronApi(), []);
  const pdfApi = useMemo(() => usePdfApi(), []);
  const serverHost = resolveServerHost();
  const [reminderMessage, setReminderMessage] = useState("");
  const [reminderSending, setReminderSending] = useState(false);
  const [inviteRevoking, setInviteRevoking] = useState(false);
  const [cronJobs, setCronJobs] = useState<CronJob[]>([]);
  const [cronLoading, setCronLoading] = useState(false);
  const [cronError, setCronError] = useState("");
  const [cronScheduleType, setCronScheduleType] = useState<"cron" | "interval">("interval");
  const [cronExpression, setCronExpression] = useState("0 9 * * *");
  const [cronIntervalMinutes, setCronIntervalMinutes] = useState(1440);
  const [cronTimezone, setCronTimezone] = useState("UTC");
  const [cronCreating, setCronCreating] = useState(false);
  const [cronName, setCronName] = useState("Discovery reminder");
  const [introDismissed, setIntroDismissed] = useState(false);
  const [requestEmail, setRequestEmail] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [requestTtlDays, setRequestTtlDays] = useState(14);
  const [requestSending, setRequestSending] = useState(false);
  const autosaveTimer = useRef<number | null>(null);
  const canEdit = variant !== "client" || inviteRole !== "viewer";
  const fieldDisabled = !canEdit;
  const aiEnabled = variant === "internal" && aiAssistEnabled;
  const verificationCodeLength = Math.min(8, Math.max(4, Math.floor(verificationCodeLengthProp ?? 6)));

  useEffect(() => {
    if (aiAssistEnabledProp !== undefined) {
      setAiAssistEnabled(aiAssistEnabledProp);
      return;
    }
    if (variant !== "internal") {
      setAiAssistEnabled(false);
      return;
    }
    let isActive = true;
    setAiStatusLoading(true);
    api
      .getAiStatus()
      .then((enabled) => {
        if (isActive) {
          setAiAssistEnabled(enabled);
        }
      })
      .catch(() => {
        if (isActive) {
          setAiAssistEnabled(false);
        }
      })
      .finally(() => {
        if (isActive) {
          setAiStatusLoading(false);
        }
      });
    return () => {
      isActive = false;
    };
  }, [aiAssistEnabledProp, api, variant]);

  useEffect(() => {
    if (!aiEnabled || !activeSession) {
      setAiStepSuggestions({});
      setAiSummarySuggestion(null);
      setAiWorkflowSuggestion(null);
      return;
    }
    let isActive = true;
    api
      .listAiSuggestions(activeSession.id)
      .then((suggestions) => {
        if (!isActive) return;
        const stepSuggestions: Record<string, DiscoveryAiSuggestionPayload | null> = {};
        let summary: DiscoveryAiSuggestionPayload | null = null;
        let workflow: DiscoveryAiSuggestionPayload | null = null;
        suggestions.forEach((suggestion) => {
          if (suggestion.kind === "step_automation" && suggestion.stepId) {
            stepSuggestions[suggestion.stepId] = suggestion.payload;
          }
          if (suggestion.kind === "session_summary") {
            summary = suggestion.payload;
          }
          if (suggestion.kind === "workflow_draft") {
            workflow = suggestion.payload;
          }
        });
        setAiStepSuggestions(stepSuggestions);
        setAiSummarySuggestion(summary);
        setAiWorkflowSuggestion(workflow);
      })
      .catch((loadError) => {
        if (!isActive) return;
        setAiError(loadError instanceof Error ? loadError.message : "Failed to load AI suggestions");
      });
    return () => {
      isActive = false;
    };
  }, [aiEnabled, activeSession?.id, api]);

  const refreshSessions = async () => {
    setError("");
    setInviteExpired(false);
    setVerificationRequired(false);
    setRateLimitRetryAt(null);
    setRateLimitSecondsRemaining(0);
    try {
      const result = await api.list();
      if (result.rateLimitRetryAfterSeconds) {
        const retryAt = Date.now() + result.rateLimitRetryAfterSeconds * 1000;
        setRateLimitRetryAt(retryAt);
        setSessions([]);
        return;
      }
      setSessions(result.sessions);
      if (result.invite) {
        setInviteId(result.invite.inviteId);
        setInviteExpiresAt(result.invite.expiresAt);
        setInviteRole(result.invite.role);
        setInviteRecipientEmail(result.invite.recipientEmail);
        setInviteSessionId(result.invite.sessionId);
      } else {
        setInviteSessionId(null);
      }
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Failed to load sessions";
      if (message === "Invite expired") {
        setInviteExpired(true);
        setError("");
        return;
      }
      if (message === "Verification required") {
        setVerificationRequired(true);
        setError("");
        return;
      }
      if (message === "Access token required") {
        setVerificationRequired(true);
        setError("");
        return;
      }
      if (message === "Access token expired" || message === "Session locked") {
        setVerificationRequired(true);
        setError("");
        return;
      }
      setError(message);
    }
  };

  const loadAdminVerificationCode = async () => {
    if (!inviteId) {
      setAdminVerificationCode(null);
      setAdminVerificationExpiresAt(null);
      return;
    }
    setAdminVerificationLoading(true);
    setAdminVerificationError("");
    try {
      const data = await api.fetchInviteVerificationCode(inviteId);
      setAdminVerificationCode(data?.code ?? null);
      setAdminVerificationExpiresAt(data?.expiresAt ?? null);
    } catch (loadError) {
      setAdminVerificationError(loadError instanceof Error ? loadError.message : "Failed to load verification code");
      setAdminVerificationCode(null);
      setAdminVerificationExpiresAt(null);
    } finally {
      setAdminVerificationLoading(false);
    }
  };

  const copyAdminVerificationCode = async () => {
    if (!adminVerificationCode) {
      return;
    }
    try {
      await navigator.clipboard.writeText(adminVerificationCode);
      setAdminVerificationCopied(true);
      setAdminVerificationError("");
    } catch {
      setAdminVerificationError("Unable to copy verification code.");
    }
  };

  const generateAdminVerificationCode = async () => {
    if (!inviteId) {
      setAdminVerificationError("Invite is required to generate a code.");
      return;
    }
    setAdminVerificationGenerating(true);
    setAdminVerificationError("");
    try {
      const data = await api.generateInviteVerificationCode(inviteId);
      setAdminVerificationCode(data.code);
      setAdminVerificationExpiresAt(data.expiresAt);
      setAdminVerificationCopied(false);
    } catch (loadError) {
      setAdminVerificationError(
        loadError instanceof Error ? loadError.message : "Failed to generate verification code",
      );
    } finally {
      setAdminVerificationGenerating(false);
    }
  };

  useEffect(() => {
    if (view === "list") {
      refreshSessions();
    }
  }, [view]);

  useEffect(() => {
    if (variant !== "internal") {
      return;
    }
    if (!inviteId) {
      setAdminVerificationCode(null);
      setAdminVerificationExpiresAt(null);
      return;
    }
    void loadAdminVerificationCode();
  }, [inviteId, variant]);

  useEffect(() => {
    if (!adminVerificationCopied) {
      return;
    }
    const timer = window.setTimeout(() => setAdminVerificationCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [adminVerificationCopied]);

  useEffect(() => {
    if (!rateLimitRetryAt) {
      return;
    }
    const updateRemaining = () => {
      const remaining = Math.max(0, Math.ceil((rateLimitRetryAt - Date.now()) / 1000));
      setRateLimitSecondsRemaining(remaining);
      if (remaining <= 0) {
        setRateLimitRetryAt(null);
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [rateLimitRetryAt]);

  useEffect(() => {
    if (inviteToken && sessions.length > 0 && view === "list") {
      setActiveSession(sessions[0]);
      setView("edit");
    }
  }, [inviteToken, sessions.length, view]);

  useEffect(() => {
    if (!activeSession || variant !== "client") return;
    setIntroDismissed(Boolean(activeSession.introDismissedAt));
  }, [activeSession?.id, activeSession?.introDismissedAt, inviteToken, variant]);

  useEffect(() => {
    if (!inviteToken) return;
    const key = `discovery_access_${inviteToken}`;
    try {
      setAccessToken(window.localStorage.getItem(key));
    } catch {
      setAccessToken(null);
    }
  }, [inviteToken]);

  useEffect(() => {
    if (!activeSession) return;
    setCronName(`Discovery reminder: ${activeSession.name || "Session"}`);
  }, [activeSession?.id]);

  const loadCronJobs = async () => {
    if (!inviteId) {
      setCronJobs([]);
      return;
    }
    setCronLoading(true);
    setCronError("");
    try {
      const jobs = await cronApi.listJobs();
      const target = `/plugin/discovery-studio/invites/${inviteId}/remind`;
      setCronJobs(jobs.filter((job) => job.targetPath === target));
    } catch (loadError) {
      setCronError(loadError instanceof Error ? loadError.message : "Failed to load reminder schedules");
    } finally {
      setCronLoading(false);
    }
  };

  useEffect(() => {
    if (variant !== "internal") return;
    void loadCronJobs();
  }, [inviteId, variant]);

  const loadCollaborators = async () => {
    if (variant === "client") {
      if (!inviteToken || !accessToken) {
        setCollaborators([]);
        return;
      }
      try {
        const list = await api.listCollaborators();
        setCollaborators(list);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Failed to load collaborators");
      }
      return;
    }
    if (!activeSession) {
      setCollaborators([]);
      return;
    }
    try {
      const list = await api.listCollaborators(activeSession.id);
      setCollaborators(list);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load collaborators");
    }
  };

  useEffect(() => {
    void loadCollaborators();
  }, [inviteToken, accessToken, variant, inviteId, activeSession?.id]);

  useEffect(() => {
    if (!activeSession) {
      setComments([]);
      return;
    }
    api
      .listComments(activeSession.id)
      .then((data) => setComments(data))
      .catch((loadError) =>
        setError(loadError instanceof Error ? loadError.message : "Failed to load comments"),
      );
  }, [activeSession?.id]);

  const openNew = (sessionId?: string | null) => {
    const session = emptySession();
    if (sessionId) {
      session.id = sessionId;
    }
    setActiveSession(session);
    setView("edit");
  };

  const openEdit = async (id: string) => {
    setError("");
    try {
      const session = await api.get(id);
      if (session) {
        setActiveSession(session);
        setView("edit");
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load session");
    }
  };

  const openDetail = async (id: string) => {
    setError("");
    try {
      const session = await api.get(id);
      if (session) {
        setActiveSession(session);
        setView("detail");
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load session");
    }
  };

  const removeSession = async (id: string) => {
    setError("");
    if (!window.confirm("Delete this discovery session? This cannot be undone.")) {
      return;
    }
    try {
      await api.remove(id);
      await refreshSessions();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Failed to delete session");
    }
  };

  const validateSession = (session: DiscoverySession) => {
    if (session.processFocusTeams.includes("Other") && !session.processFocusOther.trim()) {
      return "Please specify the process focus when selecting Other.";
    }
    if (session.processFocusTeams.length === 0) {
      return "Please select who receives this process.";
    }
    if (session.processFocusTeams.length > 1 && !session.processFocusPrimary) {
      return "Please select a primary owner when multiple teams receive this process.";
    }
    if (session.processFocusTeams.length > 1 && session.processFocusAutoPrimary) {
      // Auto primary mode should always have a valid primary.
      if (!session.processFocusPrimary) {
        return "Primary owner is required when multiple teams receive this process.";
      }
    }
    if (
      session.processFocusPrimary &&
      session.processFocusTeams.length > 0 &&
      !session.processFocusTeams.includes(session.processFocusPrimary)
    ) {
      return "Primary owner must be one of the selected teams.";
    }
    const stepMissingRecipient = session.steps.find(
      (step) =>
        (!step.recipientTeam && step.title.trim().length > 0) ||
        (step.recipientTeam === "Other" && !step.recipientOther.trim()),
    );
    if (stepMissingRecipient) {
      return "Please specify who receives each step.";
    }
    const stepMissingApproval = session.steps.find(
      (step) => step.approvalRequired && !step.approverRole.trim(),
    );
    if (stepMissingApproval) {
      return "Please add an approver for steps that require approval.";
    }
    const stepMissingAutomationDetails = session.steps.find(
      (step) => step.existingAutomation && !step.existingAutomationDetails.trim(),
    );
    if (stepMissingAutomationDetails) {
      return "Please describe any existing automation when it is enabled.";
    }
    const stepOutputMissingCreator = session.steps.find((step) =>
      (step.outputs ?? []).some((output) => output.label.trim().length > 0 && !output.createdBy.trim()),
    );
    if (stepOutputMissingCreator) {
      return "Please specify who creates each step output.";
    }
    const stepOutputMissingApproval = session.steps.find((step) =>
      (step.outputs ?? []).some(
        (output) => output.label.trim().length > 0 && output.requiresApproval && !output.approverRole.trim(),
      ),
    );
    if (stepOutputMissingApproval) {
      return "Please specify who approves each step output that requires approval.";
    }
    const sessionOutputMissingCreator = session.outputsDetailed.find(
      (output) => output.label.trim().length > 0 && !output.createdBy.trim(),
    );
    if (sessionOutputMissingCreator) {
      return "Please specify who creates each additional output.";
    }
    const sessionOutputMissingApproval = session.outputsDetailed.find(
      (output) => output.label.trim().length > 0 && output.requiresApproval && !output.approverRole.trim(),
    );
    if (sessionOutputMissingApproval) {
      return "Please specify who approves each additional output that requires approval.";
    }
    const customGuardrailMissingLabel = session.customGuardrailRules.find((rule) => !rule.label.trim());
    if (customGuardrailMissingLabel) {
      return "Please provide a label for each custom guardrail rule.";
    }
    if (session.guardrailOverrideEnabled && !session.guardrailOverrideReason.trim()) {
      return "Guardrail override requires a reason.";
    }
    return null;
  };

  const prepareSessionForSave = (session: DiscoverySession, patch: Partial<DiscoverySession> = {}) => {
    const now = new Date().toISOString();
    const stepDecisions = session.steps.flatMap((step) => step.decisions ?? []);
    const stepOutputs = session.steps.flatMap((step) => step.outputs ?? []);
    const outputsDetailed = [...stepOutputs, ...(session.outputsDetailed ?? [])];
    const resolvedPrimary =
      session.processFocusAutoPrimary || !session.processFocusPrimary
        ? session.processFocusTeams[0] ?? ""
        : session.processFocusTeams.includes(session.processFocusPrimary)
          ? session.processFocusPrimary
          : session.processFocusTeams[0] ?? "";
    const guardrailOverrideAt =
      session.guardrailOverrideEnabled && session.guardrailOverrideReason.trim().length > 0
        ? session.guardrailOverrideAt || now
        : null;
    return {
      ...session,
      ...patch,
      name: session.name.trim() || "Untitled Session",
      outputs: outputsDetailed.map((item) => item.label).filter((item) => item.length > 0),
      decisions: stepDecisions,
      processFocusPrimary: resolvedPrimary,
      updatedAt: now,
      createdAt: session.createdAt || now,
      guardrailOverrideAt,
    };
  };

  const saveSession = async () => {
    if (!activeSession) return;
    if (!canEdit) {
      setError("You have viewer access. Editing is disabled.");
      return;
    }
    const validationError = validateSession(activeSession);
    if (validationError) {
      setError(validationError);
      return;
    }
    const updated = prepareSessionForSave(activeSession);
    setError("");
    try {
      const saved = await api.save(updated);
      setActiveSession(saved);
      await refreshSessions();
      setView("detail");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to save session");
    }
  };

  const submitDiscovery = async () => {
    if (!activeSession) return;
    if (!canEdit) {
      setError("You have viewer access. Editing is disabled.");
      return;
    }
    const validationError = validateSession(activeSession);
    if (validationError) {
      setError(validationError);
      return;
    }
    const updated = prepareSessionForSave(activeSession, { status: "review" });
    setError("");
    try {
      const saved = await api.save(updated);
      setActiveSession(saved);
      await refreshSessions();
      setView("detail");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to submit discovery");
    }
  };

  const buildReportDraft = () => {
    if (!activeSession) return;
    const triggers = activeSession.triggers.map((trigger) => triggerLabel(trigger.channel)).filter(Boolean);
    const outputs = [
      ...activeSession.steps.flatMap((step) => (step.outputs ?? []).map((output) => output.label).filter(Boolean)),
      ...activeSession.outputsDetailed.map((output) => output.label).filter(Boolean),
    ];
    const painPoints = [
      ...activeSession.steps.flatMap((step) => step.painPoints ?? []),
      ...activeSession.painPoints,
    ].filter(Boolean);
    const report = [
      `Discovery Summary for ${activeSession.name || "Untitled Session"}`,
      "",
      `Teams receiving this process: ${
        activeSession.processFocusTeams.length > 0 ? activeSession.processFocusTeams.join(", ") : "Not specified"
      }${activeSession.processFocusPrimary ? ` (Primary: ${activeSession.processFocusPrimary})` : ""}`,
      "",
      `Start points: ${triggers.length > 0 ? triggers.join(", ") : "Not described"}`,
      `Manual steps captured: ${activeSession.steps.length}`,
      `Decisions captured: ${activeSession.decisions.length}`,
      "",
      `Outputs: ${outputs.length > 0 ? outputs.join(", ") : "None"}`,
      `Pain points: ${painPoints.length > 0 ? painPoints.join(", ") : "None"}`,
      "",
      "Implementation Notes:",
      "-",
    ].join("\n");
    updateSession({ reportSummary: report });
  };

  const updateSession = (patch: Partial<DiscoverySession>) => {
    if (!canEdit) {
      return;
    }
    setActiveSession((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const updateDesignPackField = (fieldId: string, value: string) => {
    if (!activeSession) return;
    const next = { ...(activeSession.designPackData ?? {}) };
    const trimmed = value.trim();
    if (!trimmed) {
      delete next[fieldId];
    } else {
      next[fieldId] = value;
    }
    updateSession({ designPackData: next });
  };

  const ignoreDesignPackField = (fieldId: string) => {
    if (!activeSession) return;
    if (activeSession.designPackIgnoredFields.includes(fieldId)) {
      return;
    }
    updateSession({ designPackIgnoredFields: [...activeSession.designPackIgnoredFields, fieldId] });
  };

  const restoreDesignPackField = (fieldId: string) => {
    if (!activeSession) return;
    updateSession({
      designPackIgnoredFields: activeSession.designPackIgnoredFields.filter((item) => item !== fieldId),
    });
  };

  const upsertCustomGuardrailRule = (rule: CustomGuardrailRule) => {
    if (!activeSession) return;
    const existing = activeSession.customGuardrailRules.find((item) => item.id === rule.id);
    const next = existing
      ? activeSession.customGuardrailRules.map((item) => (item.id === rule.id ? rule : item))
      : [...activeSession.customGuardrailRules, rule];
    updateSession({ customGuardrailRules: next });
  };

  const removeCustomGuardrailRule = (ruleId: string) => {
    if (!activeSession) return;
    updateSession({
      customGuardrailRules: activeSession.customGuardrailRules.filter((rule) => rule.id !== ruleId),
    });
  };

  const toggleProcessFocusTeam = (team: string) => {
    if (!activeSession) return;
    const exists = activeSession.processFocusTeams.includes(team);
    const nextTeams = exists
      ? activeSession.processFocusTeams.filter((item) => item !== team)
      : [...activeSession.processFocusTeams, team];
    let nextPrimary = activeSession.processFocusPrimary;
    if (exists && nextPrimary === team) {
      nextPrimary = nextTeams[0] ?? "";
    }
    if (!exists && !nextPrimary) {
      nextPrimary = team;
    }
    if (activeSession.processFocusAutoPrimary) {
      nextPrimary = nextTeams[0] ?? "";
    } else if (nextTeams.length === 1) {
      nextPrimary = nextTeams[0] ?? "";
    }
    updateSession({
      processFocusTeams: nextTeams,
      processFocusPrimary: nextPrimary,
      processFocusOther: exists && team === "Other" ? "" : activeSession.processFocusOther,
    });
  };

  const setProcessFocusPrimary = (value: string) => {
    if (!activeSession) return;
    updateSession({ processFocusPrimary: value });
  };

  const toggleProcessFocusAutoPrimary = (value: boolean) => {
    if (!activeSession) return;
    updateSession({
      processFocusAutoPrimary: value,
      processFocusPrimary: value ? activeSession.processFocusTeams[0] ?? "" : activeSession.processFocusPrimary,
    });
  };

  const updateStatus = (status: DiscoverySessionStatus) => {
    if (!activeSession) return;
    updateSession({ status });
  };

  const submitComment = async () => {
    if (!activeSession) return;
    if (!canEdit) {
      setError("You have viewer access. Commenting is disabled.");
      return;
    }
    const body = commentDraft.trim();
    if (!body) return;
    setError("");
    try {
      const comment = await api.createComment(activeSession.id, { body, targetType: "session" });
      setComments((prev) => [comment, ...prev]);
      setCommentDraft("");
    } catch (commentError) {
      setError(commentError instanceof Error ? commentError.message : "Failed to create comment");
    }
  };

  const startEditComment = (comment: DiscoveryComment) => {
    if (!canEdit) {
      setError("You have viewer access. Editing is disabled.");
      return;
    }
    setCommentEditingId(comment.id);
    setCommentEditValue(comment.body);
  };

  const cancelEditComment = () => {
    setCommentEditingId(null);
    setCommentEditValue("");
  };

  const saveEditedComment = async (comment: DiscoveryComment) => {
    if (!activeSession) return;
    const body = commentEditValue.trim();
    if (!body) return;
    setCommentSavingId(comment.id);
    setError("");
    try {
      const updated = await api.updateComment(activeSession.id, comment.id, body);
      setComments((prev) => prev.map((item) => (item.id === comment.id ? updated : item)));
      cancelEditComment();
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : "Failed to update comment");
    } finally {
      setCommentSavingId(null);
    }
  };

  const removeComment = async (comment: DiscoveryComment) => {
    if (!activeSession) return;
    setCommentDeletingId(comment.id);
    setError("");
    try {
      await api.deleteComment(activeSession.id, comment.id);
      setComments((prev) => prev.filter((item) => item.id !== comment.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete comment");
    } finally {
      setCommentDeletingId(null);
    }
  };

  const generateInvite = async () => {
    if (!activeSession) return;
    setError("");
    try {
      const invite = await api.createInvite(activeSession.id);
      setInviteLink(invite.url);
      setInviteExpiresAt(invite.expiresAt);
      setInviteId(invite.inviteId);
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Failed to create invite");
    }
  };

  const sendDiscoveryRequest = async () => {
    if (!activeSession) return;
    const email = requestEmail.trim();
    if (!email) {
      setError("Enter a client email address to send the request.");
      return;
    }
    setError("");
    setRequestSending(true);
    try {
      const payload = {
        email,
        message: requestMessage.trim() || undefined,
        ttlDays: Math.max(1, Math.min(90, Number(requestTtlDays) || 14)),
      };
      const response = await api.sendDiscoveryRequest(activeSession.id, payload);
      setInviteLink(response.inviteUrl);
      setInviteExpiresAt(response.expiresAt);
      setInviteId(response.inviteId);
      setActiveSession(response.session);
      setRequestMessage("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Failed to send request");
    } finally {
      setRequestSending(false);
    }
  };

  const sendReminder = async () => {
    if (!inviteId) {
      setError("Generate a client link first to send reminders.");
      return;
    }
    setError("");
    setReminderSending(true);
    try {
      await api.sendInviteReminder(inviteId, reminderMessage.trim() || undefined);
      setReminderMessage("");
    } catch (remindError) {
      setError(remindError instanceof Error ? remindError.message : "Failed to send reminder");
    } finally {
      setReminderSending(false);
    }
  };

  const revokeClientInvite = async () => {
    if (!inviteId) {
      setError("Generate a client link first to revoke it.");
      return;
    }
    setInviteRevoking(true);
    setError("");
    try {
      await api.revokeInvite(inviteId);
      setInviteLink("");
      setInviteExpiresAt(null);
      setInviteId(null);
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Failed to revoke invite");
    } finally {
      setInviteRevoking(false);
    }
  };

  const sendCollaboratorInvite = async () => {
    const email = collaboratorEmail.trim();
    if (!email) {
      setError("Enter a collaborator email to invite.");
      return;
    }
    setError("");
    setCollaboratorSending(true);
    try {
      const response = await api.inviteCollaborator({ email, role: collaboratorRole, sessionId: activeSession?.id });
      setCollaborators((prev) => [response.collaborator, ...prev]);
      setCollaboratorEmail("");
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Failed to invite collaborator");
    } finally {
      setCollaboratorSending(false);
    }
  };

  const revokeCollaborator = async (inviteId: string) => {
    setError("");
    setCollaboratorRevoking(inviteId);
    try {
      await api.revokeCollaborator(inviteId, activeSession?.id);
      await loadCollaborators();
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Failed to revoke collaborator");
    } finally {
      setCollaboratorRevoking(null);
    }
  };

  const changeCollaboratorRole = async (inviteId: string, role: DiscoveryCollaboratorRole) => {
    setError("");
    setCollaboratorUpdating(inviteId);
    try {
      await api.updateCollaboratorRole(inviteId, role, activeSession?.id);
      await loadCollaborators();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Failed to update collaborator role");
    } finally {
      setCollaboratorUpdating(null);
    }
  };

  const requestNewLink = async () => {
    setError("");
    setRefreshSending(true);
    try {
      await api.refreshInvite();
      setRefreshSent(true);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to refresh invite");
    } finally {
      setRefreshSending(false);
    }
  };

  const sendVerificationCode = async () => {
    setError("");
    setVerificationBusy(true);
    try {
      const response = await api.requestInviteAccess();
      setVerificationSent(true);
      setVerificationExpiresAt(response.expiresAt);
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Failed to send verification code");
    } finally {
      setVerificationBusy(false);
    }
  };

  const verifyAccessCode = async () => {
    const code = verificationCode.trim();
    if (!code) {
      setError("Enter the verification code.");
      return;
    }
    if (code.length !== verificationCodeLength) {
      setError(`Enter the ${verificationCodeLength}-digit code.`);
      return;
    }
    setError("");
    setVerificationBusy(true);
    try {
      await api.verifyInviteAccess(code);
      setVerificationRequired(false);
      setVerificationCode("");
      await refreshSessions();
    } catch (verifyError) {
      setError(verifyError instanceof Error ? verifyError.message : "Verification failed");
    } finally {
      setVerificationBusy(false);
    }
  };

  const createReminderSchedule = async () => {
    if (!inviteId) {
      setCronError("Generate a client link first to schedule reminders.");
      return;
    }
    setCronCreating(true);
    setCronError("");
    try {
      const targetPath = `/plugin/discovery-studio/invites/${inviteId}/remind`;
      const payload =
        cronScheduleType === "interval"
          ? {
              name: cronName.trim() || "Discovery reminder",
              targetPath,
              scheduleType: "interval" as const,
              intervalMinutes: Math.max(1, Math.floor(Number(cronIntervalMinutes) || 60)),
              timezone: cronTimezone || "UTC",
            }
          : {
              name: cronName.trim() || "Discovery reminder",
              targetPath,
              scheduleType: "cron" as const,
              cronExpression: cronExpression.trim() || "0 9 * * *",
              timezone: cronTimezone || "UTC",
            };
      await cronApi.createJob(payload);
      await loadCronJobs();
    } catch (createError) {
      setCronError(createError instanceof Error ? createError.message : "Failed to create reminder schedule");
    } finally {
      setCronCreating(false);
    }
  };

  const dismissIntro = () => {
    if (!activeSession) return;
    const now = new Date().toISOString();
    updateSession({ introDismissedAt: now });
    setIntroDismissed(true);
  };

  const autosaveSession = async (session: DiscoverySession) => {
    if (!canEdit) {
      return;
    }
    const now = new Date().toISOString();
    const stepDecisions = session.steps.flatMap((step) => step.decisions ?? []);
    const stepOutputs = session.steps.flatMap((step) => step.outputs ?? []);
    const updated: DiscoverySession = {
      ...session,
      name: session.name.trim() || "Untitled Session",
      outputs: [...stepOutputs, ...(session.outputsDetailed ?? [])].map((item) => item.label).filter((item) => item.length > 0),
      decisions: stepDecisions,
      updatedAt: now,
      createdAt: session.createdAt || now,
    };
    try {
      const saved = await api.save(updated, { autosave: true });
      setActiveSession(saved);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Failed to auto-save session");
    }
  };

  useEffect(() => {
    if (view !== "edit" || !activeSession || !canEdit) return;
    if (autosaveTimer.current) {
      window.clearTimeout(autosaveTimer.current);
    }
    autosaveTimer.current = window.setTimeout(() => {
      autosaveSession(activeSession);
    }, 900);
    return () => {
      if (autosaveTimer.current) {
        window.clearTimeout(autosaveTimer.current);
      }
    };
  }, [activeSession, view]);

  useEffect(() => {
    if (!lastAddedStepId) return;
    const target = document.getElementById(`step-${lastAddedStepId}`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      const input = target.querySelector("input");
      if (input instanceof HTMLInputElement) {
        input.focus();
      }
    }
    const timeout = window.setTimeout(() => setLastAddedStepId(null), 800);
    return () => window.clearTimeout(timeout);
  }, [lastAddedStepId, activeSession?.steps.length]);

  const toggleTriggerChannel = (channel: DiscoveryTriggerChannel) => {
    if (!activeSession) return;
    const exists = activeSession.triggers.some((trigger) => trigger.channel === channel);
    if (exists) {
      updateSession({
        triggers: activeSession.triggers.filter((trigger) => trigger.channel !== channel),
      });
      return;
    }
    updateSession({
      triggers: [...activeSession.triggers, { channel, description: "" }],
    });
  };

  const updateTriggerDescription = (channel: DiscoveryTriggerChannel, value: string) => {
    if (!activeSession) return;
    updateSession({
      triggers: activeSession.triggers.map((trigger) =>
        trigger.channel === channel ? { ...trigger, description: value } : trigger,
      ),
    });
  };

  const addStep = () => {
    if (!activeSession) return;
    const newStep: DiscoveryStep = {
      id: crypto.randomUUID(),
      title: "",
      description: "",
      actor: "",
      systems: [],
      recipientTeam: "",
      recipientOther: "",
      approvalRequired: false,
      approverRole: "",
      existingAutomation: false,
      existingAutomationDetails: "",
      automationNotes: "",
      automationType: "manual",
      automationTool: "",
      automationToolCategory: "",
      automationToolLink: "",
      decisions: [],
      outputs: [],
      painPoints: [],
    };
    updateSession({ steps: [...activeSession.steps, newStep] });
    setLastAddedStepId(newStep.id);
    setActiveStepId(newStep.id);
  };

  const updateStep = (id: string, patch: Partial<DiscoveryStep>) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) => (step.id === id ? { ...step, ...patch } : step)),
    });
  };

  const requestAiStepAutomation = async (stepId: string) => {
    if (!activeSession || !aiEnabled) return;
    setAiError("");
    setAiStepBusy((prev) => ({ ...prev, [stepId]: true }));
    try {
      const suggestion = await api.suggestStepAutomation(activeSession.id, stepId);
      setAiStepSuggestions((prev) => ({ ...prev, [stepId]: suggestion.payload }));
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Failed to generate AI suggestion");
    } finally {
      setAiStepBusy((prev) => ({ ...prev, [stepId]: false }));
    }
  };

  const applyAiStepAutomation = (stepId: string) => {
    if (!activeSession) return;
    const suggestion = aiStepSuggestions[stepId];
    if (!suggestion?.automation) return;
    updateStep(stepId, {
      automationType: suggestion.automation.automationType,
      automationTool: suggestion.automation.automationTool,
      automationNotes: suggestion.automation.automationNotes,
    });
  };

  const requestAiSummary = async () => {
    if (!activeSession || !aiEnabled) return;
    setAiError("");
    setAiSummaryBusy(true);
    try {
      const suggestion = await api.suggestSessionSummary(activeSession.id);
      setAiSummarySuggestion(suggestion.payload);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Failed to generate AI summary");
    } finally {
      setAiSummaryBusy(false);
    }
  };

  const applyAiSummary = () => {
    if (!activeSession || !aiSummarySuggestion?.summary) return;
    updateSession({ reportSummary: aiSummarySuggestion.summary });
  };

  const requestAiWorkflowDraft = async () => {
    if (!activeSession || !aiEnabled) return;
    setAiError("");
    setAiWorkflowBusy(true);
    try {
      const suggestion = await api.suggestWorkflowDraft(activeSession.id);
      setAiWorkflowSuggestion(suggestion.payload);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Failed to generate workflow draft");
    } finally {
      setAiWorkflowBusy(false);
    }
  };

  const applyAiWorkflowDraft = () => {
    if (!activeSession || !aiWorkflowSuggestion?.workflowDraft) return;
    const draftBlock = `Workflow Draft:\n${aiWorkflowSuggestion.workflowDraft}`;
    const next = activeSession.reportSummary.trim()
      ? `${activeSession.reportSummary.trim()}\n\n${draftBlock}`
      : draftBlock;
    updateSession({ reportSummary: next });
  };

  const requestAiGuardrailLint = async () => {
    if (!activeSession || !aiEnabled) return;
    setAiError("");
    setAiGuardrailBusy(true);
    try {
      const suggestion = await api.suggestGuardrailLint(activeSession.id);
      setAiGuardrailSuggestion(suggestion.payload);
    } catch (error) {
      setAiError(error instanceof Error ? error.message : "Failed to generate guardrail lint");
    } finally {
      setAiGuardrailBusy(false);
    }
  };

  const runGuardrailPrecheck = async (overrideReason?: string) => {
    if (!activeSession) return;
    setGuardrailPrecheckError("");
    setGuardrailPrecheckBusy(true);
    try {
      const result = await api.runGuardrailPrecheck(activeSession.id, overrideReason);
      setActiveSession(result.session);
    } catch (error) {
      setGuardrailPrecheckError(error instanceof Error ? error.message : "Failed to run guardrail precheck");
    } finally {
      setGuardrailPrecheckBusy(false);
    }
  };

  const applyAiGuardrailLint = () => {
    if (!activeSession || !aiGuardrailSuggestion) return;
    const lintLines: string[] = ["Guardrail Lint:"];
    if (aiGuardrailSuggestion.lintNotes) {
      lintLines.push(aiGuardrailSuggestion.lintNotes);
    }
    if (aiGuardrailSuggestion.lintItems && aiGuardrailSuggestion.lintItems.length > 0) {
      lintLines.push(...aiGuardrailSuggestion.lintItems.map((item) => `- ${item}`));
    }
    const block = lintLines.join("\n");
    const next = activeSession.reportSummary.trim()
      ? `${activeSession.reportSummary.trim()}\n\n${block}`
      : block;
    updateSession({ reportSummary: next });
  };

  const addStepDecision = (stepId: string) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId
          ? {
              ...step,
              decisions: [
                ...(step.decisions ?? []),
                {
                  id: crypto.randomUUID(),
                  condition: "",
                  outcome: "",
                  parentId: null,
                  branchLabel: "",
                },
              ],
            }
          : step,
      ),
    });
  };

  const updateStepDecision = (stepId: string, decisionId: string, patch: Partial<DiscoveryDecision>) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId
          ? {
              ...step,
              decisions: (step.decisions ?? []).map((decision) =>
                decision.id === decisionId ? { ...decision, ...patch } : decision,
              ),
            }
          : step,
      ),
    });
  };

  const removeStepDecision = (stepId: string, decisionId: string) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId
          ? {
              ...step,
              decisions: (step.decisions ?? []).filter((decision) => decision.id !== decisionId),
            }
          : step,
      ),
    });
  };

  const addStepOutput = (stepId: string, label = "") => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId
          ? {
              ...step,
              outputs: [
                ...(step.outputs ?? []),
                { id: crypto.randomUUID(), label, createdBy: "", requiresApproval: false, approverRole: "" },
              ],
            }
          : step,
      ),
    });
  };

  const updateStepOutput = (stepId: string, outputId: string, patch: Partial<DiscoveryOutputItem>) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId
          ? {
              ...step,
              outputs: (step.outputs ?? []).map((item) => (item.id === outputId ? { ...item, ...patch } : item)),
            }
          : step,
      ),
    });
  };

  const removeStepOutput = (stepId: string, outputId: string) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId ? { ...step, outputs: (step.outputs ?? []).filter((item) => item.id !== outputId) } : step,
      ),
    });
  };

  const addStepPainPoint = (stepId: string, value: string) => {
    if (!activeSession) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId ? { ...step, painPoints: [...(step.painPoints ?? []), trimmed] } : step,
      ),
    });
  };

  const removeStepPainPoint = (stepId: string, index: number) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) =>
        step.id === stepId
          ? { ...step, painPoints: (step.painPoints ?? []).filter((_, idx) => idx !== index) }
          : step,
      ),
    });
  };

  const addSessionPainPoint = (value: string) => {
    if (!activeSession) return;
    const trimmed = value.trim();
    if (!trimmed) return;
    updateSession({ painPoints: [...(activeSession.painPoints ?? []), trimmed] });
  };

  const removeSessionPainPoint = (index: number) => {
    if (!activeSession) return;
    updateSession({
      painPoints: (activeSession.painPoints ?? []).filter((_, idx) => idx !== index),
    });
  };

  const removeStep = (id: string) => {
    if (!activeSession) return;
    updateSession({ steps: activeSession.steps.filter((step) => step.id !== id) });
  };

  const updateDecisionAcrossSteps = (decisionId: string, patch: Partial<DiscoveryDecision>) => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) => ({
        ...step,
        decisions: (step.decisions ?? []).map((decision) =>
          decision.id === decisionId ? { ...decision, ...patch } : decision,
        ),
      })),
    });
  };

  const moveDecision = (id: string, x: number, y: number) => {
    updateDecisionAcrossSteps(id, { positionX: x, positionY: y });
  };

  const resetDecisionLayout = () => {
    if (!activeSession) return;
    updateSession({
      steps: activeSession.steps.map((step) => ({
        ...step,
        decisions: (step.decisions ?? []).map((decision) => ({
          ...decision,
          positionX: null,
          positionY: null,
        })),
      })),
    });
  };

  const addEvidence = async (file: File, label: string) => {
    if (!activeSession) return;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Upload failed"));
      reader.readAsDataURL(file);
    });
    const evidence: DiscoveryEvidence = {
      id: crypto.randomUUID(),
      label,
      type: "screenshot",
      dataUrl,
    };
    updateSession({ evidence: [...activeSession.evidence, evidence] });
  };

  const removeEvidence = (id: string) => {
    if (!activeSession) return;
    updateSession({ evidence: activeSession.evidence.filter((item) => item.id !== id) });
  };

  const sessionThreads = useMemo(() => {
    const sessionComments = comments.filter((comment) => comment.targetType === "session");
    const map = new Map<string, DiscoveryComment[]>();
    for (const comment of sessionComments) {
      const threadId = comment.threadId || comment.id;
      const list = map.get(threadId) ?? [];
      list.push(comment);
      map.set(threadId, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      map.set(key, list);
    }
    return Array.from(map.values()).sort((a, b) => b[0].createdAt.localeCompare(a[0].createdAt));
  }, [comments]);

  const targetThreads = (targetType: DiscoveryComment["targetType"], targetId: string | null) => {
    const targetComments = comments.filter(
      (comment) => comment.targetType === targetType && comment.targetId === targetId,
    );
    const map = new Map<string, DiscoveryComment[]>();
    for (const comment of targetComments) {
      const threadId = comment.threadId || comment.id;
      const list = map.get(threadId) ?? [];
      list.push(comment);
      map.set(threadId, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      map.set(key, list);
    }
    return Array.from(map.values()).sort((a, b) => b[0].createdAt.localeCompare(a[0].createdAt));
  };

  const postThreadComment = async (
    targetType: DiscoveryComment["targetType"],
    targetId: string | null,
    body: string,
    parentId?: string | null,
  ) => {
    if (!activeSession) return;
    if (!canEdit) {
      setError("You have viewer access. Commenting is disabled.");
      return;
    }
    const trimmed = body.trim();
    if (!trimmed) return;
    setError("");
    try {
      const comment = await api.createComment(activeSession.id, {
        body: trimmed,
        targetType,
        targetId,
        parentId: parentId ?? null,
      });
      setComments((prev) => [comment, ...prev]);
    } catch (commentError) {
      setError(commentError instanceof Error ? commentError.message : "Failed to create comment");
    }
  };

  const renderEditableComment = (comment: DiscoveryComment) => {
    const isEditing = commentEditingId === comment.id;
    return (
      <>
        {isEditing ? (
          <>
            <textarea
              className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
              value={commentEditValue}
              onChange={(event) => setCommentEditValue(event.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-2 text-xs">
              <button
                className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1 font-semibold text-slate-700 dark:text-slate-200"
                onClick={() => saveEditedComment(comment)}
                disabled={commentSavingId === comment.id}
              >
                {commentSavingId === comment.id ? "Saving..." : "Save"}
              </button>
              <button
                className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1 text-slate-700 dark:text-slate-200"
                onClick={cancelEditComment}
                disabled={commentSavingId === comment.id}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{comment.body}</p>
            {canEdit && (
              <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                <button
                  className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1"
                  onClick={() => startEditComment(comment)}
                  disabled={commentEditingId !== null}
                >
                  Edit
                </button>
                <button
                  className="rounded-lg border border-rose-200 dark:border-rose-700 px-3 py-1 text-rose-600 dark:text-rose-300"
                  onClick={() => removeComment(comment)}
                  disabled={commentDeletingId === comment.id}
                >
                  {commentDeletingId === comment.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            )}
          </>
        )}
      </>
    );
  };

  const filteredComments = useMemo(() => {
    const filtered =
      commentFilter === "all"
        ? comments
        : comments.filter((comment) => comment.targetType === commentFilter);
    return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [comments, commentFilter]);
  const globalGuardrailRules = runtimeConfig?.discovery.customGuardrailRules ?? [];
  const globalGuardrailPrompts = runtimeConfig?.discovery.customGuardrailPrompts ?? [];
  const mergedCustomGuardrailRules = useMemo(() => {
    if (!activeSession) {
      return [];
    }
    return mergeCustomGuardrailRules(activeSession.customGuardrailRules, globalGuardrailRules);
  }, [activeSession, globalGuardrailRules]);
  const guardrailIssues = useMemo(() => {
    if (!activeSession) return [];
    return collectGuardrailIssues(activeSession, globalGuardrailRules, globalGuardrailPrompts);
  }, [activeSession, globalGuardrailRules, globalGuardrailPrompts]);
  const guardrailOverrideActive =
    Boolean(activeSession?.guardrailOverrideEnabled) && Boolean(activeSession?.guardrailOverrideReason?.trim());
  const guardrailStatusLabel =
    guardrailIssues.length === 0
      ? "All guardrails satisfied"
      : guardrailOverrideActive
        ? "Warnings overridden"
        : "Guardrail warnings";

  const activeDesignPack = DESIGN_PACKS.find((pack) => pack.id === activeSession?.designPackId);
  const designPackIgnoredSet = new Set(activeSession?.designPackIgnoredFields ?? []);
  const designPackFieldLookup = new Map(
    activeDesignPack?.sections.flatMap((section) => section.fields.map((field) => [field.id, field])) ?? [],
  );

  const activeSteps = activeSession?.steps ?? [];
  const activeTriggers = activeSession?.triggers ?? [];
  const stepOutputsDetailed = activeSteps.flatMap((step, index) =>
    (step.outputs ?? []).map((output) => ({
      ...output,
      stepTitle: step.title.trim() || `Step ${index + 1}`,
    })),
  );
  const derivedDecisions = activeSteps.flatMap((step) => step.decisions ?? []);
  const stepPainPoints = activeSteps.flatMap((step, index) =>
    (step.painPoints ?? []).map((painPoint) => ({
      painPoint,
      stepTitle: step.title.trim() || `Step ${index + 1}`,
    })),
  );
  const decisionLookup = useMemo(() => {
    const entries = activeSteps.flatMap((step) => step.decisions ?? []);
    return new Map(entries.map((decision) => [decision.id, decision]));
  }, [activeSteps]);
  const stepLookup = useMemo(() => new Map(activeSteps.map((step) => [step.id, step])), [activeSteps]);
  const triggerLookup = useMemo(
    () => new Map(activeTriggers.map((trigger) => [trigger.channel, trigger])),
    [activeTriggers],
  );

  if (view === "list") {
    const recentSession = sessions[0];
    const isClientView = variant === "client";
    return (
      <div
        className={`mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10 ${
          isClientView ? "items-center text-center" : ""
        }`}
      >
        <header
          className={
            isClientView
              ? "flex flex-col items-center gap-4 text-center"
              : "flex flex-wrap items-start justify-between gap-6"
          }
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              {variant === "client" ? "Client Discovery Portal" : "Discovery Studio"}
            </p>
            <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Discovery Sessions</h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Capture manual processes step-by-step and turn them into automation blueprints.
            </p>
          </div>
          <div className={`flex flex-wrap gap-3 ${isClientView ? "justify-center" : ""}`}>
            {recentSession && (
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                onClick={() => openEdit(recentSession.id)}
              >
                Resume Last Session
              </button>
            )}
            {variant === "internal" && (
              <button
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                onClick={() => openNew(null)}
                data-testid="discovery-session-create"
              >
                New Session
              </button>
            )}
            {variant === "client" && allowClientSessionCreation && inviteSessionId && (
              <button
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                onClick={() => openNew(inviteSessionId)}
                data-testid="discovery-invite-create-session"
              >
                New Session
              </button>
            )}
          </div>
        </header>

        {variant === "client" && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
            <strong>Client view:</strong> This portal is scoped to discovery only. Internal teams have additional tools
            for exports, automation hooks, and governance workflows.
          </div>
        )}

        {variant === "client" && inviteRole === "viewer" && (
          <div className="rounded-2xl border border-blue-200 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/30 p-4 text-sm text-blue-900 dark:text-blue-200">
            <strong>Viewer access:</strong> You can review the discovery content, but editing is disabled.
          </div>
        )}

        {variant === "client" && sessions[0]?.companyVisibleToClient && sessions[0]?.companyDisplayName && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Discovery For</p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">{sessions[0].companyDisplayName}</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              This discovery session captures how work happens today for this company.
            </p>
          </div>
        )}

        {variant === "client" && sessions[0]?.projectHandlerVisibleToClient && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Project Handler</p>
            <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
              {sessions[0].projectHandlerName || "Main contractor"}
            </h3>
            <div className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {sessions[0].projectHandlerEmail && <div>Email: {sessions[0].projectHandlerEmail}</div>}
              {sessions[0].projectHandlerPhone && <div>Phone: {sessions[0].projectHandlerPhone}</div>}
              {sessions[0].projectHandlerAddress && <div>Address: {sessions[0].projectHandlerAddress}</div>}
            </div>
          </div>
        )}

        {variant === "client" && sessions[0]?.automationVisibleToClient && sessions[0]?.automationDescription && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Automation Goal</p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{sessions[0].automationDescription}</p>
          </div>
        )}

        {variant === "client" && (sessions[0]?.clientStatus || sessions[0]?.clientNotes) && (
          <div
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5"
            data-testid="discovery-client-status-card"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              Status Update
            </p>
            {sessions[0]?.clientStatus && (
              <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">
                {sessions[0].clientStatus}
              </h3>
            )}
            {sessions[0]?.clientNotes && (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{sessions[0].clientNotes}</p>
            )}
          </div>
        )}

        {variant === "client" && verificationRequired && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-sm text-slate-600 dark:text-slate-300">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              Verification Required
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">Confirm Access</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              We sent a {verificationCodeLength}-digit code to the email address associated with this invite. Enter it
              below to continue.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <input
                className="w-40 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value)}
                placeholder={`${verificationCodeLength}-digit code`}
                inputMode="numeric"
                maxLength={verificationCodeLength}
                data-testid="discovery-verification-code-input"
              />
              <button
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                onClick={verifyAccessCode}
                disabled={verificationBusy}
              >
                Verify
              </button>
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                onClick={sendVerificationCode}
                disabled={verificationBusy}
              >
                {verificationSent ? "Resend code" : "Send code"}
              </button>
            </div>
            {verificationExpiresAt && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Code expires {new Date(verificationExpiresAt).toLocaleString()}.
              </p>
            )}
          </div>
        )}

        {variant === "client" && inviteExpired && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
            <strong>This invite link expired.</strong> Request a new link to continue the discovery session. The new link
            will be sent to the original recipient email.
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                onClick={requestNewLink}
                disabled={refreshSending}
              >
                {refreshSending ? "Sending..." : "Request New Link"}
              </button>
              {refreshSent && <span className="text-xs text-slate-500 dark:text-slate-400">New link sent. Check your email.</span>}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 p-4 text-sm text-rose-700 dark:text-rose-200">
            {error}
          </div>
        )}

        <section className={`grid gap-4 ${isClientView ? "w-full" : ""}`}>
          {variant === "client" && rateLimitRetryAt && (
            <div
              className="rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-6 text-center"
              data-testid="discovery-invite-rate-limit"
            >
              <h3 className="text-lg font-semibold text-amber-900 dark:text-amber-100">Please wait</h3>
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-200">
                This invite link is temporarily rate limited. Try again in {rateLimitSecondsRemaining || 1} seconds.
              </p>
              <button
                className="mt-4 rounded-xl bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                onClick={refreshSessions}
                disabled={rateLimitSecondsRemaining > 0}
                data-testid="discovery-invite-rate-limit-retry"
              >
                {rateLimitSecondsRemaining > 0 ? "Retry soon" : "Retry now"}
              </button>
            </div>
          )}
          {variant === "client" && inviteExpired && sessions.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Invite expired</h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                We sent a fresh link to the original email. Open it to continue the session.
              </p>
            </div>
          )}
          {sessions.length === 0 && variant === "client" && !rateLimitRetryAt && !inviteExpired && (
            <div
              className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center"
              data-testid="discovery-invite-waiting-room"
            >
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Waiting for a session</h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                You are eligible to participate. An admin will start the discovery session and notify you here.
              </p>
              {allowClientSessionCreation && inviteSessionId ? (
                <button
                  className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                  onClick={() => openNew(inviteSessionId)}
                  data-testid="discovery-invite-create-session"
                >
                  Start a new session
                </button>
              ) : (
                <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
                  Session creation is managed by the admin team.
                </p>
              )}
            </div>
          )}
          {sessions.length === 0 && variant === "internal" && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-8 text-center">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">No sessions yet</h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Start by capturing how work happens today. Use plain language and upload examples.
              </p>
              <button
                className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                onClick={() => openNew(null)}
                data-testid="discovery-session-create"
              >
                Create your first session
              </button>
            </div>
          )}
          {sessions.map((session) => (
            <div key={session.id} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm">
              <div className="flex items-start gap-4">
                <div className="flex flex-wrap gap-2">
                  {session.triggers.map((trigger) => (
                    <span
                      key={trigger.channel}
                      className="rounded-full border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-900/30 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-200"
                    >
                      {triggerLabel(trigger.channel)}
                    </span>
                  ))}
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{session.name}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {session.triggers.find((trigger) => trigger.description)?.description || "Trigger not described"}
                  </p>
              {session.companyName && (
              <p className="text-xs text-slate-400 dark:text-slate-500">Company: {session.companyName}</p>
            )}
            {session.processFocusTeams?.length > 0 && (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Teams: {session.processFocusTeams.join(", ")}
                {session.processFocusPrimary ? ` • Primary: ${session.processFocusPrimary}` : ""}
              </p>
            )}
          </div>
        </div>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span>{session.steps.length} steps</span>
                <span>{session.decisions.length} decisions</span>
                <span>{session.outputs.length} outputs</span>
                <span>Updated {new Date(session.updatedAt).toLocaleDateString()}</span>
                <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-300">
                  {session.status.replace("_", " ")}
                </span>
                {variant === "internal" && (session.guardrailWarnings?.length ?? 0) > 0 && (
                  <span
                    className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-rose-700 dark:bg-rose-900/40 dark:text-rose-200"
                    data-testid={`discovery-session-guardrail-${session.id}`}
                  >
                    Guardrails {session.guardrailWarnings?.length}
                  </span>
                )}
              </div>
              {variant === "client" && (session.clientStatus || session.clientNotes) && (
                <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
                  {session.clientStatus && (
                    <div className="font-semibold text-slate-700 dark:text-slate-200">
                      Status update: {session.clientStatus}
                    </div>
                  )}
                  {session.clientNotes && (
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{session.clientNotes}</p>
                  )}
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {variant === "client" ? (
                  <button
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs"
                    onClick={() => openEdit(session.id)}
                  >
                    Resume
                  </button>
                ) : (
                  <>
                    <button
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs"
                      onClick={() => openDetail(session.id)}
                      data-testid="discovery-session-view"
                    >
                      View
                    </button>
                    <button
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs"
                      onClick={() => openEdit(session.id)}
                    >
                      Edit
                    </button>
                  </>
                )}
                {variant === "internal" && (
                  <button
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs text-slate-500 dark:text-slate-400"
                    onClick={() => removeSession(session.id)}
                    data-testid="discovery-session-delete"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>
    );
  }

  if (!activeSession) {
    return (
      <div className="p-8 text-sm text-slate-500 dark:text-slate-400">
        Loading session...
      </div>
    );
  }

  if (view === "detail") {
    const exportPdf = async () => {
      if (!activeSession) return;
      setError("");
      try {
        const rendered = await pdfApi.renderDiscoveryPdf(activeSession);
        await pdfApi.downloadPdf(rendered.id, rendered.fileName);
      } catch (exportError) {
        setError(exportError instanceof Error ? exportError.message : "Failed to export PDF");
      }
    };
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              Session Detail
            </p>
            <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">{activeSession.name}</h1>
            {variant === "internal" && activeSession.companyName && (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Company: {activeSession.companyName}</p>
            )}
            {activeSession.companyVisibleToClient && activeSession.companyDisplayName && (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Company: {activeSession.companyDisplayName}</p>
            )}
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Triggers:{" "}
              {activeSession.triggers.length === 0
                ? "Not described"
                : activeSession.triggers
                    .map((trigger) => `${triggerLabel(trigger.channel)}${trigger.description ? ` (${trigger.description})` : ""}`)
                    .join(", ")}
            </p>
            <p className="mt-2 inline-flex items-center rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">
              {activeSession.status.replace("_", " ")}
            </p>
          </div>
          <div className="flex gap-3">
            <button
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              onClick={() => setView("list")}
            >
              Back
            </button>
            {variant === "internal" && (
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                onClick={exportPdf}
              >
                Export PDF
              </button>
            )}
            {variant === "internal" && (
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                onClick={() => updateStatus("requested")}
              >
                Mark Requested
              </button>
            )}
            {variant === "internal" && (
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                onClick={generateInvite}
                data-testid="discovery-session-generate-link"
              >
                Generate Link
              </button>
            )}
            <button
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              onClick={() => setView("edit")}
              data-testid="discovery-session-edit"
            >
              Edit
            </button>
          </div>
        </header>

        {variant === "internal" && inviteLink && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <strong>Client link:</strong>{" "}
                <span className="break-all text-slate-800 dark:text-slate-100">{inviteLink}</span>
                {inviteExpiresAt && (
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                    (expires {new Date(inviteExpiresAt).toLocaleDateString()})
                  </span>
                )}
              </div>
              {inviteId && (
                <button
                  className="rounded-lg border border-rose-200 dark:border-rose-700 px-3 py-1 text-xs font-semibold text-rose-600 dark:text-rose-300 disabled:opacity-60"
                  onClick={revokeClientInvite}
                  disabled={inviteRevoking}
                >
                  {inviteRevoking ? "Revoking..." : "Revoke Link"}
                </button>
              )}
            </div>
          </div>
        )}

        {variant === "internal" && inviteId && (
          <div
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300"
            data-testid="discovery-admin-verification-code"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <strong>Verification code:</strong>{" "}
                {adminVerificationLoading && <span>Loading...</span>}
                {!adminVerificationLoading && adminVerificationCode && (
                  <span className="font-mono text-slate-900 dark:text-white" data-testid="discovery-admin-code">
                    {adminVerificationCode}
                  </span>
                )}
                {!adminVerificationLoading && !adminVerificationCode && (
                  <span className="text-slate-500 dark:text-slate-400">No active code. Generate one to share manually.</span>
                )}
                {adminVerificationExpiresAt && (
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                    (expires {new Date(adminVerificationExpiresAt).toLocaleTimeString()})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                  onClick={generateAdminVerificationCode}
                  disabled={adminVerificationGenerating}
                  data-testid="discovery-admin-code-generate"
                >
                  {adminVerificationGenerating ? "Generating..." : adminVerificationCode ? "Regenerate" : "Generate code"}
                </button>
                <button
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                  onClick={loadAdminVerificationCode}
                  disabled={adminVerificationLoading || adminVerificationGenerating}
                  data-testid="discovery-admin-code-refresh"
                >
                  Refresh
                </button>
                <button
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                  onClick={copyAdminVerificationCode}
                  disabled={!adminVerificationCode || adminVerificationGenerating}
                  data-testid="discovery-admin-code-copy"
                >
                  {adminVerificationCopied ? "Copied" : "Copy code"}
                </button>
              </div>
            </div>
            {adminVerificationError && (
              <div className="mt-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 p-2 text-xs text-rose-700 dark:text-rose-200">
                {adminVerificationError}
              </div>
            )}
          </div>
        )}

        {variant === "internal" && inviteId && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
            <strong>Send reminder:</strong> Send a follow-up email using the same invite link.
            <div className="mt-3 flex flex-col gap-3">
              <textarea
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                value={reminderMessage}
                onChange={(event) => setReminderMessage(event.target.value)}
                placeholder="Optional message for the reminder."
              />
              <div className="flex justify-end">
                <button
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  onClick={sendReminder}
                  disabled={reminderSending}
                >
                  {reminderSending ? "Sending..." : "Send Reminder"}
                </button>
              </div>
            </div>
          </div>
        )}

        {variant === "internal" && inviteId && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
            <strong>Schedule reminders:</strong> Use cronjobs to send reminders automatically.
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <input
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                value={cronName}
                onChange={(event) => setCronName(event.target.value)}
                placeholder="Reminder name"
              />
              <select
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                value={cronScheduleType}
                onChange={(event) => setCronScheduleType(event.target.value === "cron" ? "cron" : "interval")}
              >
                <option value="interval">Interval (minutes)</option>
                <option value="cron">Cron expression</option>
              </select>
            </div>
            {cronScheduleType === "interval" ? (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <input
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  type="number"
                  min={1}
                  value={cronIntervalMinutes}
                  onChange={(event) => setCronIntervalMinutes(Number(event.target.value))}
                  placeholder="Interval minutes"
                />
                <input
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={cronTimezone}
                  onChange={(event) => setCronTimezone(event.target.value)}
                  placeholder="Timezone (e.g. UTC)"
                />
              </div>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <input
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={cronExpression}
                  onChange={(event) => setCronExpression(event.target.value)}
                  placeholder="Cron expression (e.g. 0 9 * * *)"
                />
                <input
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={cronTimezone}
                  onChange={(event) => setCronTimezone(event.target.value)}
                  placeholder="Timezone (e.g. UTC)"
                />
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Target: <span className="font-mono">/plugin/discovery-studio/invites/{inviteId}/remind</span>
              </span>
              <button
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                onClick={createReminderSchedule}
                disabled={cronCreating}
              >
                {cronCreating ? "Creating..." : "Create Schedule"}
              </button>
            </div>
            {cronError && (
              <div className="mt-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 p-2 text-xs text-rose-700 dark:text-rose-200">
                {cronError}
              </div>
            )}
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Existing schedules</p>
              {cronLoading && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Loading schedules...</p>}
              {!cronLoading && cronJobs.length === 0 && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No reminder schedules yet.</p>
              )}
              {!cronLoading && cronJobs.length > 0 && (
                <div className="mt-3 grid gap-2">
                  {cronJobs.map((job) => (
                    <div key={job.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs">
                      <div className="font-semibold text-slate-700 dark:text-slate-200">{job.name}</div>
                      <div className="mt-1 text-slate-500 dark:text-slate-400">
                        {job.scheduleType === "interval"
                          ? `Every ${job.intervalMinutes ?? 0} minutes`
                          : `Cron: ${job.cronExpression ?? "-"}`}
                      </div>
                      <div className="mt-1 text-slate-500 dark:text-slate-400">
                        Next run: {job.nextRunAt ? new Date(job.nextRunAt).toLocaleString() : "Not scheduled"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {variant === "internal" && activeSession && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Client Collaboration</p>
                <h2 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">Collaborators</h2>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Invite client collaborators or set viewer access for stakeholders.
                </p>
                <label className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={activeSession.collaboratorsCanInvite}
                    onChange={(event) => updateSession({ collaboratorsCanInvite: event.target.checked })}
                    data-testid="discovery-collaborators-can-invite"
                  />
                  Allow collaborators to invite others
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="w-56 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={collaboratorEmail}
                  onChange={(event) => setCollaboratorEmail(event.target.value)}
                  placeholder="Collaborator email"
                  type="email"
                />
                <select
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={collaboratorRole}
                  onChange={(event) => setCollaboratorRole(event.target.value as DiscoveryCollaboratorRole)}
                >
                  <option value="collaborator">Collaborator</option>
                  <option value="viewer">Viewer</option>
                  <option value="owner">Owner</option>
                </select>
                <button
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  onClick={sendCollaboratorInvite}
                  disabled={collaboratorSending}
                >
                  Invite
                </button>
              </div>
            </div>
            {collaborators.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">No collaborators yet.</p>
            ) : (
              <div className="mt-4 grid gap-3 text-sm text-slate-600 dark:text-slate-300">
                {collaborators.map((collab) => (
                  <div
                    key={collab.inviteId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{collab.email}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Role: {collab.role} · Status: {collab.status}
                      </div>
                      {(collab.lastActiveAt || collab.lastAccessAt) && (
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {collab.lastActiveAt
                            ? `Last active ${new Date(collab.lastActiveAt).toLocaleString()}`
                            : "No recent activity"}
                          {collab.lastAccessOutcome && collab.lastAccessAt
                            ? ` · Last access ${collab.lastAccessOutcome}`
                            : ""}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span>{collab.expiresAt ? `Expires ${new Date(collab.expiresAt).toLocaleDateString()}` : "No expiry"}</span>
                      {collab.role !== "owner" && collab.status !== "revoked" && (
                        <select
                          className="rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                          value={collab.role}
                          onChange={(event) =>
                            changeCollaboratorRole(collab.inviteId, event.target.value as DiscoveryCollaboratorRole)
                          }
                          disabled={collaboratorUpdating === collab.inviteId}
                        >
                          <option value="collaborator">Collaborator</option>
                          <option value="viewer">Viewer</option>
                        </select>
                      )}
                      {collab.role !== "owner" && collab.status !== "revoked" && (
                        <button
                          className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          onClick={() => revokeCollaborator(collab.inviteId)}
                          disabled={collaboratorRevoking === collab.inviteId}
                        >
                          {collaboratorRevoking === collab.inviteId ? "Revoking..." : "Revoke"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="grid gap-4 md:grid-cols-2">
          {(activeSession.companyName || activeSession.companyDisplayName) && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Company</h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {activeSession.companyDisplayName || activeSession.companyName}
              </p>
              {activeSession.companyName && activeSession.companyDisplayName && (
                <p className="text-xs text-slate-400 dark:text-slate-500">Internal: {activeSession.companyName}</p>
              )}
            </div>
          )}
          {(activeSession.projectHandlerName ||
            activeSession.projectHandlerEmail ||
            activeSession.projectHandlerPhone ||
            activeSession.projectHandlerAddress) && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Project Handler</h2>
              <div className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {activeSession.projectHandlerName && <div>{activeSession.projectHandlerName}</div>}
                {activeSession.projectHandlerEmail && <div>Email: {activeSession.projectHandlerEmail}</div>}
                {activeSession.projectHandlerPhone && <div>Phone: {activeSession.projectHandlerPhone}</div>}
                {activeSession.projectHandlerAddress && <div>Address: {activeSession.projectHandlerAddress}</div>}
              </div>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Start Triggers</h2>
            <div className="mt-3 space-y-2 text-sm text-slate-500 dark:text-slate-400">
              {activeSession.triggers.length === 0 && <div>Not described</div>}
              {activeSession.triggers.map((trigger) => (
                <div key={trigger.channel}>
                  {triggerLabel(trigger.channel)}: {trigger.description || "Not described"}
                </div>
              ))}
            </div>
          </div>
          {activeSession.automationDescription && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Automation Goal</h2>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{activeSession.automationDescription}</p>
            </div>
          )}
          {activeSession.reportSummary && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                Discovery Report
              </h2>
              <div className="mt-3 flex flex-col gap-2">{renderMarkdownBlocks(activeSession.reportSummary)}</div>
            </div>
          )}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Outputs</h2>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              {stringifyCommaList(activeSession.outputs) || "None"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Process Focus</h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              Teams: {activeSession.processFocusTeams.length > 0 ? activeSession.processFocusTeams.join(", ") : "Not set"}
            </p>
            {activeSession.processFocusPrimary && (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Primary owner: {activeSession.processFocusPrimary}
              </p>
            )}
            {activeSession.processFocusOther && (
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Other: {activeSession.processFocusOther}
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Steps</h2>
            <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {activeSession.steps.map((step, index) => (
                <div key={step.id}>
                  Step {index + 1}: {step.title || "Untitled"}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Decisions</h2>
            <div className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
              {activeSession.decisions.map((decision) => (
                <div key={decision.id}>IF {decision.condition || "..."} THEN {decision.outcome || "..."}</div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Pain Points</h2>
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
              {stringifyCommaList(activeSession.painPoints) || "None"}
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Evidence</h2>
          {activeSession.evidence.length === 0 && (
            <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">No uploads yet.</p>
          )}
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {activeSession.evidence.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                {item.dataUrl && (
                  <img src={item.dataUrl} alt={item.label} className="h-32 w-full rounded-lg object-cover" />
                )}
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Comments</h2>
          <div className="mt-4 space-y-4">
            {sessionThreads.length === 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400">No comments yet.</p>
            )}
            {sessionThreads.map((thread) => {
              const root = thread[0];
              const replies = thread.slice(1);
              return (
                <div key={root.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {root.authorEmail ?? "Client"} • {new Date(root.createdAt).toLocaleString()}
                  </p>
                  {renderEditableComment(root)}
                  {replies.length > 0 && (
                    <div className="mt-3 space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                      {replies.map((reply) => (
                        <div key={reply.id}>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {reply.authorEmail ?? "Client"} • {new Date(reply.createdAt).toLocaleString()}
                          </p>
                          {renderEditableComment(reply)}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex flex-col gap-2">
                    <textarea
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                      placeholder="Reply to this thread..."
                      disabled={!canEdit}
                      onKeyDown={(event) => {
                        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                          const target = event.target as HTMLTextAreaElement;
                          const value = target.value;
                          target.value = "";
                          void postThreadComment("session", null, value, root.id);
                        }
                      }}
                    />
                    <p className="text-xs text-slate-400">Press Ctrl+Enter to reply.</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex flex-col gap-3">
                    <textarea
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                      value={commentDraft}
                      onChange={(event) => setCommentDraft(event.target.value)}
                      placeholder="Add a comment..."
                      disabled={!canEdit}
                      data-testid="discovery-session-comment-input"
                    />
                    <div className="flex justify-end">
                      <button
                        className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                        onClick={submitComment}
                        disabled={!canEdit}
                        data-testid="discovery-session-comment-post"
                      >
                        Post Comment
                      </button>
                    </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">New Session</p>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Capture Manual Process</h1>
          {variant === "client" && activeSession.companyVisibleToClient && activeSession.companyDisplayName && (
            <p className="mt-2 text-lg font-semibold text-slate-800 dark:text-slate-100">{activeSession.companyDisplayName}</p>
          )}
          {variant === "client" && activeSession.projectHandlerVisibleToClient && (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Handler: {activeSession.projectHandlerName || "Main contractor"}
            </p>
          )}
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Use plain language. Think of a real example from emails, chats, or calls.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
            onClick={() => setView("list")}
          >
            Cancel
          </button>
          <button
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold disabled:opacity-60"
            onClick={submitDiscovery}
            disabled={!canEdit}
          >
            Submit Discovery
          </button>
          <button
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            onClick={saveSession}
            disabled={!canEdit}
            data-testid="discovery-session-save"
          >
            Save Session
          </button>
        </div>
      </header>

      {variant === "client" && !introDismissed && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Welcome</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">How to Complete This Discovery</h2>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
            This form captures how work happens today so we can design the right automation. Use a real example and be as
            specific as possible.
          </p>
          <div className="mt-4 grid gap-3 text-sm text-slate-600 dark:text-slate-300 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
              <p className="font-semibold text-slate-700 dark:text-slate-200">What we need</p>
              <ul className="mt-2 list-disc pl-5">
                <li>Where the request starts (email, WhatsApp, phone, etc.)</li>
                <li>Every manual step taken by the team</li>
                <li>Rules/decisions that change the path</li>
                <li>Expected output or result</li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
              <p className="font-semibold text-slate-700 dark:text-slate-200">Helpful examples</p>
              <ul className="mt-2 list-disc pl-5">
                <li>Upload a screenshot of an actual email or chat</li>
                <li>Describe exceptions or urgent cases</li>
                <li>List systems/tools used in each step</li>
              </ul>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">Your progress auto-saves, so you can return later.</p>
            <div className="flex items-center gap-3">
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200"
                onClick={dismissIntro}
              >
                Skip intro
              </button>
              <button
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                onClick={dismissIntro}
              >
                Start Discovery
              </button>
            </div>
          </div>
        </div>
      )}

      {variant === "client" && introDismissed && activeSession && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 text-sm text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <strong>Progress saved.</strong>{" "}
              {computeProgressPercent(activeSession) === 0
                ? "You have not started yet. Begin with the trigger and first step."
                : "Continue from where you left off below."}
            </div>
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
              {computeProgressPercent(activeSession)}% complete
            </div>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-2 rounded-full bg-slate-900"
              style={{ width: `${computeProgressPercent(activeSession)}%` }}
            />
          </div>
          <div className="mt-3 grid gap-2 text-xs text-slate-500 dark:text-slate-400 md:grid-cols-2">
            {progressChecklist(activeSession).map((item) => (
              <div key={item.key} className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
                <span>{item.label}</span>
                <span className={item.done ? "text-emerald-600" : "text-slate-400 dark:text-slate-500"}>{item.done ? "Done" : "Pending"}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "client" && activeSession.reportSummary && activeSession.reportSummaryVisibleToClient && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Discovery Report
          </h2>
          <div className="mt-3 flex flex-col gap-2">{renderMarkdownBlocks(activeSession.reportSummary)}</div>
        </div>
      )}

      {variant === "client" && inviteToken && accessToken && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">Collaboration</p>
              <h2 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">Collaborators</h2>
              {inviteRecipientEmail && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Signed in as {inviteRecipientEmail}</p>
              )}
              {inviteRole && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Role: {inviteRole}</p>
              )}
            </div>
            {(inviteRole === "owner" || (inviteRole === "collaborator" && activeSession.collaboratorsCanInvite)) && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  className="w-56 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={collaboratorEmail}
                  onChange={(event) => setCollaboratorEmail(event.target.value)}
                  placeholder="Collaborator email"
                  type="email"
                  data-testid="discovery-collaborator-email"
                />
                <select
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={collaboratorRole}
                  onChange={(event) => setCollaboratorRole(event.target.value as DiscoveryCollaboratorRole)}
                  data-testid="discovery-collaborator-role"
                >
                  <option value="collaborator">Collaborator</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  onClick={sendCollaboratorInvite}
                  disabled={collaboratorSending}
                  data-testid="discovery-collaborator-invite"
                >
                  Invite
                </button>
              </div>
            )}
          </div>
          {collaborators.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">No collaborators yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 text-sm text-slate-600 dark:text-slate-300">
              {collaborators.map((collab) => (
                <div
                  key={collab.inviteId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3"
                >
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-100">{collab.email}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Role: {collab.role} · Status: {collab.status}
                    </div>
                    {(collab.lastActiveAt || collab.lastAccessAt) && (
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {collab.lastActiveAt
                          ? `Last active ${new Date(collab.lastActiveAt).toLocaleString()}`
                          : "No recent activity"}
                        {collab.lastAccessOutcome && collab.lastAccessAt
                          ? ` · Last access ${collab.lastAccessOutcome}`
                          : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>{collab.expiresAt ? `Expires ${new Date(collab.expiresAt).toLocaleDateString()}` : "No expiry"}</span>
                    {inviteRole === "owner" && collab.role !== "owner" && collab.status !== "revoked" && (
                      <select
                        className="rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                        value={collab.role}
                        onChange={(event) =>
                          changeCollaboratorRole(collab.inviteId, event.target.value as DiscoveryCollaboratorRole)
                        }
                        disabled={collaboratorUpdating === collab.inviteId}
                      >
                        <option value="collaborator">Collaborator</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    )}
                    {inviteRole === "owner" && collab.role !== "owner" && collab.status !== "revoked" && (
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-600 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        onClick={() => revokeCollaborator(collab.inviteId)}
                        disabled={collaboratorRevoking === collab.inviteId}
                      >
                        {collaboratorRevoking === collab.inviteId ? "Revoking..." : "Revoke"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          Process Overview
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          A quick visual map of where work starts, the steps taken, and the result.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
            Start: {activeSession.triggers.length} trigger(s)
          </div>
          <span className="text-slate-400">→</span>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
            Steps: {activeSession.steps.length}
          </div>
          <span className="text-slate-400">→</span>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
            Decisions: {derivedDecisions.length}
          </div>
          <span className="text-slate-400">→</span>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2">
            Outputs: {stepOutputsDetailed.length + activeSession.outputsDetailed.length}
          </div>
        </div>
      </section>

      <section
        className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5"
        data-testid="discovery-comments-panel"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
              Comments Overview
            </h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Filter all comments across the discovery session.
            </p>
          </div>
          <select
            className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
            value={commentFilter}
            onChange={(event) => setCommentFilter(event.target.value as typeof commentFilter)}
            data-testid="discovery-comments-filter"
          >
            <option value="all">All comments</option>
            <option value="session">Session</option>
            <option value="step">Steps</option>
            <option value="decision">Decisions</option>
            <option value="trigger">Triggers</option>
          </select>
        </div>
        <div className="mt-4 space-y-3">
          {filteredComments.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">No comments yet.</p>
          )}
          {filteredComments.map((comment) => {
            const targetLabel =
              comment.targetType === "session"
                ? "Session"
                : comment.targetType === "step"
                  ? `Step: ${stepLookup.get(comment.targetId ?? "")?.title || "Untitled"}`
                  : comment.targetType === "decision"
                    ? `Decision: ${shortenText(decisionLookup.get(comment.targetId ?? "")?.condition || "Decision", 28)}`
                    : `Trigger: ${triggerLabel((comment.targetId ?? "") as DiscoveryTriggerChannel)}`;
            const jumpTo = () => {
              if (comment.targetType === "step" && comment.targetId) {
                document.getElementById(`step-${comment.targetId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }
              if (comment.targetType === "decision" && comment.targetId) {
                document.getElementById(`decision-${comment.targetId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }
              if (comment.targetType === "trigger" && comment.targetId) {
                document.getElementById(`trigger-${comment.targetId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
              }
              if (comment.targetType === "session") {
                window.scrollTo({ top: 0, behavior: "smooth" });
              }
            };
            return (
              <div
                key={comment.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                data-testid={`discovery-comments-item-${comment.id}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {comment.authorEmail ?? "Client"} • {new Date(comment.createdAt).toLocaleString()}
                  </p>
                  <button
                    className="text-xs text-slate-500 dark:text-slate-400 underline"
                    onClick={jumpTo}
                  >
                    Jump to {comment.targetType}
                  </button>
                </div>
                <p className="mt-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                  {targetLabel}
                </p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{comment.body}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          Session Comments
        </h2>
        <div className="mt-4 space-y-4">
          {sessionThreads.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">No comments yet.</p>
          )}
          {sessionThreads.map((thread) => {
            const root = thread[0];
            const replies = thread.slice(1);
            return (
              <div key={root.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {root.authorEmail ?? "Client"} • {new Date(root.createdAt).toLocaleString()}
                </p>
                {renderEditableComment(root)}
                {replies.length > 0 && (
                  <div className="mt-3 space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                    {replies.map((reply) => (
                      <div key={reply.id}>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {reply.authorEmail ?? "Client"} • {new Date(reply.createdAt).toLocaleString()}
                        </p>
                        {renderEditableComment(reply)}
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-col gap-2">
                  <textarea
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                    placeholder="Reply to this thread..."
                    disabled={!canEdit}
                    onKeyDown={(event) => {
                      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                        const target = event.target as HTMLTextAreaElement;
                        const value = target.value;
                        target.value = "";
                        void postThreadComment("session", null, value, root.id);
                      }
                    }}
                  />
                  <p className="text-xs text-slate-400">Press Ctrl+Enter to reply.</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-col gap-3">
          <textarea
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
            value={commentDraft}
            onChange={(event) => setCommentDraft(event.target.value)}
            placeholder="Add a comment..."
            disabled={!canEdit}
            data-testid="discovery-session-comment-input"
          />
          <div className="flex justify-end">
            <button
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              onClick={submitComment}
              disabled={!canEdit}
              data-testid="discovery-session-comment-post"
            >
              Post Comment
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/30 p-4 text-sm text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">1. Session Name</h2>
        <input
          className="mt-3 w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
          value={activeSession.name}
          onChange={(event) => updateSession({ name: event.target.value })}
          placeholder="Example: Invoice request intake"
          disabled={fieldDisabled}
          data-testid="discovery-session-name"
        />
      </section>


      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Client Company</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.companyName}
              onChange={(event) => updateSession({ companyName: event.target.value })}
              placeholder="Internal company name (e.g. Acme Holdings)"
            />
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.companyDisplayName}
              onChange={(event) => updateSession({ companyDisplayName: event.target.value })}
              placeholder="Client-facing name (optional)"
            />
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={activeSession.companyVisibleToClient}
              onChange={(event) => updateSession({ companyVisibleToClient: event.target.checked })}
            />
            Show company name on client invite page
          </label>
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Project Handler</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.projectHandlerName}
              onChange={(event) => updateSession({ projectHandlerName: event.target.value })}
              placeholder="Handler name (main contractor)"
            />
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.projectHandlerEmail}
              onChange={(event) => updateSession({ projectHandlerEmail: event.target.value })}
              placeholder="Handler email"
              type="email"
            />
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.projectHandlerPhone}
              onChange={(event) => updateSession({ projectHandlerPhone: event.target.value })}
              placeholder="Handler phone"
            />
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.projectHandlerAddress}
              onChange={(event) => updateSession({ projectHandlerAddress: event.target.value })}
              placeholder="Handler address"
            />
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={activeSession.projectHandlerVisibleToClient}
              onChange={(event) => updateSession({ projectHandlerVisibleToClient: event.target.checked })}
            />
            Show handler details on client invite page
          </label>
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Automation Description</h2>
          <textarea
            className="mt-3 w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
            value={activeSession.automationDescription}
            onChange={(event) => updateSession({ automationDescription: event.target.value })}
            placeholder="Describe the automation outcome we want to build."
          />
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={activeSession.automationVisibleToClient}
              onChange={(event) => updateSession({ automationVisibleToClient: event.target.checked })}
            />
            Show automation description on client invite page
          </label>
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Client Updates
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Share status updates and notes that will be visible to the client on the invite page.
          </p>
          <input
            className="mt-3 w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
            value={activeSession.clientStatus}
            onChange={(event) => updateSession({ clientStatus: event.target.value })}
            placeholder="Status update headline (e.g. Architecture plan ready)"
            data-testid="discovery-client-status-input"
          />
          <textarea
            className="mt-3 min-h-[140px] w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm"
            value={activeSession.clientNotes}
            onChange={(event) => updateSession({ clientNotes: event.target.value })}
            placeholder="Share client-facing notes, decisions, and next steps."
            data-testid="discovery-client-notes-input"
          />
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Planning & Design
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Capture the architecture decision, workflow design, and guardrail notes before implementation.
          </p>
          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Design Pack
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Choose a template to render the right planning fields. Switching packs resets the template fields.
                </p>
              </div>
              <select
                className="min-w-[220px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                value={activeSession.designPackId}
                onChange={(event) =>
                  updateSession({
                    designPackId: event.target.value,
                    designPackData: {},
                    designPackIgnoredFields: [],
                  })
                }
                data-testid="discovery-design-pack-select"
                disabled={fieldDisabled}
              >
                <option value="">Select a design pack</option>
                {DESIGN_PACKS.map((pack) => (
                  <option key={pack.id} value={pack.id}>
                    {pack.label}
                  </option>
                ))}
              </select>
            </div>
            {activeDesignPack ? (
              <div className="mt-4">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{activeDesignPack.label}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{activeDesignPack.description}</p>
                <div className="mt-4 space-y-4">
                  {activeDesignPack.sections.map((section) => (
                    <div key={section.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{section.title}</p>
                      {section.description && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{section.description}</p>
                      )}
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        {section.fields.map((field) => {
                          if (designPackIgnoredSet.has(field.id)) {
                            return null;
                          }
                          const value = activeSession.designPackData[field.id] ?? "";
                          return (
                            <div
                              key={field.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  {field.label}
                                </label>
                                <button
                                  className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                                  onClick={() => ignoreDesignPackField(field.id)}
                                  disabled={fieldDisabled}
                                  data-testid={`discovery-design-pack-ignore-${field.id}`}
                                >
                                  Remove
                                </button>
                              </div>
                              {field.type === "textarea" ? (
                                <textarea
                                  className="mt-2 min-h-[90px] w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                  value={value}
                                  onChange={(event) => updateDesignPackField(field.id, event.target.value)}
                                  placeholder={field.placeholder}
                                  data-testid={`discovery-design-pack-field-${field.id}`}
                                  disabled={fieldDisabled}
                                />
                              ) : field.type === "select" ? (
                                <select
                                  className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                  value={value}
                                  onChange={(event) => updateDesignPackField(field.id, event.target.value)}
                                  data-testid={`discovery-design-pack-field-${field.id}`}
                                  disabled={fieldDisabled}
                                >
                                  <option value="">Select</option>
                                  {(field.options ?? []).map((option) => (
                                    <option key={option} value={option}>
                                      {option}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                  value={value}
                                  onChange={(event) => updateDesignPackField(field.id, event.target.value)}
                                  placeholder={field.placeholder}
                                  data-testid={`discovery-design-pack-field-${field.id}`}
                                  disabled={fieldDisabled}
                                />
                              )}
                              {field.helper && (
                                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{field.helper}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                {activeSession.designPackIgnoredFields.length > 0 && (
                  <div className="mt-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 p-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                      Ignored fields
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {activeSession.designPackIgnoredFields.map((fieldId) => {
                        const field = designPackFieldLookup.get(fieldId);
                        return (
                          <button
                            key={fieldId}
                            className="rounded-full border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                            onClick={() => restoreDesignPackField(fieldId)}
                            disabled={fieldDisabled}
                            data-testid={`discovery-design-pack-restore-${fieldId}`}
                          >
                            Restore {field?.label ?? fieldId}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Select a design pack to render architecture templates for RAG, n8n, chatbots, WordPress, or custom builds.
              </p>
            )}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.architectureTool}
              onChange={(event) => updateSession({ architectureTool: event.target.value })}
              placeholder="Architecture platform (e.g. n8n)"
              data-testid="discovery-planning-tool"
            />
            <input
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.architectureConstraints}
              onChange={(event) => updateSession({ architectureConstraints: event.target.value })}
              placeholder="Key constraints (e.g. data residency, SLA, rate limits)"
              data-testid="discovery-planning-constraints"
            />
          </div>
          <textarea
            className="mt-3 min-h-[140px] w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm"
            value={activeSession.architectureDecisions}
            onChange={(event) => updateSession({ architectureDecisions: event.target.value })}
            placeholder="Architecture decisions, rationale, and ownership."
            data-testid="discovery-planning-decisions"
          />
          <textarea
            className="mt-3 min-h-[160px] w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm"
            value={activeSession.workflowDesign}
            onChange={(event) => updateSession({ workflowDesign: event.target.value })}
            placeholder="Workflow design notes (nodes, branches, retries, timeouts)."
            data-testid="discovery-planning-workflow"
          />
          <textarea
            className="mt-3 min-h-[120px] w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm"
            value={activeSession.guardrailNotes}
            onChange={(event) => updateSession({ guardrailNotes: event.target.value })}
            placeholder="Guardrail notes (error handling, logging, loop limits, etc.)."
            data-testid="discovery-planning-guardrails"
          />
          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Custom guardrails
              </p>
              <button
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200 disabled:opacity-60"
                onClick={() =>
                  upsertCustomGuardrailRule({
                    id: `custom_${crypto.randomUUID()}`,
                    label: "",
                    description: "",
                    severity: "medium",
                    required: true,
                    status: "pending",
                    evidence: "",
                    source: "session",
                  })
                }
                disabled={fieldDisabled}
                data-testid="discovery-custom-guardrail-add"
              >
                Add guardrail
              </button>
            </div>
            {runtimeConfigError && (
              <p className="mt-2 text-xs text-rose-500">Failed to load global guardrails: {runtimeConfigError}</p>
            )}
            {globalGuardrailPrompts.length > 0 && (
              <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/70 p-3">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Global guardrail prompts</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-500 dark:text-slate-400">
                  {globalGuardrailPrompts.map((prompt, index) => (
                    <li key={`${prompt}-${index}`}>{prompt}</li>
                  ))}
                </ul>
              </div>
            )}
            <textarea
              className="mt-3 min-h-[120px] w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
              value={activeSession.customGuardrailNotes}
              onChange={(event) => updateSession({ customGuardrailNotes: event.target.value })}
              placeholder="Capture custom guardrail notes or requirements."
              data-testid="discovery-custom-guardrail-notes"
              disabled={fieldDisabled}
            />
            {mergedCustomGuardrailRules.length > 0 ? (
              <div className="mt-4 space-y-3">
                {mergedCustomGuardrailRules.map((rule, index) => {
                  const isGlobal = rule.source === "global";
                  return (
                    <div
                      key={rule.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex-1 space-y-2">
                          <input
                            className="w-full rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                            value={rule.label}
                            onChange={(event) =>
                              upsertCustomGuardrailRule({ ...rule, label: event.target.value, source: rule.source })
                            }
                            placeholder="Guardrail label"
                            disabled={fieldDisabled || isGlobal}
                            data-testid={`discovery-custom-guardrail-label-${index}`}
                          />
                          <input
                            className="w-full rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                            value={rule.description}
                            onChange={(event) =>
                              upsertCustomGuardrailRule({ ...rule, description: event.target.value, source: rule.source })
                            }
                            placeholder="Guardrail description"
                            disabled={fieldDisabled || isGlobal}
                            data-testid={`discovery-custom-guardrail-description-${index}`}
                          />
                        </div>
                        {!isGlobal && (
                          <button
                            className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-500 hover:text-rose-600"
                            onClick={() => removeCustomGuardrailRule(rule.id)}
                            disabled={fieldDisabled}
                            data-testid={`discovery-custom-guardrail-remove-${index}`}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="mt-3 grid gap-3 md:grid-cols-3">
                        <select
                          className="w-full rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={rule.severity}
                          onChange={(event) =>
                            upsertCustomGuardrailRule({
                              ...rule,
                              severity: event.target.value as CustomGuardrailSeverity,
                              source: rule.source,
                            })
                          }
                          disabled={fieldDisabled || isGlobal}
                          data-testid={`discovery-custom-guardrail-severity-${index}`}
                        >
                          <option value="low">Low severity</option>
                          <option value="medium">Medium severity</option>
                          <option value="high">High severity</option>
                        </select>
                        <select
                          className="w-full rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={rule.status}
                          onChange={(event) =>
                            upsertCustomGuardrailRule({
                              ...rule,
                              status: event.target.value as CustomGuardrailStatus,
                              source: rule.source,
                            })
                          }
                          disabled={fieldDisabled}
                          data-testid={`discovery-custom-guardrail-status-${index}`}
                        >
                          <option value="pending">Pending</option>
                          <option value="addressed">Addressed</option>
                          <option value="waived">Waived</option>
                        </select>
                        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <input
                            type="checkbox"
                            checked={rule.required}
                            onChange={(event) =>
                              upsertCustomGuardrailRule({
                                ...rule,
                                required: event.target.checked,
                                source: rule.source,
                              })
                            }
                            disabled={fieldDisabled || isGlobal}
                            data-testid={`discovery-custom-guardrail-required-${index}`}
                          />
                          Required
                        </label>
                      </div>
                      <textarea
                        className="mt-3 min-h-[80px] w-full rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        value={rule.evidence}
                        onChange={(event) =>
                          upsertCustomGuardrailRule({ ...rule, evidence: event.target.value, source: rule.source })
                        }
                        placeholder="Evidence, waiver reason, or implementation notes."
                        disabled={fieldDisabled}
                        data-testid={`discovery-custom-guardrail-evidence-${index}`}
                      />
                      {isGlobal && (
                        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                          Global guardrail template
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Add custom guardrails to capture project-specific requirements, risk controls, or compliance rules.
              </p>
            )}
          </div>
          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Runtime guardrails
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Define execution limits for production runs (timeouts, retries, backoff, fail-fast).
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <input
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                type="number"
                min={1}
                value={activeSession.runtimeTimeoutMinutes ?? ""}
                onChange={(event) =>
                  updateSession({ runtimeTimeoutMinutes: event.target.value ? Number(event.target.value) : null })
                }
                placeholder="Timeout (min)"
                data-testid="discovery-runtime-timeout"
              />
              <input
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                type="number"
                min={1}
                value={activeSession.runtimeMaxRuntimeMinutes ?? ""}
                onChange={(event) =>
                  updateSession({ runtimeMaxRuntimeMinutes: event.target.value ? Number(event.target.value) : null })
                }
                placeholder="Max runtime (min)"
                data-testid="discovery-runtime-max-runtime"
              />
              <input
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                type="number"
                min={0}
                value={activeSession.runtimeRetryCount ?? ""}
                onChange={(event) =>
                  updateSession({ runtimeRetryCount: event.target.value ? Number(event.target.value) : null })
                }
                placeholder="Retry count"
                data-testid="discovery-runtime-retry-count"
              />
            </div>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <select
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                value={activeSession.runtimeBackoffStrategy}
                onChange={(event) => updateSession({ runtimeBackoffStrategy: event.target.value })}
                data-testid="discovery-runtime-backoff"
              >
                <option value="">Backoff strategy</option>
                <option value="fixed">Fixed</option>
                <option value="exponential">Exponential</option>
                <option value="jitter">Exponential + jitter</option>
              </select>
              <input
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                type="number"
                min={1}
                value={activeSession.runtimeConcurrencyLimit ?? ""}
                onChange={(event) =>
                  updateSession({ runtimeConcurrencyLimit: event.target.value ? Number(event.target.value) : null })
                }
                placeholder="Concurrency limit"
                data-testid="discovery-runtime-concurrency"
              />
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={activeSession.runtimeFailFast}
                  onChange={(event) => updateSession({ runtimeFailFast: event.target.checked })}
                  data-testid="discovery-runtime-fail-fast"
                />
                Fail fast on critical errors
              </label>
            </div>
          </div>
          <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
              Debug & Trace
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Define how runtime logs should be traced and correlated.
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <select
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                value={activeSession.debugTraceLevel}
                onChange={(event) => updateSession({ debugTraceLevel: event.target.value })}
                data-testid="discovery-debug-trace-level"
              >
                <option value="">Trace level</option>
                <option value="minimal">Minimal</option>
                <option value="standard">Standard</option>
                <option value="verbose">Verbose</option>
              </select>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={activeSession.debugTraceCorrelationId}
                  onChange={(event) => updateSession({ debugTraceCorrelationId: event.target.checked })}
                  data-testid="discovery-debug-trace-correlation"
                />
                Require correlation IDs in logs
              </label>
            </div>
            <textarea
              className="mt-3 min-h-[100px] w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
              value={activeSession.debugTraceNotes}
              onChange={(event) => updateSession({ debugTraceNotes: event.target.value })}
              placeholder="Logging destinations, alerting hooks, or tracing notes."
              data-testid="discovery-debug-trace-notes"
            />
          </div>
          <div
            className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4"
            data-testid="discovery-guardrail-panel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Guardrail checks
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {aiEnabled && (
                  <button
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200 disabled:opacity-60"
                    onClick={requestAiGuardrailLint}
                    disabled={aiGuardrailBusy || fieldDisabled}
                    data-testid="discovery-ai-guardrail-generate"
                  >
                    {aiGuardrailBusy ? "Generating..." : "AI lint"}
                  </button>
                )}
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${
                    guardrailIssues.length === 0
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200"
                      : guardrailOverrideActive
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200"
                        : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-200"
                  }`}
                  data-testid="discovery-guardrail-status"
                >
                  {guardrailStatusLabel}
                </span>
              </div>
            </div>
            {guardrailIssues.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Guardrails look good based on the current planning notes.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                {guardrailIssues.map((issue) => (
                  <li key={issue.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                    <div className="font-semibold text-slate-700 dark:text-slate-200">{issue.label}</div>
                    <div className="mt-1 text-slate-500 dark:text-slate-400">{issue.detail}</div>
                  </li>
                ))}
              </ul>
            )}
            {aiEnabled && aiGuardrailSuggestion && (
              <div
                className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs text-slate-600 dark:text-slate-300"
                data-testid="discovery-ai-guardrail-card"
              >
                <p className="font-semibold text-slate-700 dark:text-slate-200">AI lint notes</p>
                <p className="mt-2">{aiGuardrailSuggestion.lintNotes ?? "AI lint generated."}</p>
                {aiGuardrailSuggestion.lintItems && aiGuardrailSuggestion.lintItems.length > 0 && (
                  <ul className="mt-2 list-disc pl-4">
                    {aiGuardrailSuggestion.lintItems.map((item, index) => (
                      <li key={`${item}-${index}`}>{item}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-[11px]" data-testid="discovery-ai-guardrail-patch">
                  <p className="font-semibold text-slate-600 dark:text-slate-300">Proposed patch (preview)</p>
                  <pre className="mt-2 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {aiGuardrailSuggestion.lintItems && aiGuardrailSuggestion.lintItems.length > 0
                      ? aiGuardrailSuggestion.lintItems
                          .map((item) => `+ ${item}`)
                          .join("\n")
                      : "+ No changes proposed"}
                  </pre>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      onClick={() => setAiGuardrailSuggestion(null)}
                      disabled={fieldDisabled}
                      data-testid="discovery-ai-guardrail-dismiss"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div
              className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs text-slate-600 dark:text-slate-300"
              data-testid="discovery-guardrail-prerun"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-700 dark:text-slate-200">Pre-run validation</p>
                <span
                  className={`rounded-full px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] ${
                    activeSession.guardrailPreRunStatus === "pass"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200"
                      : activeSession.guardrailPreRunStatus === "overridden"
                        ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-200"
                        : activeSession.guardrailPreRunStatus === "warn"
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-200"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {activeSession.guardrailPreRunStatus || "not run"}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Run guardrail validation before execution. Default is WARN with logging; overrides require a reason.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                  onClick={() => runGuardrailPrecheck()}
                  disabled={guardrailPrecheckBusy || fieldDisabled}
                  data-testid="discovery-guardrail-prerun-run"
                >
                  {guardrailPrecheckBusy ? "Running..." : "Run pre-check"}
                </button>
                <button
                  className="rounded-lg border border-amber-200 dark:border-amber-700 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-200 disabled:opacity-60"
                  onClick={() => runGuardrailPrecheck(activeSession.guardrailPreRunOverrideReason)}
                  disabled={
                    guardrailPrecheckBusy ||
                    fieldDisabled ||
                    guardrailIssues.length === 0 ||
                    !activeSession.guardrailPreRunOverrideReason.trim()
                  }
                  data-testid="discovery-guardrail-prerun-override"
                >
                  Approve override
                </button>
              </div>
              {guardrailIssues.length > 0 && (
                <textarea
                  className="mt-3 min-h-[80px] w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                  value={activeSession.guardrailPreRunOverrideReason}
                  onChange={(event) => updateSession({ guardrailPreRunOverrideReason: event.target.value })}
                  placeholder="Override reason for this pre-run check."
                  disabled={fieldDisabled}
                  data-testid="discovery-guardrail-prerun-reason"
                />
              )}
              {guardrailPrecheckError && (
                <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">{guardrailPrecheckError}</p>
              )}
              {activeSession.guardrailPreRunAt && (
                <p className="mt-2 text-[11px] text-slate-400">
                  Last run {new Date(activeSession.guardrailPreRunAt).toLocaleString()}.
                </p>
              )}
            </div>
            <div className="mt-4 space-y-2">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={activeSession.guardrailOverrideEnabled}
                  onChange={(event) =>
                    updateSession({
                      guardrailOverrideEnabled: event.target.checked,
                      guardrailOverrideReason: event.target.checked ? activeSession.guardrailOverrideReason : "",
                      guardrailOverrideAt: event.target.checked ? activeSession.guardrailOverrideAt : null,
                    })
                  }
                  disabled={fieldDisabled || guardrailIssues.length === 0}
                  data-testid="discovery-guardrail-override-toggle"
                />
                Override guardrail warnings (requires reason)
              </label>
              {activeSession.guardrailOverrideEnabled && (
                <textarea
                  className="min-h-[90px] w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                  value={activeSession.guardrailOverrideReason}
                  onChange={(event) => updateSession({ guardrailOverrideReason: event.target.value })}
                  placeholder="Explain why these warnings are acceptable for this workflow."
                  disabled={fieldDisabled}
                  data-testid="discovery-guardrail-override-reason"
                />
              )}
              {activeSession.guardrailOverrideEnabled && activeSession.guardrailOverrideAt && (
                <p className="text-[11px] text-slate-400">
                  Override recorded {new Date(activeSession.guardrailOverrideAt).toLocaleString()}.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">AI Assistance</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Generate draft summaries and workflow ideas. Suggestions are stored separately until you apply them.
          </p>
          {aiStatusLoading && (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Checking AI availability...</p>
          )}
          {!aiStatusLoading && !aiEnabled && (
            <div
              className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300"
              data-testid="discovery-ai-disabled"
            >
              AI assistance is disabled. Set `DISCOVERY_AI_ASSIST_ENABLED=true` to enable suggestions.
            </div>
          )}
          {aiEnabled && (
            <div className="mt-4 grid gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Summary of decisions & pain points
                  </p>
                  <button
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                    onClick={requestAiSummary}
                    disabled={aiSummaryBusy || fieldDisabled}
                    data-testid="discovery-ai-summary-generate"
                  >
                    {aiSummaryBusy ? "Generating..." : "Generate summary"}
                  </button>
                </div>
                {aiSummarySuggestion?.summary ? (
                  <div
                    className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300"
                    data-testid="discovery-ai-summary-card"
                  >
                    <p>{aiSummarySuggestion.summary}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        onClick={applyAiSummary}
                        disabled={fieldDisabled}
                        data-testid="discovery-ai-summary-apply"
                      >
                        Apply to report
                      </button>
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs text-slate-500 dark:text-slate-300"
                        onClick={() => setAiSummarySuggestion(null)}
                        disabled={fieldDisabled}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Generate a short summary to populate the report draft.
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Workflow draft
                  </p>
                  <button
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                    onClick={requestAiWorkflowDraft}
                    disabled={aiWorkflowBusy || fieldDisabled}
                    data-testid="discovery-ai-workflow-generate"
                  >
                    {aiWorkflowBusy ? "Generating..." : "Generate workflow"}
                  </button>
                </div>
                {aiWorkflowSuggestion?.workflowDraft ? (
                  <div
                    className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300"
                    data-testid="discovery-ai-workflow-card"
                  >
                    <p className="whitespace-pre-line">{aiWorkflowSuggestion.workflowDraft}</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                        onClick={applyAiWorkflowDraft}
                        disabled={fieldDisabled}
                        data-testid="discovery-ai-workflow-apply"
                      >
                        Insert into report
                      </button>
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs text-slate-500 dark:text-slate-300"
                        onClick={() => setAiWorkflowSuggestion(null)}
                        disabled={fieldDisabled}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Generate a draft workflow outline based on captured steps.
                  </p>
                )}
              </div>
            </div>
          )}
          {aiError && (
            <p className="mt-3 text-xs text-rose-600 dark:text-rose-300">{aiError}</p>
          )}
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
            Discovery Report
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Summarize the discovery into a report you can export or share internally.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <button
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              onClick={buildReportDraft}
            >
              Generate Draft
            </button>
            {aiGuardrailSuggestion && (
              <button
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                onClick={applyAiGuardrailLint}
                disabled={fieldDisabled}
                data-testid="discovery-ai-guardrail-apply"
              >
                Insert Guardrail Lint
              </button>
            )}
            <button
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
              onClick={saveSession}
              disabled={!canEdit}
            >
              Save Report
            </button>
          </div>
          <textarea
            className="mt-4 min-h-[220px] w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-3 text-sm font-mono"
            value={activeSession.reportSummary}
            onChange={(event) => updateSession({ reportSummary: event.target.value })}
            placeholder="Write the discovery report summary (Markdown supported)..."
          />
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={activeSession.reportSummaryVisibleToClient}
              onChange={(event) => updateSession({ reportSummaryVisibleToClient: event.target.checked })}
            />
            Publish report to client
          </label>
          {activeSession.reportSummary && (
            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Preview
              </p>
              <div className="mt-3 flex flex-col gap-2">{renderMarkdownBlocks(activeSession.reportSummary)}</div>
            </div>
          )}
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Status</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {statusOptions.map((option) => (
              <button
                key={option.id}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] ${
                  activeSession.status === option.id
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                }`}
                onClick={() => updateStatus(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {variant === "internal" && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
          <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Send Discovery Request</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Send a private client link to collect discovery inputs. Requires SMTP settings in the dashboard.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <input
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
              value={requestEmail}
              onChange={(event) => setRequestEmail(event.target.value)}
              placeholder="Client email address"
              type="email"
            />
            <input
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
              value={requestTtlDays}
              onChange={(event) => setRequestTtlDays(Number(event.target.value))}
              placeholder="Link expiry (days)"
              type="number"
              min={1}
              max={90}
            />
          </div>
          <textarea
            className="mt-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
            value={requestMessage}
            onChange={(event) => setRequestMessage(event.target.value)}
            placeholder="Optional note to the client about what to provide."
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>Sending the request sets the session status to Requested.</span>
            <button
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              onClick={sendDiscoveryRequest}
              disabled={requestSending}
            >
              {requestSending ? "Sending..." : "Send Request"}
            </button>
          </div>
          {inviteLink && (
            <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300">
              <strong>Latest client link:</strong>{" "}
              <span className="break-all text-slate-800 dark:text-slate-100">{inviteLink}</span>
              {inviteExpiresAt && (
                <span className="ml-2 text-slate-500 dark:text-slate-400">
                  (expires {new Date(inviteExpiresAt).toLocaleDateString()})
                </span>
              )}
            </div>
          )}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">2. How does this start?</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {triggerOptions.map((option) => (
            <button
              key={option.id}
              className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold ${
                activeSession.triggers.some((trigger) => trigger.channel === option.id)
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              }`}
              onClick={() => toggleTriggerChannel(option.id)}
              disabled={fieldDisabled}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="mt-4 space-y-3">
          {activeSession.triggers.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">Select all channels that start this process.</p>
          )}
          {activeSession.triggers.map((trigger) => (
            <div key={trigger.channel} id={`trigger-${trigger.channel}`}>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                {triggerLabel(trigger.channel)}
              </p>
              <textarea
                className="mt-2 w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                value={trigger.description}
                onChange={(event) => updateTriggerDescription(trigger.channel, event.target.value)}
                placeholder="Example: A customer sends a WhatsApp message asking for a quote."
                disabled={fieldDisabled}
              />
              <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  Trigger Comments
                </p>
                <div className="mt-3 space-y-3">
                  {targetThreads("trigger", trigger.channel).length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No comments yet.</p>
                  )}
                  {targetThreads("trigger", trigger.channel).map((thread) => {
                    const root = thread[0];
                    const replies = thread.slice(1);
                    return (
                      <div key={root.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {root.authorEmail ?? "Client"} • {new Date(root.createdAt).toLocaleString()}
                        </p>
                        {renderEditableComment(root)}
                        {replies.length > 0 && (
                          <div className="mt-2 space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                            {replies.map((reply) => (
                              <div key={reply.id}>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {reply.authorEmail ?? "Client"} • {new Date(reply.createdAt).toLocaleString()}
                                </p>
                                {renderEditableComment(reply)}
                              </div>
                            ))}
                          </div>
                        )}
                        <textarea
                          className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          placeholder="Reply (Ctrl+Enter)"
                          disabled={!canEdit}
                          onKeyDown={(event) => {
                            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                              const target = event.target as HTMLTextAreaElement;
                              const value = target.value;
                              target.value = "";
                              void postThreadComment("trigger", trigger.channel, value, root.id);
                            }
                          }}
                        />
                      </div>
                    );
                  })}
                  <textarea
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                    placeholder="Add a new comment for this trigger (Ctrl+Enter)"
                    disabled={!canEdit}
                    onKeyDown={(event) => {
                      if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                        const target = event.target as HTMLTextAreaElement;
                        const value = target.value;
                        target.value = "";
                        void postThreadComment("trigger", trigger.channel, value);
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
            Who receives this process?
          </p>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Keep this discovery focused on one team or workflow.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {focusOptions.map((option) => (
              <button
                key={option}
                className={`rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] ${
                  activeSession.processFocusTeams.includes(option)
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                }`}
                onClick={() => toggleProcessFocusTeam(option)}
                disabled={fieldDisabled}
              >
                {option}
              </button>
            ))}
          </div>
          {activeSession.processFocusTeams.length === 0 && (
            <p className="mt-2 text-xs text-rose-500">Please select a team or workflow.</p>
          )}
          {activeSession.processFocusTeams.length > 1 && (
            <div className="mt-3 grid gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={activeSession.processFocusAutoPrimary}
                  onChange={(event) => toggleProcessFocusAutoPrimary(event.target.checked)}
                  disabled={fieldDisabled}
                />
                Auto-assign primary owner
              </label>
              {!activeSession.processFocusAutoPrimary && (
                <>
                  <label className="text-xs uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                    Primary owner
                  </label>
                  <select
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                    value={activeSession.processFocusPrimary}
                    onChange={(event) => setProcessFocusPrimary(event.target.value)}
                    disabled={fieldDisabled}
                  >
                    <option value="">Select primary owner</option>
                    {activeSession.processFocusTeams.map((team) => (
                      <option key={team} value={team}>
                        {team}
                      </option>
                    ))}
                  </select>
                  {!activeSession.processFocusPrimary && (
                    <p className="text-xs text-rose-500">Please select a primary owner.</p>
                  )}
                </>
              )}
              {activeSession.processFocusAutoPrimary && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Primary owner: {activeSession.processFocusPrimary || "None"}
                </p>
              )}
            </div>
          )}
          {activeSession.processFocusTeams.includes("Other") && (
            <input
              className="mt-3 w-full rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
              value={activeSession.processFocusOther}
              onChange={(event) => updateSession({ processFocusOther: event.target.value })}
              placeholder="Describe who receives this process"
              disabled={fieldDisabled}
            />
          )}
          {activeSession.processFocusTeams.includes("Other") && !activeSession.processFocusOther && (
            <p className="mt-2 text-xs text-rose-500">Please specify who receives this process.</p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">3. Show an example (optional)</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Upload a screenshot or example message. This helps us model the flow.
        </p>
        <input
          className="mt-4 w-full text-sm"
          type="file"
          accept="image/*"
          disabled={fieldDisabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              addEvidence(file, file.name);
            }
          }}
        />
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {activeSession.evidence.map((item) => (
            <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
              {item.dataUrl && (
                <img src={item.dataUrl} alt={item.label} className="h-32 w-full rounded-lg object-cover" />
              )}
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{item.label}</span>
                <button
                  className="text-slate-400 dark:text-slate-500 disabled:opacity-60"
                  onClick={() => removeEvidence(item.id)}
                  disabled={fieldDisabled}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">4. Manual steps</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Describe what people do step-by-step.</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>
            {activeSession.steps.length === 0
              ? "No steps yet."
              : `You have ${activeSession.steps.length} step${activeSession.steps.length > 1 ? "s" : ""}.`}
          </span>
          {activeSession.steps.length > 0 && (
            <span>Progress: {activeSession.steps.filter((step) => step.title.trim().length > 0).length} named</span>
          )}
        </div>
        <div className="mt-2 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-2 rounded-full bg-slate-900"
            style={{
              width:
                activeSession.steps.length === 0
                  ? "0%"
                  : `${Math.round(
                      (activeSession.steps.filter((step) => step.title.trim().length > 0).length / activeSession.steps.length) *
                        100,
                    )}%`,
            }}
          />
        </div>
        <div className="mt-4 space-y-3">
          {activeSession.steps.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">No steps yet.</p>
          )}
          {activeSession.steps.map((step, index) => {
            const isActive = activeStepId === step.id;
            const automationTypeLabel =
              step.automationType === "automated"
                ? "Automated"
                : step.automationType === "partial"
                  ? "Partially automated"
                  : "Manual";
            const hasAutomationPlan =
              step.automationType !== "manual" ||
              Boolean(step.automationTool) ||
              Boolean(step.automationNotes) ||
              Boolean(step.automationToolCategory) ||
              Boolean(step.automationToolLink);
            const automationSuggestion = aiStepSuggestions[step.id]?.automation;
            return (
              <div
                key={step.id}
                id={`step-${step.id}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Step {index + 1} of {activeSession.steps.length}: {step.title || "Untitled step"}
                  </h3>
                  <div className="flex items-center gap-2">
                    {!isActive && (
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs"
                        onClick={() => setActiveStepId(step.id)}
                      >
                        Edit
                      </button>
                    )}
                    <button
                      className="text-xs text-slate-400 dark:text-slate-500 disabled:opacity-60"
                      onClick={() => removeStep(step.id)}
                      disabled={fieldDisabled}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {!isActive && (
                  <>
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {step.description || "Click Edit to complete this step."}
                    </p>
                    {hasAutomationPlan && (
                      <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                        <p>
                          Automation plan: <span className="font-semibold text-slate-700 dark:text-slate-200">{automationTypeLabel}</span>
                          {step.automationTool ? ` via ${step.automationTool}` : ""}
                          {step.automationToolCategory ? ` (${step.automationToolCategory})` : ""}.
                        </p>
                        {step.automationNotes && <p className="mt-1 text-slate-500 dark:text-slate-400">{step.automationNotes}</p>}
                        {step.automationToolLink && (
                          <p className="mt-1 text-slate-500 dark:text-slate-400">Config link: {step.automationToolLink}</p>
                        )}
                      </div>
                    )}
                  </>
                )}
                {isActive && (
                  <>
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>Editing Step {index + 1}</span>
                      <button
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1"
                        onClick={() => setActiveStepId(null)}
                      >
                        Back to steps list
                      </button>
                    </div>
                    <input
                      className="mt-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                      value={step.title}
                      onChange={(event) => updateStep(step.id, { title: event.target.value })}
                      placeholder="What happens here?"
                      disabled={fieldDisabled}
                    />
                    <textarea
                      className="mt-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                      value={step.description}
                      onChange={(event) => updateStep(step.id, { description: event.target.value })}
                      placeholder="Describe the action in plain language."
                      disabled={fieldDisabled}
                    />
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <input
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        value={step.actor}
                        onChange={(event) => updateStep(step.id, { actor: event.target.value })}
                        placeholder="Who does this? (e.g. Sales rep)"
                        disabled={fieldDisabled}
                      />
                      <input
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        value={stringifyCommaList(step.systems)}
                        onChange={(event) => updateStep(step.id, { systems: parseCommaList(event.target.value) })}
                        placeholder="Which systems? (e.g. Gmail, CRM)"
                        disabled={fieldDisabled}
                      />
                    </div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      <select
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        value={step.recipientTeam}
                        onChange={(event) => updateStep(step.id, { recipientTeam: event.target.value })}
                        disabled={fieldDisabled}
                      >
                        <option value="">Who receives this step?</option>
                        {focusOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      {step.recipientTeam === "Other" ? (
                        <input
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={step.recipientOther}
                          onChange={(event) => updateStep(step.id, { recipientOther: event.target.value })}
                          placeholder="Specify who receives this step"
                          disabled={fieldDisabled}
                        />
                      ) : (
                        <div />
                      )}
                    </div>
                    {step.recipientTeam === "Other" && !step.recipientOther && (
                      <p className="text-xs text-rose-500">Please specify who receives this step.</p>
                    )}
                    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                          Step approvals
                        </p>
                        <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={step.approvalRequired}
                            onChange={(event) => updateStep(step.id, { approvalRequired: event.target.checked })}
                            disabled={fieldDisabled}
                          />
                          Approval required to continue
                        </label>
                      </div>
                    {step.approvalRequired && (
                      <input
                        className="mt-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        value={step.approverRole}
                        onChange={(event) => updateStep(step.id, { approverRole: event.target.value })}
                        placeholder="Who approves this step?"
                        disabled={fieldDisabled}
                      />
                    )}
                    {step.approvalRequired && !step.approverRole && (
                      <p className="mt-2 text-xs text-rose-500">Please specify who approves this step.</p>
                    )}
                  </div>
                    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                          Existing automation in this step
                        </p>
                        <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={step.existingAutomation}
                            onChange={(event) => updateStep(step.id, { existingAutomation: event.target.checked })}
                            disabled={fieldDisabled}
                          />
                          Already automated?
                        </label>
                      </div>
                      {step.existingAutomation && (
                        <>
                          <textarea
                            className="mt-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                            value={step.existingAutomationDetails}
                            onChange={(event) => updateStep(step.id, { existingAutomationDetails: event.target.value })}
                            placeholder="Describe the automation already in place (e.g. Gmail labels, auto-routing, templates)."
                            disabled={fieldDisabled}
                          />
                          {!step.existingAutomationDetails && (
                            <p className="mt-2 text-xs text-rose-500">Please describe the existing automation.</p>
                          )}
                        </>
                      )}
                    </div>
                    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                          How we will automate this step
                        </p>
                        <span className="text-[11px] text-slate-400 dark:text-slate-500">
                          Manual, partial, or automated
                        </span>
                      </div>
                      <div className="mt-3 grid gap-3 md:grid-cols-[200px_1fr]">
                        <select
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={step.automationType}
                          onChange={(event) =>
                            updateStep(step.id, { automationType: event.target.value as DiscoveryStep["automationType"] })
                          }
                          data-testid={`discovery-step-automation-type-${step.id}`}
                          disabled={fieldDisabled}
                        >
                          <option value="manual">Manual</option>
                          <option value="partial">Partially automated</option>
                          <option value="automated">Automated</option>
                        </select>
                        <input
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={step.automationTool}
                          onChange={(event) => updateStep(step.id, { automationTool: event.target.value })}
                          placeholder="Tool or connector (e.g. n8n, CRM, email, Slack)"
                          data-testid={`discovery-step-automation-tool-${step.id}`}
                          disabled={fieldDisabled}
                        />
                      </div>
                      <div className="mt-3 grid gap-3 md:grid-cols-2">
                        <input
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={step.automationToolCategory ?? ""}
                          onChange={(event) => updateStep(step.id, { automationToolCategory: event.target.value })}
                          placeholder="Tool category (e.g. CRM, iPaaS, approvals)"
                          data-testid={`discovery-step-automation-tool-category-${step.id}`}
                          disabled={fieldDisabled}
                        />
                        <input
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={step.automationToolLink ?? ""}
                          onChange={(event) => updateStep(step.id, { automationToolLink: event.target.value })}
                          placeholder="Config link (optional)"
                          data-testid={`discovery-step-automation-tool-link-${step.id}`}
                          disabled={fieldDisabled}
                        />
                      </div>
                      <textarea
                        className="mt-3 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        value={step.automationNotes}
                        onChange={(event) => updateStep(step.id, { automationNotes: event.target.value })}
                        placeholder="How will we automate this step? Capture requirements, data needed, and any constraints."
                        data-testid={`discovery-step-automation-notes-${step.id}`}
                        disabled={fieldDisabled}
                      />
                    </div>
                    {aiEnabled && (
                      <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                            AI automation suggestion
                          </p>
                          <button
                            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-60"
                            onClick={() => requestAiStepAutomation(step.id)}
                            disabled={fieldDisabled || aiStepBusy[step.id]}
                            data-testid={`discovery-step-ai-suggest-${step.id}`}
                          >
                            {aiStepBusy[step.id] ? "Generating..." : "Suggest automation"}
                          </button>
                        </div>
                        {automationSuggestion ? (
                          <div
                            className="mt-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-xs text-slate-600 dark:text-slate-300"
                            data-testid={`discovery-step-ai-card-${step.id}`}
                          >
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              {automationSuggestion.automationType === "automated"
                                ? "Automated"
                                : automationSuggestion.automationType === "partial"
                                  ? "Partially automated"
                                  : "Manual"}
                              {automationSuggestion.automationTool ? ` · ${automationSuggestion.automationTool}` : ""}
                            </p>
                            <p className="mt-1 text-slate-600 dark:text-slate-300">
                              {automationSuggestion.automationNotes}
                            </p>
                            {automationSuggestion.rationale && (
                              <p className="mt-2 text-slate-400 dark:text-slate-500">Reason: {automationSuggestion.rationale}</p>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                                onClick={() => applyAiStepAutomation(step.id)}
                                disabled={fieldDisabled}
                                data-testid={`discovery-step-ai-apply-${step.id}`}
                              >
                                Apply to step
                              </button>
                              <button
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs text-slate-500 dark:text-slate-300"
                                onClick={() =>
                                  setAiStepSuggestions((prev) => ({ ...prev, [step.id]: null }))
                                }
                                disabled={fieldDisabled}
                              >
                                Dismiss
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                            Generate a draft automation plan based on the step details.
                          </p>
                        )}
                      </div>
                    )}
                    <div
                      className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3"
                      data-testid={`discovery-step-comments-${step.id}`}
                    >
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                        Step Comments
                      </p>
                      <div className="mt-3 space-y-3">
                        {targetThreads("step", step.id).length === 0 && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">No comments yet.</p>
                        )}
                        {targetThreads("step", step.id).map((thread) => {
                          const root = thread[0];
                          const replies = thread.slice(1);
                          return (
                            <div
                              key={root.id}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                            >
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {root.authorEmail ?? "Client"} • {new Date(root.createdAt).toLocaleString()}
                              </p>
                              {renderEditableComment(root)}
                              {replies.length > 0 && (
                                <div className="mt-2 space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                                  {replies.map((reply) => (
                                    <div key={reply.id}>
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {reply.authorEmail ?? "Client"} • {new Date(reply.createdAt).toLocaleString()}
                                      </p>
                                      {renderEditableComment(reply)}
                                    </div>
                                  ))}
                                </div>
                              )}
                              <textarea
                                className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                placeholder="Reply (Ctrl+Enter)"
                                disabled={!canEdit}
                                onKeyDown={(event) => {
                                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                                    const target = event.target as HTMLTextAreaElement;
                                    const value = target.value;
                                    target.value = "";
                                    void postThreadComment("step", step.id, value, root.id);
                                  }
                                }}
                              />
                            </div>
                          );
                        })}
                        <textarea
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          placeholder="Add a new comment for this step (Ctrl+Enter)"
                          disabled={!canEdit}
                          data-testid={`discovery-step-comment-input-${step.id}`}
                          onKeyDown={(event) => {
                            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                              const target = event.target as HTMLTextAreaElement;
                              const value = target.value;
                              target.value = "";
                              void postThreadComment("step", step.id, value);
                            }
                          }}
                        />
                      </div>
                    </div>
                    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                          Step Decisions
                        </p>
                        <button
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          onClick={() => addStepDecision(step.id)}
                          disabled={fieldDisabled}
                        >
                          Add Decision
                        </button>
                      </div>
                      {(!step.decisions || step.decisions.length === 0) && (
                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                          No decisions for this step yet.
                        </p>
                      )}
                      <div className="mt-3 space-y-3">
                        {(step.decisions ?? []).map((decision) => (
                          <div key={decision.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                            <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                              <input
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                value={decision.condition}
                                onChange={(event) => updateStepDecision(step.id, decision.id, { condition: event.target.value })}
                                placeholder="IF ..."
                                disabled={fieldDisabled}
                              />
                              <input
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                value={decision.outcome}
                                onChange={(event) => updateStepDecision(step.id, decision.id, { outcome: event.target.value })}
                                placeholder="THEN ..."
                                disabled={fieldDisabled}
                              />
                              <button
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs disabled:opacity-60"
                                onClick={() => removeStepDecision(step.id, decision.id)}
                                disabled={fieldDisabled}
                              >
                                Remove
                              </button>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-3">
                              <label className="text-xs uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                                Branch label
                              </label>
                              <input
                                className="w-full md:w-64 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                value={decision.branchLabel ?? ""}
                                onChange={(event) => updateStepDecision(step.id, decision.id, { branchLabel: event.target.value })}
                                placeholder="e.g. Yes / No / Urgent"
                                disabled={fieldDisabled}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                          Outputs & approvals for this step
                        </p>
                        <button
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
                          onClick={() => addStepOutput(step.id)}
                          disabled={fieldDisabled}
                        >
                          Add Output
                        </button>
                      </div>
                      {(!step.outputs || step.outputs.length === 0) && (
                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                          No outputs captured for this step yet.
                        </p>
                      )}
                      <div className="mt-3 space-y-3">
                        {(step.outputs ?? []).map((output) => (
                          <div
                            key={output.id}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
                          >
                            <div className="grid gap-2 md:grid-cols-2">
                              <input
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                value={output.label}
                                onChange={(event) => updateStepOutput(step.id, output.id, { label: event.target.value })}
                                placeholder="What gets created? (invoice, quote, CAD)"
                                disabled={fieldDisabled}
                              />
                              <input
                                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                value={output.createdBy}
                                onChange={(event) => updateStepOutput(step.id, output.id, { createdBy: event.target.value })}
                                placeholder="Who creates it?"
                                disabled={fieldDisabled}
                              />
                            </div>
                            {output.label && !output.createdBy && (
                              <p className="mt-2 text-xs text-rose-500">Please specify who creates this output.</p>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-3">
                              <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                <input
                                  type="checkbox"
                                  checked={output.requiresApproval}
                                  onChange={(event) =>
                                    updateStepOutput(step.id, output.id, { requiresApproval: event.target.checked })
                                  }
                                  disabled={fieldDisabled}
                                />
                                Approval required
                              </label>
                              {output.requiresApproval && (
                                <input
                                  className="w-full md:w-64 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                                  value={output.approverRole}
                                  onChange={(event) => updateStepOutput(step.id, output.id, { approverRole: event.target.value })}
                                  placeholder="Who approves?"
                                  disabled={fieldDisabled}
                                />
                              )}
                              {output.requiresApproval && !output.approverRole && (
                                <p className="text-xs text-rose-500">Please specify who approves this output.</p>
                              )}
                              <button
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1 text-xs text-slate-500 dark:text-slate-300"
                                onClick={() => removeStepOutput(step.id, output.id)}
                                disabled={fieldDisabled}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                          Pain points for this step
                        </p>
                      </div>
                      {(step.painPoints ?? []).length === 0 && (
                        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">No pain points recorded yet.</p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(step.painPoints ?? []).map((painPoint, painIndex) => (
                          <span
                            key={`${step.id}-${painIndex}`}
                            className="flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1 text-xs text-slate-600 dark:text-slate-300"
                          >
                            {painPoint}
                            <button
                              className="text-slate-400 hover:text-slate-600"
                              onClick={() => removeStepPainPoint(step.id, painIndex)}
                              disabled={fieldDisabled}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <input
                          className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                          value={stepPainPointDrafts[step.id] ?? ""}
                          onChange={(event) =>
                            setStepPainPointDrafts((prev) => ({ ...prev, [step.id]: event.target.value }))
                          }
                          placeholder="Add a pain point for this step"
                          disabled={fieldDisabled}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              const value = stepPainPointDrafts[step.id] ?? "";
                              addStepPainPoint(step.id, value);
                              setStepPainPointDrafts((prev) => ({ ...prev, [step.id]: "" }));
                            }
                          }}
                        />
                        <button
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                          onClick={() => {
                            const value = stepPainPointDrafts[step.id] ?? "";
                            addStepPainPoint(step.id, value);
                            setStepPainPointDrafts((prev) => ({ ...prev, [step.id]: "" }));
                          }}
                          disabled={fieldDisabled}
                        >
                          Add
                        </button>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        {index > 0 && (
                          <button
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                            onClick={() => setActiveStepId(activeSession.steps[index - 1]?.id ?? null)}
                          >
                            Previous step
                          </button>
                        )}
                        {index < activeSession.steps.length - 1 && (
                          <button
                            className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                            onClick={() => setActiveStepId(activeSession.steps[index + 1]?.id ?? null)}
                          >
                            Next step
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm"
                          onClick={() => setActiveStepId(null)}
                        >
                          Done with this step
                        </button>
                        <button
                          className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
                          onClick={addStep}
                          disabled={fieldDisabled}
                          data-testid="discovery-steps-add-next"
                        >
                          Add Next Step
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <button
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
          onClick={addStep}
          disabled={fieldDisabled}
          data-testid="discovery-steps-add"
        >
          Add New Step
        </button>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">5. Decisions</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Capture rules people use to decide what happens next.</p>
        <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 text-sm text-slate-600 dark:text-slate-300">
          Decisions are captured inside each step above. This section summarizes them in a single view.
        </div>
        {derivedDecisions.length > 0 && (
          <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Decision Map</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  A quick visual showing each IF → THEN decision in order.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={showDecisionMap} onChange={(event) => setShowDecisionMap(event.target.checked)} />
                  Show map
                </label>
                <div className="flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-1">
                  <button
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      decisionLayoutMode === "auto"
                        ? "bg-slate-900 text-white"
                        : "text-slate-500 dark:text-slate-300"
                    }`}
                    onClick={() => setDecisionLayoutMode("auto")}
                  >
                    Auto
                  </button>
                  <button
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      decisionLayoutMode === "manual"
                        ? "bg-slate-900 text-white"
                        : "text-slate-500 dark:text-slate-300"
                    }`}
                    onClick={() => setDecisionLayoutMode("manual")}
                  >
                    Drag
                  </button>
                </div>
                {decisionLayoutMode === "manual" && (
                  <button
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1"
                    onClick={resetDecisionLayout}
                    disabled={fieldDisabled}
                  >
                    Reset layout
                  </button>
                )}
              </div>
            </div>
            <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="font-semibold text-slate-700 dark:text-slate-200">How to use</div>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2">
                  1. Add decisions inside each step above.
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2">
                  2. Use branch labels for different outcomes.
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-2">
                  3. Switch to Drag mode to reposition the map.
                </div>
              </div>
            </div>
            {decisionLayoutMode === "manual" && (
              <div className="mt-3 rounded-xl border border-blue-200 dark:border-blue-700 bg-blue-50 dark:bg-blue-900/30 p-3 text-xs text-blue-800 dark:text-blue-200">
                Drag a decision diamond to reposition it. Positions are saved. {fieldDisabled ? "Viewer access is read-only." : ""}
              </div>
            )}
            {showDecisionMap && (
              <div
                className="mt-4 flex justify-center overflow-x-auto"
                onPointerLeave={() => setDraggingDecisionId(null)}
                onPointerUp={() => setDraggingDecisionId(null)}
                onPointerMove={(event) => {
                  if (decisionLayoutMode !== "manual" || fieldDisabled) return;
                  if (!draggingDecisionId) return;
                  const svg = decisionMapRef.current;
                  if (!svg) return;
                  const rect = svg.getBoundingClientRect();
                  const x = event.clientX - rect.left - dragOffset.x;
                  const y = event.clientY - rect.top - dragOffset.y;
                  moveDecision(draggingDecisionId, Math.max(40, x), Math.max(40, y));
                }}
              >
                {(() => {
                  const layout = buildDecisionLayout(derivedDecisions);
                  const roots = derivedDecisions.filter((decision) => !decision.parentId);
                  const rootNodes = roots
                    .map((root) => layout.nodes.find((node) => node.decision.id === root.id))
                    .filter((node): node is NonNullable<typeof node> => Boolean(node));
                  const primaryRoot = rootNodes[0];
                  const startNode = primaryRoot
                    ? {
                        width: 90,
                        height: 36,
                        x: primaryRoot.x - layout.nodeWidth / 2 - 120,
                        y: primaryRoot.y - 18,
                      }
                    : null;
                  const padding = 40;
                  const viewMinX = Math.min(layout.boundsMinX, startNode ? startNode.x : layout.boundsMinX) - padding;
                  const viewMaxX = Math.max(layout.boundsMaxX, startNode ? startNode.x + startNode.width : layout.boundsMaxX) + padding;
                  const viewMinY = Math.min(layout.boundsMinY, startNode ? startNode.y : layout.boundsMinY) - padding;
                  const viewMaxY = Math.max(layout.boundsMaxY, startNode ? startNode.y + startNode.height : layout.boundsMaxY) + padding;
                  const viewWidth = Math.max(600, viewMaxX - viewMinX);
                  const viewHeight = Math.max(220, viewMaxY - viewMinY);
                  return (
                    <svg
                      ref={decisionMapRef}
                      className="text-slate-600 dark:text-slate-300"
                      width="100%"
                      height={260}
                      viewBox={`${viewMinX} ${viewMinY} ${viewWidth} ${viewHeight}`}
                      preserveAspectRatio="xMidYMid meet"
                    >
                      {startNode && (
                        <g>
                          <rect
                            x={startNode.x}
                            y={startNode.y}
                            width={startNode.width}
                            height={startNode.height}
                            rx={16}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.2"
                          />
                          <text
                            x={startNode.x + startNode.width / 2}
                            y={startNode.y + 22}
                            textAnchor="middle"
                            fontSize="11"
                            fill="currentColor"
                          >
                            Start
                          </text>
                        </g>
                      )}
                      {layout.edges.map((edge) => {
                        const fromX = edge.from.x + layout.nodeWidth / 2;
                        const fromY = edge.from.y;
                        const toX = edge.to.x - layout.nodeWidth / 2;
                        const toY = edge.to.y;
                        const midX = (fromX + toX) / 2;
                        const midY = (fromY + toY) / 2;
                        return (
                          <g key={`${edge.from.decision.id}-${edge.to.decision.id}`}>
                            <path
                              d={`M ${fromX} ${fromY} C ${fromX + 60} ${fromY} ${toX - 60} ${toY} ${toX} ${toY}`}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1"
                            />
                            {edge.label && (
                              <text x={midX} y={midY - 6} textAnchor="middle" fontSize="10" fill="currentColor">
                                {shortenText(edge.label, 18)}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      {startNode &&
                        rootNodes.map((target) => (
                          <line
                            key={`start-${target.decision.id}`}
                            x1={startNode.x + startNode.width}
                            y1={startNode.y + startNode.height / 2}
                            x2={target.x - layout.nodeWidth / 2}
                            y2={target.y}
                            stroke="currentColor"
                            strokeWidth="1"
                          />
                        ))}
                      {layout.nodes.map((node) => {
                        const points = [
                          [node.x, node.y - layout.nodeHeight / 2],
                          [node.x + layout.nodeWidth / 2, node.y],
                          [node.x, node.y + layout.nodeHeight / 2],
                          [node.x - layout.nodeWidth / 2, node.y],
                        ]
                          .map((point) => point.join(","))
                          .join(" ");
                        const isDragging = draggingDecisionId === node.decision.id;
                        const lines = splitText(node.decision.condition || "Condition", 20);
                        const outcomeX = node.x + layout.nodeWidth / 2 + layout.outcomeGap;
                        const outcomeY = node.y - layout.outcomeHeight / 2;
                        return (
                          <g
                            key={node.decision.id}
                            opacity={isDragging ? 0.7 : 1}
                            onClick={() => {
                              const target = document.getElementById(`decision-${node.decision.id}`);
                              target?.scrollIntoView({ behavior: "smooth", block: "center" });
                            }}
                            className={decisionLayoutMode !== "manual" ? "cursor-pointer" : ""}
                          >
                            <line
                              x1={node.x + layout.nodeWidth / 2}
                              y1={node.y}
                              x2={outcomeX}
                              y2={node.y}
                              stroke="currentColor"
                              strokeWidth="1"
                            />
                            <rect
                              x={outcomeX}
                              y={outcomeY}
                              width={layout.outcomeWidth}
                              height={layout.outcomeHeight}
                              rx={10}
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.2"
                            />
                            <text x={outcomeX + 12} y={outcomeY + 20} fontSize="11" fill="currentColor">
                              THEN
                            </text>
                            <text x={outcomeX + 12} y={outcomeY + 38} fontSize="11" fill="currentColor">
                              {shortenText(node.decision.outcome || "Outcome", 28)}
                            </text>
                            <polygon
                              points={points}
                              fill={decisionLayoutMode === "manual" ? "rgba(15,23,42,0.08)" : "none"}
                              stroke="currentColor"
                              strokeWidth="1.2"
                              className={decisionLayoutMode === "manual" ? "cursor-grab" : ""}
                              onPointerDown={(event) => {
                                if (decisionLayoutMode !== "manual" || fieldDisabled) return;
                                event.preventDefault();
                                const svg = decisionMapRef.current;
                                if (!svg) return;
                                const rect = svg.getBoundingClientRect();
                                setDragOffset({
                                  x: event.clientX - rect.left - node.x,
                                  y: event.clientY - rect.top - node.y,
                                });
                                setDraggingDecisionId(node.decision.id);
                              }}
                            />
                            {decisionLayoutMode === "manual" && (
                              <circle cx={node.x} cy={node.y - layout.nodeHeight / 2} r={4} fill="currentColor" />
                            )}
                            <text x={node.x} y={node.y - 18} textAnchor="middle" fontSize="11" fill="currentColor">
                              IF
                            </text>
                            {lines.map((line, idx) => (
                              <text
                                key={`${node.decision.id}-line-${idx}`}
                                x={node.x}
                                y={node.y + 2 + idx * 14}
                                textAnchor="middle"
                                fontSize="11"
                                fill="currentColor"
                              >
                                {line}
                              </text>
                            ))}
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            )}
          </div>
        )}
        {derivedDecisions.length > 0 && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {derivedDecisions.map((decision) => (
              <div key={decision.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">Decision</p>
                <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">IF</span> {decision.condition || "..."}
                </p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">THEN</span> {decision.outcome || "..."}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    IF: {decision.condition || "Condition"}
                  </div>
                  <span className="text-slate-400">→</span>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    THEN: {decision.outcome || "Outcome"}
                  </div>
                </div>
                {decision.parentId && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Branch from: {shortenText(derivedDecisions.find((item) => item.id === decision.parentId)?.condition || "Decision")}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="mt-4 space-y-3">
          {derivedDecisions.map((decision) => (
            <div key={decision.id} id={`decision-${decision.id}`} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                Decision Comments
              </p>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">
                <span className="font-semibold">IF</span> {decision.condition || "..."}{" "}
                <span className="font-semibold">THEN</span> {decision.outcome || "..."}
              </p>
              <div className="mt-3 space-y-3">
                {targetThreads("decision", decision.id).length === 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No comments yet.</p>
                )}
                {targetThreads("decision", decision.id).map((thread) => {
                  const root = thread[0];
                  const replies = thread.slice(1);
                  return (
                    <div key={root.id} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {root.authorEmail ?? "Client"} • {new Date(root.createdAt).toLocaleString()}
                      </p>
                      {renderEditableComment(root)}
                      {replies.length > 0 && (
                        <div className="mt-2 space-y-2 border-l border-slate-200 dark:border-slate-700 pl-3">
                          {replies.map((reply) => (
                            <div key={reply.id}>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {reply.authorEmail ?? "Client"} • {new Date(reply.createdAt).toLocaleString()}
                              </p>
                              {renderEditableComment(reply)}
                            </div>
                          ))}
                        </div>
                      )}
                      <textarea
                        className="mt-2 w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                        placeholder="Reply (Ctrl+Enter)"
                        disabled={!canEdit}
                        onKeyDown={(event) => {
                          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                            const target = event.target as HTMLTextAreaElement;
                            const value = target.value;
                            target.value = "";
                            void postThreadComment("decision", decision.id, value, root.id);
                          }
                        }}
                      />
                    </div>
                  );
                })}
                <textarea
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  placeholder="Add a new comment for this decision (Ctrl+Enter)"
                  disabled={!canEdit}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                      const target = event.target as HTMLTextAreaElement;
                      const value = target.value;
                      target.value = "";
                      void postThreadComment("decision", decision.id, value);
                    }
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
          6. Outputs & Approvals
        </h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Capture what gets created (invoice, quote, CAD, report) and who creates/approves it.
        </p>
        <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            Outputs captured inside steps
          </p>
          {stepOutputsDetailed.length === 0 && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No step outputs yet.</p>
          )}
          <div className="mt-3 space-y-2">
            {stepOutputsDetailed.map((output) => (
              <div
                key={output.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-200">{output.label || "Output"}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{output.stepTitle}</p>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {output.createdBy ? `Created by ${output.createdBy}` : "Creator not specified"}
                  {output.requiresApproval
                    ? ` • Approval: ${output.approverRole || "Required"}`
                    : " • No approval required"}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
          <input
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
            value={""}
            onChange={() => undefined}
            placeholder="Add a custom output (e.g. Compliance report)"
            disabled={fieldDisabled}
            onKeyDown={(event) => {
              if (fieldDisabled) return;
              if (event.key === "Enter") {
                const target = event.target as HTMLInputElement;
                const value = target.value.trim();
                if (!value) return;
                updateSession({
                  outputsDetailed: [
                    ...activeSession.outputsDetailed,
                    { id: crypto.randomUUID(), label: value, createdBy: "", requiresApproval: false, approverRole: "" },
                  ],
                });
                target.value = "";
              }
            }}
          />
          <button
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            onClick={(event) => {
              if (fieldDisabled) return;
              const input = (event.currentTarget.previousSibling as HTMLInputElement | null);
              const value = input?.value.trim() ?? "";
              if (!value) return;
              updateSession({
                outputsDetailed: [
                  ...activeSession.outputsDetailed,
                  { id: crypto.randomUUID(), label: value, createdBy: "", requiresApproval: false, approverRole: "" },
                ],
              });
              if (input) input.value = "";
            }}
            disabled={fieldDisabled}
          >
            Add Output
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {outputSuggestions.map((item) => (
            <button
              key={item}
              className="rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-slate-600 dark:text-slate-300"
              onClick={() =>
                updateSession({
                  outputsDetailed: [
                    ...activeSession.outputsDetailed,
                    { id: crypto.randomUUID(), label: item, createdBy: "", requiresApproval: false, approverRole: "" },
                  ],
                })
              }
              disabled={fieldDisabled}
            >
              Add {item}
            </button>
          ))}
        </div>
        <div className="mt-4 space-y-3">
          {activeSession.outputsDetailed.length === 0 && (
            <p className="text-sm text-slate-500 dark:text-slate-400">No additional outputs captured yet.</p>
          )}
          {activeSession.outputsDetailed.map((output) => (
            <div key={output.id} className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4">
              <div className="flex items-center justify-between">
                <input
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={output.label}
                  onChange={(event) =>
                    updateSession({
                      outputsDetailed: activeSession.outputsDetailed.map((item) =>
                        item.id === output.id ? { ...item, label: event.target.value } : item,
                      ),
                    })
                  }
                  placeholder="Output name (e.g. Invoice)"
                  disabled={fieldDisabled}
                />
                <button
                  className="ml-3 text-xs text-slate-400 dark:text-slate-500 disabled:opacity-60"
                  onClick={() =>
                    updateSession({
                      outputsDetailed: activeSession.outputsDetailed.filter((item) => item.id !== output.id),
                    })
                  }
                  disabled={fieldDisabled}
                >
                  Remove
                </button>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <input
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                  value={output.createdBy}
                  onChange={(event) =>
                    updateSession({
                      outputsDetailed: activeSession.outputsDetailed.map((item) =>
                        item.id === output.id ? { ...item, createdBy: event.target.value } : item,
                      ),
                    })
                  }
                  placeholder="Who creates it? (e.g. Finance team)"
                  disabled={fieldDisabled}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={output.requiresApproval}
                      onChange={(event) =>
                        updateSession({
                          outputsDetailed: activeSession.outputsDetailed.map((item) =>
                            item.id === output.id ? { ...item, requiresApproval: event.target.checked } : item,
                          ),
                        })
                      }
                      disabled={fieldDisabled}
                    />
                    Requires approval
                  </label>
                  {output.requiresApproval && (
                    <input
                      className="w-full md:w-64 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
                      value={output.approverRole}
                      onChange={(event) =>
                        updateSession({
                          outputsDetailed: activeSession.outputsDetailed.map((item) =>
                            item.id === output.id ? { ...item, approverRole: event.target.value } : item,
                          ),
                        })
                      }
                      placeholder="Who approves?"
                      disabled={fieldDisabled}
                    />
                  )}
                </div>
              </div>
              {output.label && !output.createdBy && (
                <p className="mt-2 text-xs text-rose-500">Please specify who creates this output.</p>
              )}
              {output.requiresApproval && !output.approverRole && (
                <p className="mt-2 text-xs text-rose-500">Please specify who approves this output.</p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">7. Pain points</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Track friction points for each step and overall.
        </p>
        <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            Pain points captured inside steps
          </p>
          {stepPainPoints.length === 0 && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No step pain points yet.</p>
          )}
          <div className="mt-3 space-y-2">
            {stepPainPoints.map((item, index) => (
              <div
                key={`${item.stepTitle}-${index}`}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-600 dark:text-slate-300"
              >
                <div className="text-xs uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                  {item.stepTitle}
                </div>
                <div>{item.painPoint}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
            Additional pain points
          </p>
          {(activeSession.painPoints ?? []).length === 0 && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No additional pain points yet.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {(activeSession.painPoints ?? []).map((painPoint, index) => (
              <span
                key={`${painPoint}-${index}`}
                className="flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1 text-xs text-slate-600 dark:text-slate-300"
              >
                {painPoint}
                <button
                  className="text-slate-400 hover:text-slate-600"
                  onClick={() => removeSessionPainPoint(index)}
                  disabled={fieldDisabled}
                >
                  ✕
                </button>
              </span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm"
              value={sessionPainPointDraft}
              onChange={(event) => setSessionPainPointDraft(event.target.value)}
              placeholder="Add a pain point (e.g. manual copy/paste)"
              disabled={fieldDisabled}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addSessionPainPoint(sessionPainPointDraft);
                  setSessionPainPointDraft("");
                }
              }}
            />
            <button
              className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
              onClick={() => {
                addSessionPainPoint(sessionPainPointDraft);
                setSessionPainPointDraft("");
              }}
              disabled={fieldDisabled}
            >
              Add
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
