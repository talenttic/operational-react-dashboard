import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import express, { type NextFunction, type Request, type Response } from "express";
import { SAML } from "@node-saml/node-saml";
import { SqliteRbacStore } from "./rbac";
import { SqliteUserStore } from "./users";
import { SqliteAuditStore } from "./audit";
import { SqliteActivityAuditStore } from "./activityAudit";
import { SqliteSessionStore } from "./sessions";
import { SqliteAppLogStore, type AppLogSettings } from "./appLogs";
import { createExternalAppLogSink } from "./appLogSink";
import { validateStartupConfig } from "./configValidation";
import { validateSecrets, type SecretValidationMode } from "./secretValidation";
import { resolveRoleFromOidcClaims, resolveRoleFromSamlIdentity } from "./authRoleMapping";
import {
  DEFAULT_CONFIG_PROFILE,
  applyRuntimeConfigPatch,
  mergeRuntimeConfigPatches,
  normalizeConfigProfile,
  resolveImportRuntimeConfigPatch,
  sanitizeRuntimeConfigPatch,
} from "./runtimeConfig";
import type { AuthAdapterRegistry } from "./auth/adapters";
import { registerApiPlugins } from "./plugins/registry";
import {
  createApiGuardTemplate,
  createBodyValidationMiddleware,
  createStructuredRequestLoggingMiddleware,
} from "./middleware/template";
import { InputValidator, schemas } from "./middleware/inputValidation";
import { createHttpMetrics } from "./observability";
import { createCacheMiddleware } from "./middleware/caching";
import type {
  AppUser,
  AuthProviderKey,
  DatabaseProvider,
  LoginInput,
  PluginStatus,
  RuntimeAdminConfig,
  RuntimeConfigPatch,
  RuntimePublicConfig,
} from "@shared";
import {
  EXTENSION_CONTRACT_DEPRECATION_WINDOW_DAYS,
  EXTENSION_CONTRACT_MINIMUM_SUPPORTED_VERSION,
  EXTENSION_CONTRACT_VERSION,
  pluginDependencyMap,
  requiredPluginIds,
} from "@shared";
import { emitWebhookEvent } from "./custom/plugins/webhooks";

const loadEnvFromKnownRoots = () => {
  const rootFromNpm = process.env.INIT_CWD;
  const candidates = [
    rootFromNpm ? path.resolve(rootFromNpm, ".env") : null,
    path.resolve(process.cwd(), ".env"),
  ].filter((candidate): candidate is string => Boolean(candidate));

  for (const candidate of candidates) {
    try {
      process.loadEnvFile(candidate);
      return;
    } catch {
      // Try the next candidate path.
    }
  }
};

loadEnvFromKnownRoots();
const projectRoot = process.env.INIT_CWD ? path.resolve(process.env.INIT_CWD) : process.cwd();

interface ApiErrorInfo {
  code: string;
  message: string;
  details?: unknown;
}

interface ConfigStore {
  readPatch: (profile: string) => RuntimeConfigPatch | null;
  savePatch: (profile: string, patch: RuntimeConfigPatch) => void;
  readPluginStatuses: (profile: string) => Record<string, "active" | "inactive">;
  savePluginStatuses: (
    profile: string,
    statuses: Record<string, "active" | "inactive">,
  ) => void;
}

interface MutableEnvConfig {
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
  appLogs: AppLogSettings;
  appLogExternalSink: {
    enabled: boolean;
    url: string;
    authToken: string;
    timeoutMs: number;
  };
}

const CONFIG_KEY_LEGACY = "runtime_config_patch";
const CONFIG_KEY_PREFIX = "runtime_config_patch:";
const PLUGIN_STATUS_KEY_PREFIX = "plugin_status:";

class SqliteConfigStore implements ConfigStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }

  private getConfigKey(profile: string): string {
    return `${CONFIG_KEY_PREFIX}${profile}`;
  }

  private getPluginStatusKey(profile: string): string {
    return `${PLUGIN_STATUS_KEY_PREFIX}${profile}`;
  }

  readPatch(profile: string): RuntimeConfigPatch | null {
    const profileKey = this.getConfigKey(profile);
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(profileKey) as { value: string } | undefined;

    if (row) {
      try {
        return JSON.parse(row.value) as RuntimeConfigPatch;
      } catch {
        return null;
      }
    }

    if (profile !== DEFAULT_CONFIG_PROFILE) {
      return null;
    }

    const legacyRow = this.db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(CONFIG_KEY_LEGACY) as { value: string } | undefined;

    if (!legacyRow) {
      return null;
    }

    try {
      return JSON.parse(legacyRow.value) as RuntimeConfigPatch;
    } catch {
      return null;
    }
  }

  savePatch(profile: string, patch: RuntimeConfigPatch): void {
    const key = this.getConfigKey(profile);
    this.db
      .prepare(
        `
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
      )
      .run(key, JSON.stringify(patch), new Date().toISOString());
  }

  readPluginStatuses(profile: string): Record<string, "active" | "inactive"> {
    const key = this.getPluginStatusKey(profile);
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = ?")
      .get(key) as { value: string } | undefined;

    if (!row) {
      return {};
    }

    try {
      return sanitizePluginStatusMap(JSON.parse(row.value));
    } catch {
      return {};
    }
  }

  savePluginStatuses(profile: string, statuses: Record<string, "active" | "inactive">): void {
    const key = this.getPluginStatusKey(profile);
    this.db
      .prepare(
        `
          INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            updated_at = excluded.updated_at
        `,
      )
      .run(key, JSON.stringify(statuses), new Date().toISOString());
  }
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

const sanitizePluginStatusMap = (value: unknown): Record<string, "active" | "inactive"> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const output: Record<string, "active" | "inactive"> = {};
  for (const [pluginId, status] of Object.entries(value)) {
    if (!pluginId.trim()) {
      continue;
    }
    if (status === "active" || status === "inactive") {
      output[pluginId] = status;
    }
  }
  return output;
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

const readOptionalCert = (rawCert: string | undefined, certPath: string | undefined): string => {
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

const loadEnvConfig = (): MutableEnvConfig => {
  const authProviders = parseAuthProviders(process.env.AUTH_PROVIDERS);
  const activeConfigProfile = normalizeConfigProfile(process.env.CONFIG_PROFILE);
  const configuredProfiles = parseCsv(process.env.CONFIG_PROFILES)
    .map((item) => normalizeConfigProfile(item))
    .filter((value, index, arr) => Boolean(value) && arr.indexOf(value) === index);
  const availableConfigProfiles = configuredProfiles.length
    ? configuredProfiles
    : [activeConfigProfile];
  if (!availableConfigProfiles.includes(activeConfigProfile)) {
    availableConfigProfiles.push(activeConfigProfile);
  }
  const port = Number(process.env.PORT ?? 3001);
  const webUrl = process.env.WEB_URL ?? "http://localhost:4173";
  const apiPublicUrl = process.env.API_PUBLIC_URL ?? `http://localhost:${port}`;
  const sqlitePath = path.resolve(projectRoot, process.env.SQLITE_PATH ?? "apps/api/data/app.sqlite");

  return {
    port,
    allowConfigWrites: asBoolean(process.env.ALLOW_CONFIG_WRITES, true),
    enableDbConfig: asBoolean(process.env.ENABLE_DB_CONFIG, true),
    webUrl,
    apiPublicUrl,
    sqlitePath,
    postgresUrl: process.env.POSTGRES_URL ?? "",
    supabaseUrl: process.env.SUPABASE_URL ?? "",
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
    directAuth: {
      email: process.env.DIRECT_AUTH_EMAIL ?? "admin@enterprise.local",
      password: process.env.DIRECT_AUTH_PASSWORD ?? "admin123!",
      name: process.env.DIRECT_AUTH_NAME ?? "Enterprise Admin",
      role: process.env.DIRECT_AUTH_ROLE === "user" ? "user" : "admin",
    },
    oidc: {
      clientSecret: process.env.OIDC_CLIENT_SECRET ?? "",
      redirectUri: process.env.OIDC_REDIRECT_URI ?? `${apiPublicUrl}/auth/oidc/callback`,
      scopes: process.env.OIDC_SCOPES ?? "openid profile email",
      adminEmails: parseCsv(process.env.OIDC_ADMIN_EMAILS).map((item) => item.toLowerCase()),
      roleClaimKeys: parseCsv(process.env.OIDC_ROLE_CLAIMS).length
        ? parseCsv(process.env.OIDC_ROLE_CLAIMS)
        : ["role", "roles", "groups"],
      adminRoleValues: parseCsv(process.env.OIDC_ADMIN_ROLE_VALUES).length
        ? parseCsv(process.env.OIDC_ADMIN_ROLE_VALUES).map((item) => item.toLowerCase())
        : ["admin"],
      postLoginRedirectUrl: process.env.OIDC_POST_LOGIN_REDIRECT_URL ?? `${webUrl}/login`,
    },
    samlRuntime: {
      trustProxyAssertion: asBoolean(process.env.SAML_TRUST_PROXY_ASSERTION, false),
      allowUnsignedAssertion: asBoolean(process.env.SAML_ALLOW_UNSIGNED_ASSERTION, false),
      adminEmails: parseCsv(process.env.SAML_ADMIN_EMAILS).map((item) => item.toLowerCase()),
      roleAttributeNames: parseCsv(process.env.SAML_ROLE_ATTRIBUTES).length
        ? parseCsv(process.env.SAML_ROLE_ATTRIBUTES)
        : ["role", "roles", "http://schemas.microsoft.com/ws/2008/06/identity/claims/role"],
      adminRoleValues: parseCsv(process.env.SAML_ADMIN_ROLE_VALUES).length
        ? parseCsv(process.env.SAML_ADMIN_ROLE_VALUES).map((item) => item.toLowerCase())
        : ["admin"],
      idpCert: readOptionalCert(process.env.SAML_IDP_CERT, process.env.SAML_IDP_CERT_PATH),
      idpIssuer: process.env.SAML_IDP_ISSUER ?? "",
      audience: process.env.SAML_AUDIENCE ?? (process.env.SAML_ENTITY_ID ?? ""),
      callbackUrl: process.env.SAML_CALLBACK_URL ?? `${apiPublicUrl}/auth/saml/acs`,
      acceptedClockSkewMs: Number(process.env.SAML_ACCEPTED_CLOCK_SKEW_MS ?? 60000),
      maxAssertionAgeMs: Number(process.env.SAML_MAX_ASSERTION_AGE_MS ?? 300000),
      postLoginRedirectUrl: process.env.SAML_POST_LOGIN_REDIRECT_URL ?? `${webUrl}/login`,
    },
    session: {
      ttlMinutes: Number(process.env.SESSION_TTL_MINUTES ?? 480),
      cookieName: process.env.SESSION_COOKIE_NAME ?? "enterprise_session",
      csrfCookieName: process.env.SESSION_CSRF_COOKIE_NAME ?? "enterprise_csrf",
      csrfBypassTokens: parseCsv(process.env.SESSION_CSRF_BYPASS_TOKENS),
      cookieSecure: asBoolean(process.env.SESSION_COOKIE_SECURE, false),
      cookieSameSite: parseSameSite(process.env.SESSION_COOKIE_SAMESITE, "lax"),
    },
    audit: {
      retentionDays: Number(process.env.RBAC_AUDIT_RETENTION_DAYS ?? 90),
      purgeIntervalMinutes: Number(process.env.RBAC_AUDIT_PURGE_INTERVAL_MINUTES ?? 60),
      purgeEnabled: asBoolean(process.env.RBAC_AUDIT_PURGE_ENABLED, true),
    },
    rateLimit: {
      enabled: asBoolean(process.env.RATE_LIMIT_ENABLED, true),
      authWindowMs: asPositiveNumber(process.env.RATE_LIMIT_AUTH_WINDOW_MS, 60_000),
      authMax: asPositiveNumber(process.env.RATE_LIMIT_AUTH_MAX, 30),
      adminWindowMs: asPositiveNumber(process.env.RATE_LIMIT_ADMIN_WINDOW_MS, 60_000),
      adminMax: asPositiveNumber(process.env.RATE_LIMIT_ADMIN_MAX, 120),
    },
    configProfiles: {
      active: activeConfigProfile,
      available: availableConfigProfiles,
    },
    security: {
      secretValidationMode: parseSecretValidationMode(process.env.SECRET_VALIDATION_MODE),
    },
    observability: {
      structuredRequestLogsEnabled: asBoolean(process.env.HTTP_STRUCTURED_LOGS_ENABLED, false),
      metricsEnabled: asBoolean(process.env.HTTP_METRICS_ENABLED, true),
      traceHeaderEnabled: asBoolean(process.env.HTTP_TRACE_HEADER_ENABLED, true),
    },
    appLogs: {
      retentionDays: Number(process.env.APP_LOG_RETENTION_DAYS ?? 30),
      exportRetentionDays: Number(process.env.APP_LOG_EXPORT_RETENTION_DAYS ?? 90),
      purgeIntervalMinutes: Number(process.env.APP_LOG_PURGE_INTERVAL_MINUTES ?? 60),
      purgeEnabled: asBoolean(process.env.APP_LOG_PURGE_ENABLED, true),
      redactionEnabled: asBoolean(process.env.APP_LOG_REDACTION_ENABLED, true),
    },
    appLogExternalSink: {
      enabled: asBoolean(process.env.APP_LOG_EXTERNAL_SINK_ENABLED, false),
      url: process.env.APP_LOG_EXTERNAL_SINK_URL ?? "",
      authToken: process.env.APP_LOG_EXTERNAL_SINK_AUTH_TOKEN ?? "",
      timeoutMs: asPositiveNumber(process.env.APP_LOG_EXTERNAL_SINK_TIMEOUT_MS, 1500),
    },
    runtime: {
      source: "env",
      dbConfigEnabled: false,
      activeConfigProfile,
      availableConfigProfiles,
      databaseProvider: (process.env.DATABASE_PROVIDER as DatabaseProvider | undefined) ?? "sqlite",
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
        appName: process.env.BRANDING_APP_NAME ?? "Admin Console",
        logoUrl: process.env.BRANDING_LOGO_URL ?? "",
        primaryColor: process.env.BRANDING_PRIMARY_COLOR ?? "#0f766e",
        navLabels: {
          dashboard: process.env.BRANDING_NAV_DASHBOARD ?? "Dashboard",
          workflows: process.env.BRANDING_NAV_WORKFLOWS ?? "Workflows",
          logs: process.env.BRANDING_NAV_LOGS ?? "Logs",
          settings: process.env.BRANDING_NAV_SETTINGS ?? "Settings",
          admin: process.env.BRANDING_NAV_ADMIN ?? "Admin",
          authDiagnostics: process.env.BRANDING_NAV_AUTH_DIAGNOSTICS ?? "Auth",
          rbac: process.env.BRANDING_NAV_RBAC ?? "RBAC",
          rbacAudit: process.env.BRANDING_NAV_RBAC_AUDIT ?? "RBAC Audit",
        },
      },
      oidc: {
        discoveryUrl: process.env.OIDC_DISCOVERY_URL ?? "",
        clientId: process.env.OIDC_CLIENT_ID ?? "",
      },
      saml: {
        entryPoint: process.env.SAML_ENTRY_POINT ?? "",
        entityId: process.env.SAML_ENTITY_ID ?? "",
      },
    },
  };
};

const resolveDatabaseStatus = (runtimeConfig: RuntimePublicConfig) => {
  if (runtimeConfig.databaseProvider === "sqlite") {
    return {
      provider: "sqlite" as const,
      ready: true,
      message: `Using sqlite file at ${envConfig.sqlitePath}`,
    };
  }

  if (runtimeConfig.databaseProvider === "postgres") {
    const ready = Boolean(envConfig.postgresUrl);
    return {
      provider: "postgres" as const,
      ready,
      message: ready ? "POSTGRES_URL configured" : "POSTGRES_URL is missing",
    };
  }

  const ready = Boolean(envConfig.supabaseUrl && envConfig.supabaseServiceRoleKey);
  return {
    provider: "supabase-direct" as const,
    ready,
    message: ready
      ? "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY configured"
      : "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing",
  };
};

const envConfig = loadEnvConfig();
const startupValidationErrors = validateStartupConfig(envConfig);
if (startupValidationErrors.length > 0) {
  throw new Error(
    `Startup config validation failed:\n- ${startupValidationErrors.join("\n- ")}`,
  );
}
const secretValidation = validateSecrets({
  mode: envConfig.security.secretValidationMode,
  authProviders: {
    directEnabled: envConfig.runtime.authProviders.direct.enabled,
    oidcEnabled: envConfig.runtime.authProviders.oidc.enabled,
  },
  databaseProvider: envConfig.runtime.databaseProvider,
  directAuthPassword: envConfig.directAuth.password,
  oidcClientSecret: envConfig.oidc.clientSecret,
  supabaseServiceRoleKey: envConfig.supabaseServiceRoleKey,
});
if (secretValidation.enabled && secretValidation.issueCount > 0) {
  for (const issue of secretValidation.issues) {
    // eslint-disable-next-line no-console
    console.warn(`[SecretValidation:${issue.severity}] ${issue.key}: ${issue.message}`);
  }
  if (secretValidation.mode === "strict") {
    throw new Error(
      `Startup secret validation failed (${secretValidation.issueCount} issue(s)). Set SECRET_VALIDATION_MODE=warn to continue in non-blocking mode.`,
    );
  }
}
const analyzeCsrfBypassTokens = (tokens: string[]) => {
  const weakCount = tokens.filter((token) => {
    const trimmed = token.trim();
    if (trimmed.length < 24) {
      return true;
    }
    return new Set(trimmed).size < 10;
  }).length;
  return {
    enabled: tokens.length > 0,
    tokenCount: tokens.length,
    weakCount,
  };
};
const csrfBypassAnalysis = analyzeCsrfBypassTokens(envConfig.session.csrfBypassTokens);
if (csrfBypassAnalysis.enabled) {
  // eslint-disable-next-line no-console
  console.warn(
    `CSRF bypass tokens enabled (${csrfBypassAnalysis.tokenCount}). Rotate regularly and limit use to trusted internal clients.`,
  );
  if (csrfBypassAnalysis.weakCount > 0) {
    // eslint-disable-next-line no-console
    console.warn(
      `Detected ${csrfBypassAnalysis.weakCount} weak CSRF bypass token(s). Use high-entropy tokens (>=24 chars, random).`,
    );
  }
}
const allowedWebOrigin = (() => {
  try {
    return new URL(envConfig.webUrl).origin;
  } catch {
    return envConfig.webUrl;
  }
})();
const isLocalDevOrigin = (origin: string): boolean => {
  try {
    const parsed = new URL(origin);
    const isHttp = parsed.protocol === "http:" || parsed.protocol === "https:";
    const isLocalHost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    return isHttp && isLocalHost;
  } catch {
    return false;
  }
};
const isAllowedRequestOrigin = (origin: string): boolean => {
  if (origin === allowedWebOrigin) {
    return true;
  }
  if (process.env.NODE_ENV !== "production" && isLocalDevOrigin(origin)) {
    return true;
  }
  return false;
};
const configStore = new SqliteConfigStore(envConfig.sqlitePath);
const rbacStore = new SqliteRbacStore(envConfig.sqlitePath);
const userStore = new SqliteUserStore(envConfig.sqlitePath);
const auditStore = new SqliteAuditStore(envConfig.sqlitePath);
const activityAuditStore = new SqliteActivityAuditStore(envConfig.sqlitePath);
const sessionStore = new SqliteSessionStore(envConfig.sqlitePath);
const appLogStore = new SqliteAppLogStore(envConfig.sqlitePath);
const defaultAppLogSettings: AppLogSettings = {
  retentionDays: Math.max(1, Math.floor(envConfig.appLogs.retentionDays)),
  exportRetentionDays: Math.max(1, Math.floor(envConfig.appLogs.exportRetentionDays)),
  purgeIntervalMinutes: Math.max(1, Math.floor(envConfig.appLogs.purgeIntervalMinutes)),
  purgeEnabled: envConfig.appLogs.purgeEnabled,
  redactionEnabled: envConfig.appLogs.redactionEnabled,
};
let appLogRuntimeSettings = appLogStore.readSettings(defaultAppLogSettings);
const appLogExternalSink = createExternalAppLogSink({
  enabled: envConfig.appLogExternalSink.enabled,
  endpoint: envConfig.appLogExternalSink.url,
  authToken: envConfig.appLogExternalSink.authToken,
  timeoutMs: envConfig.appLogExternalSink.timeoutMs,
  selfBaseUrl: envConfig.apiPublicUrl,
});
const httpMetrics = createHttpMetrics({
  enabled: envConfig.observability.metricsEnabled,
});

// Create cache middleware for frequently accessed endpoints
const configCacheMiddleware = createCacheMiddleware({
  ttl: 60000, // 1 minute cache for config
  condition: (req) => req.method === "GET",
});

const rbacCacheMiddleware = createCacheMiddleware({
  ttl: 300000, // 5 minutes cache for RBAC data
  condition: (req) => req.method === "GET" && req.path.includes("/rbac"),
});
const oidcPendingStates = new Map<
  string,
  {
    createdAt: number;
    nonce: string;
  }
>();
const samlPendingStates = new Map<string, { createdAt: number }>();

const runAuditRetentionPurge = () => {
  if (!envConfig.audit.purgeEnabled) {
    return;
  }
  const removed = auditStore.purgeOlderThan(envConfig.audit.retentionDays);
  if (removed > 0) {
    // eslint-disable-next-line no-console
    console.log(`RBAC audit retention purge removed ${removed} entries`);
  }
  const activityRemoved = activityAuditStore.purgeOlderThan(envConfig.audit.retentionDays);
  if (activityRemoved > 0) {
    // eslint-disable-next-line no-console
    console.log(`Activity audit retention purge removed ${activityRemoved} entries`);
  }
};

let appLogLastPurgeAt = 0;
const runAppLogRetentionPurge = (force = false) => {
  const settings = appLogRuntimeSettings;
  if (!settings.purgeEnabled) {
    return;
  }

  const now = Date.now();
  const intervalMs = Math.max(1, settings.purgeIntervalMinutes) * 60 * 1000;
  if (!force && now - appLogLastPurgeAt < intervalMs) {
    return;
  }

  const removed = appLogStore.purgeOlderThan(settings.retentionDays);
  const exportRemoved = appLogStore.purgeExportEventsOlderThan(settings.exportRetentionDays);
  appLogLastPurgeAt = now;
  if (removed > 0) {
    // eslint-disable-next-line no-console
    console.log(`App log retention purge removed ${removed} entries`);
  }
  if (exportRemoved > 0) {
    // eslint-disable-next-line no-console
    console.log(`App log export retention purge removed ${exportRemoved} entries`);
  }
};

runAuditRetentionPurge();
if (envConfig.audit.purgeEnabled) {
  const intervalMs = Math.max(1, envConfig.audit.purgeIntervalMinutes) * 60 * 1000;
  const timer = setInterval(runAuditRetentionPurge, intervalMs);
  timer.unref?.();
}
runAppLogRetentionPurge(true);
{
  const timer = setInterval(() => {
    runAppLogRetentionPurge(false);
  }, 60_000);
  timer.unref?.();
}

const parseIdTokenPayload = (idToken: string): Record<string, unknown> | null => {
  const parts = idToken.split(".");
  if (parts.length < 2) {
    return null;
  }

  const payload = parts[1];
  if (!payload) {
    return null;
  }

  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const withPadding = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const json = Buffer.from(withPadding, "base64").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
};

const finalizeLogin = (user: AppUser) => {
  const { token } = sessionStore.createSession(user, Math.max(1, envConfig.session.ttlMinutes));
  rbacStore.ensureUserRole(user.id, user.role);
  return { token, user };
};

const generateCsrfToken = () => `${crypto.randomUUID()}${crypto.randomUUID()}`;

const serializeSessionCookie = (token: string) => {
  const maxAgeSeconds = Math.max(60, envConfig.session.ttlMinutes * 60);
  const sameSite = envConfig.session.cookieSameSite;
  const parts = [
    `${envConfig.session.cookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`,
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (envConfig.session.cookieSecure || sameSite === "none") {
    parts.push("Secure");
  }
  return parts.join("; ");
};

const serializeCsrfCookie = (token: string) => {
  const maxAgeSeconds = Math.max(60, envConfig.session.ttlMinutes * 60);
  const sameSite = envConfig.session.cookieSameSite;
  const parts = [
    `${envConfig.session.csrfCookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    `SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`,
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (envConfig.session.cookieSecure || sameSite === "none") {
    parts.push("Secure");
  }
  return parts.join("; ");
};

const generateSecureCsrfToken = (): string => {
  // Generate a cryptographically secure CSRF token
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(randomBytes, byte => byte.toString(16).padStart(2, '0')).join('');
};

const validateCsrfToken = (provided: string | undefined, expected: string | undefined): boolean => {
  if (!provided || !expected) {
    return false;
  }
  
  // Constant-time comparison to prevent timing attacks
  if (provided.length !== expected.length) {
    return false;
  }
  
  let result = 0;
  for (let i = 0; i < provided.length; i++) {
    result |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  
  return result === 0;
};

const serializeClearedSessionCookie = () => {
  const sameSite = envConfig.session.cookieSameSite;
  const parts = [
    `${envConfig.session.cookieName}=`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`,
    "Max-Age=0",
  ];
  if (envConfig.session.cookieSecure || sameSite === "none") {
    parts.push("Secure");
  }
  return parts.join("; ");
};

const serializeClearedCsrfCookie = () => {
  const sameSite = envConfig.session.cookieSameSite;
  const parts = [
    `${envConfig.session.csrfCookieName}=`,
    "Path=/",
    `SameSite=${sameSite[0].toUpperCase()}${sameSite.slice(1)}`,
    "Max-Age=0",
  ];
  if (envConfig.session.cookieSecure || sameSite === "none") {
    parts.push("Secure");
  }
  return parts.join("; ");
};

const setAuthCookies = (res: Response, sessionToken: string) => {
  res.setHeader("Set-Cookie", [
    serializeSessionCookie(sessionToken),
    serializeCsrfCookie(generateCsrfToken()),
  ]);
};

const clearAuthCookies = (res: Response) => {
  res.setHeader("Set-Cookie", [serializeClearedSessionCookie(), serializeClearedCsrfCookie()]);
};

const createSsoRedirectUrl = (payload: { user: AppUser }, postLoginRedirectUrl: string) => {
  const redirect = new URL(postLoginRedirectUrl);
  redirect.searchParams.set(
    "ssoUser",
    Buffer.from(JSON.stringify(payload.user), "utf8").toString("base64url"),
  );
  return redirect.toString();
};

const createSsoErrorRedirectUrl = (message: string, postLoginRedirectUrl: string) => {
  const redirect = new URL(postLoginRedirectUrl);
  redirect.searchParams.set("ssoError", message);
  return redirect.toString();
};

const decodeBase64Value = (encoded: string): string | null => {
  try {
    return Buffer.from(encoded, "base64").toString("utf8");
  } catch {
    return null;
  }
};

const getXmlTagValue = (xml: string, tagName: string): string | null => {
  const pattern = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, "i");
  const match = xml.match(pattern);
  if (!match?.[1]) {
    return null;
  }
  return match[1].trim();
};

const getSamlAttributeValue = (xml: string, names: string[]): string | null => {
  for (const name of names) {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `<Attribute[^>]*Name\\s*=\\s*["']${escapedName}["'][^>]*>[\\s\\S]*?<AttributeValue[^>]*>([\\s\\S]*?)</AttributeValue>[\\s\\S]*?</Attribute>`,
      "i",
    );
    const match = xml.match(pattern);
    if (match?.[1]) {
      return match[1].trim();
    }
  }
  return null;
};

const toStringList = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => toStringList(item))
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,\s]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (value && typeof value === "object") {
    const maybeValue = (value as { value?: unknown }).value;
    return toStringList(maybeValue);
  }
  return [];
};

const getSamlProfileValues = (profile: Record<string, unknown>, key: string): string[] => {
  return toStringList(profile[key]);
};

const validateSignedSamlResponse = async (
  rawAssertion: string,
  runtimeConfig: RuntimePublicConfig,
) => {
  if (!envConfig.samlRuntime.idpCert || !runtimeConfig.saml.entityId) {
    throw new Error("SAML signature validation is not fully configured");
  }

  const saml = new SAML({
    idpCert: envConfig.samlRuntime.idpCert,
    issuer: runtimeConfig.saml.entityId,
    callbackUrl: envConfig.samlRuntime.callbackUrl,
    audience: envConfig.samlRuntime.audience || runtimeConfig.saml.entityId,
    idpIssuer: envConfig.samlRuntime.idpIssuer || undefined,
    acceptedClockSkewMs: envConfig.samlRuntime.acceptedClockSkewMs,
    maxAssertionAgeMs: envConfig.samlRuntime.maxAssertionAgeMs,
    wantAssertionsSigned: true,
    wantAuthnResponseSigned: false,
  });

  const result = await saml.validatePostResponseAsync({
    SAMLResponse: rawAssertion,
  });

  return result.profile;
};

userStore.upsertDirectUser({
  email: envConfig.directAuth.email,
  password: envConfig.directAuth.password,
  name: envConfig.directAuth.name,
  role: envConfig.directAuth.role,
});

const resolveRuntimeConfig = (profile?: string): RuntimePublicConfig => {
  const selectedProfile = normalizeConfigProfile(profile, envConfig.configProfiles.active);
  const base = {
    ...envConfig.runtime,
    source: "env" as const,
    dbConfigEnabled: false,
    activeConfigProfile: selectedProfile,
    availableConfigProfiles: envConfig.configProfiles.available,
  };

  const patch = configStore.readPatch(selectedProfile);

  if (!envConfig.enableDbConfig) {
    return base;
  }

  const toggleEnabled = patch?.dbConfigEnabled ?? true;

  if (!toggleEnabled) {
    return {
      ...base,
      dbConfigEnabled: false,
      source: "env",
    };
  }

  const merged = patch ? applyRuntimeConfigPatch(base, patch) : base;

  return {
    ...merged,
    activeConfigProfile: selectedProfile,
    availableConfigProfiles: envConfig.configProfiles.available,
    dbConfigEnabled: true,
    source: "db",
  };
};

interface AuthedRequest extends Request {
  authUser?: AppUser;
  authToken?: string;
  authSource?: "bearer" | "cookie";
}

const readParam = (value: string | string[] | undefined): string => {
  if (Array.isArray(value)) {
    return value[0] ?? "";
  }
  return value ?? "";
};

const readQueryParam = (value: unknown): string | undefined => {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== "string") {
    return undefined;
  }
  const normalized = raw.trim();
  return normalized ? normalized : undefined;
};

const getRequestedConfigProfile = (value: unknown): string => {
  const requested = readQueryParam(value);
  return normalizeConfigProfile(requested, envConfig.configProfiles.active);
};

const toIsoDateString = (value: string | undefined): string | undefined => {
  if (!value) {
    return undefined;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return undefined;
  }
  return parsed.toISOString();
};

interface AppLogQueryFilters {
  limit: number;
  level?: string;
  source?: string;
  direction?: string;
  method?: string;
  path?: string;
  actor?: string;
  query?: string;
  correlationId?: string;
  traceId?: string;
  from?: string;
  to?: string;
  statusMin?: number;
  statusMax?: number;
}

const readAppLogFilters = (query: Request["query"]): AppLogQueryFilters => {
  const rawLimit = readQueryParam(query.limit);
  const parsedLimit = rawLimit ? Number(rawLimit) : undefined;
  const limit = typeof parsedLimit === "number" && Number.isFinite(parsedLimit) ? parsedLimit : 200;

  const rawStatusMin = readQueryParam(query.statusMin);
  const rawStatusMax = readQueryParam(query.statusMax);
  const parsedStatusMin = rawStatusMin ? Number(rawStatusMin) : undefined;
  const parsedStatusMax = rawStatusMax ? Number(rawStatusMax) : undefined;

  return {
    limit,
    level: readQueryParam(query.level),
    source: readQueryParam(query.source),
    direction: readQueryParam(query.direction),
    method: readQueryParam(query.method),
    path: readQueryParam(query.path),
    actor: readQueryParam(query.actor),
    query: readQueryParam(query.query),
    correlationId: readQueryParam(query.correlationId),
    traceId: readQueryParam(query.traceId),
    from: toIsoDateString(readQueryParam(query.from)),
    to: toIsoDateString(readQueryParam(query.to)),
    statusMin: Number.isFinite(parsedStatusMin) ? parsedStatusMin : undefined,
    statusMax: Number.isFinite(parsedStatusMax) ? parsedStatusMax : undefined,
  };
};

const toFilterSnapshot = (filters: AppLogQueryFilters): Record<string, string> => {
  const snapshot: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null) {
      continue;
    }
    snapshot[key] = String(value);
  }
  return snapshot;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const buildErrorInfo = (
  code: string,
  message: string,
  details?: unknown,
): ApiErrorInfo => ({
  code,
  message,
  ...(details === undefined ? {} : { details }),
});

const sendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => {
  res.status(status).json({
    ok: false,
    error: message,
    errorInfo: buildErrorInfo(code, message, details),
  });
};

const normalizeApiJsonBody = (body: unknown): unknown => {
  if (!isRecord(body)) {
    return body;
  }

  if ("ok" in body) {
    return body;
  }

  if (typeof body.error === "string") {
    const errorInfo =
      isRecord(body.errorInfo) &&
      typeof body.errorInfo.code === "string" &&
      typeof body.errorInfo.message === "string"
        ? body.errorInfo
        : buildErrorInfo("api_error", body.error);
    return {
      ok: false,
      ...body,
      errorInfo,
    };
  }

  return {
    ok: true,
    ...body,
  };
};

const escapeCsvValue = (value: unknown): string => {
  const stringValue =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : JSON.stringify(value);
  const escaped = stringValue.replace(/"/g, "\"\"");
  return `"${escaped}"`;
};

const sensitiveKeyPattern =
  /(password|pass|secret|token|authorization|cookie|api[_-]?key|client[_-]?secret|private[_-]?key)/i;

const redactSensitiveData = (value: unknown, depth = 0): unknown => {
  if (depth > 6) {
    return "[redacted:depth-limit]";
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (!isRecord(value)) {
    return value;
  }

  const output: Record<string, unknown> = {};
  for (const [key, current] of Object.entries(value)) {
    if (sensitiveKeyPattern.test(key)) {
      output[key] = "[REDACTED]";
      continue;
    }
    output[key] = redactSensitiveData(current, depth + 1);
  }
  return output;
};

const getBearerToken = (request: Request): string | null => {
  const header = request.header("authorization");

  if (!header || !header.toLowerCase().startsWith("bearer ")) {
    return null;
  }

  return header.slice(7);
};

const readCookieValue = (request: Request, name: string): string | null => {
  const header = request.header("cookie");
  if (!header) {
    return null;
  }

  const entries = header.split(";");
  for (const entry of entries) {
    const [rawKey, ...rest] = entry.split("=");
    if (!rawKey || rest.length === 0) {
      continue;
    }
    if (rawKey.trim() !== name) {
      continue;
    }
    try {
      return decodeURIComponent(rest.join("="));
    } catch {
      return null;
    }
  }
  return null;
};

const getSessionToken = (
  request: Request,
): { token: string; source: "bearer" | "cookie" } | null => {
  const bearer = getBearerToken(request);
  if (bearer) {
    return { token: bearer, source: "bearer" };
  }
  const cookie = readCookieValue(request, envConfig.session.cookieName);
  if (!cookie) {
    return null;
  }
  return { token: cookie, source: "cookie" };
};

const getSourceIp = (request: Request): string => {
  const forwarded = request.header("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "";
  }
  return request.ip ?? "";
};

class FixedWindowRateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  consume(key: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const current = this.hits.get(key);
    if (!current || now >= current.resetAt) {
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (current.count >= this.maxRequests) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      };
    }

    current.count += 1;
    this.hits.set(key, current);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

const authRateLimiter = new FixedWindowRateLimiter(
  Math.max(1, envConfig.rateLimit.authMax),
  Math.max(1000, envConfig.rateLimit.authWindowMs),
);

const adminRateLimiter = new FixedWindowRateLimiter(
  Math.max(1, envConfig.rateLimit.adminMax),
  Math.max(1000, envConfig.rateLimit.adminWindowMs),
);

const isAuthRateLimitedRoute = (request: Request): boolean => {
  if (request.method === "POST" && request.path === "/auth/login") {
    return true;
  }
  if (request.method === "POST" && request.path === "/auth/sso/start") {
    return true;
  }
  if (request.method === "GET" && request.path === "/auth/oidc/callback") {
    return true;
  }
  if (request.method === "POST" && request.path === "/auth/saml/acs") {
    return true;
  }
  return false;
};

const isAdminRateLimitedRoute = (request: Request): boolean => {
  if (request.path.startsWith("/config/admin")) {
    return true;
  }
  if (request.path.startsWith("/rbac")) {
    return true;
  }
  return false;
};

const isUnsafeMethod = (method: string): boolean => {
  const normalized = method.toUpperCase();
  return normalized === "POST" || normalized === "PUT" || normalized === "PATCH" || normalized === "DELETE";
};

const canBypassCsrf = (request: Request): boolean => {
  if (envConfig.session.csrfBypassTokens.length === 0) {
    return false;
  }
  const presented = request.header("x-csrf-bypass-token");
  if (!presented) {
    return false;
  }
  return envConfig.session.csrfBypassTokens.includes(presented);
};

const writeRbacAudit = (
  req: AuthedRequest,
  event: {
    action: string;
    entityType: string;
    entityId: string;
    payload: unknown;
  },
) => {
  if (!req.authUser) {
    return;
  }

  auditStore.record({
    actor: req.authUser,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    payload: event.payload,
    sourceIp: getSourceIp(req),
  });
};

const writeActivityAudit = (
  req: Request,
  event: {
    category: "auth" | "admin";
    action: string;
    status: "success" | "failure";
    actor?: AppUser | null;
    targetUserId?: string | null;
    targetEmail?: string | null;
    payload?: unknown;
  },
) => {
  const recorded = activityAuditStore.record({
    category: event.category,
    action: event.action,
    status: event.status,
    actor: event.actor ?? (req as AuthedRequest).authUser ?? null,
    targetUserId: event.targetUserId,
    targetEmail: event.targetEmail,
    sourceIp: getSourceIp(req),
    payload: event.payload,
  });

  emitWebhookEvent({
    event: recorded.action,
    actor: {
      id: recorded.actorUserId,
      email: recorded.actorEmail,
      role: recorded.actorRole,
    },
    target: {
      userId: recorded.targetUserId,
      email: recorded.targetEmail,
    },
    source: {
      ip: recorded.sourceIp,
      correlationId: req.header("x-correlation-id") ?? "",
      traceId: req.header("x-trace-id") ?? "",
    },
    data: {
      category: recorded.category,
      status: recorded.status,
      payload: recorded.payload,
      timestamp: recorded.timestamp,
    },
  });
};

const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
  const resolvedToken = getSessionToken(req);
  if (!resolvedToken) {
    sendError(res, 401, "auth_unauthorized", "Unauthorized");
    return;
  }

  const session = sessionStore.getActiveSession(resolvedToken.token);
  if (!session) {
    sendError(res, 401, "auth_session_expired", "Session expired");
    return;
  }

  if (resolvedToken.source === "cookie" && isUnsafeMethod(req.method)) {
    if (canBypassCsrf(req)) {
      auditStore.record({
        actor: session.user,
        action: "security.csrf.bypass",
        entityType: "request",
        entityId: req.path,
        payload: {
          method: req.method,
          reason: "trusted_bypass_token",
        },
        sourceIp: getSourceIp(req),
      });
    } else {
      const csrfCookie = readCookieValue(req, envConfig.session.csrfCookieName);
      const csrfHeader = req.header("x-csrf-token");
      if (!validateCsrfToken(csrfHeader, csrfCookie ?? undefined)) {
        sendError(res, 403, "auth_csrf_mismatch", "CSRF token mismatch");
        return;
      }
    }
  }

  req.authUser = session.user;
  req.authToken = resolvedToken.token;
  req.authSource = resolvedToken.source;
  next();
};

const requireAdmin = (req: AuthedRequest, res: Response, next: NextFunction) => {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== "admin") {
      sendError(res, 403, "auth_admin_required", "Admin access required");
      return;
    }
    next();
  });
};

const getEffectivePermissionKeys = (user: AppUser): string[] => {
  return rbacStore.getUserEffectivePermissionKeys(user.id);
};

const hasPermission = (permissions: string[], key: string): boolean => {
  if (permissions.includes("*")) {
    return true;
  }

  return permissions.includes(key);
};

const requirePermission = (permissionKey: string) => {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      const user = req.authUser;
      if (!user) {
        sendError(res, 401, "auth_unauthorized", "Unauthorized");
        return;
      }

      const permissions = getEffectivePermissionKeys(user);
      if (!hasPermission(permissions, permissionKey)) {
        sendError(res, 403, "auth_missing_permission", `Missing permission: ${permissionKey}`, {
          permissionKey,
        });
        return;
      }

      next();
    });
  };
};

interface OidcDiscoveryDocument {
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint?: string;
}

const fetchOidcDiscoveryDocument = async (
  discoveryUrl: string,
): Promise<OidcDiscoveryDocument> => {
  const response = await fetch(discoveryUrl);
  if (!response.ok) {
    throw new Error(`Failed discovery fetch (${response.status})`);
  }

  const json = (await response.json()) as Partial<OidcDiscoveryDocument>;
  if (!json.authorization_endpoint || !json.token_endpoint) {
    throw new Error("Discovery document missing required endpoints");
  }

  return {
    authorization_endpoint: json.authorization_endpoint,
    token_endpoint: json.token_endpoint,
    userinfo_endpoint: json.userinfo_endpoint,
  };
};

const handleDirectLogin = (req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
  if (!runtimeConfig.authProviders.direct.enabled) {
    sendError(res, 403, "auth_direct_disabled", "Direct login is disabled");
    return;
  }

  const body = req.body as Partial<LoginInput>;

  if (body.provider !== "direct") {
    sendError(res, 400, "auth_provider_unsupported", "Unsupported auth provider");
    return;
  }

  if (typeof body.email !== "string" || typeof body.password !== "string") {
    sendError(res, 400, "auth_credentials_required", "Email and password are required");
    return;
  }

  const user = userStore.authenticateDirect(body.email, body.password);
  if (!user) {
    writeActivityAudit(req, {
      category: "auth",
      action: "auth.login.direct",
      status: "failure",
      targetEmail: body.email.trim().toLowerCase(),
      payload: { reason: "invalid_credentials" },
    });
    sendError(res, 401, "auth_invalid_credentials", "Invalid credentials");
    return;
  }

  const payload = finalizeLogin(user);
  setAuthCookies(res, payload.token);
  writeActivityAudit(req, {
    category: "auth",
    action: "auth.login.direct",
    status: "success",
    actor: user,
    targetUserId: user.id,
    targetEmail: user.email,
    payload: { provider: "direct" },
  });
  res.json(payload);
};

const handleOidcStart = async (_req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
  if (!runtimeConfig.authProviders.oidc.enabled) {
    sendError(res, 403, "auth_oidc_disabled", "OIDC is disabled");
    return;
  }

  if (!runtimeConfig.oidc.discoveryUrl || !runtimeConfig.oidc.clientId) {
    sendError(res, 400, "auth_oidc_config_missing", "OIDC discovery URL and client ID are required");
    return;
  }

  if (!envConfig.oidc.redirectUri) {
    sendError(res, 400, "auth_oidc_redirect_missing", "OIDC redirect URI is not configured");
    return;
  }

  try {
    const discovery = await fetchOidcDiscoveryDocument(runtimeConfig.oidc.discoveryUrl);
    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    oidcPendingStates.set(state, { createdAt: Date.now(), nonce });

    for (const [key, value] of oidcPendingStates.entries()) {
      if (Date.now() - value.createdAt > 10 * 60 * 1000) {
        oidcPendingStates.delete(key);
      }
    }

    const redirect = new URL(discovery.authorization_endpoint);
    redirect.searchParams.set("response_type", "code");
    redirect.searchParams.set("client_id", runtimeConfig.oidc.clientId);
    redirect.searchParams.set("redirect_uri", envConfig.oidc.redirectUri);
    redirect.searchParams.set("scope", envConfig.oidc.scopes);
    redirect.searchParams.set("state", state);
    redirect.searchParams.set("nonce", nonce);

    res.json({ redirectUrl: redirect.toString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to start OIDC flow";
    sendError(res, 400, "auth_oidc_start_failed", message);
  }
};

const handleSamlStart = (_req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
  if (!runtimeConfig.authProviders.saml.enabled) {
    sendError(res, 403, "auth_saml_disabled", "SAML is disabled");
    return;
  }

  const hasValidationMode =
    envConfig.samlRuntime.trustProxyAssertion ||
    envConfig.samlRuntime.allowUnsignedAssertion ||
    Boolean(envConfig.samlRuntime.idpCert);
  if (!hasValidationMode) {
    sendError(
      res,
      400,
      "auth_saml_acs_mode_missing",
      "SAML ACS mode is not configured. Provide SAML_IDP_CERT(/PATH), or enable SAML_TRUST_PROXY_ASSERTION, or SAML_ALLOW_UNSIGNED_ASSERTION.",
    );
    return;
  }

  if (!runtimeConfig.saml.entryPoint) {
    sendError(res, 400, "auth_saml_config_missing", "SAML is not configured");
    return;
  }
  const relayState = crypto.randomUUID();
  samlPendingStates.set(relayState, { createdAt: Date.now() });
  for (const [key, value] of samlPendingStates.entries()) {
    if (Date.now() - value.createdAt > 10 * 60 * 1000) {
      samlPendingStates.delete(key);
    }
  }

  const redirect = new URL(runtimeConfig.saml.entryPoint);
  redirect.searchParams.set("RelayState", relayState);
  res.json({ redirectUrl: redirect.toString() });
};

const handleOidcCallback = async (req: Request, res: Response, runtimeConfig: RuntimePublicConfig) => {
  const auditFailure = (reason: string, payload?: unknown) => {
    writeActivityAudit(req, {
      category: "auth",
      action: "auth.login.oidc",
      status: "failure",
      payload: {
        reason,
        ...(payload === undefined ? {} : { details: payload }),
      },
    });
  };

  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const error = typeof req.query.error === "string" ? req.query.error : "";

  if (error) {
    auditFailure("provider_error", { error });
    res.redirect(createSsoErrorRedirectUrl(error, envConfig.oidc.postLoginRedirectUrl));
    return;
  }

  if (!state || !code) {
    auditFailure("missing_state_or_code");
    res.redirect(
      createSsoErrorRedirectUrl("Missing OIDC callback state/code", envConfig.oidc.postLoginRedirectUrl),
    );
    return;
  }

  const pendingState = oidcPendingStates.get(state);
  if (!pendingState) {
    auditFailure("invalid_or_expired_state");
    res.redirect(
      createSsoErrorRedirectUrl("Invalid or expired OIDC state", envConfig.oidc.postLoginRedirectUrl),
    );
    return;
  }

  oidcPendingStates.delete(state);

  if (!runtimeConfig.oidc.discoveryUrl || !runtimeConfig.oidc.clientId) {
    auditFailure("incomplete_runtime_config");
    res.redirect(
      createSsoErrorRedirectUrl("OIDC runtime configuration is incomplete", envConfig.oidc.postLoginRedirectUrl),
    );
    return;
  }

  try {
    const discovery = await fetchOidcDiscoveryDocument(runtimeConfig.oidc.discoveryUrl);
    const tokenPayload = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: envConfig.oidc.redirectUri,
      client_id: runtimeConfig.oidc.clientId,
    });

    if (envConfig.oidc.clientSecret) {
      tokenPayload.set("client_secret", envConfig.oidc.clientSecret);
    }

    const tokenResponse = await fetch(discovery.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenPayload.toString(),
    });

    if (!tokenResponse.ok) {
      auditFailure("token_exchange_failed", { status: tokenResponse.status });
      res.redirect(
        createSsoErrorRedirectUrl(
          `Token exchange failed (${tokenResponse.status})`,
          envConfig.oidc.postLoginRedirectUrl,
        ),
      );
      return;
    }

    const tokenJson = (await tokenResponse.json()) as {
      access_token?: string;
      id_token?: string;
    };

    const claimsFromIdToken = tokenJson.id_token ? parseIdTokenPayload(tokenJson.id_token) : null;
    if (claimsFromIdToken && typeof claimsFromIdToken.nonce === "string") {
      if (claimsFromIdToken.nonce !== pendingState.nonce) {
        auditFailure("nonce_validation_failed");
        res.redirect(
          createSsoErrorRedirectUrl("OIDC nonce validation failed", envConfig.oidc.postLoginRedirectUrl),
        );
        return;
      }
    }
    let claims: Record<string, unknown> = claimsFromIdToken ?? {};

    if (discovery.userinfo_endpoint && tokenJson.access_token) {
      const userInfoResponse = await fetch(discovery.userinfo_endpoint, {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });

      if (userInfoResponse.ok) {
        claims = (await userInfoResponse.json()) as Record<string, unknown>;
      }
    }

    const emailValue =
      typeof claims.email === "string"
        ? claims.email
        : typeof claims.preferred_username === "string"
          ? claims.preferred_username
          : typeof claims.sub === "string"
            ? claims.sub
            : "";

    if (!emailValue) {
      auditFailure("missing_email_claim");
      res.redirect(
        createSsoErrorRedirectUrl(
          "OIDC claim mapping failed: missing email/sub",
          envConfig.oidc.postLoginRedirectUrl,
        ),
      );
      return;
    }

    const nameValue =
      typeof claims.name === "string"
        ? claims.name
        : typeof claims.preferred_username === "string"
          ? claims.preferred_username
          : emailValue;

    const role = resolveRoleFromOidcClaims(claims, emailValue, {
      adminEmails: envConfig.oidc.adminEmails,
      roleClaimKeys: envConfig.oidc.roleClaimKeys,
      adminRoleValues: envConfig.oidc.adminRoleValues,
    });
    const user = userStore.upsertSsoUser({
      email: emailValue,
      name: nameValue,
      role,
      provider: "oidc",
    });

    const loginPayload = finalizeLogin(user);
    setAuthCookies(res, loginPayload.token);
    writeActivityAudit(req, {
      category: "auth",
      action: "auth.login.oidc",
      status: "success",
      actor: user,
      targetUserId: user.id,
      targetEmail: user.email,
      payload: { provider: "oidc" },
    });
    res.redirect(createSsoRedirectUrl({ user: loginPayload.user }, envConfig.oidc.postLoginRedirectUrl));
  } catch (callbackError) {
    const message = callbackError instanceof Error ? callbackError.message : "OIDC callback failed";
    auditFailure("callback_exception", { message });
    res.redirect(createSsoErrorRedirectUrl(message, envConfig.oidc.postLoginRedirectUrl));
  }
};

const handleSamlAcs = async (
  req: Request,
  res: Response,
  runtimeConfig: RuntimePublicConfig,
) => {
  const auditFailure = (reason: string, payload?: unknown) => {
    writeActivityAudit(req, {
      category: "auth",
      action: "auth.login.saml",
      status: "failure",
      payload: {
        reason,
        ...(payload === undefined ? {} : { details: payload }),
      },
    });
  };

  const canUseProxyHeaders = envConfig.samlRuntime.trustProxyAssertion;
  const canUseUnsignedAssertion = envConfig.samlRuntime.allowUnsignedAssertion;
  const canUseSignedValidation = Boolean(envConfig.samlRuntime.idpCert);

  if (!canUseProxyHeaders && !canUseUnsignedAssertion && !canUseSignedValidation) {
    auditFailure("acs_validation_mode_not_configured");
    sendError(
      res,
      501,
      "auth_saml_acs_disabled",
      "SAML ACS is disabled. Configure SAML_IDP_CERT(/PATH) for signed validation, or set SAML_TRUST_PROXY_ASSERTION=true (trusted upstream headers), or SAML_ALLOW_UNSIGNED_ASSERTION=true (development assertion parsing).",
    );
    return;
  }

  let email = "";
  let name = "";
  const roleHints: string[] = [];
  const rawAssertion = typeof req.body?.SAMLResponse === "string" ? req.body.SAMLResponse : "";
  const relayState = typeof req.body?.RelayState === "string" ? req.body.RelayState : "";

  if (relayState) {
    const pending = samlPendingStates.get(relayState);
    if (!pending) {
      auditFailure("invalid_or_expired_relay_state");
      res.redirect(
        createSsoErrorRedirectUrl(
          "Invalid or expired SAML RelayState",
          envConfig.samlRuntime.postLoginRedirectUrl,
        ),
      );
      return;
    }
    samlPendingStates.delete(relayState);
  }

  if (canUseProxyHeaders) {
    email = (req.header("x-saml-email") ?? "").trim().toLowerCase();
    name = (req.header("x-saml-name") ?? "").trim();
    roleHints.push(
      ...(req.header("x-saml-role") ?? "")
        .split(/[,\s]+/)
        .map((value) => value.trim())
        .filter(Boolean),
    );
  }

  if (!email && canUseSignedValidation) {
    if (!rawAssertion) {
      auditFailure("missing_saml_response");
      res.redirect(
        createSsoErrorRedirectUrl("Missing SAMLResponse payload", envConfig.samlRuntime.postLoginRedirectUrl),
      );
      return;
    }

    try {
      const profile = await validateSignedSamlResponse(rawAssertion, runtimeConfig);
      if (profile) {
        const profileRecord = profile as Record<string, unknown>;
        email =
          (getSamlProfileValues(profileRecord, "email")[0] ??
            getSamlProfileValues(profileRecord, "mail")[0] ??
            getSamlProfileValues(profileRecord, "urn:oid:0.9.2342.19200300.100.1.3")[0] ??
            (typeof profile.nameID === "string" ? profile.nameID : ""))?.toLowerCase() ?? "";
        name =
          getSamlProfileValues(profileRecord, "name")[0] ??
          getSamlProfileValues(
            profileRecord,
            "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name",
          )[0] ??
          email;

        for (const attributeName of envConfig.samlRuntime.roleAttributeNames) {
          roleHints.push(...getSamlProfileValues(profileRecord, attributeName));
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Signed SAML validation failed";
      auditFailure("signed_validation_failed", { message });
      res.redirect(createSsoErrorRedirectUrl(message, envConfig.samlRuntime.postLoginRedirectUrl));
      return;
    }
  }

  if (!email && canUseUnsignedAssertion) {
    const xml = decodeBase64Value(rawAssertion);
    if (!xml) {
      auditFailure("unable_to_decode_assertion");
      res.redirect(
        createSsoErrorRedirectUrl("Unable to decode SAMLResponse", envConfig.samlRuntime.postLoginRedirectUrl),
      );
      return;
    }

    email =
      (
        getSamlAttributeValue(xml, [
          "email",
          "mail",
          "emailaddress",
          "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
        ]) ?? getXmlTagValue(xml, "NameID")
      )?.toLowerCase() ?? "";
    name =
      getSamlAttributeValue(xml, [
        "name",
        "displayName",
        "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name",
      ]) ?? email;
    for (const attributeName of envConfig.samlRuntime.roleAttributeNames) {
      const value = getSamlAttributeValue(xml, [attributeName]);
      if (!value) {
        continue;
      }
      roleHints.push(
        ...value
          .split(/[,\s]+/)
          .map((item) => item.trim())
          .filter(Boolean),
      );
    }
  }

  if (!email) {
    auditFailure("missing_email_claim");
    res.redirect(
      createSsoErrorRedirectUrl(
        "SAML claim mapping failed: missing email/NameID",
        envConfig.samlRuntime.postLoginRedirectUrl,
      ),
    );
    return;
  }

  const role = resolveRoleFromSamlIdentity(email, roleHints, {
    adminEmails: envConfig.samlRuntime.adminEmails,
    adminRoleValues: envConfig.samlRuntime.adminRoleValues,
  });
  const user = userStore.upsertSsoUser({
    email,
    name: name || email,
    role,
    provider: "saml",
  });
  const loginPayload = finalizeLogin(user);
  setAuthCookies(res, loginPayload.token);
  writeActivityAudit(req, {
    category: "auth",
    action: "auth.login.saml",
    status: "success",
    actor: user,
    targetUserId: user.id,
    targetEmail: user.email,
    payload: { provider: "saml" },
  });
  res.redirect(createSsoRedirectUrl({ user: loginPayload.user }, envConfig.samlRuntime.postLoginRedirectUrl));
};

const authAdapters: AuthAdapterRegistry = {
  direct: {
    provider: "direct",
    login: ({ req, res, runtimeConfig }) => handleDirectLogin(req, res, runtimeConfig),
  },
  oidc: {
    provider: "oidc",
    startSso: ({ req, res, runtimeConfig }) => handleOidcStart(req, res, runtimeConfig),
    callback: ({ req, res, runtimeConfig }) => handleOidcCallback(req, res, runtimeConfig),
  },
  saml: {
    provider: "saml",
    startSso: ({ req, res, runtimeConfig }) => handleSamlStart(req, res, runtimeConfig),
    callback: ({ req, res, runtimeConfig }) => handleSamlAcs(req, res, runtimeConfig),
  },
};

export const app = express();

app.use((req, res, next) => {
  const requestOrigin = req.header("origin");
  if (requestOrigin && isAllowedRequestOrigin(requestOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Expose-Headers", "x-correlation-id, x-trace-id");
  }
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, x-correlation-id, x-csrf-token, x-csrf-bypass-token",
  );
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
});

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false, limit: "2mb" }));

app.use((req: Request, res: Response, next: NextFunction) => {
  const correlationId = req.header("x-correlation-id") ?? crypto.randomUUID();
  const traceId = envConfig.observability.traceHeaderEnabled
    ? req.header("x-trace-id") ?? correlationId
    : correlationId;
  res.setHeader("x-correlation-id", correlationId);
  if (envConfig.observability.traceHeaderEnabled) {
    res.setHeader("x-trace-id", traceId);
  }

  const inboundEntry = appLogStore.record({
    timestamp: new Date().toISOString(),
    level: "info",
    direction: "in",
    source: "http",
    path: req.path,
    method: req.method,
    statusCode: null,
    correlationId,
    traceId,
    actorUserId: null,
    actorEmail: null,
    message: `${req.method} ${req.path} request`,
    payload: appLogRuntimeSettings.redactionEnabled ? redactSensitiveData(req.body) : req.body,
  });
  void appLogExternalSink.emit(inboundEntry);

  const originalJson = res.json.bind(res);
  res.json = (body: unknown) => {
    const normalizedBody = normalizeApiJsonBody(body);
    const baseLogPayload =
      req.path === "/logs" && normalizedBody && typeof normalizedBody === "object"
        ? {
            note: "Logs payload omitted to avoid recursive/circular logging",
            count:
              Array.isArray((normalizedBody as { data?: unknown }).data)
                ? (normalizedBody as { data: unknown[] }).data.length
                : undefined,
          }
        : normalizedBody;
    const logPayload = appLogRuntimeSettings.redactionEnabled
      ? redactSensitiveData(baseLogPayload)
      : baseLogPayload;

    const actor = (req as AuthedRequest).authUser;
    const level =
      res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info";
    const outboundEntry = appLogStore.record({
      timestamp: new Date().toISOString(),
      level,
      direction: "out",
      source: "http",
      path: req.path,
      method: req.method,
      statusCode: res.statusCode,
      correlationId,
      traceId,
      actorUserId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      message: `${req.method} ${req.path} response`,
      payload: logPayload,
    });
    void appLogExternalSink.emit(outboundEntry);

    return originalJson(normalizedBody);
  };

  next();
});

app.use(
  createStructuredRequestLoggingMiddleware({
    enabled: envConfig.observability.structuredRequestLogsEnabled,
    getSourceIp,
  }),
);
app.use(httpMetrics.middleware);

app.use((req: Request, res: Response, next: NextFunction) => {
  if (!envConfig.rateLimit.enabled) {
    next();
    return;
  }

  const sourceIp = getSourceIp(req);
  if (isAuthRateLimitedRoute(req)) {
    const result = authRateLimiter.consume(`auth:${sourceIp}`);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      sendError(res, 429, "rate_limit_auth", "Too many auth requests");
      return;
    }
  }

  if (isAdminRateLimitedRoute(req)) {
    const result = adminRateLimiter.consume(`admin:${sourceIp}`);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      sendError(res, 429, "rate_limit_admin", "Too many admin requests");
      return;
    }
  }

  next();
});

app.get("/", (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  const databaseStatus = resolveDatabaseStatus(runtimeConfig);
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Enterprise API</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
      .wrap { max-width: 860px; margin: 0 auto; padding: 32px 20px; }
      .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06); }
      h1 { margin: 0 0 8px; font-size: 1.6rem; }
      p { margin: 8px 0; color: #334155; }
      ul { margin: 12px 0 0; padding-left: 18px; }
      li { margin: 8px 0; }
      code { background: #f1f5f9; padding: 1px 6px; border-radius: 6px; }
      a { color: #2563eb; text-decoration: none; }
      a:hover { text-decoration: underline; }
      .meta { margin-top: 14px; font-size: 0.92rem; color: #475569; }
    </style>
  </head>
  <body>
    <main class="wrap">
      <section class="card">
        <h1>Enterprise API is running</h1>
        <p>This is the backend service for the admin console.</p>
        <ul>
          <li><a href="/health"><code>GET /health</code></a> - service and database health</li>
          <li><a href="/config/public"><code>GET /config/public</code></a> - runtime public config</li>
          <li><a href="/metrics"><code>GET /metrics</code></a> - Prometheus metrics</li>
        </ul>
        <div class="meta">
          <div>Web URL: <code>${envConfig.webUrl}</code></div>
          <div>Config source: <code>${runtimeConfig.source}</code></div>
          <div>Database: <code>${runtimeConfig.databaseProvider}</code> (${databaseStatus.ready ? "ready" : "not ready"})</div>
        </div>
      </section>
    </main>
  </body>
</html>`;

  res.status(200).type("html").send(html);
});

app.get("/health", (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  const databaseStatus = resolveDatabaseStatus(runtimeConfig);
  res.json({
    ok: true,
    configSource: runtimeConfig.source,
    databaseProvider: runtimeConfig.databaseProvider,
    databaseStatus,
  });
});

app.get("/database/status", (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  res.json(resolveDatabaseStatus(runtimeConfig));
});

app.get("/metrics", httpMetrics.handler);

app.get("/extensions/contracts", (_req, res) => {
  res.json({
    extensionContractVersion: EXTENSION_CONTRACT_VERSION,
    minimumSupportedVersion: EXTENSION_CONTRACT_MINIMUM_SUPPORTED_VERSION,
    deprecationWindowDays: EXTENSION_CONTRACT_DEPRECATION_WINDOW_DAYS,
    changelogPath: "CHANGELOG.md",
    upgradeGuidePath: "docs/upgrade-notes.md",
  });
});

app.get("/logs", requirePermission("logs:list"), (req, res) => {
  const filters = readAppLogFilters(req.query);

  res.json({
    data: appLogStore.list(filters),
  });
});

app.get("/plugin/logging/export", requirePermission("logs:list"), (req, res) => {
  const filters = readAppLogFilters(req.query);
  const format = readQueryParam(req.query.format) === "csv" ? "csv" : "json";
  const actor = (req as AuthedRequest).authUser;
  const data = appLogStore.list({ ...filters, limit: Math.max(filters.limit, 1000) });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  if (actor) {
    appLogStore.recordExportEvent({
      ownerUserId: actor.id,
      ownerEmail: actor.email,
      format,
      filterSnapshot: toFilterSnapshot(filters),
      rowCount: data.length,
    });
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.logging.export",
      status: "success",
      actor,
      payload: {
        format,
        rowCount: data.length,
        filters: toFilterSnapshot(filters),
      },
    });
  }

  if (format === "csv") {
    const header = [
      "timestamp",
      "level",
      "direction",
      "source",
      "method",
      "path",
      "statusCode",
      "actorEmail",
      "actorUserId",
      "correlationId",
      "traceId",
      "message",
      "payload",
    ];
    const rows = data.map((entry) =>
      [
        entry.timestamp,
        entry.level,
        entry.direction,
        entry.source,
        entry.method,
        entry.path,
        entry.statusCode ?? "",
        entry.actorEmail ?? "",
        entry.actorUserId ?? "",
        entry.correlationId,
        entry.traceId,
        entry.message,
        entry.payload,
      ]
        .map((value) => escapeCsvValue(value))
        .join(","),
    );
    const csv = [header.join(","), ...rows].join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="app-logs-${timestamp}.csv"`,
    );
    res.send(csv);
    return;
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    format: "json" as const,
    count: data.length,
    filters,
    data,
  };
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="app-logs-${timestamp}.json"`,
  );
  res.send(JSON.stringify(payload, null, 2));
});

app.get("/plugin/logging/exports", requirePermission("logs:list"), (req: AuthedRequest, res) => {
  const user = req.authUser;
  if (!user) {
    sendError(res, 401, "auth_unauthorized", "Unauthorized");
    return;
  }

  const rawLimit = readQueryParam(req.query.limit);
  const parsedLimit = rawLimit ? Number(rawLimit) : undefined;
  const limit = typeof parsedLimit === "number" && Number.isFinite(parsedLimit) ? parsedLimit : 50;

  res.json({
    data: appLogStore.listExportEvents(user.id, limit),
  });
});

app.get("/plugin/logging/exports/all", requirePermission("logs.exports:list"), (req, res) => {
  const rawLimit = readQueryParam(req.query.limit);
  const parsedLimit = rawLimit ? Number(rawLimit) : undefined;
  const limit = typeof parsedLimit === "number" && Number.isFinite(parsedLimit) ? parsedLimit : 100;
  const owner = readQueryParam(req.query.owner);
  const format = readQueryParam(req.query.format);
  const from = toIsoDateString(readQueryParam(req.query.from));
  const to = toIsoDateString(readQueryParam(req.query.to));

  res.json({
    data: appLogStore.listAllExportEvents({
      limit,
      owner,
      format: format === "csv" || format === "json" ? format : undefined,
      from,
      to,
    }),
  });
});

app.get("/plugin/logging/saved-views", requirePermission("logs:list"), (req: AuthedRequest, res) => {
  const user = req.authUser;
  if (!user) {
    sendError(res, 401, "auth_unauthorized", "Unauthorized");
    return;
  }
  res.json({
    data: appLogStore.listSavedViews(user.id),
  });
});

app.post("/plugin/logging/saved-views", requirePermission("logs:list"), (req: AuthedRequest, res) => {
  const user = req.authUser;
  if (!user) {
    sendError(res, 401, "auth_unauthorized", "Unauthorized");
    return;
  }

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const rawFilters = req.body?.filters;
  if (!name || name.length > 80) {
    sendError(
      res,
      400,
      "logging_saved_view_name_invalid",
      "Saved view name is required and must be <= 80 characters",
    );
    return;
  }
  if (!isRecord(rawFilters)) {
    sendError(res, 400, "logging_saved_view_filters_invalid", "filters must be an object");
    return;
  }

  const normalizedFilters: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawFilters)) {
    if (typeof value === "string" && key.trim()) {
      normalizedFilters[key] = value;
    }
  }

  const savedView = appLogStore.createSavedView({
    ownerUserId: user.id,
    name,
    filters: normalizedFilters,
  });

  res.status(201).json({ ok: true, data: savedView });
});

app.delete(
  "/plugin/logging/saved-views/:id",
  requirePermission("logs:list"),
  (req: AuthedRequest, res) => {
    const user = req.authUser;
    if (!user) {
      sendError(res, 401, "auth_unauthorized", "Unauthorized");
      return;
    }
    const id = readParam(req.params.id).trim();
    if (!id) {
      sendError(res, 400, "logging_saved_view_id_invalid", "Saved view id is required");
      return;
    }

    const removed = appLogStore.deleteSavedView(id, user.id);
    if (!removed) {
      sendError(res, 404, "logging_saved_view_not_found", "Saved view not found");
      return;
    }

    res.json({ ok: true, id });
  },
);

app.get("/plugin/logging/settings", requirePermission("logs:list"), (_req, res) => {
  res.json({
    data: appLogRuntimeSettings,
  });
});

app.get(
  "/plugin/logging/retention-preview",
  requirePermission("logs.settings:update"),
  (req, res) => {
    const retentionDays = Number(readQueryParam(req.query.retentionDays) ?? appLogRuntimeSettings.retentionDays);
    const exportRetentionDays = Number(
      readQueryParam(req.query.exportRetentionDays) ?? appLogRuntimeSettings.exportRetentionDays,
    );

    if (!Number.isFinite(retentionDays) || retentionDays < 1) {
      sendError(res, 400, "logging_preview_retention_invalid", "retentionDays must be >= 1");
      return;
    }
    if (!Number.isFinite(exportRetentionDays) || exportRetentionDays < 1) {
      sendError(
        res,
        400,
        "logging_preview_export_retention_invalid",
        "exportRetentionDays must be >= 1",
      );
      return;
    }

    res.json({
      data: {
        retentionDays,
        exportRetentionDays,
        appLogsOlderThanRetention: appLogStore.countOlderThan(retentionDays),
        exportEventsOlderThanRetention: appLogStore.countExportEventsOlderThan(exportRetentionDays),
        evaluatedAt: new Date().toISOString(),
      },
    });
  },
);

app.put(
  "/plugin/logging/settings",
  requirePermission("logs.settings:update"),
  (req: AuthedRequest, res) => {
    if (!envConfig.allowConfigWrites) {
      writeActivityAudit(req, {
        category: "admin",
        action: "admin.logging.settings.update",
        status: "failure",
        payload: { reason: "config_writes_disabled" },
      });
      sendError(res, 403, "config_writes_disabled", "Config writes are disabled");
      return;
    }

    const retentionDays = Number(req.body?.retentionDays);
    const exportRetentionDays = Number(req.body?.exportRetentionDays);
    const purgeIntervalMinutes = Number(req.body?.purgeIntervalMinutes);
    const purgeEnabled = req.body?.purgeEnabled;
    const redactionEnabled = req.body?.redactionEnabled;

    if (!Number.isFinite(retentionDays) || retentionDays < 1) {
      sendError(res, 400, "logging_settings_retention_invalid", "retentionDays must be >= 1");
      return;
    }
    if (!Number.isFinite(exportRetentionDays) || exportRetentionDays < 1) {
      sendError(
        res,
        400,
        "logging_settings_export_retention_invalid",
        "exportRetentionDays must be >= 1",
      );
      return;
    }
    if (!Number.isFinite(purgeIntervalMinutes) || purgeIntervalMinutes < 1) {
      sendError(
        res,
        400,
        "logging_settings_purge_interval_invalid",
        "purgeIntervalMinutes must be >= 1",
      );
      return;
    }
    if (typeof purgeEnabled !== "boolean" || typeof redactionEnabled !== "boolean") {
      sendError(
        res,
        400,
        "logging_settings_flags_invalid",
        "purgeEnabled and redactionEnabled must be boolean values",
      );
      return;
    }

    appLogRuntimeSettings = appLogStore.saveSettings({
      retentionDays,
      exportRetentionDays,
      purgeIntervalMinutes,
      purgeEnabled,
      redactionEnabled,
    });
    if (appLogRuntimeSettings.purgeEnabled) {
      runAppLogRetentionPurge(true);
    }

    writeActivityAudit(req, {
      category: "admin",
      action: "admin.logging.settings.update",
      status: "success",
      payload: appLogRuntimeSettings,
    });

    res.json({ ok: true, data: appLogRuntimeSettings });
  },
);

app.get("/auth/permissions", requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const roles = rbacStore.getUserRoleNames(user.id);
  const permissions = getEffectivePermissionKeys(user);

  res.json({ roles, permissions });
});

app.get("/config/public", configCacheMiddleware, (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  res.json(resolveRuntimeConfig(profile));
});

app.get("/plugins/status", requirePermission("plugins:list"), (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  const statuses = configStore.readPluginStatuses(profile);
  res.json({ profile, statuses });
});

app.put("/plugins/status/:pluginId", requirePermission("plugins:update"), (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  if (!envConfig.allowConfigWrites) {
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.plugins.status.update",
      status: "failure",
      payload: { profile, reason: "config_writes_disabled" },
    });
    sendError(res, 403, "config_writes_disabled", "Config writes are disabled");
    return;
  }

  const pluginId = String(req.params.pluginId ?? "").trim();
  const status = req.body?.status;
  if (!pluginId) {
    sendError(res, 400, "plugin_id_invalid", "Plugin id is required");
    return;
  }
  if (status !== "active" && status !== "inactive") {
    sendError(res, 400, "plugin_status_invalid", "Plugin status must be active or inactive");
    return;
  }

  const existing = configStore.readPluginStatuses(profile);
  const statusByPluginId = new Map<string, PluginStatus>(Object.entries(existing));
  const getEffectiveStatus = (candidatePluginId: string): PluginStatus => statusByPluginId.get(candidatePluginId) ?? "active";

  if (status === "inactive" && requiredPluginIds.includes(pluginId as (typeof requiredPluginIds)[number])) {
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.plugins.status.update",
      status: "failure",
      payload: { profile, pluginId, pluginStatus: status, reason: "plugin_required" },
    });
    sendError(res, 409, "plugin_status_required", `Plugin "${pluginId}" is required and cannot be deactivated`);
    return;
  }

  if (status === "active") {
    const dependencies = pluginDependencyMap[pluginId] ?? [];
    const inactiveDependencies = dependencies.filter((dependencyId) => getEffectiveStatus(dependencyId) !== "active");
    if (inactiveDependencies.length > 0) {
      writeActivityAudit(req, {
        category: "admin",
        action: "admin.plugins.status.update",
        status: "failure",
        payload: {
          profile,
          pluginId,
          pluginStatus: status,
          reason: "dependencies_inactive",
          inactiveDependencies,
        },
      });
      sendError(
        res,
        409,
        "plugin_dependency_inactive",
        `Cannot activate "${pluginId}" while dependencies are inactive: ${inactiveDependencies.join(", ")}`,
      );
      return;
    }
  }

  if (status === "inactive") {
    const activeDependents = Object.entries(pluginDependencyMap)
      .filter(([dependentPluginId, dependencies]) => dependentPluginId !== pluginId && dependencies.includes(pluginId))
      .filter(([dependentPluginId]) => getEffectiveStatus(dependentPluginId) === "active")
      .map(([dependentPluginId]) => dependentPluginId);

    if (activeDependents.length > 0) {
      writeActivityAudit(req, {
        category: "admin",
        action: "admin.plugins.status.update",
        status: "failure",
        payload: {
          profile,
          pluginId,
          pluginStatus: status,
          reason: "active_dependents",
          activeDependents,
        },
      });
      sendError(
        res,
        409,
        "plugin_dependency_required_by_active",
        `Cannot deactivate "${pluginId}" while active plugins depend on it: ${activeDependents.join(", ")}`,
      );
      return;
    }
  }

  const updated = { ...existing, [pluginId]: status } as Record<string, "active" | "inactive">;
  configStore.savePluginStatuses(profile, updated);
  writeActivityAudit(req, {
    category: "admin",
    action: "admin.plugins.status.update",
    status: "success",
    payload: { profile, pluginId, pluginStatus: status },
  });

  res.json({ ok: true, profile, statuses: updated });
});

app.get("/config/admin", requirePermission("settings:list"), (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  const runtimeConfig = resolveRuntimeConfig(profile);
  writeActivityAudit(req, {
    category: "admin",
    action: "admin.config.read",
    status: "success",
    payload: { profile },
  });
  const payload: RuntimeAdminConfig = {
    ...runtimeConfig,
    allowConfigWrites: envConfig.allowConfigWrites,
  };

  res.json(payload);
});

app.put("/config/admin", requirePermission("settings:update"), (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  if (!envConfig.allowConfigWrites) {
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.config.update",
      status: "failure",
      payload: { profile, reason: "config_writes_disabled" },
    });
    sendError(res, 403, "config_writes_disabled", "Config writes are disabled");
    return;
  }

  const patch = sanitizeRuntimeConfigPatch(req.body);
  const currentPatch = configStore.readPatch(profile) ?? {};
  const mergedPatch = mergeRuntimeConfigPatches(currentPatch, patch);

  configStore.savePatch(profile, mergedPatch);
  writeActivityAudit(req, {
    category: "admin",
    action: "admin.config.update",
    status: "success",
    payload: { profile, patch },
  });

  res.json({ ok: true, config: resolveRuntimeConfig(profile) });
});

app.get("/config/admin/export", requirePermission("settings:list"), (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  const runtimeConfig = resolveRuntimeConfig(profile);
  const patch = configStore.readPatch(profile) ?? {};
  writeActivityAudit(req, {
    category: "admin",
    action: "admin.config.export",
    status: "success",
    payload: { profile },
  });
  res.json({
    version: 1,
    profile,
    exportedAt: new Date().toISOString(),
    patch,
    runtime: runtimeConfig,
  });
});

app.post("/config/admin/import", requirePermission("settings:update"), (req, res) => {
  const profile = getRequestedConfigProfile(req.query.profile);
  if (!envConfig.allowConfigWrites) {
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.config.import",
      status: "failure",
      payload: { profile, reason: "config_writes_disabled" },
    });
    sendError(res, 403, "config_writes_disabled", "Config writes are disabled");
    return;
  }

  const patch = resolveImportRuntimeConfigPatch(req.body);
  configStore.savePatch(profile, patch);
  writeActivityAudit(req, {
    category: "admin",
    action: "admin.config.import",
    status: "success",
    payload: { profile, patch },
  });
  res.json({ ok: true, profile, config: resolveRuntimeConfig(profile) });
});

app.post("/auth/login", InputValidator.createMiddleware(schemas.login), (req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  return authAdapters.direct.login?.({ req, res, runtimeConfig });
});

app.post("/auth/sso/start", async (req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  const provider = req.body?.provider as AuthProviderKey | undefined;

  if (provider !== "oidc" && provider !== "saml") {
    sendError(res, 400, "auth_sso_provider_invalid", "Provider must be oidc or saml");
    return;
  }

  if (!runtimeConfig.authProviders[provider].enabled) {
    sendError(res, 403, "auth_sso_provider_disabled", `${provider.toUpperCase()} is disabled`, {
      provider,
    });
    return;
  }

  const adapter = authAdapters[provider];
  if (!adapter.startSso) {
    sendError(
      res,
      400,
      "auth_sso_provider_start_unsupported",
      `Provider ${provider} does not support SSO start`,
      { provider },
    );
    return;
  }

  await adapter.startSso({ req, res, runtimeConfig });
});

app.get("/auth/oidc/callback", async (req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  await authAdapters.oidc.callback?.({ req, res, runtimeConfig });
});

app.post("/auth/saml/acs", async (req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  await authAdapters.saml.callback?.({ req, res, runtimeConfig });
});

app.get("/auth/diagnostics", requirePermission("settings:list"), (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  const diagnostics = {
    direct: {
      enabled: runtimeConfig.authProviders.direct.enabled,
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
      enabled: runtimeConfig.authProviders.oidc.enabled,
      ready: Boolean(runtimeConfig.oidc.discoveryUrl && runtimeConfig.oidc.clientId),
      checks: [
        {
          name: "OIDC discovery URL",
          ok: Boolean(runtimeConfig.oidc.discoveryUrl),
          detail: runtimeConfig.oidc.discoveryUrl ? "Configured" : "Missing OIDC_DISCOVERY_URL",
        },
        {
          name: "OIDC client ID",
          ok: Boolean(runtimeConfig.oidc.clientId),
          detail: runtimeConfig.oidc.clientId ? "Configured" : "Missing OIDC_CLIENT_ID",
        },
        {
          name: "OIDC redirect URI",
          ok: Boolean(envConfig.oidc.redirectUri),
          detail: envConfig.oidc.redirectUri,
        },
        {
          name: "OIDC role claim keys",
          ok: envConfig.oidc.roleClaimKeys.length > 0,
          detail: envConfig.oidc.roleClaimKeys.join(", "),
        },
        {
          name: "OIDC admin role values",
          ok: envConfig.oidc.adminRoleValues.length > 0,
          detail: envConfig.oidc.adminRoleValues.join(", "),
        },
      ],
    },
    saml: {
      enabled: runtimeConfig.authProviders.saml.enabled,
      ready: Boolean(
        runtimeConfig.saml.entryPoint &&
          (envConfig.samlRuntime.trustProxyAssertion ||
            envConfig.samlRuntime.allowUnsignedAssertion ||
            envConfig.samlRuntime.idpCert),
      ),
      checks: [
        {
          name: "SAML entrypoint",
          ok: Boolean(runtimeConfig.saml.entryPoint),
          detail: runtimeConfig.saml.entryPoint ? "Configured" : "Missing SAML_ENTRY_POINT",
        },
        {
          name: "SAML IdP signing cert",
          ok: Boolean(envConfig.samlRuntime.idpCert),
          detail: envConfig.samlRuntime.idpCert
            ? "Configured (signed assertion validation enabled)"
            : "Missing SAML_IDP_CERT/SAML_IDP_CERT_PATH",
        },
        {
          name: "SAML callback URL",
          ok: Boolean(envConfig.samlRuntime.callbackUrl),
          detail: envConfig.samlRuntime.callbackUrl,
        },
        {
          name: "SAML trusted proxy assertion",
          ok: envConfig.samlRuntime.trustProxyAssertion,
          detail: envConfig.samlRuntime.trustProxyAssertion
            ? "Enabled (expects validated identity headers from upstream)"
            : "Disabled",
        },
        {
          name: "SAML unsigned assertion parsing",
          ok: envConfig.samlRuntime.allowUnsignedAssertion,
          detail: envConfig.samlRuntime.allowUnsignedAssertion
            ? "Enabled (development/testing only)"
            : "Disabled",
        },
        {
          name: "SAML role attribute names",
          ok: envConfig.samlRuntime.roleAttributeNames.length > 0,
          detail: envConfig.samlRuntime.roleAttributeNames.join(", "),
        },
        {
          name: "SAML admin role values",
          ok: envConfig.samlRuntime.adminRoleValues.length > 0,
          detail: envConfig.samlRuntime.adminRoleValues.join(", "),
        },
      ],
    },
    runtime: {
      pendingOidcStates: oidcPendingStates.size,
      auditRetention: {
        enabled: envConfig.audit.purgeEnabled,
        retentionDays: envConfig.audit.retentionDays,
        purgeIntervalMinutes: envConfig.audit.purgeIntervalMinutes,
      },
      csrfBypass: {
        enabled: csrfBypassAnalysis.enabled,
        tokenCount: csrfBypassAnalysis.tokenCount,
        weakTokenCount: csrfBypassAnalysis.weakCount,
      },
      secretValidation: {
        mode: secretValidation.mode,
        enabled: secretValidation.enabled,
        issueCount: secretValidation.issueCount,
        highSeverityCount: secretValidation.highSeverityCount,
      },
      observability: {
        structuredRequestLogsEnabled: envConfig.observability.structuredRequestLogsEnabled,
        metricsEnabled: envConfig.observability.metricsEnabled,
        traceHeaderEnabled: envConfig.observability.traceHeaderEnabled,
        appLogs: appLogRuntimeSettings,
        externalLogSink: {
          enabled: appLogExternalSink.enabled,
          urlConfigured: Boolean(envConfig.appLogExternalSink.url.trim()),
          timeoutMs: envConfig.appLogExternalSink.timeoutMs,
        },
      },
      postLoginRedirects: {
        oidc: envConfig.oidc.postLoginRedirectUrl,
        saml: envConfig.samlRuntime.postLoginRedirectUrl,
      },
    },
  };

  res.json(diagnostics);
});

app.get("/auth/me", requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.authUser });
});

app.get("/auth/sessions", requirePermission("auth.sessions:list"), (req: AuthedRequest, res) => {
  const userId = readQueryParam(req.query.userId);
  const includeRevoked = readQueryParam(req.query.includeRevoked) === "true";
  const limitParam = Number(readQueryParam(req.query.limit) ?? "100");
  const limit = Number.isFinite(limitParam) ? limitParam : 100;
  const currentSessionId = req.authToken ? sessionStore.getSessionIdForToken(req.authToken) : null;

  const data = sessionStore
    .listSessions({
      userId,
      includeRevoked,
      limit,
    })
    .map((session) => ({
      ...session,
      current: Boolean(currentSessionId && session.id === currentSessionId),
    }));

  res.json({ data });
});

app.post("/auth/sessions/:id/revoke", requirePermission("auth.sessions:update"), (req: AuthedRequest, res) => {
  const id = readParam(req.params.id).trim();
  if (!id) {
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.session.revoke",
      status: "failure",
      payload: { reason: "missing_session_id" },
    });
    sendError(res, 400, "auth_session_id_required", "Session id is required");
    return;
  }

  const session = sessionStore.findSessionById(id);
  if (!session) {
    writeActivityAudit(req, {
      category: "admin",
      action: "admin.session.revoke",
      status: "failure",
      payload: {
        sessionId: id,
        reason: "session_not_found",
      },
    });
    sendError(res, 404, "auth_session_not_found", "Session not found");
    return;
  }

  const reason =
    typeof req.body?.reason === "string" && req.body.reason.trim()
      ? req.body.reason.trim()
      : "admin_revoke";
  const revoked = sessionStore.revokeSessionById(id, reason) > 0;
  writeActivityAudit(req, {
    category: "admin",
    action: "admin.session.revoke",
    status: revoked ? "success" : "failure",
    targetUserId: session.user.id,
    targetEmail: session.user.email,
    payload: {
      sessionId: id,
      reason,
      revoked,
    },
  });
  res.json({ ok: true, revoked });
});

app.post("/auth/logout", requireAuth, (req: AuthedRequest, res) => {
  const allSessions = req.body?.allSessions === true;
  let invalidatedSessions = 0;
  if (allSessions && req.authUser) {
    invalidatedSessions = sessionStore.revokeUserSessions(req.authUser.id, "logout_all");
  } else if (req.authToken) {
    invalidatedSessions = sessionStore.revokeSession(req.authToken, "logout");
  }

  writeActivityAudit(req, {
    category: "auth",
    action: "auth.logout",
    status: "success",
    payload: {
      allSessions,
      invalidatedSessions,
    },
  });
  clearAuthCookies(res);
  res.json({ ok: true, invalidatedSessions });
});

app.get("/rbac/roles", rbacCacheMiddleware, requirePermission("rbac.roles:list"), (_req, res) => {
  res.json({ data: rbacStore.getRoles() });
});

app.post("/rbac/roles", InputValidator.createMiddleware(schemas.createRole), requirePermission("rbac.roles:create"), (req: AuthedRequest, res) => {
  const name = String(req.body?.name ?? "").trim();
  const description = String(req.body?.description ?? "").trim();

  if (!name) {
    sendError(res, 400, "rbac_role_name_required", "Role name is required");
    return;
  }

  try {
    const role = rbacStore.createRole({ name, description });
    writeRbacAudit(req, {
      action: "rbac.role.create",
      entityType: "role",
      entityId: role.id,
      payload: { role },
    });
    res.status(201).json({ data: role });
  } catch {
    sendError(res, 409, "rbac_role_conflict", "Role already exists");
  }
});

app.put("/rbac/roles/:id", requirePermission("rbac.roles:update"), (req: AuthedRequest, res) => {
  const roleId = readParam(req.params.id);
  const before = rbacStore.getRoles().find((role) => role.id === roleId) ?? null;
  const role = rbacStore.updateRole(roleId, {
    name: typeof req.body?.name === "string" ? req.body.name : undefined,
    description: typeof req.body?.description === "string" ? req.body.description : undefined,
  });

  if (!role) {
    sendError(res, 404, "rbac_role_not_found", "Role not found");
    return;
  }

  writeRbacAudit(req, {
    action: "rbac.role.update",
    entityType: "role",
    entityId: roleId,
    payload: {
      before,
      after: role,
    },
  });
  res.json({ data: role });
});

app.delete("/rbac/roles/:id", requirePermission("rbac.roles:delete"), (req: AuthedRequest, res) => {
  const roleId = readParam(req.params.id);
  const before = rbacStore.getRoles().find((role) => role.id === roleId) ?? null;
  const removed = rbacStore.deleteRole(roleId);
  if (!removed) {
    sendError(res, 404, "rbac_role_not_found", "Role not found");
    return;
  }

  writeRbacAudit(req, {
    action: "rbac.role.delete",
    entityType: "role",
    entityId: roleId,
    payload: { before },
  });
  res.json({ ok: true });
});

app.get("/rbac/permissions", rbacCacheMiddleware, requirePermission("rbac.permissions:list"), (_req, res) => {
  res.json({ data: rbacStore.getPermissions() });
});

app.get("/rbac/roles/:id/permissions", requirePermission("rbac.permissions:list"), (req, res) => {
  const roleId = readParam(req.params.id);
  res.json({ data: rbacStore.getRolePermissionKeys(roleId) });
});

app.put(
  "/rbac/roles/:id/permissions",
  requirePermission("rbac.permissions:update"),
  (req: AuthedRequest, res) => {
  const roleId = readParam(req.params.id);
  const before = rbacStore.getRolePermissionKeys(roleId);
  const permissions = Array.isArray(req.body?.permissions)
    ? req.body.permissions.filter((value: unknown): value is string => typeof value === "string")
    : [];

  rbacStore.setRolePermissionsByKeys(roleId, permissions);
  writeRbacAudit(req, {
    action: "rbac.role_permissions.update",
    entityType: "role",
    entityId: roleId,
    payload: {
      before,
      after: permissions,
    },
  });
  res.json({ ok: true });
});

app.get("/rbac/users/:userId/roles", requirePermission("rbac.permissions:list"), (req, res) => {
  const userId = readParam(req.params.userId);
  res.json({ data: rbacStore.getUserRoleNames(userId) });
});

app.put("/rbac/users/:userId/roles", requirePermission("rbac.assignments:update"), (req: AuthedRequest, res) => {
  const userId = readParam(req.params.userId);
  const before = rbacStore.getUserRoleNames(userId);
  const roles = Array.isArray(req.body?.roles)
    ? req.body.roles.filter((value: unknown): value is string => typeof value === "string")
    : [];

  rbacStore.setUserRolesByName(userId, roles);
  writeRbacAudit(req, {
    action: "rbac.user_roles.update",
    entityType: "user",
    entityId: userId,
    payload: {
      before,
      after: roles,
    },
  });
  res.json({ ok: true });
});

app.get("/rbac/files/access", requirePermission("files:list"), (req, res) => {
  const filePath = typeof req.query.filePath === "string" ? req.query.filePath : undefined;
  res.json({ data: rbacStore.listFilePermissions(filePath) });
});

app.put("/rbac/files/access", requirePermission("files:share"), (req: AuthedRequest, res) => {
  const filePath = String(req.body?.filePath ?? "").trim();
  const subjectType =
    req.body?.subjectType === "role" || req.body?.subjectType === "user"
      ? req.body.subjectType
      : null;
  const subjectId = String(req.body?.subjectId ?? "").trim();
  const permission = String(req.body?.permission ?? "").trim();

  if (!filePath || !subjectType || !subjectId || !permission) {
    sendError(
      res,
      400,
      "rbac_file_grant_required_fields",
      "filePath, subjectType, subjectId, permission are required",
    );
    return;
  }

  const grant = rbacStore.upsertFilePermission({
    filePath,
    subjectType,
    subjectId,
    permission,
  });

  writeRbacAudit(req, {
    action: "rbac.file_grant.upsert",
    entityType: "file_permission",
    entityId: grant.id,
    payload: {
      grant,
    },
  });

  res.json({ data: grant });
});

app.get("/rbac/audit", requirePermission("rbac.permissions:list"), (req, res) => {
  const rawLimit = readQueryParam(req.query.limit);
  const parsedLimit = rawLimit ? Number(rawLimit) : undefined;
  const limit = Number.isFinite(parsedLimit) ? parsedLimit : 100;

  const action = readQueryParam(req.query.action);
  const actor = readQueryParam(req.query.actor);
  const entity = readQueryParam(req.query.entity);
  const entityType = readQueryParam(req.query.entityType);
  const entityId = readQueryParam(req.query.entityId);
  const from = toIsoDateString(readQueryParam(req.query.from));
  const to = toIsoDateString(readQueryParam(req.query.to));

  res.json({
    data: auditStore.list({
      limit,
      action,
      actor,
      entity,
      entityType,
      entityId,
      from,
      to,
    }),
  });
});

app.get("/audit/activity", requirePermission("audit.activity:list"), (req, res) => {
  const rawLimit = readQueryParam(req.query.limit);
  const parsedLimit = rawLimit ? Number(rawLimit) : undefined;
  const limit = Number.isFinite(parsedLimit) ? parsedLimit : 100;

  const category = readQueryParam(req.query.category);
  const action = readQueryParam(req.query.action);
  const status = readQueryParam(req.query.status);
  const actor = readQueryParam(req.query.actor);
  const from = toIsoDateString(readQueryParam(req.query.from));
  const to = toIsoDateString(readQueryParam(req.query.to));

  res.json({
    data: activityAuditStore.list({
      limit,
      category,
      action,
      status,
      actor,
      from,
      to,
    }),
  });
});

registerApiPlugins({
  app,
  pluginContext: {
    sqlitePath: envConfig.sqlitePath,
    guards: createApiGuardTemplate({
      requireAuth,
      requireAdmin,
      requirePermission,
    }),
    requireAuth,
    requireAdmin,
    requirePermission,
    validateBody: createBodyValidationMiddleware,
  },
});

export const startApiServer = () => {
  return app.listen(envConfig.port, () => {
    // eslint-disable-next-line no-console
    console.log(`API listening on http://localhost:${envConfig.port}`);
  });
};

const entryArg = process.argv[1];
const isMainModule = entryArg ? import.meta.url === pathToFileURL(entryArg).href : false;
if (isMainModule) {
  startApiServer();
}
