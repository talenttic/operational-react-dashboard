import type { RuntimePublicConfig } from "@shared";
import type { AppLogSettings } from "../appLogs";

type DiagnosticsInput = {
  runtimeConfig: RuntimePublicConfig;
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
};

export const buildAuthDiagnostics = (input: DiagnosticsInput) => ({
  direct: {
    enabled: input.runtimeConfig.authProviders.direct.enabled,
    ready: true,
    checks: [
      {
        name: "Bootstrap direct user",
        ok: true,
        detail: "Direct login user is provisioned in sqlite on startup.",
      },
    ],
  },
  oidc: {
    enabled: input.runtimeConfig.authProviders.oidc.enabled,
    ready: Boolean(input.runtimeConfig.oidc.discoveryUrl && input.runtimeConfig.oidc.clientId),
    checks: [
      {
        name: "OIDC discovery URL",
        ok: Boolean(input.runtimeConfig.oidc.discoveryUrl),
        detail: input.runtimeConfig.oidc.discoveryUrl ? "Configured" : "Missing OIDC_DISCOVERY_URL",
      },
      {
        name: "OIDC client ID",
        ok: Boolean(input.runtimeConfig.oidc.clientId),
        detail: input.runtimeConfig.oidc.clientId ? "Configured" : "Missing OIDC_CLIENT_ID",
      },
      {
        name: "OIDC redirect URI",
        ok: Boolean(input.oidcEnv.redirectUri),
        detail: input.oidcEnv.redirectUri,
      },
      {
        name: "OIDC role claim keys",
        ok: input.oidcEnv.roleClaimKeys.length > 0,
        detail: input.oidcEnv.roleClaimKeys.join(", "),
      },
      {
        name: "OIDC admin role values",
        ok: input.oidcEnv.adminRoleValues.length > 0,
        detail: input.oidcEnv.adminRoleValues.join(", "),
      },
    ],
  },
  saml: {
    enabled: input.runtimeConfig.authProviders.saml.enabled,
    ready: Boolean(
      input.runtimeConfig.saml.entryPoint &&
        (input.samlEnv.trustProxyAssertion || input.samlEnv.allowUnsignedAssertion || input.samlEnv.idpCert),
    ),
    checks: [
      {
        name: "SAML entrypoint",
        ok: Boolean(input.runtimeConfig.saml.entryPoint),
        detail: input.runtimeConfig.saml.entryPoint ? "Configured" : "Missing SAML_ENTRY_POINT",
      },
      {
        name: "SAML IdP signing cert",
        ok: Boolean(input.samlEnv.idpCert),
        detail: input.samlEnv.idpCert
          ? "Configured (signed assertion validation enabled)"
          : "Missing SAML_IDP_CERT/SAML_IDP_CERT_PATH",
      },
      {
        name: "SAML callback URL",
        ok: Boolean(input.samlEnv.callbackUrl),
        detail: input.samlEnv.callbackUrl,
      },
      {
        name: "SAML trusted proxy assertion",
        ok: input.samlEnv.trustProxyAssertion,
        detail: input.samlEnv.trustProxyAssertion
          ? "Enabled (expects validated identity headers from upstream)"
          : "Disabled",
      },
      {
        name: "SAML unsigned assertion parsing",
        ok: input.samlEnv.allowUnsignedAssertion,
        detail: input.samlEnv.allowUnsignedAssertion
          ? "Enabled (development/testing only)"
          : "Disabled",
      },
      {
        name: "SAML role attribute names",
        ok: input.samlEnv.roleAttributeNames.length > 0,
        detail: input.samlEnv.roleAttributeNames.join(", "),
      },
      {
        name: "SAML admin role values",
        ok: input.samlEnv.adminRoleValues.length > 0,
        detail: input.samlEnv.adminRoleValues.join(", "),
      },
    ],
  },
  runtime: {
    pendingOidcStates: input.pendingOidcStatesCount,
    auditRetention: {
      enabled: input.auditEnv.purgeEnabled,
      retentionDays: input.auditEnv.retentionDays,
      purgeIntervalMinutes: input.auditEnv.purgeIntervalMinutes,
    },
    csrfBypass: {
      enabled: input.csrfBypassAnalysis.enabled,
      tokenCount: input.csrfBypassAnalysis.tokenCount,
      weakTokenCount: input.csrfBypassAnalysis.weakCount,
    },
    secretValidation: {
      mode: input.secretValidation.mode,
      enabled: input.secretValidation.enabled,
      issueCount: input.secretValidation.issueCount,
      highSeverityCount: input.secretValidation.highSeverityCount,
    },
    observability: {
      structuredRequestLogsEnabled: input.observabilityEnv.structuredRequestLogsEnabled,
      metricsEnabled: input.observabilityEnv.metricsEnabled,
      traceHeaderEnabled: input.observabilityEnv.traceHeaderEnabled,
      appLogs: input.appLogRuntimeSettings,
      externalLogSink: {
        enabled: input.appLogExternalSink.enabled,
        urlConfigured: Boolean(input.appLogExternalSinkEnv.url.trim()),
        timeoutMs: input.appLogExternalSinkEnv.timeoutMs,
      },
    },
    postLoginRedirects: {
      oidc: input.oidcEnv.postLoginRedirectUrl,
      saml: input.samlEnv.postLoginRedirectUrl,
    },
  },
});
