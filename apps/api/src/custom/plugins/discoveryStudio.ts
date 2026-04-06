import crypto from "node:crypto";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import nodemailer from "nodemailer";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import type { AppUser } from "@shared";
import { SqliteActivityAuditStore } from "../../activityAudit";

const MAX_PAYLOAD_BYTES = 400_000;
const MAX_EVIDENCE_ITEMS = 20;
const MAX_COMMENT_LENGTH = 2000;
const INVITE_TOKEN_BYTES = 32;
const DEFAULT_INVITE_TTL_DAYS = 14;
const VERIFICATION_CODE_TTL_MINUTES = 30;
const ACCESS_RATE_WINDOW_MS = 10 * 60 * 1000;
const ACCESS_RATE_LIMIT = 10;
const ACCESS_TOKEN_TTL_MINUTES = 8 * 60;
const ACCESS_TOKEN_IDLE_MINUTES = 30;
const AUTOSAVE_LOG_SAMPLE_RATE = 0.1;

const isAiAssistEnabled = () => {
  const raw = String(process.env.DISCOVERY_AI_ASSIST_ENABLED ?? "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
};

type DiscoveryTriggerChannel = "email" | "whatsapp" | "telegram" | "phone" | "form" | "spreadsheet" | "other";
type DiscoveryCollaboratorRole = "owner" | "collaborator" | "viewer";

type DiscoveryEvidence = {
  id: string;
  label: string;
  type: "screenshot" | "message_sample" | "document" | "other";
  dataUrl?: string;
};

type DiscoveryStep = {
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
};

type DiscoveryDecision = {
  id: string;
  condition: string;
  outcome: string;
  parentId: string | null;
  branchLabel: string | null;
  positionX: number | null;
  positionY: number | null;
};

type DiscoverySessionStatus = "draft" | "requested" | "in_progress" | "review" | "completed" | "archived";

type DiscoveryTrigger = {
  channel: DiscoveryTriggerChannel;
  description: string;
};

type DiscoverySession = {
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
  triggers: DiscoveryTrigger[];
  projectHandlerName: string;
  projectHandlerAddress: string;
  projectHandlerEmail: string;
  projectHandlerPhone: string;
  projectHandlerVisibleToClient: boolean;
  automationDescription: string;
  automationVisibleToClient: boolean;
  reportSummary: string;
  status: DiscoverySessionStatus;
  steps: DiscoveryStep[];
  decisions: DiscoveryDecision[];
  outputs: string[];
  outputsDetailed: DiscoveryOutputItem[];
  painPoints: string[];
  evidence: DiscoveryEvidence[];
  createdAt: string;
  updatedAt: string;
  createdByUserId: string | null;
  updatedByUserId: string | null;
};

type DiscoveryComment = {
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
};

type DiscoveryOutputItem = {
  id: string;
  label: string;
  createdBy: string;
  requiresApproval: boolean;
  approverRole: string;
};

type DiscoveryAiSuggestionKind = "step_automation" | "session_summary" | "workflow_draft";

type DiscoveryAiSuggestionPayload = {
  generatedAt: string;
  source: "heuristic";
  summary?: string;
  workflowDraft?: string;
  automation?: {
    automationType: "manual" | "partial" | "automated";
    automationTool: string;
    automationNotes: string;
    rationale?: string;
  };
};

type DiscoveryAiSuggestion = {
  id: string;
  sessionId: string;
  stepId: string | null;
  kind: DiscoveryAiSuggestionKind;
  payload: DiscoveryAiSuggestionPayload;
  createdAt: string;
  updatedAt: string;
  createdByUserId: string | null;
  updatedByUserId: string | null;
};

type DiscoveryInvite = {
  id: string;
  sessionId: string;
  tokenHash: string;
  tokenEncrypted: string | null;
  createdByUserId: string | null;
  createdByInviteId: string | null;
  collaboratorRole: DiscoveryCollaboratorRole;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  recipientEmail: string | null;
  lastSentAt: string | null;
  sendCount: number;
  verifiedAt: string | null;
  verificationCodeHash: string | null;
  verificationCodeEncrypted: string | null;
  verificationExpiresAt: string | null;
  accessTokenHash: string | null;
  accessTokenExpiresAt: string | null;
  accessTokenLastUsedAt: string | null;
};

type EmailSettingsRecord = {
  host: string | null;
  port: number | null;
  secure: number | null;
  username: string | null;
  passwordEncrypted: string | null;
  fromEmail: string | null;
  fromName: string | null;
  replyTo: string | null;
};

const normalizeText = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value.trim() : fallback;

const normalizeStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter((item) => item.length > 0);
};

const normalizeStatus = (value: unknown): DiscoverySessionStatus => {
  if (
    value === "draft" ||
    value === "requested" ||
    value === "in_progress" ||
    value === "review" ||
    value === "completed" ||
    value === "archived"
  ) {
    return value;
  }
  return "draft";
};

const normalizeTriggerChannel = (value: unknown): DiscoveryTriggerChannel => {
  if (
    value === "email" ||
    value === "whatsapp" ||
    value === "telegram" ||
    value === "phone" ||
    value === "form" ||
    value === "spreadsheet" ||
    value === "other"
  ) {
    return value;
  }
  return "email";
};

const normalizeCollaboratorRole = (value: unknown): DiscoveryCollaboratorRole => {
  if (value === "owner" || value === "collaborator" || value === "viewer") {
    return value;
  }
  return "collaborator";
};

const normalizeTriggers = (value: unknown): DiscoveryTrigger[] => {
  if (Array.isArray(value)) {
    const mapped = value
      .map((item) => {
        const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
        return {
          channel: normalizeTriggerChannel(record.channel),
          description: normalizeText(record.description),
        };
      })
      .filter((item) => item.channel);
    return mapped.length > 0 ? mapped : [{ channel: "email", description: "" }];
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return [
      {
        channel: normalizeTriggerChannel(record.channel),
        description: normalizeText(record.description),
      },
    ];
  }
  return [{ channel: "email", description: "" }];
};

const normalizeSteps = (value: unknown): DiscoveryStep[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    return {
      id: normalizeText(record.id, `step_${crypto.randomUUID()}`),
      title: normalizeText(record.title),
      description: normalizeText(record.description),
      actor: normalizeText(record.actor),
      systems: normalizeStringArray(record.systems),
      recipientTeam: normalizeText(record.recipientTeam),
      recipientOther: normalizeText(record.recipientOther),
      approvalRequired: Boolean(record.approvalRequired),
      approverRole: normalizeText(record.approverRole),
      existingAutomation: Boolean(record.existingAutomation),
      existingAutomationDetails: normalizeText(record.existingAutomationDetails),
      automationNotes: normalizeText(record.automationNotes),
      automationType:
        record.automationType === "automated" || record.automationType === "partial"
          ? record.automationType
          : "manual",
      automationTool: normalizeText(record.automationTool),
      automationToolCategory: normalizeText(record.automationToolCategory),
      automationToolLink: normalizeText(record.automationToolLink),
      decisions: normalizeDecisions(record.decisions ?? []),
      outputs: normalizeOutputsDetailed(record.outputs ?? []),
      painPoints: normalizeStringArray(record.painPoints),
    };
  });
};

const normalizeDecisions = (value: unknown): DiscoveryDecision[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    return {
      id: normalizeText(record.id, `decision_${crypto.randomUUID()}`),
      condition: normalizeText(record.condition),
      outcome: normalizeText(record.outcome),
      parentId: normalizeText(record.parentId) || null,
      branchLabel: normalizeText(record.branchLabel) || null,
      positionX: Number.isFinite(Number(record.positionX)) ? Number(record.positionX) : null,
      positionY: Number.isFinite(Number(record.positionY)) ? Number(record.positionY) : null,
    };
  });
};

const normalizeEvidence = (value: unknown): DiscoveryEvidence[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => {
      const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
      const type = normalizeText(record.type);
      const dataUrl = typeof record.dataUrl === "string" ? record.dataUrl : undefined;
      return {
        id: normalizeText(record.id, `evidence_${crypto.randomUUID()}`),
        label: normalizeText(record.label),
        type: type === "screenshot" || type === "message_sample" || type === "document" || type === "other" ? type : "other",
        dataUrl,
      } as DiscoveryEvidence;
    })
    .slice(0, MAX_EVIDENCE_ITEMS);
};

const normalizeOutputsDetailed = (value: unknown, fallback: string[] = []): DiscoveryOutputItem[] => {
  if (!Array.isArray(value)) {
    return fallback
      .filter((item) => typeof item === "string")
      .map((item) => ({
        id: `output_${crypto.randomUUID()}`,
        label: item,
        createdBy: "",
        requiresApproval: false,
        approverRole: "",
      }));
  }
  return value.map((item) => {
    const record = typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    return {
      id: normalizeText(record.id, `output_${crypto.randomUUID()}`),
      label: normalizeText(record.label),
      createdBy: normalizeText(record.createdBy),
      requiresApproval: Boolean(record.requiresApproval),
      approverRole: normalizeText(record.approverRole),
    };
  });
};

const buildStepAutomationSuggestion = (step: DiscoveryStep): DiscoveryAiSuggestionPayload => {
  const systems = step.systems.map((system) => system.toLowerCase());
  const hasEmail = systems.some((system) => system.includes("email") || system.includes("gmail") || system.includes("outlook"));
  const hasChat = systems.some(
    (system) => system.includes("slack") || system.includes("teams") || system.includes("whatsapp") || system.includes("telegram"),
  );
  const hasCrm = systems.some((system) => system.includes("crm") || system.includes("salesforce") || system.includes("hubspot"));
  const hasSpreadsheet = systems.some((system) => system.includes("sheet") || system.includes("excel") || system.includes("spreadsheet"));

  let automationType: "manual" | "partial" | "automated" = "manual";
  let automationTool = "";
  let automationNotes = "";
  let rationale = "";

  if (step.existingAutomation) {
    automationType = "automated";
    automationTool = step.existingAutomationDetails ? "Existing automation" : "";
    automationNotes = step.existingAutomationDetails
      ? `Keep and extend current automation: ${step.existingAutomationDetails}`
      : "Document the current automation and confirm its coverage.";
    rationale = "This step already has automation in place.";
  } else if (hasCrm) {
    automationType = "partial";
    automationTool = "CRM workflow";
    automationNotes = "Auto-route the record, enrich fields, and alert the owner when conditions match.";
    rationale = "CRM-backed steps are good candidates for automated routing and field enrichment.";
  } else if (hasEmail || hasChat) {
    automationType = "partial";
    automationTool = hasEmail ? "Email automation" : "ChatOps automation";
    automationNotes = "Use classification + routing to auto-triage and notify the responsible team.";
    rationale = "Messaging-based steps can be partially automated with routing and templates.";
  } else if (hasSpreadsheet) {
    automationType = "partial";
    automationTool = "Spreadsheet automation";
    automationNotes = "Automate validation, normalization, and notifications based on new rows.";
    rationale = "Structured rows are easy to validate and trigger actions from.";
  } else if (step.approvalRequired) {
    automationType = "partial";
    automationTool = "Approval workflow";
    automationNotes = "Automate approval routing and capture decision timestamps.";
    rationale = "Approval checkpoints benefit from workflow tooling.";
  } else {
    automationType = "manual";
    automationTool = "";
    automationNotes = "Capture required data sources and define automation preconditions before automating.";
    rationale = "No clear system signals were provided, so treat as manual until clarified.";
  }

  return {
    generatedAt: new Date().toISOString(),
    source: "heuristic",
    automation: {
      automationType,
      automationTool,
      automationNotes,
      rationale,
    },
  };
};

const buildSessionSummarySuggestion = (session: DiscoverySession): DiscoveryAiSuggestionPayload => {
  const decisions = session.steps.flatMap((step) => step.decisions ?? []);
  const painPoints = session.steps.flatMap((step) => step.painPoints ?? []);
  const decisionLines = decisions
    .filter((decision) => decision.condition || decision.outcome)
    .slice(0, 5)
    .map((decision) => `IF ${decision.condition || "…"} THEN ${decision.outcome || "…"}`.replace(/\s+/g, " ").trim());
  const painPointLines = painPoints.filter((item) => item.trim().length > 0).slice(0, 5);

  const summaryParts: string[] = [];
  if (decisionLines.length > 0) {
    summaryParts.push(`Key decisions: ${decisionLines.join("; ")}.`);
  }
  if (painPointLines.length > 0) {
    summaryParts.push(`Pain points: ${painPointLines.join("; ")}.`);
  }
  if (summaryParts.length === 0) {
    summaryParts.push("No decisions or pain points captured yet. Add details to generate a richer summary.");
  }

  return {
    generatedAt: new Date().toISOString(),
    source: "heuristic",
    summary: summaryParts.join(" "),
  };
};

const buildWorkflowDraftSuggestion = (session: DiscoverySession): DiscoveryAiSuggestionPayload => {
  const lines = session.steps.map((step, index) => {
    const title = step.title.trim() || `Step ${index + 1}`;
    const actor = step.actor ? ` (${step.actor})` : "";
    const automation = step.automationType ? ` — ${step.automationType}` : "";
    return `${index + 1}. ${title}${actor}${automation}`;
  });
  const workflowDraft =
    lines.length > 0 ? lines.join("\n") : "Add discovery steps to generate a draft workflow outline.";

  return {
    generatedAt: new Date().toISOString(),
    source: "heuristic",
    workflowDraft,
  };
};

const normalizeProcessFocusTeams = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return normalizeStringArray(value);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return normalizeStringArray(parsed);
      } catch {
        return [trimmed];
      }
    }
    return [trimmed];
  }
  return [];
};

const parsePayload = (value: unknown): Omit<DiscoverySession, "createdAt" | "updatedAt" | "createdByUserId" | "updatedByUserId"> => {
  const record = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const processFocusTeams = normalizeProcessFocusTeams(record.processFocusTeams ?? record.processFocusTeam);
  const processFocusPrimaryRaw = normalizeText(record.processFocusPrimary);
  const processFocusPrimary =
    processFocusPrimaryRaw && processFocusTeams.includes(processFocusPrimaryRaw)
      ? processFocusPrimaryRaw
      : processFocusTeams[0] ?? "";
  const processFocusAutoPrimary = Boolean(record.processFocusAutoPrimary ?? true);
  const resolvedProcessFocusPrimary = processFocusAutoPrimary ? processFocusTeams[0] ?? "" : processFocusPrimary;
  return {
    id: normalizeText(record.id, `session_${crypto.randomUUID()}`),
    name: normalizeText(record.name),
    companyName: normalizeText(record.companyName),
    companyDisplayName: normalizeText(record.companyDisplayName),
    companyVisibleToClient: Boolean(record.companyVisibleToClient),
    clientStatus: normalizeText(record.clientStatus),
    clientNotes: normalizeText(record.clientNotes),
    collaboratorsCanInvite: Boolean(record.collaboratorsCanInvite),
    introDismissedAt: normalizeText(record.introDismissedAt) || null,
    processFocusTeams,
    processFocusPrimary: resolvedProcessFocusPrimary,
    processFocusAutoPrimary,
    processFocusOther: normalizeText(record.processFocusOther),
    projectHandlerName: normalizeText(record.projectHandlerName),
    projectHandlerAddress: normalizeText(record.projectHandlerAddress),
    projectHandlerEmail: normalizeText(record.projectHandlerEmail),
    projectHandlerPhone: normalizeText(record.projectHandlerPhone),
    projectHandlerVisibleToClient: Boolean(record.projectHandlerVisibleToClient),
    automationDescription: normalizeText(record.automationDescription),
    automationVisibleToClient: Boolean(record.automationVisibleToClient),
    reportSummary: normalizeText(record.reportSummary),
    status: normalizeStatus(record.status),
    triggers: normalizeTriggers(record.triggers ?? record.trigger),
    steps: normalizeSteps(record.steps),
    decisions: normalizeDecisions(record.decisions),
    outputs: normalizeStringArray(record.outputs),
    outputsDetailed: normalizeOutputsDetailed(record.outputsDetailed, normalizeStringArray(record.outputs)),
    painPoints: normalizeStringArray(record.painPoints),
    evidence: normalizeEvidence(record.evidence),
  };
};

const hashToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

const deriveEmailEncryptionKey = (sqlitePath: string): Buffer => {
  const configured = process.env.EMAIL_PROVIDER_ENCRYPTION_KEY?.trim();
  const material = configured && configured.length > 0 ? configured : `dev-key:${sqlitePath}`;
  return createHash("sha256").update(material).digest();
};

const decryptEmailSecret = (encrypted: string | null, sqlitePath: string): string | null => {
  if (!encrypted) {
    return null;
  }
  const [ivRaw, tagRaw, cipherRaw] = encrypted.split(":");
  if (!ivRaw || !tagRaw || !cipherRaw) {
    return null;
  }
  try {
    const key = deriveEmailEncryptionKey(sqlitePath);
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivRaw, "base64"));
    decipher.setAuthTag(Buffer.from(tagRaw, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(cipherRaw, "base64")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
};

const hashVerificationCode = (code: string): string => createHash("sha256").update(code, "utf8").digest("hex");

const clampNumber = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const resolveVerificationPolicy = (context: ApiPluginContext) => {
  const discovery = context.resolveRuntimeConfig().discovery;
  const codeLength = clampNumber(Math.floor(discovery.verificationCodeLength), 4, 8);
  const maxAttempts = clampNumber(Math.floor(discovery.verificationMaxAttempts), 3, 10);
  const lockMinutes = clampNumber(Math.floor(discovery.verificationLockMinutes), 1, 60);
  return { codeLength, maxAttempts, lockMinutes };
};

const generateVerificationCode = (length: number) => {
  const min = 10 ** (length - 1);
  const max = 10 ** length - 1;
  const code = Math.floor(min + Math.random() * (max - min + 1)).toString();
  return code;
};

const hashAccessToken = (token: string): string => createHash("sha256").update(token, "utf8").digest("hex");

const deriveInviteEncryptionKey = (sqlitePath: string): Buffer => {
  const configured = process.env.EMAIL_PROVIDER_ENCRYPTION_KEY?.trim();
  const material = configured && configured.length > 0 ? configured : `dev-key:${sqlitePath}`;
  return createHash("sha256").update(material).digest();
};

const encryptInviteToken = (plain: string, sqlitePath: string): string | null => {
  if (!plain) {
    return null;
  }
  const key = deriveInviteEncryptionKey(sqlitePath);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
};

const decryptInviteToken = (encrypted: string | null, sqlitePath: string): string | null => {
  if (!encrypted) {
    return null;
  }
  const [ivRaw, tagRaw, cipherRaw] = encrypted.split(":");
  if (!ivRaw || !tagRaw || !cipherRaw) {
    return null;
  }
  try {
    const key = deriveInviteEncryptionKey(sqlitePath);
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivRaw, "base64"));
    decipher.setAuthTag(Buffer.from(tagRaw, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(cipherRaw, "base64")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
};

const encryptVerificationCode = (plain: string, sqlitePath: string): string | null =>
  encryptInviteToken(plain, sqlitePath);

const decryptVerificationCode = (encrypted: string | null, sqlitePath: string): string | null =>
  decryptInviteToken(encrypted, sqlitePath);

const loadEmailSettings = (db: DatabaseSync): EmailSettingsRecord => {
  try {
    const row = db
      .prepare(
        `
          SELECT
            host,
            port,
            secure,
            username,
            password_encrypted AS passwordEncrypted,
            from_email AS fromEmail,
            from_name AS fromName,
            reply_to AS replyTo
          FROM email_settings
          WHERE id = 'email_settings'
        `,
      )
      .get() as EmailSettingsRecord | undefined;
    return row ?? {
      host: null,
      port: null,
      secure: null,
      username: null,
      passwordEncrypted: null,
      fromEmail: null,
      fromName: null,
      replyTo: null,
    };
  } catch {
    return {
      host: null,
      port: null,
      secure: null,
      username: null,
      passwordEncrypted: null,
      fromEmail: null,
      fromName: null,
      replyTo: null,
    };
  }
};

const createEmailTransport = (sqlitePath: string, db: DatabaseSync) => {
  const settings = loadEmailSettings(db);
  if (!settings.host || !settings.port || !settings.fromEmail) {
    throw new Error("email_not_configured");
  }
  const password = decryptEmailSecret(settings.passwordEncrypted, sqlitePath);
  return {
    transport: nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: Boolean(settings.secure),
      auth: settings.username ? { user: settings.username, pass: password ?? "" } : undefined,
    }),
    settings,
  };
};

const buildSessionInput = (session: DiscoverySession, status?: DiscoverySessionStatus) => ({
  id: session.id,
  name: session.name,
  companyName: session.companyName,
  companyDisplayName: session.companyDisplayName,
  companyVisibleToClient: session.companyVisibleToClient,
  clientStatus: session.clientStatus,
  clientNotes: session.clientNotes,
  collaboratorsCanInvite: session.collaboratorsCanInvite,
  introDismissedAt: session.introDismissedAt,
  processFocusTeams: session.processFocusTeams,
  processFocusPrimary: session.processFocusPrimary,
  processFocusAutoPrimary: session.processFocusAutoPrimary,
  processFocusOther: session.processFocusOther,
  triggers: session.triggers,
  projectHandlerName: session.projectHandlerName,
  projectHandlerAddress: session.projectHandlerAddress,
  projectHandlerEmail: session.projectHandlerEmail,
  projectHandlerPhone: session.projectHandlerPhone,
  projectHandlerVisibleToClient: session.projectHandlerVisibleToClient,
  automationDescription: session.automationDescription,
  automationVisibleToClient: session.automationVisibleToClient,
  reportSummary: session.reportSummary,
  status: status ?? session.status,
  steps: session.steps,
  decisions: session.decisions,
  outputs: session.outputs,
  outputsDetailed: session.outputsDetailed,
  painPoints: session.painPoints,
  evidence: session.evidence,
});

class SqliteDiscoveryStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS discovery_sessions (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        company_name TEXT,
        company_display_name TEXT,
        company_visible_to_client INTEGER NOT NULL DEFAULT 0,
        client_status TEXT,
        client_notes TEXT,
        collaborators_can_invite INTEGER NOT NULL DEFAULT 0,
        intro_dismissed_at TEXT,
        process_focus_team TEXT,
        process_focus_teams_json TEXT,
        process_focus_primary TEXT,
        process_focus_auto_primary INTEGER NOT NULL DEFAULT 1,
        process_focus_other TEXT,
        project_handler_name TEXT,
        project_handler_address TEXT,
        project_handler_email TEXT,
        project_handler_phone TEXT,
        project_handler_visible_to_client INTEGER NOT NULL DEFAULT 0,
        automation_description TEXT,
        automation_visible_to_client INTEGER NOT NULL DEFAULT 0,
        report_summary TEXT,
        status TEXT NOT NULL DEFAULT 'draft',
        trigger_json TEXT NOT NULL,
        steps_json TEXT NOT NULL,
        decisions_json TEXT NOT NULL,
        outputs_json TEXT NOT NULL,
        outputs_detailed_json TEXT NOT NULL,
        pain_points_json TEXT NOT NULL,
        evidence_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        created_by_user_id TEXT,
        updated_by_user_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_discovery_sessions_updated_at ON discovery_sessions (updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_discovery_sessions_created_at ON discovery_sessions (created_at DESC);

      CREATE TABLE IF NOT EXISTS discovery_session_comments (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        target_type TEXT NOT NULL DEFAULT 'session',
        target_id TEXT,
        thread_id TEXT NOT NULL,
        parent_id TEXT,
        author_user_id TEXT,
        author_email TEXT,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_discovery_comments_session ON discovery_session_comments (session_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS discovery_invites (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        token_encrypted TEXT,
        created_by_user_id TEXT,
        created_by_invite_id TEXT,
        collaborator_role TEXT NOT NULL DEFAULT 'owner',
        created_at TEXT NOT NULL,
        recipient_email TEXT,
        last_sent_at TEXT,
        send_count INTEGER NOT NULL DEFAULT 0,
        verified_at TEXT,
        verification_code_hash TEXT,
        verification_code_encrypted TEXT,
        verification_expires_at TEXT,
        access_token_hash TEXT,
        access_token_expires_at TEXT,
        access_token_last_used_at TEXT,
        expires_at TEXT,
        revoked_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_discovery_invites_session ON discovery_invites (session_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_discovery_invites_expires ON discovery_invites (expires_at);
      CREATE INDEX IF NOT EXISTS idx_discovery_invites_created_by_invite ON discovery_invites (created_by_invite_id);

      CREATE TABLE IF NOT EXISTS discovery_invite_access_log (
        id TEXT PRIMARY KEY,
        invite_id TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        outcome TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_discovery_invite_access_token ON discovery_invite_access_log (token_hash, created_at DESC);

      CREATE TABLE IF NOT EXISTS discovery_ai_suggestions (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        step_id TEXT NOT NULL DEFAULT '',
        kind TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_by_user_id TEXT,
        updated_by_user_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_discovery_ai_suggestions_unique
        ON discovery_ai_suggestions (session_id, step_id, kind);
      CREATE INDEX IF NOT EXISTS idx_discovery_ai_suggestions_session
        ON discovery_ai_suggestions (session_id, created_at DESC);
    `);
  }

  listSessions(): DiscoverySession[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            company_name AS companyName,
            company_display_name AS companyDisplayName,
            company_visible_to_client AS companyVisibleToClient,
            client_status AS clientStatus,
            client_notes AS clientNotes,
            collaborators_can_invite AS collaboratorsCanInvite,
            intro_dismissed_at AS introDismissedAt,
            process_focus_team AS processFocusTeam,
            process_focus_teams_json AS processFocusTeamsJson,
            process_focus_primary AS processFocusPrimary,
            process_focus_auto_primary AS processFocusAutoPrimary,
            process_focus_other AS processFocusOther,
            project_handler_name AS projectHandlerName,
            project_handler_address AS projectHandlerAddress,
            project_handler_email AS projectHandlerEmail,
            project_handler_phone AS projectHandlerPhone,
            project_handler_visible_to_client AS projectHandlerVisibleToClient,
            automation_description AS automationDescription,
            automation_visible_to_client AS automationVisibleToClient,
            report_summary AS reportSummary,
            status,
            trigger_json AS triggerJson,
            steps_json AS stepsJson,
            decisions_json AS decisionsJson,
            outputs_json AS outputsJson,
            outputs_detailed_json AS outputsDetailedJson,
            pain_points_json AS painPointsJson,
            evidence_json AS evidenceJson,
            created_at AS createdAt,
            updated_at AS updatedAt,
            created_by_user_id AS createdByUserId,
            updated_by_user_id AS updatedByUserId
          FROM discovery_sessions
          ORDER BY updated_at DESC
        `,
      )
      .all() as Array<{
      id: string;
      name: string;
      companyName: string | null;
      companyDisplayName: string | null;
      companyVisibleToClient: number;
      introDismissedAt: string | null;
      projectHandlerName: string | null;
      projectHandlerAddress: string | null;
      projectHandlerEmail: string | null;
      projectHandlerPhone: string | null;
      projectHandlerVisibleToClient: number;
      automationDescription: string | null;
      automationVisibleToClient: number;
      status: string;
      triggerJson: string;
      stepsJson: string;
      decisionsJson: string;
      outputsJson: string;
      painPointsJson: string;
      evidenceJson: string;
      createdAt: string;
      updatedAt: string;
      createdByUserId: string | null;
      updatedByUserId: string | null;
    }>;

    return rows.map((row) => this.mapRow(row));
  }

  getSession(id: string): DiscoverySession | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            company_name AS companyName,
            company_display_name AS companyDisplayName,
            company_visible_to_client AS companyVisibleToClient,
            client_status AS clientStatus,
            client_notes AS clientNotes,
            collaborators_can_invite AS collaboratorsCanInvite,
            intro_dismissed_at AS introDismissedAt,
            process_focus_team AS processFocusTeam,
            process_focus_teams_json AS processFocusTeamsJson,
            process_focus_primary AS processFocusPrimary,
            process_focus_auto_primary AS processFocusAutoPrimary,
            process_focus_other AS processFocusOther,
            project_handler_name AS projectHandlerName,
            project_handler_address AS projectHandlerAddress,
            project_handler_email AS projectHandlerEmail,
            project_handler_phone AS projectHandlerPhone,
            project_handler_visible_to_client AS projectHandlerVisibleToClient,
            automation_description AS automationDescription,
            automation_visible_to_client AS automationVisibleToClient,
            report_summary AS reportSummary,
            status,
            trigger_json AS triggerJson,
            steps_json AS stepsJson,
            decisions_json AS decisionsJson,
            outputs_json AS outputsJson,
            outputs_detailed_json AS outputsDetailedJson,
            pain_points_json AS painPointsJson,
            evidence_json AS evidenceJson,
            created_at AS createdAt,
            updated_at AS updatedAt,
            created_by_user_id AS createdByUserId,
            updated_by_user_id AS updatedByUserId
          FROM discovery_sessions
          WHERE id = ?
        `,
      )
      .get(id) as
      | {
          id: string;
          name: string;
          companyName: string | null;
          companyDisplayName: string | null;
          companyVisibleToClient: number;
          clientStatus: string | null;
          clientNotes: string | null;
          collaboratorsCanInvite: number | null;
          introDismissedAt: string | null;
          projectHandlerName: string | null;
          projectHandlerAddress: string | null;
          projectHandlerEmail: string | null;
          projectHandlerPhone: string | null;
          projectHandlerVisibleToClient: number;
          automationDescription: string | null;
          automationVisibleToClient: number;
          status: string;
          triggerJson: string;
          stepsJson: string;
          decisionsJson: string;
          outputsJson: string;
          painPointsJson: string;
          evidenceJson: string;
          createdAt: string;
          updatedAt: string;
          createdByUserId: string | null;
          updatedByUserId: string | null;
        }
      | undefined;

    return row ? this.mapRow(row) : null;
  }

  upsertSession(input: Omit<DiscoverySession, "createdAt" | "updatedAt" | "createdByUserId" | "updatedByUserId">, userId: string | null): DiscoverySession {
    const existing = this.db
      .prepare("SELECT created_at AS createdAt, created_by_user_id AS createdByUserId FROM discovery_sessions WHERE id = ?")
      .get(input.id) as
      | { createdAt: string; createdByUserId: string | null }
      | undefined;

    const now = new Date().toISOString();
    const createdAt = existing?.createdAt ?? now;
    const createdByUserId = existing?.createdByUserId ?? userId;

    this.db
      .prepare(
        `
          INSERT INTO discovery_sessions (
            id,
            name,
            company_name,
            company_display_name,
            company_visible_to_client,
            client_status,
            client_notes,
            collaborators_can_invite,
            intro_dismissed_at,
            process_focus_team,
            process_focus_teams_json,
            process_focus_primary,
            process_focus_auto_primary,
            process_focus_other,
            project_handler_name,
            project_handler_address,
            project_handler_email,
            project_handler_phone,
            project_handler_visible_to_client,
            automation_description,
            automation_visible_to_client,
            report_summary,
            status,
            trigger_json,
            steps_json,
            decisions_json,
            outputs_json,
            outputs_detailed_json,
            pain_points_json,
            evidence_json,
            created_at,
            updated_at,
            created_by_user_id,
            updated_by_user_id
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            company_name = excluded.company_name,
            company_display_name = excluded.company_display_name,
            company_visible_to_client = excluded.company_visible_to_client,
            client_status = excluded.client_status,
            client_notes = excluded.client_notes,
            collaborators_can_invite = excluded.collaborators_can_invite,
            intro_dismissed_at = excluded.intro_dismissed_at,
            process_focus_team = excluded.process_focus_team,
            process_focus_teams_json = excluded.process_focus_teams_json,
            process_focus_primary = excluded.process_focus_primary,
            process_focus_auto_primary = excluded.process_focus_auto_primary,
            process_focus_other = excluded.process_focus_other,
            project_handler_name = excluded.project_handler_name,
            project_handler_address = excluded.project_handler_address,
            project_handler_email = excluded.project_handler_email,
            project_handler_phone = excluded.project_handler_phone,
            project_handler_visible_to_client = excluded.project_handler_visible_to_client,
            automation_description = excluded.automation_description,
            automation_visible_to_client = excluded.automation_visible_to_client,
            report_summary = excluded.report_summary,
            status = excluded.status,
            trigger_json = excluded.trigger_json,
            steps_json = excluded.steps_json,
            decisions_json = excluded.decisions_json,
            outputs_json = excluded.outputs_json,
            outputs_detailed_json = excluded.outputs_detailed_json,
            pain_points_json = excluded.pain_points_json,
            evidence_json = excluded.evidence_json,
            updated_at = excluded.updated_at,
            updated_by_user_id = excluded.updated_by_user_id
        `,
      )
      .run(
        input.id,
        input.name,
        input.companyName,
        input.companyDisplayName,
        input.companyVisibleToClient ? 1 : 0,
        input.clientStatus,
        input.clientNotes,
        input.collaboratorsCanInvite ? 1 : 0,
        input.introDismissedAt,
        input.processFocusPrimary || input.processFocusTeams[0] || "",
        JSON.stringify(input.processFocusTeams),
        input.processFocusPrimary || input.processFocusTeams[0] || "",
        input.processFocusAutoPrimary ? 1 : 0,
        input.processFocusOther,
        input.projectHandlerName,
        input.projectHandlerAddress,
        input.projectHandlerEmail,
        input.projectHandlerPhone,
        input.projectHandlerVisibleToClient ? 1 : 0,
        input.automationDescription,
        input.automationVisibleToClient ? 1 : 0,
        input.reportSummary,
        input.status,
        JSON.stringify(input.triggers),
        JSON.stringify(input.steps),
        JSON.stringify(input.decisions),
        JSON.stringify(input.outputs),
        JSON.stringify(input.outputsDetailed),
        JSON.stringify(input.painPoints),
        JSON.stringify(input.evidence),
        createdAt,
        now,
        createdByUserId,
        userId,
      );

    return {
      ...input,
      createdAt,
      updatedAt: now,
      createdByUserId,
      updatedByUserId: userId,
    };
  }

  listAiSuggestions(sessionId: string): DiscoveryAiSuggestion[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            step_id AS stepId,
            kind,
            payload_json AS payloadJson,
            created_at AS createdAt,
            updated_at AS updatedAt,
            created_by_user_id AS createdByUserId,
            updated_by_user_id AS updatedByUserId
          FROM discovery_ai_suggestions
          WHERE session_id = ?
          ORDER BY updated_at DESC
        `,
      )
      .all(sessionId) as Array<{
      id: string;
      sessionId: string;
      stepId: string;
      kind: string;
      payloadJson: string;
      createdAt: string;
      updatedAt: string;
      createdByUserId: string | null;
      updatedByUserId: string | null;
    }>;
    return rows.map((row) => this.mapAiSuggestionRow(row));
  }

  getAiSuggestion(
    sessionId: string,
    stepId: string | null,
    kind: DiscoveryAiSuggestionKind,
  ): DiscoveryAiSuggestion | null {
    const resolvedStepId = stepId?.trim() ?? "";
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            step_id AS stepId,
            kind,
            payload_json AS payloadJson,
            created_at AS createdAt,
            updated_at AS updatedAt,
            created_by_user_id AS createdByUserId,
            updated_by_user_id AS updatedByUserId
          FROM discovery_ai_suggestions
          WHERE session_id = ? AND step_id = ? AND kind = ?
        `,
      )
      .get(sessionId, resolvedStepId, kind) as
      | {
          id: string;
          sessionId: string;
          stepId: string;
          kind: string;
          payloadJson: string;
          createdAt: string;
          updatedAt: string;
          createdByUserId: string | null;
          updatedByUserId: string | null;
        }
      | undefined;
    if (!row) {
      return null;
    }
    return this.mapAiSuggestionRow(row);
  }

  upsertAiSuggestion(
    input: {
      sessionId: string;
      stepId?: string | null;
      kind: DiscoveryAiSuggestionKind;
      payload: DiscoveryAiSuggestionPayload;
    },
    userId: string | null,
  ): DiscoveryAiSuggestion {
    const now = new Date().toISOString();
    const resolvedStepId = input.stepId?.trim() ?? "";
    const payloadJson = JSON.stringify(input.payload);
    const existing = this.db
      .prepare(
        `
          SELECT id, created_at AS createdAt, created_by_user_id AS createdByUserId
          FROM discovery_ai_suggestions
          WHERE session_id = ? AND step_id = ? AND kind = ?
        `,
      )
      .get(input.sessionId, resolvedStepId, input.kind) as
      | { id: string; createdAt: string; createdByUserId: string | null }
      | undefined;

    if (existing) {
      this.db
        .prepare(
          `
            UPDATE discovery_ai_suggestions
            SET payload_json = ?, updated_at = ?, updated_by_user_id = ?
            WHERE id = ?
          `,
        )
        .run(payloadJson, now, userId, existing.id);
      return {
        id: existing.id,
        sessionId: input.sessionId,
        stepId: resolvedStepId || null,
        kind: input.kind,
        payload: input.payload,
        createdAt: existing.createdAt,
        updatedAt: now,
        createdByUserId: existing.createdByUserId,
        updatedByUserId: userId,
      };
    }

    const id = `ai_${crypto.randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO discovery_ai_suggestions (
            id,
            session_id,
            step_id,
            kind,
            payload_json,
            created_by_user_id,
            updated_by_user_id,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(id, input.sessionId, resolvedStepId, input.kind, payloadJson, userId, userId, now, now);
    return {
      id,
      sessionId: input.sessionId,
      stepId: resolvedStepId || null,
      kind: input.kind,
      payload: input.payload,
      createdAt: now,
      updatedAt: now,
      createdByUserId: userId,
      updatedByUserId: userId,
    };
  }

  deleteSession(id: string): boolean {
    const result = this.db.prepare("DELETE FROM discovery_sessions WHERE id = ?").run(id);
    return result.changes > 0;
  }

  listComments(sessionId: string): DiscoveryComment[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            target_type AS targetType,
            target_id AS targetId,
            thread_id AS threadId,
            parent_id AS parentId,
            author_user_id AS authorUserId,
            author_email AS authorEmail,
            body,
            created_at AS createdAt
          FROM discovery_session_comments
          WHERE session_id = ?
          ORDER BY created_at DESC
        `,
      )
      .all(sessionId) as Array<DiscoveryComment>;
    return rows;
  }

  getCommentById(id: string): DiscoveryComment | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            target_type AS targetType,
            target_id AS targetId,
            thread_id AS threadId,
            parent_id AS parentId,
            author_user_id AS authorUserId,
            author_email AS authorEmail,
            body,
            created_at AS createdAt
          FROM discovery_session_comments
          WHERE id = ?
        `,
      )
      .get(id) as DiscoveryComment | undefined;
    return row ?? null;
  }

  createComment(
    sessionId: string,
    input: {
      body: string;
      author?: AppUser | null;
      targetType: "session" | "step" | "decision" | "trigger";
      targetId: string | null;
      parentId: string | null;
      authorEmail?: string | null;
    },
  ): DiscoveryComment {
    const now = new Date().toISOString();
    const parent = input.parentId ? this.getCommentById(input.parentId) : null;
    const comment: DiscoveryComment = {
      id: `comment_${crypto.randomUUID()}`,
      sessionId,
      targetType: input.targetType,
      targetId: input.targetId,
      threadId: parent?.threadId || parent?.id || "",
      parentId: input.parentId,
      authorUserId: input.author?.id ?? null,
      authorEmail: input.author?.email ?? input.authorEmail ?? null,
      body: input.body.trim(),
      createdAt: now,
    };
    if (!comment.threadId) {
      comment.threadId = comment.id;
    }
    this.db
      .prepare(
        `
          INSERT INTO discovery_session_comments (
            id,
            session_id,
            target_type,
            target_id,
            thread_id,
            parent_id,
            author_user_id,
            author_email,
            body,
            created_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        comment.id,
        comment.sessionId,
        comment.targetType,
        comment.targetId,
        comment.threadId,
        comment.parentId,
        comment.authorUserId,
        comment.authorEmail,
        comment.body,
        comment.createdAt,
      );
    return comment;
  }

  createInvite(
    sessionId: string,
    input: {
      tokenHash: string;
      tokenEncrypted: string | null;
      createdByUserId: string | null;
      createdByInviteId?: string | null;
      collaboratorRole?: DiscoveryCollaboratorRole;
      expiresAt: string | null;
      recipientEmail?: string | null;
      lastSentAt?: string | null;
      sendCount?: number;
      verifiedAt?: string | null;
      verificationCodeHash?: string | null;
      verificationCodeEncrypted?: string | null;
      verificationExpiresAt?: string | null;
      accessTokenHash?: string | null;
      accessTokenExpiresAt?: string | null;
      accessTokenLastUsedAt?: string | null;
    },
  ): DiscoveryInvite {
    const now = new Date().toISOString();
    const invite: DiscoveryInvite = {
      id: `invite_${crypto.randomUUID()}`,
      sessionId,
      tokenHash: input.tokenHash,
      tokenEncrypted: input.tokenEncrypted,
      createdByUserId: input.createdByUserId,
      createdByInviteId: input.createdByInviteId ?? null,
      collaboratorRole: input.collaboratorRole ?? "owner",
      createdAt: now,
      expiresAt: input.expiresAt,
      revokedAt: null,
      recipientEmail: input.recipientEmail ?? null,
      lastSentAt: input.lastSentAt ?? null,
      sendCount: input.sendCount ?? 0,
      verifiedAt: input.verifiedAt ?? null,
      verificationCodeHash: input.verificationCodeHash ?? null,
      verificationCodeEncrypted: input.verificationCodeEncrypted ?? null,
      verificationExpiresAt: input.verificationExpiresAt ?? null,
      accessTokenHash: input.accessTokenHash ?? null,
      accessTokenExpiresAt: input.accessTokenExpiresAt ?? null,
      accessTokenLastUsedAt: input.accessTokenLastUsedAt ?? null,
    };
    this.db
      .prepare(
        `
          INSERT INTO discovery_invites (
            id,
            session_id,
            token_hash,
            token_encrypted,
            created_by_user_id,
            created_by_invite_id,
            collaborator_role,
            created_at,
            recipient_email,
            last_sent_at,
            send_count,
            verified_at,
            verification_code_hash,
            verification_code_encrypted,
            verification_expires_at,
            access_token_hash,
            access_token_expires_at,
            access_token_last_used_at,
            expires_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        invite.id,
        invite.sessionId,
        invite.tokenHash,
        invite.tokenEncrypted,
        invite.createdByUserId,
        invite.createdByInviteId,
        invite.collaboratorRole,
        invite.createdAt,
        invite.recipientEmail,
        invite.lastSentAt,
        invite.sendCount,
        invite.verifiedAt,
        invite.verificationCodeHash,
        invite.verificationCodeEncrypted,
        invite.verificationExpiresAt,
        invite.accessTokenHash,
        invite.accessTokenExpiresAt,
        invite.accessTokenLastUsedAt,
        invite.expiresAt,
      );
    return invite;
  }

  getInviteByToken(tokenHash: string): DiscoveryInvite | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            token_hash AS tokenHash,
            token_encrypted AS tokenEncrypted,
            created_by_user_id AS createdByUserId,
            created_by_invite_id AS createdByInviteId,
            collaborator_role AS collaboratorRole,
            created_at AS createdAt,
            recipient_email AS recipientEmail,
            last_sent_at AS lastSentAt,
            send_count AS sendCount,
            verified_at AS verifiedAt,
            verification_code_hash AS verificationCodeHash,
            verification_code_encrypted AS verificationCodeEncrypted,
            verification_expires_at AS verificationExpiresAt,
            access_token_hash AS accessTokenHash,
            access_token_expires_at AS accessTokenExpiresAt,
            access_token_last_used_at AS accessTokenLastUsedAt,
            expires_at AS expiresAt,
            revoked_at AS revokedAt
          FROM discovery_invites
          WHERE token_hash = ?
        `,
      )
      .get(tokenHash) as DiscoveryInvite | undefined;
    return row ?? null;
  }

  getInviteById(id: string): DiscoveryInvite | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            token_hash AS tokenHash,
            token_encrypted AS tokenEncrypted,
            created_by_user_id AS createdByUserId,
            created_by_invite_id AS createdByInviteId,
            collaborator_role AS collaboratorRole,
            created_at AS createdAt,
            recipient_email AS recipientEmail,
            last_sent_at AS lastSentAt,
            send_count AS sendCount,
            verified_at AS verifiedAt,
            verification_code_hash AS verificationCodeHash,
            verification_code_encrypted AS verificationCodeEncrypted,
            verification_expires_at AS verificationExpiresAt,
            access_token_hash AS accessTokenHash,
            access_token_expires_at AS accessTokenExpiresAt,
            access_token_last_used_at AS accessTokenLastUsedAt,
            expires_at AS expiresAt,
            revoked_at AS revokedAt
          FROM discovery_invites
          WHERE id = ?
        `,
      )
      .get(id) as DiscoveryInvite | undefined;
    return row ?? null;
  }

  listInvitesBySession(sessionId: string): DiscoveryInvite[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            token_hash AS tokenHash,
            token_encrypted AS tokenEncrypted,
            created_by_user_id AS createdByUserId,
            created_by_invite_id AS createdByInviteId,
            collaborator_role AS collaboratorRole,
            created_at AS createdAt,
            recipient_email AS recipientEmail,
            last_sent_at AS lastSentAt,
            send_count AS sendCount,
            verified_at AS verifiedAt,
            verification_code_hash AS verificationCodeHash,
            verification_code_encrypted AS verificationCodeEncrypted,
            verification_expires_at AS verificationExpiresAt,
            access_token_hash AS accessTokenHash,
            access_token_expires_at AS accessTokenExpiresAt,
            access_token_last_used_at AS accessTokenLastUsedAt,
            expires_at AS expiresAt,
            revoked_at AS revokedAt
          FROM discovery_invites
          WHERE session_id = ?
          ORDER BY created_at ASC
        `,
      )
      .all(sessionId) as DiscoveryInvite[];
    return rows ?? [];
  }

  getComment(commentId: string): DiscoveryComment | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            target_type AS targetType,
            target_id AS targetId,
            thread_id AS threadId,
            parent_id AS parentId,
            author_user_id AS authorUserId,
            author_email AS authorEmail,
            body,
            created_at AS createdAt
          FROM discovery_session_comments
          WHERE id = ?
        `,
      )
      .get(commentId) as DiscoveryComment | undefined;
    return row ?? null;
  }

  updateComment(commentId: string, sessionId: string, body: string): DiscoveryComment | null {
    const existing = this.getComment(commentId);
    if (!existing || existing.sessionId !== sessionId) {
      return null;
    }
    this.db
      .prepare(
        `
          UPDATE discovery_session_comments
          SET body = ?
          WHERE id = ?
        `,
      )
      .run(body, commentId);
    return { ...existing, body };
  }

  deleteComment(commentId: string, sessionId: string): DiscoveryComment | null {
    const existing = this.getComment(commentId);
    if (!existing || existing.sessionId !== sessionId) {
      return null;
    }
    this.db
      .prepare(
        `
          DELETE FROM discovery_session_comments
          WHERE id = ?
        `,
      )
      .run(commentId);
    return existing;
  }

  updateInviteRole(inviteId: string, sessionId: string, role: DiscoveryCollaboratorRole): DiscoveryInvite | null {
    const existing = this.getInviteById(inviteId);
    if (!existing || existing.sessionId !== sessionId) {
      return null;
    }
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET collaborator_role = ?
          WHERE id = ?
        `,
      )
      .run(role, inviteId);
    return { ...existing, collaboratorRole: role };
  }

  findInviteBySessionEmail(sessionId: string, email: string): DiscoveryInvite | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            session_id AS sessionId,
            token_hash AS tokenHash,
            token_encrypted AS tokenEncrypted,
            created_by_user_id AS createdByUserId,
            created_by_invite_id AS createdByInviteId,
            collaborator_role AS collaboratorRole,
            created_at AS createdAt,
            recipient_email AS recipientEmail,
            last_sent_at AS lastSentAt,
            send_count AS sendCount,
            verified_at AS verifiedAt,
            verification_code_hash AS verificationCodeHash,
            verification_code_encrypted AS verificationCodeEncrypted,
            verification_expires_at AS verificationExpiresAt,
            access_token_hash AS accessTokenHash,
            access_token_expires_at AS accessTokenExpiresAt,
            access_token_last_used_at AS accessTokenLastUsedAt,
            expires_at AS expiresAt,
            revoked_at AS revokedAt
          FROM discovery_invites
          WHERE session_id = ? AND recipient_email = ?
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get(sessionId, email) as DiscoveryInvite | undefined;
    return row ?? null;
  }

  revokeInvite(id: string) {
    this.db
      .prepare("UPDATE discovery_invites SET revoked_at = ? WHERE id = ?")
      .run(new Date().toISOString(), id);
  }

  recordInviteSent(id: string) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET last_sent_at = ?, send_count = COALESCE(send_count, 0) + 1
          WHERE id = ?
        `,
      )
      .run(now, id);
  }

  logInviteAccess(input: { inviteId: string; tokenHash: string; ip: string; userAgent: string; outcome: string }) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO discovery_invite_access_log (id, invite_id, token_hash, ip_address, user_agent, outcome, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `invite_access_${crypto.randomUUID()}`,
        input.inviteId,
        input.tokenHash,
        input.ip,
        input.userAgent,
        input.outcome,
        now,
      );
  }

  countRecentInviteAccess(tokenHash: string, sinceIso: string): number {
    const row = this.db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM discovery_invite_access_log
          WHERE token_hash = ? AND created_at >= ?
        `,
      )
      .get(tokenHash, sinceIso) as { total: number } | undefined;
    return row?.total ?? 0;
  }

  getOldestRecentInviteAccess(tokenHash: string, sinceIso: string): string | null {
    const row = this.db
      .prepare(
        `
          SELECT created_at AS createdAt
          FROM discovery_invite_access_log
          WHERE token_hash = ? AND created_at >= ?
          ORDER BY created_at ASC
          LIMIT 1
        `,
      )
      .get(tokenHash, sinceIso) as { createdAt: string } | undefined;
    return row?.createdAt ?? null;
  }

  getLatestInviteAccessByInviteId(inviteId: string): { createdAt: string; outcome: string } | null {
    const row = this.db
      .prepare(
        `
          SELECT created_at AS createdAt, outcome
          FROM discovery_invite_access_log
          WHERE invite_id = ?
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get(inviteId) as { createdAt: string; outcome: string } | undefined;
    return row ?? null;
  }

  countInviteAccessByInviteIdOutcome(inviteId: string, outcome: string, sinceIso: string): number {
    const row = this.db
      .prepare(
        `
          SELECT COUNT(1) AS total
          FROM discovery_invite_access_log
          WHERE invite_id = ? AND outcome = ? AND created_at >= ?
        `,
      )
      .get(inviteId, outcome, sinceIso) as { total: number } | undefined;
    return row?.total ?? 0;
  }

  setInviteVerification(id: string, input: { codeHash: string; codeEncrypted: string | null; expiresAt: string }) {
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET verification_code_hash = ?, verification_code_encrypted = ?, verification_expires_at = ?, verified_at = NULL
          WHERE id = ?
        `,
      )
      .run(input.codeHash, input.codeEncrypted, input.expiresAt, id);
  }

  markInviteVerified(id: string) {
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET verified_at = ?, verification_code_hash = NULL, verification_code_encrypted = NULL, verification_expires_at = NULL
          WHERE id = ?
        `,
      )
      .run(new Date().toISOString(), id);
  }

  setInviteAccessToken(id: string, input: { tokenHash: string; expiresAt: string }) {
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET access_token_hash = ?, access_token_expires_at = ?, access_token_last_used_at = ?
          WHERE id = ?
        `,
      )
      .run(input.tokenHash, input.expiresAt, new Date().toISOString(), id);
  }

  clearInviteAccessToken(id: string) {
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET access_token_hash = NULL, access_token_expires_at = NULL, access_token_last_used_at = NULL
          WHERE id = ?
        `,
      )
      .run(id);
  }

  touchInviteAccessToken(id: string) {
    this.db
      .prepare(
        `
          UPDATE discovery_invites
          SET access_token_last_used_at = ?
          WHERE id = ?
        `,
      )
      .run(new Date().toISOString(), id);
  }

  private mapRow(row: {
    id: string;
    name: string;
    companyName: string | null;
    companyDisplayName: string | null;
    companyVisibleToClient: number;
    clientStatus?: string | null;
    clientNotes?: string | null;
    collaboratorsCanInvite?: number | null;
    projectHandlerName: string | null;
    projectHandlerAddress: string | null;
    projectHandlerEmail: string | null;
    projectHandlerPhone: string | null;
    processFocusTeam: string | null;
    processFocusTeamsJson?: string | null;
    processFocusPrimary?: string | null;
    processFocusAutoPrimary?: number | null;
    processFocusOther: string | null;
    projectHandlerVisibleToClient: number;
    automationDescription: string | null;
    automationVisibleToClient: number;
    reportSummary?: string | null;
    status: string;
    triggerJson: string;
    stepsJson: string;
    decisionsJson: string;
    outputsJson: string;
    outputsDetailedJson: string;
    painPointsJson: string;
    evidenceJson: string;
    createdAt: string;
    updatedAt: string;
    createdByUserId: string | null;
    updatedByUserId: string | null;
    introDismissedAt?: string | null;
  }): DiscoverySession {
    const processFocusTeams = normalizeProcessFocusTeams(row.processFocusTeamsJson ?? row.processFocusTeam ?? "");
    const primaryRaw = normalizeText(row.processFocusPrimary) || normalizeText(row.processFocusTeam);
    const processFocusAutoPrimary =
      row.processFocusAutoPrimary === null || row.processFocusAutoPrimary === undefined ? true : Boolean(row.processFocusAutoPrimary);
    const processFocusPrimary = processFocusAutoPrimary
      ? processFocusTeams[0] ?? ""
      : primaryRaw && processFocusTeams.includes(primaryRaw)
        ? primaryRaw
        : processFocusTeams[0] ?? "";
    return {
      id: row.id,
      name: row.name,
      companyName: row.companyName ?? "",
      companyDisplayName: row.companyDisplayName ?? "",
      companyVisibleToClient: Boolean(row.companyVisibleToClient),
      clientStatus: row.clientStatus ?? "",
      clientNotes: row.clientNotes ?? "",
      collaboratorsCanInvite: Boolean(row.collaboratorsCanInvite),
      introDismissedAt: row.introDismissedAt ?? null,
      processFocusTeams,
      processFocusPrimary,
      processFocusAutoPrimary,
      processFocusOther: row.processFocusOther ?? "",
      projectHandlerName: row.projectHandlerName ?? "",
      projectHandlerAddress: row.projectHandlerAddress ?? "",
      projectHandlerEmail: row.projectHandlerEmail ?? "",
      projectHandlerPhone: row.projectHandlerPhone ?? "",
      projectHandlerVisibleToClient: Boolean(row.projectHandlerVisibleToClient),
      automationDescription: row.automationDescription ?? "",
      automationVisibleToClient: Boolean(row.automationVisibleToClient),
      reportSummary: row.reportSummary ?? "",
      status: normalizeStatus(row.status),
      triggers: normalizeTriggers(this.parseJson(row.triggerJson, [{ channel: "email", description: "" }])),
      steps: this.parseJson(row.stepsJson, []) as DiscoveryStep[],
      decisions: this.parseJson(row.decisionsJson, []) as DiscoveryDecision[],
      outputs: this.parseJson(row.outputsJson, []) as string[],
      outputsDetailed: this.parseJson(row.outputsDetailedJson, []) as DiscoveryOutputItem[],
      painPoints: this.parseJson(row.painPointsJson, []) as string[],
      evidence: this.parseJson(row.evidenceJson, []) as DiscoveryEvidence[],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      createdByUserId: row.createdByUserId,
      updatedByUserId: row.updatedByUserId,
    };
  }

  private parseJson<T>(value: string, fallback: T): T {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }

  private mapAiSuggestionRow(row: {
    id: string;
    sessionId: string;
    stepId: string;
    kind: string;
    payloadJson: string;
    createdAt: string;
    updatedAt: string;
    createdByUserId: string | null;
    updatedByUserId: string | null;
  }): DiscoveryAiSuggestion {
    const payload = this.parseJson<DiscoveryAiSuggestionPayload>(row.payloadJson, {
      generatedAt: row.updatedAt,
      source: "heuristic",
    });
    const kind =
      row.kind === "workflow_draft" || row.kind === "session_summary" || row.kind === "step_automation"
        ? row.kind
        : "session_summary";
    return {
      id: row.id,
      sessionId: row.sessionId,
      stepId: row.stepId || null,
      kind,
      payload,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      createdByUserId: row.createdByUserId,
      updatedByUserId: row.updatedByUserId,
    };
  }
}

const storeByPath = new Map<string, SqliteDiscoveryStore>();
const auditStoreByPath = new Map<string, SqliteActivityAuditStore>();
const getStore = (sqlitePath: string): SqliteDiscoveryStore => {
  const existing = storeByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new SqliteDiscoveryStore(sqlitePath);
  storeByPath.set(sqlitePath, created);
  return created;
};
const getAuditStore = (sqlitePath: string): SqliteActivityAuditStore => {
  const existing = auditStoreByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new SqliteActivityAuditStore(sqlitePath);
  auditStoreByPath.set(sqlitePath, created);
  return created;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);
  const auditStore = getAuditStore(context.sqlitePath);
  const emailDb = new DatabaseSync(context.sqlitePath);

  router.get("/sessions", context.guards.permission("discovery:list"), (_req, res) => {
    res.json({ data: store.listSessions() });
  });

  router.get("/sessions/:id", context.guards.permission("discovery:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    res.json({ data: session });
  });

  router.get("/ai/status", context.guards.permission("discovery:read"), (_req, res) => {
    res.json({ data: { enabled: isAiAssistEnabled() } });
  });

  router.get("/sessions/:id/ai", context.guards.permission("discovery:read"), (req, res) => {
    if (!isAiAssistEnabled()) {
      res.status(404).json({ ok: false, error: "AI assistance disabled", errorInfo: { code: "ai_assist_disabled" } });
      return;
    }
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const suggestions = store.listAiSuggestions(id);
    res.json({ data: suggestions });
  });

  router.post("/sessions/:id/ai/steps/:stepId/automation", context.guards.permission("discovery:update"), (req: any, res) => {
    if (!isAiAssistEnabled()) {
      res.status(404).json({ ok: false, error: "AI assistance disabled", errorInfo: { code: "ai_assist_disabled" } });
      return;
    }
    const id = String(req.params.id ?? "").trim();
    const stepId = String(req.params.stepId ?? "").trim();
    if (!id || !stepId) {
      res.status(400).json({ ok: false, error: "Session id and step id are required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const step = session.steps.find((item) => item.id === stepId);
    if (!step) {
      res.status(404).json({ ok: false, error: "Step not found" });
      return;
    }
    const payload = buildStepAutomationSuggestion(step);
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const suggestion = store.upsertAiSuggestion(
      { sessionId: session.id, stepId, kind: "step_automation", payload },
      user?.id ?? null,
    );
    res.json({ ok: true, data: suggestion });
  });

  router.post("/sessions/:id/ai/summary", context.guards.permission("discovery:update"), (req: any, res) => {
    if (!isAiAssistEnabled()) {
      res.status(404).json({ ok: false, error: "AI assistance disabled", errorInfo: { code: "ai_assist_disabled" } });
      return;
    }
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const payload = buildSessionSummarySuggestion(session);
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const suggestion = store.upsertAiSuggestion(
      { sessionId: session.id, stepId: null, kind: "session_summary", payload },
      user?.id ?? null,
    );
    res.json({ ok: true, data: suggestion });
  });

  router.post("/sessions/:id/ai/workflow", context.guards.permission("discovery:update"), (req: any, res) => {
    if (!isAiAssistEnabled()) {
      res.status(404).json({ ok: false, error: "AI assistance disabled", errorInfo: { code: "ai_assist_disabled" } });
      return;
    }
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const payload = buildWorkflowDraftSuggestion(session);
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const suggestion = store.upsertAiSuggestion(
      { sessionId: session.id, stepId: null, kind: "workflow_draft", payload },
      user?.id ?? null,
    );
    res.json({ ok: true, data: suggestion });
  });

  router.put("/sessions/:id", context.guards.permission("discovery:update"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const payloadSize = Buffer.byteLength(JSON.stringify(req.body ?? {}), "utf8");
    if (payloadSize > MAX_PAYLOAD_BYTES) {
      res.status(413).json({ ok: false, error: "Payload too large" });
      return;
    }
    const existing = store.getSession(id);
    const parsed = parsePayload({ ...req.body, id });
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const saved = store.upsertSession(parsed, user?.id ?? null);
    const isAutosave = String(req.header("x-discovery-autosave") ?? "") === "1";
    if (!isAutosave) {
      auditStore.record({
        category: "admin",
        action: existing ? "discovery.session.updated" : "discovery.session.created",
        status: "success",
        actor: user,
        sourceIp: req.ip ?? "",
        payload: {
          sessionId: saved.id,
          name: saved.name,
          status: saved.status,
        },
      });
    } else if (Math.random() < AUTOSAVE_LOG_SAMPLE_RATE) {
      auditStore.record({
        category: "admin",
        action: "discovery.session.autosave",
        status: "success",
        actor: user,
        sourceIp: req.ip ?? "",
        payload: {
          sessionId: saved.id,
          name: saved.name,
          status: saved.status,
        },
      });
    }
    res.json({ ok: true, data: saved });
  });

  router.delete("/sessions/:id", context.guards.permission("discovery:delete"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const existing = store.getSession(id);
    const deleted = store.deleteSession(id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.session.deleted",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: {
        sessionId: id,
        name: existing?.name ?? null,
      },
    });
    res.json({ ok: true });
  });

  router.get("/sessions/:id/comments", context.guards.permission("discovery:read"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    res.json({ data: store.listComments(id) });
  });

  router.post("/sessions/:id/comments", context.guards.permission("discovery:comment"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    const targetTypeRaw = typeof req.body?.targetType === "string" ? req.body.targetType.trim() : "session";
    const targetType =
      targetTypeRaw === "step" || targetTypeRaw === "decision" || targetTypeRaw === "trigger"
        ? targetTypeRaw
        : "session";
    const targetId = typeof req.body?.targetId === "string" ? req.body.targetId.trim() : null;
    const parentId = typeof req.body?.parentId === "string" ? req.body.parentId.trim() : null;
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    if (!body) {
      res.status(400).json({ ok: false, error: "Comment body is required" });
      return;
    }
    if (body.length > MAX_COMMENT_LENGTH) {
      res.status(413).json({ ok: false, error: "Comment too long" });
      return;
    }
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const comment = store.createComment(id, {
      body,
      author: user,
      targetType,
      targetId: targetId || null,
      parentId: parentId || null,
    });
    auditStore.record({
      category: "admin",
      action: "discovery.comment.created",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, commentId: comment.id, targetType, targetId, parentId },
    });
    res.status(201).json({ ok: true, data: comment });
  });

  router.patch("/sessions/:id/comments/:commentId", context.guards.permission("discovery:comment"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const commentId = String(req.params.commentId ?? "").trim();
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!id || !commentId) {
      res.status(400).json({ ok: false, error: "Session id and comment id are required" });
      return;
    }
    if (!body) {
      res.status(400).json({ ok: false, error: "Comment body is required" });
      return;
    }
    if (body.length > MAX_COMMENT_LENGTH) {
      res.status(413).json({ ok: false, error: "Comment too long" });
      return;
    }
    const updated = store.updateComment(commentId, id, body);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Comment not found" });
      return;
    }
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.comment.updated",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, commentId, targetType: updated.targetType, targetId: updated.targetId },
    });
    res.json({ ok: true, data: updated });
  });

  router.delete("/sessions/:id/comments/:commentId", context.guards.permission("discovery:comment"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const commentId = String(req.params.commentId ?? "").trim();
    if (!id || !commentId) {
      res.status(400).json({ ok: false, error: "Session id and comment id are required" });
      return;
    }
    const deleted = store.deleteComment(commentId, id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "Comment not found" });
      return;
    }
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.comment.deleted",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, commentId, targetType: deleted.targetType, targetId: deleted.targetId },
    });
    res.json({ ok: true });
  });

  router.post("/invites", context.guards.permission("discovery:invite"), (req: any, res) => {
    const sessionId = typeof req.body?.sessionId === "string" ? req.body.sessionId.trim() : "";
    const ttlDays = Number(req.body?.ttlDays ?? DEFAULT_INVITE_TTL_DAYS);
    if (!sessionId) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(sessionId);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const token = randomBytes(INVITE_TOKEN_BYTES).toString("hex");
    const tokenHash = hashToken(token);
    const tokenEncrypted = encryptInviteToken(token, context.sqlitePath);
    const expiresAt = Number.isFinite(ttlDays) && ttlDays > 0 ? new Date(Date.now() + ttlDays * 86400000).toISOString() : null;
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const invite = store.createInvite(sessionId, {
      tokenHash,
      tokenEncrypted,
      createdByUserId: user?.id ?? null,
      collaboratorRole: "owner",
      expiresAt,
    });
    auditStore.record({
      category: "admin",
      action: "discovery.invite.created",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId, expiresAt },
    });
    const webUrl = process.env.WEB_URL ?? "";
    res.json({
      ok: true,
      data: {
        url: webUrl ? `${webUrl}/discovery/invite/${token}` : `/discovery/invite/${token}`,
        token,
        inviteId: invite.id,
        expiresAt,
      },
    });
  });

  router.get(
    "/invites/:id/verification-code",
    context.guards.permission("discovery:invite"),
    (req: any, res) => {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        res.status(400).json({ ok: false, error: "Invite id is required" });
        return;
      }
      const invite = store.getInviteById(id);
      if (!invite || invite.revokedAt) {
        res.status(404).json({ ok: false, error: "Invite not found" });
        return;
      }
      if (!invite.verificationCodeEncrypted || !invite.verificationExpiresAt) {
        res.status(404).json({ ok: false, error: "No active verification code" });
        return;
      }
      if (new Date(invite.verificationExpiresAt).getTime() < Date.now()) {
        res.status(410).json({ ok: false, error: "Verification code expired" });
        return;
      }
      const code = decryptVerificationCode(invite.verificationCodeEncrypted, context.sqlitePath);
      if (!code) {
        res.status(404).json({ ok: false, error: "Verification code unavailable" });
        return;
      }
      const user = req.authUser ? (req.authUser as AppUser) : null;
      auditStore.record({
        category: "admin",
        action: "discovery.invite.verification_code.read",
        status: "success",
        actor: user,
        sourceIp: req.ip ?? "",
        payload: { inviteId: invite.id, sessionId: invite.sessionId },
      });
      res.json({ ok: true, data: { code, expiresAt: invite.verificationExpiresAt } });
    },
  );

  router.post(
    "/invites/:id/verification-code",
    context.guards.permission("discovery:invite"),
    (req: any, res) => {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        res.status(400).json({ ok: false, error: "Invite id is required" });
        return;
      }
      const invite = store.getInviteById(id);
      if (!invite || invite.revokedAt) {
        res.status(404).json({ ok: false, error: "Invite not found" });
        return;
      }
      if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
        res.status(410).json({ ok: false, error: "Invite expired" });
        return;
      }
      const { codeLength } = resolveVerificationPolicy(context);
      const code = generateVerificationCode(codeLength);
      const codeHash = hashVerificationCode(code);
      const codeEncrypted = encryptVerificationCode(code, context.sqlitePath);
      const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MINUTES * 60000).toISOString();
      store.setInviteVerification(invite.id, { codeHash, codeEncrypted, expiresAt });
      const user = req.authUser ? (req.authUser as AppUser) : null;
      auditStore.record({
        category: "admin",
        action: "discovery.invite.verification_code.generated",
        status: "success",
        actor: user,
        sourceIp: req.ip ?? "",
        payload: { inviteId: invite.id, sessionId: invite.sessionId, expiresAt },
      });
      res.json({ ok: true, data: { code, expiresAt } });
    },
  );

  router.post("/sessions/:id/request", context.guards.permission("discovery:invite"), async (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const ttlDays = Number(req.body?.ttlDays ?? DEFAULT_INVITE_TTL_DAYS);
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    if (!email || !email.includes("@")) {
      res.status(400).json({ ok: false, error: "Valid recipient email is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    let transport: nodemailer.Transporter;
    let fromEmail = "";
    let fromName = "";
    let replyTo = "";
    try {
      const resolved = createEmailTransport(context.sqlitePath, emailDb);
      transport = resolved.transport;
      fromEmail = resolved.settings.fromEmail ?? "";
      fromName = resolved.settings.fromName ?? "";
      replyTo = resolved.settings.replyTo ?? "";
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "email_not_configured";
      const code = messageText.includes("email_not_configured") ? "email_not_configured" : "email_send_failed";
      res.status(400).json({ ok: false, error: "Email provider is not configured.", errorInfo: { code } });
      return;
    }
    const token = randomBytes(INVITE_TOKEN_BYTES).toString("hex");
    const tokenHash = hashToken(token);
    const tokenEncrypted = encryptInviteToken(token, context.sqlitePath);
    const expiresAt = Number.isFinite(ttlDays) && ttlDays > 0 ? new Date(Date.now() + ttlDays * 86400000).toISOString() : null;
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const invite = store.createInvite(id, {
      tokenHash,
      tokenEncrypted,
      createdByUserId: user?.id ?? null,
      collaboratorRole: "owner",
      expiresAt,
      recipientEmail: email,
      lastSentAt: null,
      sendCount: 0,
    });
    const webUrl = process.env.WEB_URL ?? "";
    const inviteUrl = webUrl ? `${webUrl}/discovery/invite/${token}` : `/discovery/invite/${token}`;
    const nextSession = store.upsertSession(buildSessionInput(session, "requested"), user?.id ?? null);
    const subject = `Discovery request: ${session.name || "New session"}`;
    const text = `${message ? `${message}\n\n` : ""}Open your discovery session: ${inviteUrl}`;
    const html = `<p>${message ? `${message}</p><p>` : ""}Open your discovery session: <a href="${inviteUrl}">${inviteUrl}</a></p>`;
    try {
      await transport.sendMail({
        to: email,
        subject,
        text,
        html,
        from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
        replyTo: replyTo || undefined,
      });
    } catch (error) {
      store.revokeInvite(invite.id);
      auditStore.record({
        category: "admin",
        action: "discovery.invite.revoked",
        status: "success",
        actor: user,
        sourceIp: req.ip ?? "",
        payload: {
          sessionId: id,
          inviteId: invite.id,
          recipient: email,
          reason: "email_send_failed",
        },
      });
      res.status(502).json({ ok: false, error: "Unable to send discovery request email." });
      return;
    }
    store.recordInviteSent(invite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.request.sent",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, inviteId: invite.id, recipient: email, expiresAt },
    });
    res.json({
      ok: true,
      data: { inviteUrl, expiresAt, inviteId: invite.id, session: nextSession },
    });
  });

  router.post("/invites/:id/remind", context.guards.permission("discovery:invite"), async (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Invite id is required" });
      return;
    }
    const invite = store.getInviteById(id);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired" });
      return;
    }
    if (!invite.recipientEmail) {
      res.status(400).json({ ok: false, error: "Invite has no recipient email" });
      return;
    }
    const token = decryptInviteToken(invite.tokenEncrypted, context.sqlitePath);
    if (!token) {
      res.status(400).json({ ok: false, error: "Invite token is not available" });
      return;
    }
    let transport: nodemailer.Transporter;
    let fromEmail = "";
    let fromName = "";
    let replyTo = "";
    try {
      const resolved = createEmailTransport(context.sqlitePath, emailDb);
      transport = resolved.transport;
      fromEmail = resolved.settings.fromEmail ?? "";
      fromName = resolved.settings.fromName ?? "";
      replyTo = resolved.settings.replyTo ?? "";
    } catch (error) {
      res.status(400).json({ ok: false, error: "Email provider is not configured." });
      return;
    }
    const session = store.getSession(invite.sessionId);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    const webUrl = process.env.WEB_URL ?? "";
    const inviteUrl = webUrl ? `${webUrl}/discovery/invite/${token}` : `/discovery/invite/${token}`;
    const subject = `Reminder: ${session.name || "Discovery request"}`;
    const text = `${message ? `${message}\n\n` : ""}Open your discovery session: ${inviteUrl}`;
    const html = `<p>${message ? `${message}</p><p>` : ""}Open your discovery session: <a href="${inviteUrl}">${inviteUrl}</a></p>`;
    try {
      await transport.sendMail({
        to: invite.recipientEmail,
        subject,
        text,
        html,
        from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
        replyTo: replyTo || undefined,
      });
    } catch (error) {
      res.status(502).json({ ok: false, error: "Unable to send reminder email." });
      return;
    }
    store.recordInviteSent(invite.id);
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.reminder.sent",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: invite.sessionId, inviteId: invite.id, recipient: invite.recipientEmail },
    });
    res.json({ ok: true });
  });

  router.post("/invites/:id/revoke", context.guards.permission("discovery:invite"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Invite id is required" });
      return;
    }
    const invite = store.getInviteById(id);
    if (!invite) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.revokedAt) {
      res.status(409).json({ ok: false, error: "Invite already revoked" });
      return;
    }
    store.revokeInvite(invite.id);
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.invite.revoked",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: invite.sessionId, inviteId: invite.id, recipient: invite.recipientEmail },
    });
    res.json({ ok: true });
  });

  router.get("/sessions/:id/collaborators", context.guards.permission("discovery:invite"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const now = Date.now();
    const collaborators = store
      .listInvitesBySession(id)
      .filter((item) => Boolean(item.recipientEmail))
      .map((item) => {
        const expired = item.expiresAt ? new Date(item.expiresAt).getTime() < now : false;
        const status = item.revokedAt ? "revoked" : expired ? "expired" : item.verifiedAt ? "active" : "pending";
        const lastAccess = store.getLatestInviteAccessByInviteId(item.id);
        return {
          inviteId: item.id,
          email: item.recipientEmail,
          role: item.collaboratorRole ?? "collaborator",
          status,
          createdAt: item.createdAt,
          lastSentAt: item.lastSentAt,
          verifiedAt: item.verifiedAt,
          lastActiveAt: item.accessTokenLastUsedAt,
          lastAccessAt: lastAccess?.createdAt ?? null,
          lastAccessOutcome: lastAccess?.outcome ?? null,
          expiresAt: item.expiresAt,
          revokedAt: item.revokedAt,
        };
      });
    res.json({ ok: true, data: collaborators });
  });

  router.post("/sessions/:id/collaborators", context.guards.permission("discovery:invite"), async (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const role = normalizeCollaboratorRole(req.body?.role);
    const ttlDays = Number(req.body?.ttlDays ?? DEFAULT_INVITE_TTL_DAYS);
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    if (!email || !email.includes("@")) {
      res.status(400).json({ ok: false, error: "Valid collaborator email is required." });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const existing = store.findInviteBySessionEmail(id, email);
    if (
      existing &&
      !existing.revokedAt &&
      (!existing.expiresAt || new Date(existing.expiresAt).getTime() >= Date.now())
    ) {
      res.status(409).json({ ok: false, error: "Collaborator already invited." });
      return;
    }
    let transport: nodemailer.Transporter;
    let fromEmail = "";
    let fromName = "";
    let replyTo = "";
    try {
      const resolved = createEmailTransport(context.sqlitePath, emailDb);
      transport = resolved.transport;
      fromEmail = resolved.settings.fromEmail ?? "";
      fromName = resolved.settings.fromName ?? "";
      replyTo = resolved.settings.replyTo ?? "";
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "email_not_configured";
      const code = messageText.includes("email_not_configured") ? "email_not_configured" : "email_send_failed";
      res.status(400).json({ ok: false, error: "Email provider is not configured.", errorInfo: { code } });
      return;
    }
    const collaboratorToken = randomBytes(INVITE_TOKEN_BYTES).toString("hex");
    const collaboratorHash = hashToken(collaboratorToken);
    const collaboratorEncrypted = encryptInviteToken(collaboratorToken, context.sqlitePath);
    const expiresAt = Number.isFinite(ttlDays) && ttlDays > 0 ? new Date(Date.now() + ttlDays * 86400000).toISOString() : null;
    const user = req.authUser ? (req.authUser as AppUser) : null;
    const collaboratorInvite = store.createInvite(id, {
      tokenHash: collaboratorHash,
      tokenEncrypted: collaboratorEncrypted,
      createdByUserId: user?.id ?? null,
      collaboratorRole: role,
      expiresAt,
      recipientEmail: email,
      lastSentAt: null,
      sendCount: 0,
    });
    const webUrl = process.env.WEB_URL ?? "";
    const inviteUrl = webUrl ? `${webUrl}/discovery/invite/${collaboratorToken}` : `/discovery/invite/${collaboratorToken}`;
    const subject = `Discovery collaboration: ${session.name || "New session"}`;
    const text = `You have been invited to collaborate on a discovery session.\n\nOpen the session: ${inviteUrl}`;
    const html = `<p>You have been invited to collaborate on a discovery session.</p><p>Open the session: <a href="${inviteUrl}">${inviteUrl}</a></p>`;
    try {
      await transport.sendMail({
        to: email,
        subject,
        text,
        html,
        from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
        replyTo: replyTo || undefined,
      });
    } catch (error) {
      store.revokeInvite(collaboratorInvite.id);
      res.status(502).json({ ok: false, error: "Unable to send collaborator invite." });
      return;
    }
    store.recordInviteSent(collaboratorInvite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.collaborator.invited",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: {
        sessionId: id,
        inviteId: collaboratorInvite.id,
        email,
        role,
        expiresAt,
      },
    });
    res.status(201).json({
      ok: true,
      data: {
        inviteUrl,
        inviteId: collaboratorInvite.id,
        expiresAt,
        collaborator: {
          inviteId: collaboratorInvite.id,
          email,
          role,
          status: "pending",
          createdAt: collaboratorInvite.createdAt,
          lastSentAt: collaboratorInvite.lastSentAt,
          verifiedAt: collaboratorInvite.verifiedAt,
          lastActiveAt: collaboratorInvite.accessTokenLastUsedAt,
          lastAccessAt: null,
          lastAccessOutcome: null,
          expiresAt: collaboratorInvite.expiresAt,
          revokedAt: collaboratorInvite.revokedAt,
        },
      },
    });
  });

  router.patch("/sessions/:id/collaborators/:inviteId", context.guards.permission("discovery:invite"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const inviteId = String(req.params.inviteId ?? "").trim();
    const role = normalizeCollaboratorRole(req.body?.role);
    if (!id || !inviteId) {
      res.status(400).json({ ok: false, error: "Session id and invite id are required" });
      return;
    }
    if (role === "owner") {
      res.status(400).json({ ok: false, error: "Role updates cannot assign owner." });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const updated = store.updateInviteRole(inviteId, id, role);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Collaborator not found" });
      return;
    }
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.collaborator.role_updated",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, inviteId, email: updated.recipientEmail, role },
    });
    res.json({ ok: true, data: { inviteId: updated.id, role: updated.collaboratorRole } });
  });

  router.delete("/sessions/:id/collaborators/:inviteId", context.guards.permission("discovery:invite"), (req: any, res) => {
    const id = String(req.params.id ?? "").trim();
    const inviteId = String(req.params.inviteId ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Session id is required" });
      return;
    }
    const session = store.getSession(id);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const targetInvite = store.getInviteById(inviteId);
    if (!targetInvite || targetInvite.sessionId !== id) {
      res.status(404).json({ ok: false, error: "Collaborator not found" });
      return;
    }
    if ((targetInvite.collaboratorRole ?? "collaborator") === "owner") {
      res.status(409).json({ ok: false, error: "Owner cannot be revoked." });
      return;
    }
    store.revokeInvite(targetInvite.id);
    const user = req.authUser ? (req.authUser as AppUser) : null;
    auditStore.record({
      category: "admin",
      action: "discovery.collaborator.revoked",
      status: "success",
      actor: user,
      sourceIp: req.ip ?? "",
      payload: {
        sessionId: id,
        inviteId: targetInvite.id,
        email: targetInvite.recipientEmail ?? null,
        role: targetInvite.collaboratorRole ?? "collaborator",
      },
    });
    res.json({ ok: true });
  });

  router.get("/invite/:token", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    if (!token) {
      res.status(400).json({ ok: false, error: "Invite token is required" });
      return;
    }
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    const ip = req.ip ?? "";
    const userAgent = typeof req.header("user-agent") === "string" ? req.header("user-agent") : "";
    const windowStart = new Date(Date.now() - ACCESS_RATE_WINDOW_MS).toISOString();
    if (store.countRecentInviteAccess(tokenHash, windowStart) >= ACCESS_RATE_LIMIT) {
      const oldestAccess = store.getOldestRecentInviteAccess(tokenHash, windowStart);
      const retryAfterSeconds = oldestAccess
        ? Math.max(
            1,
            Math.ceil((new Date(oldestAccess).getTime() + ACCESS_RATE_WINDOW_MS - Date.now()) / 1000),
          )
        : Math.ceil(ACCESS_RATE_WINDOW_MS / 1000);
      store.logInviteAccess({ inviteId: invite.id, tokenHash, ip, userAgent, outcome: "rate_limited" });
      auditStore.record({
        category: "admin",
        action: "discovery.invite.access",
        status: "failure",
        actor: null,
        sourceIp: ip,
        payload: { inviteId: invite.id, outcome: "rate_limited", tokenHash, userAgent, retryAfterSeconds },
      });
      res.setHeader("Retry-After", retryAfterSeconds.toString());
      res
        .status(429)
        .json({ ok: false, error: "Too many requests", errorInfo: { code: "rate_limited", retryAfterSeconds } });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      store.logInviteAccess({ inviteId: invite.id, tokenHash, ip, userAgent, outcome: "expired" });
      auditStore.record({
        category: "admin",
        action: "discovery.invite.expired",
        status: "failure",
        actor: null,
        sourceIp: ip,
        payload: { inviteId: invite.id, outcome: "expired", tokenHash, userAgent },
      });
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      store.logInviteAccess({ inviteId: invite.id, tokenHash, ip, userAgent, outcome: "verification_required" });
      auditStore.record({
        category: "admin",
        action: "discovery.invite.access",
        status: "failure",
        actor: null,
        sourceIp: ip,
        payload: { inviteId: invite.id, outcome: "verification_required", tokenHash, userAgent },
      });
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      auditStore.record({
        category: "admin",
        action: "discovery.invite.access",
        status: "failure",
        actor: null,
        sourceIp: ip,
        payload: { inviteId: invite.id, outcome: "access_token_required", tokenHash, userAgent },
      });
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      auditStore.record({
        category: "admin",
        action: "discovery.invite.access",
        status: "failure",
        actor: null,
        sourceIp: ip,
        payload: { inviteId: invite.id, outcome: "access_token_expired", tokenHash, userAgent },
      });
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        auditStore.record({
          category: "admin",
          action: "discovery.invite.access",
          status: "failure",
          actor: null,
          sourceIp: ip,
          payload: { inviteId: invite.id, outcome: "access_token_idle", tokenHash, userAgent },
        });
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    store.touchInviteAccessToken(invite.id);
    const session = store.getSession(invite.sessionId);
    if (!session) {
      store.logInviteAccess({ inviteId: invite.id, tokenHash, ip, userAgent, outcome: "session_missing" });
      auditStore.record({
        category: "admin",
        action: "discovery.invite.access",
        status: "failure",
        actor: null,
        sourceIp: ip,
        payload: { inviteId: invite.id, outcome: "session_missing", tokenHash, userAgent },
      });
      res.json({
        ok: true,
        data: null,
        meta: {
          inviteId: invite.id,
          sessionId: invite.sessionId,
          recipientEmail: invite.recipientEmail,
          role: invite.collaboratorRole ?? "owner",
          expiresAt: invite.expiresAt,
          lastSentAt: invite.lastSentAt,
          verifiedAt: invite.verifiedAt,
          accessTokenExpiresAt: invite.accessTokenExpiresAt,
        },
      });
      return;
    }
    store.logInviteAccess({ inviteId: invite.id, tokenHash, ip, userAgent, outcome: "allowed" });
    auditStore.record({
      category: "admin",
      action: "discovery.invite.access",
      status: "success",
      actor: null,
      sourceIp: ip,
      payload: { inviteId: invite.id, outcome: "allowed", tokenHash, userAgent },
    });
    res.json({
      ok: true,
      data: session,
      meta: {
        inviteId: invite.id,
        sessionId: invite.sessionId,
        recipientEmail: invite.recipientEmail,
        role: invite.collaboratorRole ?? "owner",
        expiresAt: invite.expiresAt,
        lastSentAt: invite.lastSentAt,
        verifiedAt: invite.verifiedAt,
        accessTokenExpiresAt: invite.accessTokenExpiresAt,
      },
    });
  });

  router.post("/invite/:token/request-access", async (req, res) => {
    const token = String(req.params.token ?? "").trim();
    if (!token) {
      res.status(400).json({ ok: false, error: "Invite token is required" });
      return;
    }
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired" });
      return;
    }
    if (!invite.recipientEmail) {
      res.status(400).json({ ok: false, error: "Invite has no recipient email" });
      return;
    }
    let transport: nodemailer.Transporter;
    let fromEmail = "";
    let fromName = "";
    try {
      const resolved = createEmailTransport(context.sqlitePath, emailDb);
      transport = resolved.transport;
      fromEmail = resolved.settings.fromEmail ?? "";
      fromName = resolved.settings.fromName ?? "";
    } catch (error) {
      res.status(400).json({ ok: false, error: "Email provider is not configured." });
      return;
    }
    const { codeLength } = resolveVerificationPolicy(context);
    const code = generateVerificationCode(codeLength);
    const codeHash = hashVerificationCode(code);
    const codeEncrypted = encryptVerificationCode(code, context.sqlitePath);
    const expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL_MINUTES * 60000).toISOString();
    store.setInviteVerification(invite.id, { codeHash, codeEncrypted, expiresAt });
    const subject = "Your discovery access code";
    const text = `Your discovery access code is ${code}. It expires in ${VERIFICATION_CODE_TTL_MINUTES} minutes.`;
    const html = `<p>Your discovery access code is <strong>${code}</strong>. It expires in ${VERIFICATION_CODE_TTL_MINUTES} minutes.</p>`;
    try {
      await transport.sendMail({
        to: invite.recipientEmail,
        subject,
        text,
        html,
        from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
      });
    } catch (error) {
      res.status(502).json({ ok: false, error: "Unable to send verification code." });
      return;
    }
    store.logInviteAccess({
      inviteId: invite.id,
      tokenHash,
      ip: req.ip ?? "",
      userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
      outcome: "verification_sent",
    });
    res.json({ ok: true, data: { expiresAt } });
  });

  router.post("/invite/:token/verify", async (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!token || !code) {
      res.status(400).json({ ok: false, error: "Invite token and code are required" });
      return;
    }
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    const { maxAttempts, lockMinutes } = resolveVerificationPolicy(context);
    const lockWindowStart = new Date(Date.now() - lockMinutes * 60000).toISOString();
    const recentInvalidAttempts = store.countInviteAccessByInviteIdOutcome(
      invite.id,
      "verification_invalid",
      lockWindowStart,
    );
    if (recentInvalidAttempts >= maxAttempts) {
      store.logInviteAccess({
        inviteId: invite.id,
        tokenHash,
        ip: req.ip ?? "",
        userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
        outcome: "verification_locked",
      });
      const retryAfterSeconds = lockMinutes * 60;
      res.status(429).json({
        ok: false,
        error: "Too many attempts. Try again later.",
        errorInfo: { code: "verification_locked", retryAfterSeconds },
      });
      return;
    }
    if (!invite.verificationCodeHash || !invite.verificationExpiresAt) {
      store.logInviteAccess({
        inviteId: invite.id,
        tokenHash,
        ip: req.ip ?? "",
        userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
        outcome: "verification_missing",
      });
      res.status(400).json({ ok: false, error: "Verification code not requested" });
      return;
    }
    if (new Date(invite.verificationExpiresAt).getTime() < Date.now()) {
      store.logInviteAccess({
        inviteId: invite.id,
        tokenHash,
        ip: req.ip ?? "",
        userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
        outcome: "verification_expired",
      });
      res.status(410).json({ ok: false, error: "Verification code expired" });
      return;
    }
    if (hashVerificationCode(code) !== invite.verificationCodeHash) {
      store.logInviteAccess({
        inviteId: invite.id,
        tokenHash,
        ip: req.ip ?? "",
        userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
        outcome: "verification_invalid",
      });
      res.status(403).json({ ok: false, error: "Invalid verification code" });
      return;
    }
    store.markInviteVerified(invite.id);
    const accessToken = randomBytes(24).toString("hex");
    const accessTokenHash = hashAccessToken(accessToken);
    const accessTokenExpiresAt = new Date(Date.now() + ACCESS_TOKEN_TTL_MINUTES * 60000).toISOString();
    store.setInviteAccessToken(invite.id, { tokenHash: accessTokenHash, expiresAt: accessTokenExpiresAt });
    store.logInviteAccess({
      inviteId: invite.id,
      tokenHash,
      ip: req.ip ?? "",
      userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
      outcome: "verified",
    });
    auditStore.record({
      category: "admin",
      action: "discovery.invite.verified",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: { inviteId: invite.id, recipient: invite.recipientEmail, tokenHash },
    });
    res.json({ ok: true, data: { accessToken, expiresAt: accessTokenExpiresAt } });
  });

  router.post("/invite/:token/logout", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    if (!token) {
      res.status(400).json({ ok: false, error: "Invite token is required" });
      return;
    }
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }

    store.clearInviteAccessToken(invite.id);
    store.logInviteAccess({
      inviteId: invite.id,
      tokenHash,
      ip: req.ip ?? "",
      userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
      outcome: "logout",
    });
    auditStore.record({
      category: "admin",
      action: "discovery.invite.logout",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: { inviteId: invite.id, recipient: invite.recipientEmail, tokenHash },
    });
    res.json({ ok: true });
  });

  router.get("/invite/:token/collaborators", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    if ((invite.collaboratorRole ?? "collaborator") === "viewer") {
      res.status(403).json({ ok: false, error: "Viewer access cannot create comments." });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    store.touchInviteAccessToken(invite.id);
    const now = Date.now();
    const collaborators = store
      .listInvitesBySession(invite.sessionId)
      .filter((item) => Boolean(item.recipientEmail))
      .map((item) => {
        const expired = item.expiresAt ? new Date(item.expiresAt).getTime() < now : false;
        const status = item.revokedAt ? "revoked" : expired ? "expired" : item.verifiedAt ? "active" : "pending";
        const lastAccess = store.getLatestInviteAccessByInviteId(item.id);
        return {
          inviteId: item.id,
          email: item.recipientEmail,
          role: item.collaboratorRole ?? "collaborator",
          status,
          createdAt: item.createdAt,
          lastSentAt: item.lastSentAt,
          verifiedAt: item.verifiedAt,
          lastActiveAt: item.accessTokenLastUsedAt,
          lastAccessAt: lastAccess?.createdAt ?? null,
          lastAccessOutcome: lastAccess?.outcome ?? null,
          expiresAt: item.expiresAt,
          revokedAt: item.revokedAt,
        };
      });
    res.json({ ok: true, data: collaborators });
  });

  router.post("/invite/:token/collaborators", async (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    const session = store.getSession(invite.sessionId);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const inviterRole = invite.collaboratorRole ?? "collaborator";
    const canInvite =
      inviterRole === "owner" ||
      (inviterRole === "collaborator" && Boolean(session.collaboratorsCanInvite));
    if (!canInvite) {
      res.status(403).json({ ok: false, error: "Only the owner can invite collaborators." });
      return;
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const inviteRole = normalizeCollaboratorRole(req.body?.role);
    const ttlDays = Number(req.body?.ttlDays ?? DEFAULT_INVITE_TTL_DAYS);
    if (!email || !email.includes("@")) {
      res.status(400).json({ ok: false, error: "Valid collaborator email is required." });
      return;
    }
    const existing = store.findInviteBySessionEmail(invite.sessionId, email);
    if (
      existing &&
      !existing.revokedAt &&
      (!existing.expiresAt || new Date(existing.expiresAt).getTime() >= Date.now())
    ) {
      res.status(409).json({ ok: false, error: "Collaborator already invited." });
      return;
    }
    if (inviteRole === "owner" && inviterRole !== "owner") {
      // Only existing owners can promote owners; collaborators cannot.
      res.status(403).json({ ok: false, error: "Only owners can assign owner role." });
      return;
    }
    let transport: nodemailer.Transporter;
    let fromEmail = "";
    let fromName = "";
    let replyTo = "";
    try {
      const resolved = createEmailTransport(context.sqlitePath, emailDb);
      transport = resolved.transport;
      fromEmail = resolved.settings.fromEmail ?? "";
      fromName = resolved.settings.fromName ?? "";
      replyTo = resolved.settings.replyTo ?? "";
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "email_not_configured";
      const code = messageText.includes("email_not_configured") ? "email_not_configured" : "email_send_failed";
      res.status(400).json({ ok: false, error: "Email provider is not configured.", errorInfo: { code } });
      return;
    }
    const collaboratorToken = randomBytes(INVITE_TOKEN_BYTES).toString("hex");
    const collaboratorHash = hashToken(collaboratorToken);
    const collaboratorEncrypted = encryptInviteToken(collaboratorToken, context.sqlitePath);
    const expiresAt = Number.isFinite(ttlDays) && ttlDays > 0 ? new Date(Date.now() + ttlDays * 86400000).toISOString() : null;
    const collaboratorInvite = store.createInvite(invite.sessionId, {
      tokenHash: collaboratorHash,
      tokenEncrypted: collaboratorEncrypted,
      createdByUserId: null,
      createdByInviteId: invite.id,
      collaboratorRole: inviteRole,
      expiresAt,
      recipientEmail: email,
      lastSentAt: null,
      sendCount: 0,
    });
    const webUrl = process.env.WEB_URL ?? "";
    const inviteUrl = webUrl ? `${webUrl}/discovery/invite/${collaboratorToken}` : `/discovery/invite/${collaboratorToken}`;
    const subject = `Discovery collaboration: ${session.name || "New session"}`;
    const text = `You have been invited to collaborate on a discovery session.\n\nOpen the session: ${inviteUrl}`;
    const html = `<p>You have been invited to collaborate on a discovery session.</p><p>Open the session: <a href="${inviteUrl}">${inviteUrl}</a></p>`;
    try {
      await transport.sendMail({
        to: email,
        subject,
        text,
        html,
        from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
        replyTo: replyTo || undefined,
      });
    } catch (error) {
      store.revokeInvite(collaboratorInvite.id);
      res.status(502).json({ ok: false, error: "Unable to send collaborator invite." });
      return;
    }
    store.recordInviteSent(collaboratorInvite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.collaborator.invited",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: {
        sessionId: invite.sessionId,
        inviteId: collaboratorInvite.id,
        invitedBy: invite.recipientEmail ?? "client",
        email,
        role,
        expiresAt,
      },
    });
    res.status(201).json({
      ok: true,
      data: {
        inviteUrl,
        inviteId: collaboratorInvite.id,
        expiresAt,
        collaborator: {
          inviteId: collaboratorInvite.id,
          email,
          role,
          status: "pending",
          createdAt: collaboratorInvite.createdAt,
          lastSentAt: collaboratorInvite.lastSentAt,
          verifiedAt: collaboratorInvite.verifiedAt,
          lastActiveAt: collaboratorInvite.accessTokenLastUsedAt,
          lastAccessAt: null,
          lastAccessOutcome: null,
          expiresAt: collaboratorInvite.expiresAt,
          revokedAt: collaboratorInvite.revokedAt,
        },
      },
    });
  });

  router.patch("/invite/:token/collaborators/:inviteId", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const inviteId = String(req.params.inviteId ?? "").trim();
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    if ((invite.collaboratorRole ?? "owner") !== "owner") {
      res.status(403).json({ ok: false, error: "Only the owner can update roles." });
      return;
    }
    const role = normalizeCollaboratorRole(req.body?.role);
    if (role === "owner") {
      res.status(400).json({ ok: false, error: "Role updates cannot assign owner." });
      return;
    }
    const updated = store.updateInviteRole(inviteId, invite.sessionId, role);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Collaborator not found" });
      return;
    }
    store.touchInviteAccessToken(invite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.collaborator.role_updated",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: {
        sessionId: invite.sessionId,
        inviteId,
        email: updated.recipientEmail,
        role,
        updatedBy: invite.recipientEmail ?? "client",
      },
    });
    res.json({ ok: true, data: { inviteId: updated.id, role: updated.collaboratorRole } });
  });

  router.delete("/invite/:token/collaborators/:inviteId", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const inviteId = String(req.params.inviteId ?? "").trim();
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    if ((invite.collaboratorRole ?? "owner") !== "owner") {
      res.status(403).json({ ok: false, error: "Only the owner can revoke collaborators." });
      return;
    }
    const targetInvite = store.getInviteById(inviteId);
    if (!targetInvite || targetInvite.sessionId !== invite.sessionId) {
      res.status(404).json({ ok: false, error: "Collaborator not found" });
      return;
    }
    if ((targetInvite.collaboratorRole ?? "collaborator") === "owner") {
      res.status(409).json({ ok: false, error: "Owner cannot be revoked." });
      return;
    }
    store.revokeInvite(targetInvite.id);
    store.touchInviteAccessToken(invite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.collaborator.revoked",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: {
        sessionId: invite.sessionId,
        inviteId: targetInvite.id,
        revokedBy: invite.recipientEmail ?? "client",
        email: targetInvite.recipientEmail ?? null,
        role: targetInvite.collaboratorRole ?? "collaborator",
      },
    });
    res.json({ ok: true });
  });

  router.post("/invite/:token/refresh", async (req, res) => {
    const token = String(req.params.token ?? "").trim();
    if (!token) {
      res.status(400).json({ ok: false, error: "Invite token is required" });
      return;
    }
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (!invite.recipientEmail) {
      res.status(400).json({ ok: false, error: "Invite has no recipient email" });
      return;
    }
    if (!invite.expiresAt || new Date(invite.expiresAt).getTime() >= Date.now()) {
      res.status(409).json({ ok: false, error: "Invite is still active" });
      return;
    }
    store.logInviteAccess({
      inviteId: invite.id,
      tokenHash,
      ip: req.ip ?? "",
      userAgent: typeof req.header("user-agent") === "string" ? req.header("user-agent") : "",
      outcome: "refresh_requested",
    });
    let transport: nodemailer.Transporter;
    let fromEmail = "";
    let fromName = "";
    let replyTo = "";
    try {
      const resolved = createEmailTransport(context.sqlitePath, emailDb);
      transport = resolved.transport;
      fromEmail = resolved.settings.fromEmail ?? "";
      fromName = resolved.settings.fromName ?? "";
      replyTo = resolved.settings.replyTo ?? "";
    } catch (error) {
      res.status(400).json({ ok: false, error: "Email provider is not configured." });
      return;
    }
    const session = store.getSession(invite.sessionId);
    if (!session) {
      res.status(404).json({ ok: false, error: "Session not found" });
      return;
    }
    const newToken = randomBytes(INVITE_TOKEN_BYTES).toString("hex");
    const newTokenHash = hashToken(newToken);
    const newTokenEncrypted = encryptInviteToken(newToken, context.sqlitePath);
    const ttlMs =
      invite.expiresAt && invite.createdAt
        ? Math.max(new Date(invite.expiresAt).getTime() - new Date(invite.createdAt).getTime(), 0)
        : DEFAULT_INVITE_TTL_DAYS * 86400000;
    const expiresAt = new Date(Date.now() + Math.max(ttlMs, 86400000)).toISOString();
    const newInvite = store.createInvite(invite.sessionId, {
      tokenHash: newTokenHash,
      tokenEncrypted: newTokenEncrypted,
      createdByUserId: invite.createdByUserId ?? null,
      createdByInviteId: invite.createdByInviteId ?? null,
      collaboratorRole: invite.collaboratorRole ?? "owner",
      expiresAt,
      recipientEmail: invite.recipientEmail,
      lastSentAt: null,
      sendCount: 0,
    });
    const webUrl = process.env.WEB_URL ?? "";
    const inviteUrl = webUrl ? `${webUrl}/discovery/invite/${newToken}` : `/discovery/invite/${newToken}`;
    const subject = `New link: ${session.name || "Discovery request"}`;
    const text = `Your previous discovery link expired. Open the new link: ${inviteUrl}`;
    const html = `<p>Your previous discovery link expired. Open the new link: <a href="${inviteUrl}">${inviteUrl}</a></p>`;
    try {
      await transport.sendMail({
        to: invite.recipientEmail,
        subject,
        text,
        html,
        from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
        replyTo: replyTo || undefined,
      });
    } catch (error) {
      store.revokeInvite(newInvite.id);
      auditStore.record({
        category: "admin",
        action: "discovery.invite.revoked",
        status: "success",
        actor: null,
        sourceIp: req.ip ?? "",
        payload: {
          sessionId: invite.sessionId,
          inviteId: newInvite.id,
          recipient: invite.recipientEmail,
          reason: "refresh_send_failed",
        },
      });
      res.status(502).json({ ok: false, error: "Unable to send refreshed invite." });
      return;
    }
    store.recordInviteSent(newInvite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.invite.refreshed",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: { sessionId: invite.sessionId, inviteId: newInvite.id, recipient: invite.recipientEmail },
    });
    res.json({ ok: true });
  });

  router.put("/invite/:token/sessions/:id", (req: any, res) => {
    const token = String(req.params.token ?? "").trim();
    const id = String(req.params.id ?? "").trim();
    if (!token || !id) {
      res.status(400).json({ ok: false, error: "Invite token and session id are required" });
      return;
    }
    const tokenHash = hashToken(token);
    const invite = store.getInviteByToken(tokenHash);
    if (!invite || invite.revokedAt || invite.sessionId !== id) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired" });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    const existing = store.getSession(id);
    if (!existing) {
      const runtimeConfig = context.resolveRuntimeConfig?.();
      const allowClientSessionCreation = runtimeConfig?.discovery?.allowClientSessionCreation ?? false;
      if (!allowClientSessionCreation) {
        const ip = req.ip ?? "";
        const userAgent = typeof req.header("user-agent") === "string" ? req.header("user-agent") : "";
        store.logInviteAccess({ inviteId: invite.id, tokenHash, ip, userAgent, outcome: "session_creation_disabled" });
        auditStore.record({
          category: "admin",
          action: "discovery.invite.session_create",
          status: "failure",
          actor: null,
          sourceIp: ip,
          payload: {
            inviteId: invite.id,
            sessionId: invite.sessionId,
            outcome: "session_creation_disabled",
            tokenHash,
            userAgent,
          },
        });
        res.status(403).json({
          ok: false,
          error: "Session creation disabled",
          errorInfo: { code: "session_creation_disabled" },
        });
        return;
      }
    }
    store.touchInviteAccessToken(invite.id);
    const payloadSize = Buffer.byteLength(JSON.stringify(req.body ?? {}), "utf8");
    if (payloadSize > MAX_PAYLOAD_BYTES) {
      res.status(413).json({ ok: false, error: "Payload too large" });
      return;
    }
    const parsed = parsePayload({ ...req.body, id });
    const saved = store.upsertSession(parsed, existing?.updatedByUserId ?? null);
    res.json({ ok: true, data: saved });
  });

  router.get("/invite/:token/sessions/:id/comments", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const id = String(req.params.id ?? "").trim();
    if (!token || !id) {
      res.status(400).json({ ok: false, error: "Invite token and session id are required" });
      return;
    }
    const invite = store.getInviteByToken(hashToken(token));
    if (!invite || invite.revokedAt || invite.sessionId !== id) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired" });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    store.touchInviteAccessToken(invite.id);
    res.json({ data: store.listComments(id) });
  });

  router.post("/invite/:token/sessions/:id/comments", (req: any, res) => {
    const token = String(req.params.token ?? "").trim();
    const id = String(req.params.id ?? "").trim();
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    const targetTypeRaw = typeof req.body?.targetType === "string" ? req.body.targetType.trim() : "session";
    const targetType =
      targetTypeRaw === "step" || targetTypeRaw === "decision" || targetTypeRaw === "trigger"
        ? targetTypeRaw
        : "session";
    const targetId = typeof req.body?.targetId === "string" ? req.body.targetId.trim() : null;
    const parentId = typeof req.body?.parentId === "string" ? req.body.parentId.trim() : null;
    if (!token || !id) {
      res.status(400).json({ ok: false, error: "Invite token and session id are required" });
      return;
    }
    if (!body) {
      res.status(400).json({ ok: false, error: "Comment body is required" });
      return;
    }
    if (body.length > MAX_COMMENT_LENGTH) {
      res.status(413).json({ ok: false, error: "Comment too long" });
      return;
    }
    const invite = store.getInviteByToken(hashToken(token));
    if (!invite || invite.revokedAt || invite.sessionId !== id) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired" });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    store.touchInviteAccessToken(invite.id);
    const comment = store.createComment(id, {
      body,
      author: null,
      authorEmail: invite.recipientEmail,
      targetType,
      targetId: targetId || null,
      parentId: parentId || null,
    });
    auditStore.record({
      category: "admin",
      action: "discovery.comment.created",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, commentId: comment.id, targetType, targetId, parentId },
    });
    res.status(201).json({ ok: true, data: comment });
  });

  router.patch("/invite/:token/sessions/:id/comments/:commentId", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const id = String(req.params.id ?? "").trim();
    const commentId = String(req.params.commentId ?? "").trim();
    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!token || !id || !commentId) {
      res.status(400).json({ ok: false, error: "Invite token, session id, and comment id are required" });
      return;
    }
    if (!body) {
      res.status(400).json({ ok: false, error: "Comment body is required" });
      return;
    }
    if (body.length > MAX_COMMENT_LENGTH) {
      res.status(413).json({ ok: false, error: "Comment too long" });
      return;
    }
    const invite = store.getInviteByToken(hashToken(token));
    if (!invite || invite.revokedAt || invite.sessionId !== id) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    if ((invite.collaboratorRole ?? "collaborator") === "viewer") {
      res.status(403).json({ ok: false, error: "Viewer access cannot edit comments." });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    const updated = store.updateComment(commentId, id, body);
    if (!updated) {
      res.status(404).json({ ok: false, error: "Comment not found" });
      return;
    }
    store.touchInviteAccessToken(invite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.comment.updated",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, commentId, targetType: updated.targetType, targetId: updated.targetId },
    });
    res.json({ ok: true, data: updated });
  });

  router.delete("/invite/:token/sessions/:id/comments/:commentId", (req, res) => {
    const token = String(req.params.token ?? "").trim();
    const id = String(req.params.id ?? "").trim();
    const commentId = String(req.params.commentId ?? "").trim();
    if (!token || !id || !commentId) {
      res.status(400).json({ ok: false, error: "Invite token, session id, and comment id are required" });
      return;
    }
    const invite = store.getInviteByToken(hashToken(token));
    if (!invite || invite.revokedAt || invite.sessionId !== id) {
      res.status(404).json({ ok: false, error: "Invite not found" });
      return;
    }
    if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
      res.status(410).json({ ok: false, error: "Invite expired", errorInfo: { code: "invite_expired" } });
      return;
    }
    if (!invite.verifiedAt) {
      res.status(403).json({ ok: false, error: "Verification required", errorInfo: { code: "verification_required" } });
      return;
    }
    if ((invite.collaboratorRole ?? "collaborator") === "viewer") {
      res.status(403).json({ ok: false, error: "Viewer access cannot delete comments." });
      return;
    }
    const accessHeader = typeof req.header("x-discovery-access-token") === "string" ? req.header("x-discovery-access-token") : "";
    const accessTokenHash = accessHeader ? hashAccessToken(accessHeader) : "";
    if (!accessTokenHash || accessTokenHash !== invite.accessTokenHash) {
      res.status(403).json({ ok: false, error: "Access token required", errorInfo: { code: "access_token_required" } });
      return;
    }
    if (invite.accessTokenExpiresAt && new Date(invite.accessTokenExpiresAt).getTime() < Date.now()) {
      res.status(403).json({ ok: false, error: "Access token expired", errorInfo: { code: "access_token_expired" } });
      return;
    }
    if (invite.accessTokenLastUsedAt) {
      const idleLimit = new Date(invite.accessTokenLastUsedAt).getTime() + ACCESS_TOKEN_IDLE_MINUTES * 60000;
      if (Date.now() > idleLimit) {
        res.status(403).json({ ok: false, error: "Session locked", errorInfo: { code: "access_token_idle" } });
        return;
      }
    }
    const deleted = store.deleteComment(commentId, id);
    if (!deleted) {
      res.status(404).json({ ok: false, error: "Comment not found" });
      return;
    }
    store.touchInviteAccessToken(invite.id);
    auditStore.record({
      category: "admin",
      action: "discovery.comment.deleted",
      status: "success",
      actor: null,
      sourceIp: req.ip ?? "",
      payload: { sessionId: id, commentId, targetType: deleted.targetType, targetId: deleted.targetId },
    });
    res.json({ ok: true });
  });

  return router;
};

export const discoveryStudioApiPlugin: ApiPluginDefinition = {
  id: "discovery-studio",
  mountPath: "/plugin/discovery-studio",
  register: (app, context) => {
    app.use("/plugin/discovery-studio", buildRouter(context));
  },
};
