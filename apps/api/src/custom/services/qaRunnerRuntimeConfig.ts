import path from "node:path";

export interface QaRunnerRuntimeEnvConfig {
  enabled: boolean;
  aiEnabled: boolean;
  playwrightExecutionMode: "stub" | "shell";
  playwrightUiEnabled: boolean;
  playwrightUiUrl: string;
  playwrightTimeoutMs: number;
  workspaceRoot?: string;
  casesRoot?: string;
  e2eBaseUrl: string;
  e2eApiUrl: string;
  credentialsSource: string;
  pomRuleMode: "off" | "warn" | "strict";
  pomDirectLocatorThreshold: number;
  evidenceStorageMode: "metadata_only";
  executionIsolationMode: "local_worker";
  qaDataScopeMode: "global";
  manualReportWebhookEnabled: boolean;
  manualReportWebhookEventName: string;
  scheduleAlertOnlyEnabled: boolean;
  scheduleAlertOnlyIntervalMs: number;
  scheduleAlertOnlyMaxIterations: number;
  scheduleAlertOnlyActorId: string;
}

export const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

export const asPositiveInteger = (value: string | undefined, fallback: number): number => {
  if (!value) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
};

export const asExecutionMode = (value: string | undefined): "stub" | "shell" => {
  const normalized = (value ?? "").trim().toLowerCase();
  return normalized === "shell" ? "shell" : "stub";
};

export const asPomRuleMode = (value: string | undefined): "off" | "warn" | "strict" => {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "strict") {
    return "strict";
  }
  if (normalized === "off") {
    return "off";
  }
  return "warn";
};

export const asEvidenceStorageMode = (_value: string | undefined): "metadata_only" => "metadata_only";
export const asExecutionIsolationMode = (_value: string | undefined): "local_worker" => "local_worker";
export const asQaDataScopeMode = (_value: string | undefined): "global" => "global";

export const buildE2eUiTestCommand = (workspaceRoot: string, grepPattern?: string): string => {
  const e2eUiRoot = path.join(workspaceRoot, "e2e/ui");
  const escapedRoot = JSON.stringify(e2eUiRoot);
  const configArg = "--config=playwright.config.ts";
  if (grepPattern && grepPattern.trim()) {
    const escaped = grepPattern.replace(/"/g, '\\"');
    return `npm --prefix ${escapedRoot} run test -- ${configArg} --grep="${escaped}"`;
  }
  return `npm --prefix ${escapedRoot} run test -- ${configArg}`;
};

export const buildE2eUiSingleSpecCommand = (workspaceRoot: string, specPath: string): string => {
  const e2eUiRoot = path.join(workspaceRoot, "e2e/ui");
  const escapedRoot = JSON.stringify(e2eUiRoot);
  const escapedSpec = specPath.replace(/"/g, '\\"');
  return `npm --prefix ${escapedRoot} run test -- --config=playwright.config.ts "${escapedSpec}"`;
};

const asTrimmedStringOrUndefined = (value: string | undefined): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const normalized = value.trim();
  return normalized || undefined;
};

export const readQaRunnerRuntimeConfig = (env: NodeJS.ProcessEnv): QaRunnerRuntimeEnvConfig => {
  const e2eWebPort = asPositiveInteger(env.E2E_WEB_PORT, 4173);
  const e2eApiPort = asPositiveInteger(env.E2E_API_PORT, 4301);
  const e2eBaseUrl = asTrimmedStringOrUndefined(env.BASE_URL) ?? `http://localhost:${e2eWebPort}`;
  const e2eApiUrl = asTrimmedStringOrUndefined(env.E2E_API_URL) ?? `http://localhost:${e2eApiPort}`;
  const credentialsSource =
    `env:${asTrimmedStringOrUndefined(env.QA_RUNNER_E2E_EMAIL_ENV) ?? "E2E_EMAIL"}/` +
    `${asTrimmedStringOrUndefined(env.QA_RUNNER_E2E_PASSWORD_ENV) ?? "E2E_PASSWORD"}`;
  const playwrightUiUrl = asTrimmedStringOrUndefined(env.QA_RUNNER_PLAYWRIGHT_UI_URL) ?? "http://127.0.0.1:9323";
  return {
    enabled: asBoolean(env.QA_RUNNER_ENABLED, true),
    aiEnabled: asBoolean(env.QA_RUNNER_AI_ENABLED, true),
    playwrightExecutionMode: asExecutionMode(env.QA_RUNNER_PLAYWRIGHT_EXECUTION_MODE),
    playwrightUiEnabled: asBoolean(env.QA_RUNNER_PLAYWRIGHT_UI_ENABLED, true),
    playwrightUiUrl,
    playwrightTimeoutMs: asPositiveInteger(env.QA_RUNNER_PLAYWRIGHT_TIMEOUT_MS, 120000),
    workspaceRoot: asTrimmedStringOrUndefined(env.QA_RUNNER_WORKSPACE_ROOT),
    casesRoot: asTrimmedStringOrUndefined(env.QA_RUNNER_CASES_DIR),
    e2eBaseUrl,
    e2eApiUrl,
    credentialsSource,
    pomRuleMode: asPomRuleMode(env.QA_RUNNER_POM_RULE_MODE),
    pomDirectLocatorThreshold: asPositiveInteger(env.QA_RUNNER_POM_DIRECT_LOCATOR_THRESHOLD, 8),
    evidenceStorageMode: asEvidenceStorageMode(env.QA_RUNNER_EVIDENCE_STORAGE_MODE),
    executionIsolationMode: asExecutionIsolationMode(env.QA_RUNNER_EXECUTION_ISOLATION_MODE),
    qaDataScopeMode: asQaDataScopeMode(env.QA_RUNNER_DATA_SCOPE_MODE),
    manualReportWebhookEnabled: asBoolean(env.QA_RUNNER_MANUAL_REPORT_WEBHOOK_ENABLED, false),
    manualReportWebhookEventName: asTrimmedStringOrUndefined(env.QA_RUNNER_MANUAL_REPORT_WEBHOOK_EVENT)
      ?? "qa.manual.report.ready",
    scheduleAlertOnlyEnabled: asBoolean(env.QA_RUNNER_SCHEDULE_ALERT_ONLY_ENABLED, false),
    scheduleAlertOnlyIntervalMs: asPositiveInteger(env.QA_RUNNER_SCHEDULE_ALERT_ONLY_INTERVAL_MS, 3_600_000),
    scheduleAlertOnlyMaxIterations: asPositiveInteger(env.QA_RUNNER_SCHEDULE_ALERT_ONLY_MAX_ITERATIONS, 15),
    scheduleAlertOnlyActorId: asTrimmedStringOrUndefined(env.QA_RUNNER_SCHEDULE_ALERT_ONLY_ACTOR_ID)
      ?? "qa-scheduler",
  };
};
