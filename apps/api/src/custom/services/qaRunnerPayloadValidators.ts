import { asArray, asPriority, asRecord, asString, asTestType } from "./qaRunnerPrimitives";

type QaCaseStatus = "not_started" | "in_progress" | "passed" | "failed" | "blocked";
type QaRunMode = "manual" | "ai";
type QaTestType = "ui_functional" | "visual_regression" | "accessibility" | "integration_e2e" | "security";
type QaAutomationStrategy = "continuous_fix" | "alert_only";

export interface QaRunCreatePayload {
  suiteId: string;
  mode?: QaRunMode;
}

export interface QaCaseUpdatePayload {
  status?: QaCaseStatus;
  notes?: string;
  failureReason?: string;
  testerName?: string;
  markDone?: boolean;
}

export interface QaFinalizeRunPayload {
  testerName?: string;
  notes?: string;
}

export interface QaStepUpdatePayload {
  checked: boolean;
  failureReason?: string;
}

export interface QaEvidencePayload {
  type: string;
  label: string;
  ref: string;
}

export interface QaGeneratePayload {
  prompt: string;
  testTypes?: QaTestType[];
  context?: {
    pluginIds?: string[];
    routes?: string[];
  };
}

export interface QaTestsLoadPayload {
  generationJobId: string;
  runId?: string;
}

export interface QaAiPreparePayload {
  generationJobId: string;
  testTypes?: QaTestType[];
}

export interface QaAiExecutePayload {
  executionJobId?: string;
}

export interface QaPlaywrightImportPayload {
  executionJobId?: string;
  status?: "queued" | "running" | "completed" | "failed" | "cancelled";
  playwrightCommand?: string;
  reportRef?: string;
  traceRef?: string;
  videoRef?: string;
  error?: string;
  startedAt?: string;
  completedAt?: string;
}

export interface QaLoadExistingTestsPayload {
  source?: "playwright";
  testTypes?: QaTestType[];
  tags?: string[];
  testDir?: string;
}

export interface QaIntelligentReviewPayload {
  generationJobId: string;
  maxSuggestions?: number;
}

export interface QaIntelligentFixesPayload {
  generationJobId: string;
  maxProposals?: number;
}

export interface QaApplyIntelligentFixPayload {
  generationJobId: string;
  proposalId: string;
}

export type QaRetestIntelligentFixPayload = QaApplyIntelligentFixPayload;

export interface QaAutomationRunPayload {
  generationJobId: string;
  strategy: QaAutomationStrategy;
  maxIterations?: number;
}

export interface QaSuiteLifecyclePayload {
  fileName?: string;
  reason?: string;
}

export interface QaSuiteCreatePayload {
  name: string;
  description?: string;
  status?: "active" | "inactive";
}

export interface QaSuiteUpdatePayload {
  name?: string;
  description?: string;
  status?: "active" | "inactive";
}

export interface QaCaseStepInputPayload {
  text: string;
  expectedStepResult?: string;
}

export interface QaCaseCreatePayload {
  suiteId: string;
  title: string;
  useCase: string;
  expectedResult: string;
  priority?: "low" | "medium" | "high" | "critical";
  tags?: string[];
  playwrightMap?: Record<string, unknown>;
  orderIndex?: number;
  steps?: QaCaseStepInputPayload[];
}

export interface QaCaseUpdatePayloadAdmin {
  title?: string;
  useCase?: string;
  expectedResult?: string;
  priority?: "low" | "medium" | "high" | "critical";
  tags?: string[];
  orderIndex?: number;
  steps?: QaCaseStepInputPayload[];
}

export interface QaCaseMappingPayload {
  playwrightMap: Record<string, unknown>;
}

export const isQaRunCreatePayload = (value: unknown): value is QaRunCreatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const suiteId = asString(record.suiteId).trim();
  if (!suiteId) {
    return false;
  }
  const mode = record.mode;
  if (mode !== undefined && mode !== "manual" && mode !== "ai") {
    return false;
  }
  return true;
};

export const isQaCaseUpdatePayload = (value: unknown): value is QaCaseUpdatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (
    record.status !== undefined &&
    record.status !== "not_started" &&
    record.status !== "in_progress" &&
    record.status !== "passed" &&
    record.status !== "failed" &&
    record.status !== "blocked"
  ) {
    return false;
  }
  if (record.notes !== undefined && typeof record.notes !== "string") {
    return false;
  }
  if (record.failureReason !== undefined && typeof record.failureReason !== "string") {
    return false;
  }
  if (record.testerName !== undefined && typeof record.testerName !== "string") {
    return false;
  }
  if (record.markDone !== undefined && typeof record.markDone !== "boolean") {
    return false;
  }
  return true;
};

export const isQaFinalizeRunPayload = (value: unknown): value is QaFinalizeRunPayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.testerName !== undefined && typeof record.testerName !== "string") {
    return false;
  }
  if (record.notes !== undefined && typeof record.notes !== "string") {
    return false;
  }
  return true;
};

export const isQaStepUpdatePayload = (value: unknown): value is QaStepUpdatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (typeof record.checked !== "boolean") {
    return false;
  }
  if (record.failureReason !== undefined && typeof record.failureReason !== "string") {
    return false;
  }
  return true;
};

export const isQaEvidencePayload = (value: unknown): value is QaEvidencePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const type = asString(record.type).trim();
  const label = asString(record.label).trim();
  const ref = asString(record.ref).trim();
  return Boolean(type && label && ref);
};

export const isQaSuiteLifecyclePayload = (value: unknown): value is QaSuiteLifecyclePayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.fileName !== undefined && typeof record.fileName !== "string") {
    return false;
  }
  if (record.reason !== undefined && typeof record.reason !== "string") {
    return false;
  }
  return true;
};

export const isQaSuiteCreatePayload = (value: unknown): value is QaSuiteCreatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const name = asString(record.name).trim();
  if (!name) {
    return false;
  }
  if (record.description !== undefined && typeof record.description !== "string") {
    return false;
  }
  if (record.status !== undefined && record.status !== "active" && record.status !== "inactive") {
    return false;
  }
  return true;
};

export const isQaSuiteUpdatePayload = (value: unknown): value is QaSuiteUpdatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.name !== undefined && typeof record.name !== "string") {
    return false;
  }
  if (record.description !== undefined && typeof record.description !== "string") {
    return false;
  }
  if (record.status !== undefined && record.status !== "active" && record.status !== "inactive") {
    return false;
  }
  return true;
};

export const isQaCaseStepInputPayload = (value: unknown): value is QaCaseStepInputPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const text = asString(record.text).trim();
  if (!text) {
    return false;
  }
  if (record.expectedStepResult !== undefined && typeof record.expectedStepResult !== "string") {
    return false;
  }
  return true;
};

export const isQaCaseCreatePayloadAdmin = (value: unknown): value is QaCaseCreatePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const suiteId = asString(record.suiteId).trim();
  const title = asString(record.title).trim();
  const useCase = asString(record.useCase).trim();
  const expectedResult = asString(record.expectedResult).trim();
  if (!suiteId || !title || !useCase || !expectedResult) {
    return false;
  }
  if (record.priority !== undefined && asPriority(record.priority) !== record.priority) {
    return false;
  }
  if (record.tags !== undefined && !asArray(record.tags).every((item) => typeof item === "string")) {
    return false;
  }
  if (record.playwrightMap !== undefined && !asRecord(record.playwrightMap)) {
    return false;
  }
  if (record.orderIndex !== undefined) {
    const parsed = Number(record.orderIndex);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return false;
    }
  }
  if (record.steps !== undefined && !asArray(record.steps).every((item) => isQaCaseStepInputPayload(item))) {
    return false;
  }
  return true;
};

export const isQaCaseUpdatePayloadAdmin = (value: unknown): value is QaCaseUpdatePayloadAdmin => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.title !== undefined && typeof record.title !== "string") {
    return false;
  }
  if (record.useCase !== undefined && typeof record.useCase !== "string") {
    return false;
  }
  if (record.expectedResult !== undefined && typeof record.expectedResult !== "string") {
    return false;
  }
  if (record.priority !== undefined && asPriority(record.priority) !== record.priority) {
    return false;
  }
  if (record.tags !== undefined && !asArray(record.tags).every((item) => typeof item === "string")) {
    return false;
  }
  if (record.orderIndex !== undefined) {
    const parsed = Number(record.orderIndex);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return false;
    }
  }
  if (record.steps !== undefined && !asArray(record.steps).every((item) => isQaCaseStepInputPayload(item))) {
    return false;
  }
  return true;
};

export const isQaCaseMappingPayload = (value: unknown): value is QaCaseMappingPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  return Boolean(asRecord(record.playwrightMap));
};

export const isQaGeneratePayload = (value: unknown): value is QaGeneratePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const prompt = asString(record.prompt).trim();
  if (!prompt) {
    return false;
  }
  const context = record.context;
  if (record.testTypes !== undefined && !asArray(record.testTypes).every((item) => asTestType(item) !== null)) {
    return false;
  }
  if (context === undefined) {
    return true;
  }
  const contextRecord = asRecord(context);
  if (!contextRecord) {
    return false;
  }
  if (contextRecord.pluginIds !== undefined && !asArray(contextRecord.pluginIds).every((item) => typeof item === "string")) {
    return false;
  }
  if (contextRecord.routes !== undefined && !asArray(contextRecord.routes).every((item) => typeof item === "string")) {
    return false;
  }
  return true;
};

export const isQaTestsLoadPayload = (value: unknown): value is QaTestsLoadPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.runId !== undefined && typeof record.runId !== "string") {
    return false;
  }
  return true;
};

export const isQaAiPreparePayload = (value: unknown): value is QaAiPreparePayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.testTypes !== undefined && !asArray(record.testTypes).every((item) => asTestType(item) !== null)) {
    return false;
  }
  return true;
};

export const isQaAiExecutePayload = (value: unknown): value is QaAiExecutePayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.executionJobId !== undefined && typeof record.executionJobId !== "string") {
    return false;
  }
  return true;
};

export const isQaPlaywrightImportPayload = (value: unknown): value is QaPlaywrightImportPayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.executionJobId !== undefined && typeof record.executionJobId !== "string") {
    return false;
  }
  if (
    record.status !== undefined &&
    record.status !== "queued" &&
    record.status !== "running" &&
    record.status !== "completed" &&
    record.status !== "failed" &&
    record.status !== "cancelled"
  ) {
    return false;
  }
  if (record.playwrightCommand !== undefined && typeof record.playwrightCommand !== "string") {
    return false;
  }
  if (record.reportRef !== undefined && typeof record.reportRef !== "string") {
    return false;
  }
  if (record.traceRef !== undefined && typeof record.traceRef !== "string") {
    return false;
  }
  if (record.videoRef !== undefined && typeof record.videoRef !== "string") {
    return false;
  }
  if (record.error !== undefined && typeof record.error !== "string") {
    return false;
  }
  if (record.startedAt !== undefined && typeof record.startedAt !== "string") {
    return false;
  }
  if (record.completedAt !== undefined && typeof record.completedAt !== "string") {
    return false;
  }
  return true;
};

export const isQaLoadExistingTestsPayload = (value: unknown): value is QaLoadExistingTestsPayload => {
  if (value === undefined || value === null) {
    return true;
  }
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  if (record.source !== undefined && record.source !== "playwright") {
    return false;
  }
  if (record.testDir !== undefined && typeof record.testDir !== "string") {
    return false;
  }
  if (record.tags !== undefined && !asArray(record.tags).every((item) => typeof item === "string")) {
    return false;
  }
  if (record.testTypes !== undefined && !asArray(record.testTypes).every((item) => asTestType(item) !== null)) {
    return false;
  }
  return true;
};

export const isQaIntelligentReviewPayload = (value: unknown): value is QaIntelligentReviewPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.maxSuggestions !== undefined) {
    const parsed = Number(record.maxSuggestions);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return false;
    }
  }
  return true;
};

export const isQaIntelligentFixesPayload = (value: unknown): value is QaIntelligentFixesPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.maxProposals !== undefined) {
    const parsed = Number(record.maxProposals);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return false;
    }
  }
  return true;
};

export const isQaApplyIntelligentFixPayload = (value: unknown): value is QaApplyIntelligentFixPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  const proposalId = asString(record.proposalId).trim();
  return Boolean(generationJobId && proposalId);
};

export const isQaRetestIntelligentFixPayload = (value: unknown): value is QaRetestIntelligentFixPayload =>
  isQaApplyIntelligentFixPayload(value);

export const isQaAutomationRunPayload = (value: unknown): value is QaAutomationRunPayload => {
  const record = asRecord(value);
  if (!record) {
    return false;
  }
  const generationJobId = asString(record.generationJobId).trim();
  if (!generationJobId) {
    return false;
  }
  if (record.strategy !== "continuous_fix" && record.strategy !== "alert_only") {
    return false;
  }
  if (record.maxIterations !== undefined) {
    const parsed = Number(record.maxIterations);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return false;
    }
  }
  return true;
};
