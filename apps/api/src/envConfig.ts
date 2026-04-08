import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { AuthProviderKey, DatabaseProvider, RuntimePublicConfig } from "@shared";
import { normalizeConfigProfile } from "./runtimeConfig";
import type { SecretValidationMode } from "./secretValidation";

export interface MutableEnvConfig {
  port: number;
  allowConfigWrites: boolean;
  enableDbConfig: boolean;
  webUrl: string;
  apiPublicUrl: string;
  sqlitePath: string;
  postgresUrl: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  directAuth: {
    email: string;
    password: string;
    name: string;
    role: "admin" | "user";
  };
  oidc: {
    clientSecret: string;
    redirectUri: string;
    scopes: string;
    adminEmails: string[];
    roleClaimKeys: string[];
    adminRoleValues: string[];
    postLoginRedirectUrl: string;
  };
  samlRuntime: {
    trustProxyAssertion: boolean;
    allowUnsignedAssertion: boolean;
    adminEmails: string[];
    roleAttributeNames: string[];
    adminRoleValues: string[];
    idpCert: string;
    idpIssuer: string;
    audience: string;
    callbackUrl: string;
    acceptedClockSkewMs: number;
    maxAssertionAgeMs: number;
    postLoginRedirectUrl: string;
  };
  session: {
    ttlMinutes: number;
    cookieName: string;
    csrfCookieName: string;
    csrfBypassTokens: string[];
    cookieSecure: boolean;
    cookieSameSite: "lax" | "strict" | "none";
  };
  audit: {
    retentionDays: number;
    purgeIntervalMinutes: number;
    purgeEnabled: boolean;
  };
  rateLimit: {
    enabled: boolean;
    authWindowMs: number;
    authMax: number;
    adminWindowMs: number;
    adminMax: number;
  };
  configProfiles: {
    active: string;
    available: string[];
  };
  runtime: RuntimePublicConfig;
  security: {
    secretValidationMode: SecretValidationMode;
  };
  observability: {
    structuredRequestLogsEnabled: boolean;
    metricsEnabled: boolean;
    traceHeaderEnabled: boolean;
  };
  appLogs: {
    retentionDays: number;
    exportRetentionDays: number;
    purgeIntervalMinutes: number;
    purgeEnabled: boolean;
    redactionEnabled: boolean;
  };
  appLogExternalSink: {
    enabled: boolean;
    url: string;
    authToken: string;
    timeoutMs: number;
  };
}

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const parseCsv = (raw: string | undefined): string[] => {
  return (raw ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const parseSameSite = (
  value: string | undefined,
  fallback: "lax" | "strict" | "none",
): "lax" | "strict" | "none" => {
  if (!value) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === "strict" || normalized === "none" || normalized === "lax") {
    return normalized;
  }
  return fallback;
};

const parseSecretValidationMode = (value: string | undefined): SecretValidationMode => {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "off" || normalized === "warn" || normalized === "strict") {
    return normalized;
  }
  return "warn";
};

const asPositiveNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
};

const readOptionalCert = (
  rawCert: string | undefined,
  certPath: string | undefined,
  projectRoot: string,
): string => {
  const normalizedRaw = (rawCert ?? "").trim();
  if (normalizedRaw) {
    return normalizedRaw.replace(/\\n/g, "\n");
  }

  const candidatePath = (certPath ?? "").trim();
  if (!candidatePath) {
    return "";
  }

  const absolutePath = path.resolve(projectRoot, candidatePath);
  if (!existsSync(absolutePath)) {
    return "";
  }

  return readFileSync(absolutePath, "utf8").trim();
};

const parseAuthProviders = (raw: string | undefined): Record<AuthProviderKey, boolean> => {
  const defaults = new Set<AuthProviderKey>(["direct", "oidc", "saml"]);

  if (!raw) {
    return {
      direct: true,
      oidc: true,
      saml: true,
    };
  }

  const selected = new Set(
    raw
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );

  return {
    direct: selected.has("direct") || defaults.has("direct") === false,
    oidc: selected.has("oidc"),
    saml: selected.has("saml"),
  };
};

export const loadEnvConfig = (projectRoot: string, env: NodeJS.ProcessEnv = process.env): MutableEnvConfig => {
  const authProviders = parseAuthProviders(env.AUTH_PROVIDERS);
  const activeConfigProfile = normalizeConfigProfile(env.CONFIG_PROFILE);
  const configuredProfiles = parseCsv(env.CONFIG_PROFILES)
    .map((item) => normalizeConfigProfile(item))
    .filter((value, index, arr) => Boolean(value) && arr.indexOf(value) === index);
  const availableConfigProfiles = configuredProfiles.length
    ? configuredProfiles
    : [activeConfigProfile];
  if (!availableConfigProfiles.includes(activeConfigProfile)) {
    availableConfigProfiles.push(activeConfigProfile);
  }
  const port = Number(env.PORT ?? 3001);
  const webUrl = env.WEB_URL ?? "http://localhost:4173";
  const apiPublicUrl = env.API_PUBLIC_URL ?? `http://localhost:${port}`;
  const sqlitePath = path.resolve(projectRoot, env.SQLITE_PATH ?? "apps/api/data/app.sqlite");

  return {
    port,
    allowConfigWrites: asBoolean(env.ALLOW_CONFIG_WRITES, true),
    enableDbConfig: asBoolean(env.ENABLE_DB_CONFIG, true),
    webUrl,
    apiPublicUrl,
    sqlitePath,
    postgresUrl: env.POSTGRES_URL ?? "",
    supabaseUrl: env.SUPABASE_URL ?? "",
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    directAuth: {
      email: env.DIRECT_AUTH_EMAIL ?? "admin@enterprise.local",
      password: env.DIRECT_AUTH_PASSWORD ?? "admin123!",
      name: env.DIRECT_AUTH_NAME ?? "Enterprise Admin",
      role: env.DIRECT_AUTH_ROLE === "user" ? "user" : "admin",
    },
    oidc: {
      clientSecret: env.OIDC_CLIENT_SECRET ?? "",
      redirectUri: env.OIDC_REDIRECT_URI ?? `${apiPublicUrl}/auth/oidc/callback`,
      scopes: env.OIDC_SCOPES ?? "openid profile email",
      adminEmails: parseCsv(env.OIDC_ADMIN_EMAILS).map((item) => item.toLowerCase()),
      roleClaimKeys: parseCsv(env.OIDC_ROLE_CLAIMS).length
        ? parseCsv(env.OIDC_ROLE_CLAIMS)
        : ["role", "roles", "groups"],
      adminRoleValues: parseCsv(env.OIDC_ADMIN_ROLE_VALUES).length
        ? parseCsv(env.OIDC_ADMIN_ROLE_VALUES).map((item) => item.toLowerCase())
        : ["admin"],
      postLoginRedirectUrl: env.OIDC_POST_LOGIN_REDIRECT_URL ?? `${webUrl}/login`,
    },
    samlRuntime: {
      trustProxyAssertion: asBoolean(env.SAML_TRUST_PROXY_ASSERTION, false),
      allowUnsignedAssertion: asBoolean(env.SAML_ALLOW_UNSIGNED_ASSERTION, false),
      adminEmails: parseCsv(env.SAML_ADMIN_EMAILS).map((item) => item.toLowerCase()),
      roleAttributeNames: parseCsv(env.SAML_ROLE_ATTRIBUTES).length
        ? parseCsv(env.SAML_ROLE_ATTRIBUTES)
        : ["role", "roles", "http://schemas.microsoft.com/ws/2008/06/identity/claims/role"],
      adminRoleValues: parseCsv(env.SAML_ADMIN_ROLE_VALUES).length
        ? parseCsv(env.SAML_ADMIN_ROLE_VALUES).map((item) => item.toLowerCase())
        : ["admin"],
      idpCert: readOptionalCert(env.SAML_IDP_CERT, env.SAML_IDP_CERT_PATH, projectRoot),
      idpIssuer: env.SAML_IDP_ISSUER ?? "",
      audience: env.SAML_AUDIENCE ?? (env.SAML_ENTITY_ID ?? ""),
      callbackUrl: env.SAML_CALLBACK_URL ?? `${apiPublicUrl}/auth/saml/acs`,
      acceptedClockSkewMs: Number(env.SAML_ACCEPTED_CLOCK_SKEW_MS ?? 60000),
      maxAssertionAgeMs: Number(env.SAML_MAX_ASSERTION_AGE_MS ?? 300000),
      postLoginRedirectUrl: env.SAML_POST_LOGIN_REDIRECT_URL ?? `${webUrl}/login`,
    },
    session: {
      ttlMinutes: Number(env.SESSION_TTL_MINUTES ?? 480),
      cookieName: env.SESSION_COOKIE_NAME ?? "enterprise_session",
      csrfCookieName: env.SESSION_CSRF_COOKIE_NAME ?? "enterprise_csrf",
      csrfBypassTokens: parseCsv(env.SESSION_CSRF_BYPASS_TOKENS),
      cookieSecure: asBoolean(env.SESSION_COOKIE_SECURE, false),
      cookieSameSite: parseSameSite(env.SESSION_COOKIE_SAMESITE, "lax"),
    },
    audit: {
      retentionDays: Number(env.RBAC_AUDIT_RETENTION_DAYS ?? 90),
      purgeIntervalMinutes: Number(env.RBAC_AUDIT_PURGE_INTERVAL_MINUTES ?? 60),
      purgeEnabled: asBoolean(env.RBAC_AUDIT_PURGE_ENABLED, true),
    },
    rateLimit: {
      enabled: asBoolean(env.RATE_LIMIT_ENABLED, true),
      authWindowMs: asPositiveNumber(env.RATE_LIMIT_AUTH_WINDOW_MS, 60_000),
      authMax: asPositiveNumber(env.RATE_LIMIT_AUTH_MAX, 30),
      adminWindowMs: asPositiveNumber(env.RATE_LIMIT_ADMIN_WINDOW_MS, 60_000),
      adminMax: asPositiveNumber(env.RATE_LIMIT_ADMIN_MAX, 120),
    },
    configProfiles: {
      active: activeConfigProfile,
      available: availableConfigProfiles,
    },
    security: {
      secretValidationMode: parseSecretValidationMode(env.SECRET_VALIDATION_MODE),
    },
    observability: {
      structuredRequestLogsEnabled: asBoolean(env.HTTP_STRUCTURED_LOGS_ENABLED, false),
      metricsEnabled: asBoolean(env.HTTP_METRICS_ENABLED, true),
      traceHeaderEnabled: asBoolean(env.HTTP_TRACE_HEADER_ENABLED, true),
    },
    appLogs: {
      retentionDays: Number(env.APP_LOG_RETENTION_DAYS ?? 30),
      exportRetentionDays: Number(env.APP_LOG_EXPORT_RETENTION_DAYS ?? 90),
      purgeIntervalMinutes: Number(env.APP_LOG_PURGE_INTERVAL_MINUTES ?? 60),
      purgeEnabled: asBoolean(env.APP_LOG_PURGE_ENABLED, true),
      redactionEnabled: asBoolean(env.APP_LOG_REDACTION_ENABLED, true),
    },
    appLogExternalSink: {
      enabled: asBoolean(env.APP_LOG_EXTERNAL_SINK_ENABLED, false),
      url: env.APP_LOG_EXTERNAL_SINK_URL ?? "",
      authToken: env.APP_LOG_EXTERNAL_SINK_AUTH_TOKEN ?? "",
      timeoutMs: asPositiveNumber(env.APP_LOG_EXTERNAL_SINK_TIMEOUT_MS, 1500),
    },
    runtime: {
      source: "env",
      dbConfigEnabled: false,
      activeConfigProfile,
      availableConfigProfiles,
      databaseProvider: (env.DATABASE_PROVIDER as DatabaseProvider | undefined) ?? "sqlite",
      authProviders: {
        direct: {
          enabled: authProviders.direct,
          label: "Email + Password",
        },
        oidc: {
          enabled: authProviders.oidc,
          label: "OIDC SSO",
        },
        saml: {
          enabled: authProviders.saml,
          label: "SAML SSO",
        },
      },
      branding: {
        appName: env.BRANDING_APP_NAME ?? "Admin Console",
        logoUrl: env.BRANDING_LOGO_URL ?? "",
        primaryColor: env.BRANDING_PRIMARY_COLOR ?? "#0f766e",
        theme: {
          preset: "default",
          highContrast: false,
          useCustom: false,
          customLight: {
            surface50: "#f3f4f8",
            surface100: "#eceef4",
            surface200: "#e3e6ef",
            ink900: "#3f4465",
            ink700: "#61688c",
            ink500: "#8f96ab",
          },
          customDark: {
            surface50: "#0b1120",
            surface100: "#0f172a",
            surface200: "#1e293b",
            ink900: "#f8fafc",
            ink700: "#e2e8f0",
            ink500: "#94a3b8",
          },
        },
        navLabels: {
          dashboard: env.BRANDING_NAV_DASHBOARD ?? "Dashboard",
          workflows: env.BRANDING_NAV_WORKFLOWS ?? "Workflows",
          logs: env.BRANDING_NAV_LOGS ?? "Logs",
          settings: env.BRANDING_NAV_SETTINGS ?? "Settings",
          admin: env.BRANDING_NAV_ADMIN ?? "Admin",
          authDiagnostics: env.BRANDING_NAV_AUTH_DIAGNOSTICS ?? "Auth",
          rbac: env.BRANDING_NAV_RBAC ?? "RBAC",
          rbacAudit: env.BRANDING_NAV_RBAC_AUDIT ?? "RBAC Audit",
        },
      },
      discovery: {
        allowClientSessionCreation: asBoolean(env.DISCOVERY_ALLOW_CLIENT_SESSION_CREATION, false),
        aiAssistEnabled: asBoolean(env.DISCOVERY_AI_ASSIST_ENABLED, false),
        verificationCodeLength: Math.max(4, Math.min(8, Math.floor(asPositiveNumber(env.DISCOVERY_VERIFICATION_CODE_LENGTH, 6)))),
        verificationMaxAttempts: Math.max(
          3,
          Math.min(10, Math.floor(asPositiveNumber(env.DISCOVERY_VERIFICATION_MAX_ATTEMPTS, 5))),
        ),
        verificationLockMinutes: Math.max(
          1,
          Math.min(60, Math.floor(asPositiveNumber(env.DISCOVERY_VERIFICATION_LOCK_MINUTES, 10))),
        ),
        customGuardrailPrompts: [],
        customGuardrailRules: [],
      },
      oidc: {
        discoveryUrl: env.OIDC_DISCOVERY_URL ?? "",
        clientId: env.OIDC_CLIENT_ID ?? "",
      },
      saml: {
        entryPoint: env.SAML_ENTRY_POINT ?? "",
        entityId: env.SAML_ENTITY_ID ?? "",
      },
    },
  };
};
