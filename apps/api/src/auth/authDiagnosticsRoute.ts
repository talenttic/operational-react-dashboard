import type { RuntimePublicConfig } from "@shared";
import type { AppLogSettings } from "../appLogs";
import type { Response } from "express";
import { buildAuthDiagnostics } from "./authDiagnostics";

export const handleAuthDiagnosticsRead = (input: {
  res: Pick<Response, "json">;
  resolveRuntimeConfig: () => RuntimePublicConfig;
  oidcEnv: {
    redirectUri: string;
    roleClaimKeys: string[];
    adminRoleValues: string[];
    postLoginRedirectUrl: string;
  };
  samlEnv: {
    trustProxyAssertion: boolean;
    allowUnsignedAssertion: boolean;
    idpCert: string;
    callbackUrl: string;
    roleAttributeNames: string[];
    adminRoleValues: string[];
    postLoginRedirectUrl: string;
  };
  auditEnv: {
    purgeEnabled: boolean;
    retentionDays: number;
    purgeIntervalMinutes: number;
  };
  observabilityEnv: {
    structuredRequestLogsEnabled: boolean;
    metricsEnabled: boolean;
    traceHeaderEnabled: boolean;
  };
  appLogExternalSinkEnv: {
    timeoutMs: number;
    url: string;
  };
  appLogExternalSink: {
    enabled: boolean;
  };
  appLogRuntimeSettings: AppLogSettings;
  csrfBypassAnalysis: {
    enabled: boolean;
    tokenCount: number;
    weakCount: number;
  };
  secretValidation: {
    mode: string;
    enabled: boolean;
    issueCount: number;
    highSeverityCount: number;
  };
  pendingOidcStatesCount: number;
}): void => {
  const runtimeConfig = input.resolveRuntimeConfig();
  const diagnostics = buildAuthDiagnostics({
    runtimeConfig,
    oidcEnv: input.oidcEnv,
    samlEnv: input.samlEnv,
    auditEnv: input.auditEnv,
    observabilityEnv: input.observabilityEnv,
    appLogExternalSinkEnv: input.appLogExternalSinkEnv,
    appLogExternalSink: input.appLogExternalSink,
    appLogRuntimeSettings: input.appLogRuntimeSettings,
    csrfBypassAnalysis: input.csrfBypassAnalysis,
    secretValidation: input.secretValidation,
    pendingOidcStatesCount: input.pendingOidcStatesCount,
  });

  input.res.json(diagnostics);
};
