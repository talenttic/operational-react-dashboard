import { pathToFileURL } from "node:url";
import express, { type Request, type Response } from "express";
import { SqliteRbacStore } from "./rbac";
import { SqliteUserStore } from "./users";
import { SqliteAuditStore } from "./audit";
import { SqliteActivityAuditStore } from "./activityAudit";
import { SqliteSessionStore } from "./sessions";
import { SqliteAppLogStore, type AppLogSettings } from "./appLogs";
import { renderApiHomePage } from "./apiHomePage";
import { buildDatabaseStatusResponse, buildHealthResponse } from "./apiStatus";
import { createAppLogExportResponse } from "./appLogExportResponse";
import { handleAppLogExport } from "./appLogExportRoute";
import { readAllExportEventsFilters, readOwnerExportEventsLimit } from "./appLogExportQueries";
import {
  handleAllExportEventsList,
  handleOwnerExportEventsList,
} from "./appLogExportEventsRoute";
import { handleAppLogList } from "./appLogListRoute";
import {
  handleAppLogRetentionPreview,
  handleAppLogSettingsRead,
  handleAppLogSettingsUpdate,
} from "./appLogSettingsRoute";
import { handleActivityAuditList, handleRbacAuditList } from "./auditListRoute";
import { readRetentionPreviewQuery } from "./appLogSettingsQueries";
import { validateAppLogSettingsUpdateBody } from "./appLogSettingsUpdate";
import { writeAdminFailureActivityAudit, writeAdminSuccessActivityAudit } from "./activityAuditEvents";
import { handleConfigAdminRead } from "./configAdminRead";
import {
  handleSavedViewsCreate,
  handleSavedViewsDelete,
  handleSavedViewsList,
} from "./appLogSavedViewsRoute";
import { handlePluginStatusList } from "./pluginStatusListRoute";
import { handlePluginStatusUpdate } from "./pluginStatusRoute";
import { handleConfigPublicRead } from "./configPublicRoute";
import { readActivityAuditListFilters, readRbacAuditListFilters } from "./auditQueryFilters";
import { createExternalAppLogSink } from "./appLogSink";
import { readAppLogFilters, toFilterSnapshot } from "./appLogFilters";
import { createRequestedConfigProfileReader } from "./configProfile";
import { readProfilePatchOrDefault, resolveRequestedProfile } from "./configProfileAccess";
import { handleConfigAdminExport } from "./configAdminExport";
import { handleConfigAdminImport } from "./configAdminImport";
import { handleConfigAdminUpdate } from "./configAdminUpdate";
import { enforceConfigWritesEnabled } from "./configWriteGuard";
import { sendConfigWritesDisabledError } from "./configWriteErrors";
import { SqliteConfigStore } from "./configStore";
import { escapeCsvValue } from "./csv";
import { sendError } from "./httpErrors";
import { isUnsafeMethod } from "./httpMethod";
import { getSourceIp } from "./httpRequest";
import { normalizeApiJsonBody } from "./httpResponseNormalization";
import { handleExtensionsContractsRead } from "./extensionsContractsRoute";
import { FixedWindowRateLimiter } from "./rateLimiter";
import { redactSensitiveData } from "./redaction";
import {
  handleRbacPermissionsList,
  handleRbacRolePermissionsRead,
  handleRbacRolePermissionsUpdate,
  handleRbacUserRolesRead,
  handleRbacUserRolesUpdate,
} from "./rbacAssignmentsRoute";
import { handleRbacFileAccessList, handleRbacFileAccessUpsert } from "./rbacFileAccessRoute";
import {
  handleRbacRoleCreate,
  handleRbacRoleDelete,
  handleRbacRolesList,
  handleRbacRoleUpdate,
} from "./rbacRolesRoute";
import { createDatabaseStatusResolver } from "./dbStatus";
import {
  analyzeCsrfBypassTokens,
  createAllowedRequestOriginChecker,
  resolveAllowedWebOrigin,
} from "./securityRuntime";
import { readQueryParam } from "./httpParams";
import { loadEnvFromKnownRoots, resolveProjectRoot } from "./envBootstrap";
import { loadEnvConfig } from "./envConfig";
import { createRbacAuditWriter } from "./rbacAuditWriter";
import { runStartupValidation } from "./startupValidation";
import { warnOnCsrfBypassAnalysis } from "./startupWarnings";
import { createRuntimeConfigResolver } from "./runtimeConfigResolver";
import { resolveRoleFromOidcClaims, resolveRoleFromSamlIdentity } from "./authRoleMapping";
import type { AuthAdapterRegistry } from "./auth/adapters";
import { createAuthAdapterRegistry } from "./auth/adapterRegistry";
import { registerAuthAdapterRoutes } from "./auth/authAdapterRoutes";
import { createActivityAuditWriter } from "./auth/activityAudit";
import { handleAuthDiagnosticsRead } from "./auth/authDiagnosticsRoute";
import { createAuthHttpSessionHelpers } from "./auth/httpSession";
import { registerAuthIdentityRoutes } from "./auth/authIdentityRoutes";
import {
  createEffectivePermissionKeysResolver,
  createRequireAdmin,
  createRequireAuth,
  createRequirePermission,
} from "./auth/permissionGuard";
import { isAdminRateLimitedRoute, isAuthRateLimitedRoute } from "./auth/rateLimitRoutes";
import { registerAuthSessionRoutes } from "./auth/authSessionRoutes";
import {
  validateSignedSamlResponse,
} from "./auth/samlCallback";
import {
  canBypassCsrf,
} from "./auth/csrfBypass";
import {
  createDirectLoginHandler,
  createOidcCallbackHandler,
  createOidcStartHandler,
  createSamlAcsHandler,
  createSamlStartHandler,
} from "./auth/ssoHandlers";
import { createSsoErrorRedirectUrl, createSsoRedirectUrl } from "./auth/ssoRedirect";
import { registerApiPlugins } from "./plugins/registry";
import {
  createApiGuardTemplate,
  createBodyValidationMiddleware,
  createStructuredRequestLoggingMiddleware,
} from "./middleware/template";
import { createCorsMiddleware } from "./middleware/cors";
import { createApiRateLimitMiddleware } from "./middleware/rateLimit";
import { createRequestResponseLoggingMiddleware } from "./middleware/requestResponseLogging";
import { InputValidator, schemas } from "./middleware/inputValidation";
import { createHttpMetrics } from "./observability";
import { createCacheMiddleware } from "./middleware/caching";
import type {
  AppUser,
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

loadEnvFromKnownRoots();
const projectRoot = resolveProjectRoot();

const envConfig = loadEnvConfig(projectRoot);
const { secretValidation } = runStartupValidation(envConfig);
const resolveRuntimeConfig = createRuntimeConfigResolver({
  envConfig,
  readPatch: (profile) => configStore.readPatch(profile),
});
const resolveDatabaseStatus = createDatabaseStatusResolver({
  sqlitePath: envConfig.sqlitePath,
  postgresUrl: envConfig.postgresUrl,
  supabaseUrl: envConfig.supabaseUrl,
  supabaseServiceRoleKey: envConfig.supabaseServiceRoleKey,
});
const authHttpSession = createAuthHttpSessionHelpers({
  sessionCookieName: envConfig.session.cookieName,
  csrfCookieName: envConfig.session.csrfCookieName,
  ttlMinutes: envConfig.session.ttlMinutes,
  cookieSecure: envConfig.session.cookieSecure,
  cookieSameSite: envConfig.session.cookieSameSite,
});
const csrfBypassAnalysis = analyzeCsrfBypassTokens(envConfig.session.csrfBypassTokens);
warnOnCsrfBypassAnalysis(csrfBypassAnalysis);
const allowedWebOrigin = resolveAllowedWebOrigin(envConfig.webUrl);
const isAllowedRequestOrigin = createAllowedRequestOriginChecker({
  allowedWebOrigin,
  nodeEnv: process.env.NODE_ENV,
});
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

const finalizeLogin = (user: AppUser) => {
  const { token } = sessionStore.createSession(user, Math.max(1, envConfig.session.ttlMinutes));
  rbacStore.ensureUserRole(user.id, user.role);
  return { token, user };
};

userStore.upsertDirectUser({
  email: envConfig.directAuth.email,
  password: envConfig.directAuth.password,
  name: envConfig.directAuth.name,
  role: envConfig.directAuth.role,
});

interface AuthedRequest extends Request {
  authUser?: AppUser;
  authToken?: string;
  authSource?: "bearer" | "cookie";
}

const getRequestedConfigProfile = createRequestedConfigProfileReader(envConfig.configProfiles.active);

const authRateLimiter = new FixedWindowRateLimiter(
  Math.max(1, envConfig.rateLimit.authMax),
  Math.max(1000, envConfig.rateLimit.authWindowMs),
);

const adminRateLimiter = new FixedWindowRateLimiter(
  Math.max(1, envConfig.rateLimit.adminMax),
  Math.max(1000, envConfig.rateLimit.adminWindowMs),
);

const writeRbacAudit = createRbacAuditWriter({
  recordAudit: (event) => auditStore.record(event),
  getSourceIp,
});

const writeActivityAudit = createActivityAuditWriter({
  activityAuditStore,
  getSourceIp,
  emitWebhookEvent,
});

const requireAuth = createRequireAuth({
  getSessionToken: (req) => authHttpSession.getSessionToken(req),
  getActiveSession: (token) => sessionStore.getActiveSession(token),
  isUnsafeMethod,
  canBypassCsrf,
  csrfBypassTokens: envConfig.session.csrfBypassTokens,
  csrfCookieName: envConfig.session.csrfCookieName,
  readCookieValue: (req, name) => authHttpSession.readCookieValue(req, name),
  validateCsrfToken: authHttpSession.validateCsrfToken,
  recordCsrfBypassAudit: ({ req, user, method, path }) => {
    auditStore.record({
      actor: user,
      action: "security.csrf.bypass",
      entityType: "request",
      entityId: path,
      payload: {
        method,
        reason: "trusted_bypass_token",
      },
      sourceIp: getSourceIp(req),
    });
  },
  sendError,
});

const requireAdmin = createRequireAdmin({
  requireAuth,
  sendError,
});

const getEffectivePermissionKeys = createEffectivePermissionKeysResolver({
  getUserEffectivePermissionKeys: (userId) => rbacStore.getUserEffectivePermissionKeys(userId),
});

const requirePermission = createRequirePermission({
  requireAuth,
  getEffectivePermissionKeys,
  sendError,
});

const handleDirectLogin = createDirectLoginHandler({
  userStore,
  finalizeLogin,
  setAuthCookies: (res, token) => authHttpSession.setAuthCookies(res, token),
  writeActivityAudit,
  sendError,
});

const handleOidcStart = createOidcStartHandler({
  oidcPendingStates,
  env: {
    redirectUri: envConfig.oidc.redirectUri,
    scopes: envConfig.oidc.scopes,
  },
  sendError,
});

const handleSamlStart = createSamlStartHandler({
  samlPendingStates,
  env: {
    trustProxyAssertion: envConfig.samlRuntime.trustProxyAssertion,
    allowUnsignedAssertion: envConfig.samlRuntime.allowUnsignedAssertion,
    idpCert: envConfig.samlRuntime.idpCert,
  },
  sendError,
});

const handleOidcCallback = createOidcCallbackHandler({
  oidcPendingStates,
  env: {
    redirectUri: envConfig.oidc.redirectUri,
    postLoginRedirectUrl: envConfig.oidc.postLoginRedirectUrl,
    clientSecret: envConfig.oidc.clientSecret,
    adminEmails: envConfig.oidc.adminEmails,
    roleClaimKeys: envConfig.oidc.roleClaimKeys,
    adminRoleValues: envConfig.oidc.adminRoleValues,
  },
  resolveRoleFromOidcClaims,
  userStore,
  finalizeLogin,
  setAuthCookies: (res, token) => authHttpSession.setAuthCookies(res, token),
  createSsoRedirectUrl,
  createSsoErrorRedirectUrl,
  writeActivityAudit,
});

const handleSamlAcs = createSamlAcsHandler({
  samlPendingStates,
  env: {
    trustProxyAssertion: envConfig.samlRuntime.trustProxyAssertion,
    allowUnsignedAssertion: envConfig.samlRuntime.allowUnsignedAssertion,
    idpCert: envConfig.samlRuntime.idpCert,
    roleAttributeNames: envConfig.samlRuntime.roleAttributeNames,
    adminEmails: envConfig.samlRuntime.adminEmails,
    adminRoleValues: envConfig.samlRuntime.adminRoleValues,
    postLoginRedirectUrl: envConfig.samlRuntime.postLoginRedirectUrl,
  },
  resolveRoleFromSamlIdentity,
  validateSignedAssertion: (assertion, runtimeConfig) =>
    validateSignedSamlResponse({
      rawAssertion: assertion,
      runtimeEntityId: runtimeConfig.saml.entityId,
      config: {
        idpCert: envConfig.samlRuntime.idpCert,
        callbackUrl: envConfig.samlRuntime.callbackUrl,
        audience: envConfig.samlRuntime.audience,
        idpIssuer: envConfig.samlRuntime.idpIssuer,
        acceptedClockSkewMs: envConfig.samlRuntime.acceptedClockSkewMs,
        maxAssertionAgeMs: envConfig.samlRuntime.maxAssertionAgeMs,
      },
    }),
  userStore,
  finalizeLogin,
  setAuthCookies: (res, token) => authHttpSession.setAuthCookies(res, token),
  createSsoRedirectUrl,
  createSsoErrorRedirectUrl,
  writeActivityAudit,
});

const authAdapters: AuthAdapterRegistry = createAuthAdapterRegistry({
  handleDirectLogin,
  handleOidcStart,
  handleOidcCallback,
  handleSamlStart,
  handleSamlAcs,
});

export const app = express();

app.use(
  createCorsMiddleware({
    isAllowedRequestOrigin,
  }),
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false, limit: "2mb" }));

app.use(
  createRequestResponseLoggingMiddleware({
    traceHeaderEnabled: envConfig.observability.traceHeaderEnabled,
    isRedactionEnabled: () => appLogRuntimeSettings.redactionEnabled,
    recordAppLog: (entry) => appLogStore.record(entry),
    emitAppLog: (entry) => appLogExternalSink.emit(entry),
    redactSensitiveData: (value) => redactSensitiveData(value),
    normalizeApiJsonBody: (value) => normalizeApiJsonBody(value),
  }),
);

app.use(
  createStructuredRequestLoggingMiddleware({
    enabled: envConfig.observability.structuredRequestLogsEnabled,
    getSourceIp,
  }),
);
app.use(httpMetrics.middleware);

app.use(
  createApiRateLimitMiddleware({
    enabled: envConfig.rateLimit.enabled,
    getSourceIp,
    isAuthRateLimitedRoute,
    isAdminRateLimitedRoute,
    authRateLimiter,
    adminRateLimiter,
    sendError,
  }),
);

app.get("/", (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  const databaseStatus = resolveDatabaseStatus(runtimeConfig);
  const html = renderApiHomePage({
    webUrl: envConfig.webUrl,
    configSource: runtimeConfig.source,
    databaseProvider: runtimeConfig.databaseProvider,
    databaseReady: databaseStatus.ready,
  });

  res.status(200).type("html").send(html);
});

app.get("/health", (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  const databaseStatus = resolveDatabaseStatus(runtimeConfig);
  res.json(
    buildHealthResponse({
      runtimeConfig,
      databaseStatus,
    }),
  );
});

app.get("/database/status", (_req, res) => {
  const runtimeConfig = resolveRuntimeConfig();
  res.json(buildDatabaseStatusResponse(resolveDatabaseStatus(runtimeConfig)));
});

app.get("/metrics", httpMetrics.handler);

app.get("/extensions/contracts", (_req, res) => {
  handleExtensionsContractsRead({
    res,
    extensionContractVersion: EXTENSION_CONTRACT_VERSION,
    minimumSupportedVersion: EXTENSION_CONTRACT_MINIMUM_SUPPORTED_VERSION,
    deprecationWindowDays: EXTENSION_CONTRACT_DEPRECATION_WINDOW_DAYS,
  });
});

app.get("/logs", requirePermission("logs:list"), (req, res) => {
  handleAppLogList({
    res,
    query: req.query,
    readAppLogFilters,
    listLogs: (filters) => appLogStore.list(filters),
  });
});

app.get("/plugin/logging/export", requirePermission("logs:list"), (req, res) => {
  handleAppLogExport({
    req,
    res,
    user: (req as AuthedRequest).authUser,
    query: req.query,
    readAppLogFilters,
    readFormat: (query) => (readQueryParam(query.format) === "csv" ? "csv" : "json"),
    listLogs: (filters) => appLogStore.list(filters),
    toFilterSnapshot,
    recordExportEvent: (args) => appLogStore.recordExportEvent(args),
    writeAdminSuccess: ({ req: auditReq, action, actor, payload }) => {
      writeAdminSuccessActivityAudit({
        req: auditReq,
        writeActivityAudit,
        action,
        actor,
        payload,
      });
    },
    createExportResponse: ({ format, timestamp, filters, data }) =>
      createAppLogExportResponse({
        format,
        timestamp,
        filters,
        data,
        escapeCsvValue,
      }),
  });
});

app.get("/plugin/logging/exports", requirePermission("logs:list"), (req: AuthedRequest, res) => {
  handleOwnerExportEventsList({
    res,
    user: req.authUser,
    query: req.query,
    listExportEvents: (ownerUserId, limit) => appLogStore.listExportEvents(ownerUserId, limit),
    readOwnerExportEventsLimit,
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.get("/plugin/logging/exports/all", requirePermission("logs.exports:list"), (req, res) => {
  handleAllExportEventsList({
    res,
    query: req.query,
    listAllExportEvents: (filters) => appLogStore.listAllExportEvents(filters),
    readAllExportEventsFilters,
  });
});

app.get("/plugin/logging/saved-views", requirePermission("logs:list"), (req: AuthedRequest, res) => {
  handleSavedViewsList({
    res,
    user: req.authUser,
    listSavedViews: (ownerUserId) => appLogStore.listSavedViews(ownerUserId),
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.post("/plugin/logging/saved-views", requirePermission("logs:list"), (req: AuthedRequest, res) => {
  handleSavedViewsCreate({
    res,
    user: req.authUser,
    body: req.body,
    createSavedView: (input) => appLogStore.createSavedView(input),
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.delete(
  "/plugin/logging/saved-views/:id",
  requirePermission("logs:list"),
  (req: AuthedRequest, res) => {
    handleSavedViewsDelete({
      res,
      user: req.authUser,
      idParam: req.params.id,
      deleteSavedView: (id, ownerUserId) => appLogStore.deleteSavedView(id, ownerUserId),
      sendError: (status, code, message) => sendError(res, status, code, message),
    });
  },
);

app.get("/plugin/logging/settings", requirePermission("logs:list"), (_req, res) => {
  handleAppLogSettingsRead({
    res,
    runtimeSettings: appLogRuntimeSettings,
  });
});

app.get(
  "/plugin/logging/retention-preview",
  requirePermission("logs.settings:update"),
  (req, res) => {
    handleAppLogRetentionPreview({
      res,
      query: req.query,
      runtimeSettings: appLogRuntimeSettings,
      readRetentionPreviewQuery,
      countOlderThan: (retentionDays) => appLogStore.countOlderThan(retentionDays),
      countExportEventsOlderThan: (retentionDays) =>
        appLogStore.countExportEventsOlderThan(retentionDays),
      sendError: (status, code, message) => sendError(res, status, code, message),
    });
  },
);

app.put(
  "/plugin/logging/settings",
  requirePermission("logs.settings:update"),
  (req: AuthedRequest, res) => {
    handleAppLogSettingsUpdate({
      req,
      res,
      body: req.body,
      allowConfigWrites: envConfig.allowConfigWrites,
      enforceConfigWritesEnabled,
      validateAppLogSettingsUpdateBody,
      saveSettings: (settings) => appLogStore.saveSettings(settings),
      setRuntimeSettings: (settings) => {
        appLogRuntimeSettings = settings;
      },
      runRetentionPurge: (force) => runAppLogRetentionPurge(force),
      writeAdminSuccess: ({ req: auditReq, action, payload }) => {
        writeAdminSuccessActivityAudit({
          req: auditReq,
          writeActivityAudit,
          action,
          payload,
        });
      },
      writeAdminFailure: ({ req: auditReq, action, payload }) => {
        writeAdminFailureActivityAudit({
          req: auditReq,
          writeActivityAudit,
          action,
          payload,
        });
      },
      sendConfigWritesDisabled: () => sendConfigWritesDisabledError(res),
      sendError: (status, code, message) => sendError(res, status, code, message),
    });
  },
);

registerAuthIdentityRoutes(app, {
  requireAuth,
  getUserRoleNames: (userId) => rbacStore.getUserRoleNames(userId),
  getEffectivePermissionKeys,
});

app.get("/config/public", configCacheMiddleware, (req, res) => {
  handleConfigPublicRead({
    req,
    res,
    rawProfile: req.query.profile,
    getRequestedConfigProfile,
    resolveRuntimeConfig,
  });
});

app.get("/plugins/status", requirePermission("plugins:list"), (req, res) => {
  handlePluginStatusList({
    req,
    res,
    rawProfile: req.query.profile,
    getRequestedConfigProfile,
    readPluginStatuses: (profile) => configStore.readPluginStatuses(profile),
  });
});

app.put("/plugins/status/:pluginId", requirePermission("plugins:update"), (req, res) => {
  const profile = resolveRequestedProfile(req.query.profile, getRequestedConfigProfile);
  if (
    !enforceConfigWritesEnabled({
      allowConfigWrites: envConfig.allowConfigWrites,
      onDenied: () => {
        writeAdminFailureActivityAudit({
          req,
          writeActivityAudit,
          action: "admin.plugins.status.update",
          payload: { profile, reason: "config_writes_disabled" },
        });
      },
      sendConfigWritesDisabled: () => {
        sendConfigWritesDisabledError(res);
      },
    })
  ) {
    return;
  }

  handlePluginStatusUpdate({
    req,
    res,
    profile,
    pluginIdParam: req.params.pluginId,
    statusValue: req.body?.status,
    readPluginStatuses: (targetProfile) => configStore.readPluginStatuses(targetProfile),
    savePluginStatuses: (targetProfile, statuses) =>
      configStore.savePluginStatuses(targetProfile, statuses),
    requiredPluginIds,
    pluginDependencyMap,
    sendError: (status, code, message) => {
      sendError(res, status, code, message);
    },
    writeAdminSuccess: ({ req: request, action, payload }) => {
      writeAdminSuccessActivityAudit({
        req: request,
        writeActivityAudit,
        action,
        payload,
      });
    },
    writeAdminFailure: ({ req: request, action, payload }) => {
      writeAdminFailureActivityAudit({
        req: request,
        writeActivityAudit,
        action,
        payload,
      });
    },
  });
});

app.get("/config/admin", requirePermission("settings:list"), (req, res) => {
  handleConfigAdminRead({
    req,
    res,
    rawProfile: req.query.profile,
    allowConfigWrites: envConfig.allowConfigWrites,
    getRequestedConfigProfile,
    resolveRuntimeConfig,
    writeAdminSuccess: ({ req: request, action, payload }) => {
      writeAdminSuccessActivityAudit({
        req: request,
        writeActivityAudit,
        action,
        payload,
      });
    },
  });
});

app.put("/config/admin", requirePermission("settings:update"), (req, res) => {
  const profile = resolveRequestedProfile(req.query.profile, getRequestedConfigProfile);
  if (
    !enforceConfigWritesEnabled({
      allowConfigWrites: envConfig.allowConfigWrites,
      onDenied: () => {
        writeAdminFailureActivityAudit({
          req,
          writeActivityAudit,
          action: "admin.config.update",
          payload: { profile, reason: "config_writes_disabled" },
        });
      },
      sendConfigWritesDisabled: () => {
        sendConfigWritesDisabledError(res);
      },
    })
  ) {
    return;
  }

  handleConfigAdminUpdate({
    req,
    res,
    profile,
    body: req.body,
    readProfilePatch: (targetProfile) => readProfilePatchOrDefault(configStore, targetProfile),
    savePatch: (targetProfile, patch) => configStore.savePatch(targetProfile, patch),
    resolveRuntimeConfig,
    writeAdminSuccess: ({ req: request, action, payload }) => {
      writeAdminSuccessActivityAudit({
        req: request,
        writeActivityAudit,
        action,
        payload,
      });
    },
  });
});

app.get("/config/admin/export", requirePermission("settings:list"), (req, res) => {
  handleConfigAdminExport({
    req,
    res,
    rawProfile: req.query.profile,
    getRequestedConfigProfile,
    resolveRuntimeConfig,
    readProfilePatch: (profile) => readProfilePatchOrDefault(configStore, profile),
    writeAdminSuccess: ({ req: request, action, payload }) => {
      writeAdminSuccessActivityAudit({
        req: request,
        writeActivityAudit,
        action,
        payload,
      });
    },
  });
});

app.post("/config/admin/import", requirePermission("settings:update"), (req, res) => {
  const profile = resolveRequestedProfile(req.query.profile, getRequestedConfigProfile);
  if (
    !enforceConfigWritesEnabled({
      allowConfigWrites: envConfig.allowConfigWrites,
      onDenied: () => {
        writeAdminFailureActivityAudit({
          req,
          writeActivityAudit,
          action: "admin.config.import",
          payload: { profile, reason: "config_writes_disabled" },
        });
      },
      sendConfigWritesDisabled: () => {
        sendConfigWritesDisabledError(res);
      },
    })
  ) {
    return;
  }

  handleConfigAdminImport({
    req,
    res,
    profile,
    body: req.body,
    savePatch: (targetProfile, patch) => configStore.savePatch(targetProfile, patch),
    resolveRuntimeConfig,
    writeAdminSuccess: ({ req: request, action, payload }) => {
      writeAdminSuccessActivityAudit({
        req: request,
        writeActivityAudit,
        action,
        payload,
      });
    },
  });
});

registerAuthAdapterRoutes(app, {
  authAdapters,
  resolveRuntimeConfig,
  sendError,
  loginValidationMiddleware: InputValidator.createMiddleware(schemas.login),
});

app.get("/auth/diagnostics", requirePermission("settings:list"), (_req, res) => {
  handleAuthDiagnosticsRead({
    res,
    resolveRuntimeConfig,
    oidcEnv: {
      redirectUri: envConfig.oidc.redirectUri,
      roleClaimKeys: envConfig.oidc.roleClaimKeys,
      adminRoleValues: envConfig.oidc.adminRoleValues,
      postLoginRedirectUrl: envConfig.oidc.postLoginRedirectUrl,
    },
    samlEnv: {
      trustProxyAssertion: envConfig.samlRuntime.trustProxyAssertion,
      allowUnsignedAssertion: envConfig.samlRuntime.allowUnsignedAssertion,
      idpCert: envConfig.samlRuntime.idpCert,
      callbackUrl: envConfig.samlRuntime.callbackUrl,
      roleAttributeNames: envConfig.samlRuntime.roleAttributeNames,
      adminRoleValues: envConfig.samlRuntime.adminRoleValues,
      postLoginRedirectUrl: envConfig.samlRuntime.postLoginRedirectUrl,
    },
    auditEnv: {
      purgeEnabled: envConfig.audit.purgeEnabled,
      retentionDays: envConfig.audit.retentionDays,
      purgeIntervalMinutes: envConfig.audit.purgeIntervalMinutes,
    },
    observabilityEnv: {
      structuredRequestLogsEnabled: envConfig.observability.structuredRequestLogsEnabled,
      metricsEnabled: envConfig.observability.metricsEnabled,
      traceHeaderEnabled: envConfig.observability.traceHeaderEnabled,
    },
    appLogExternalSinkEnv: {
      timeoutMs: envConfig.appLogExternalSink.timeoutMs,
      url: envConfig.appLogExternalSink.url,
    },
    appLogExternalSink: {
      enabled: appLogExternalSink.enabled,
    },
    appLogRuntimeSettings,
    csrfBypassAnalysis,
    secretValidation,
    pendingOidcStatesCount: oidcPendingStates.size,
  });
});

registerAuthSessionRoutes(app, {
  requireAuth,
  requirePermission,
  sessionStore,
  writeActivityAudit,
  clearAuthCookies: (res) => authHttpSession.clearAuthCookies(res),
  sendError,
});

app.get("/rbac/roles", rbacCacheMiddleware, requirePermission("rbac.roles:list"), (_req, res) => {
  handleRbacRolesList({
    res,
    getRoles: () => rbacStore.getRoles(),
  });
});

app.post("/rbac/roles", InputValidator.createMiddleware(schemas.createRole), requirePermission("rbac.roles:create"), (req: AuthedRequest, res) => {
  handleRbacRoleCreate({
    req,
    res,
    body: req.body,
    createRole: (input) => rbacStore.createRole(input),
    writeRbacAudit,
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.put("/rbac/roles/:id", requirePermission("rbac.roles:update"), (req: AuthedRequest, res) => {
  handleRbacRoleUpdate({
    req,
    res,
    idParam: req.params.id,
    body: req.body,
    getRoles: () => rbacStore.getRoles(),
    updateRole: (roleId, patch) => rbacStore.updateRole(roleId, patch),
    writeRbacAudit,
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.delete("/rbac/roles/:id", requirePermission("rbac.roles:delete"), (req: AuthedRequest, res) => {
  handleRbacRoleDelete({
    req,
    res,
    idParam: req.params.id,
    getRoles: () => rbacStore.getRoles(),
    deleteRole: (roleId) => rbacStore.deleteRole(roleId),
    writeRbacAudit,
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.get(
  "/rbac/permissions",
  rbacCacheMiddleware,
  requirePermission("rbac.permissions:list"),
  (_req, res) => {
    handleRbacPermissionsList({
      res,
      getPermissions: () => rbacStore.getPermissions(),
    });
  },
);

app.get("/rbac/roles/:id/permissions", requirePermission("rbac.permissions:list"), (req, res) => {
  handleRbacRolePermissionsRead({
    res,
    roleIdParam: req.params.id,
    getRolePermissionKeys: (roleId) => rbacStore.getRolePermissionKeys(roleId),
  });
});

app.put(
  "/rbac/roles/:id/permissions",
  requirePermission("rbac.permissions:update"),
  (req: AuthedRequest, res) => {
    handleRbacRolePermissionsUpdate({
      req,
      res,
      roleIdParam: req.params.id,
      body: req.body,
      getRolePermissionKeys: (roleId) => rbacStore.getRolePermissionKeys(roleId),
      setRolePermissionsByKeys: (roleId, permissions) =>
        rbacStore.setRolePermissionsByKeys(roleId, permissions),
      writeRbacAudit,
    });
  },
);

app.get("/rbac/users/:userId/roles", requirePermission("rbac.permissions:list"), (req, res) => {
  handleRbacUserRolesRead({
    res,
    userIdParam: req.params.userId,
    getUserRoleNames: (userId) => rbacStore.getUserRoleNames(userId),
  });
});

app.put(
  "/rbac/users/:userId/roles",
  requirePermission("rbac.assignments:update"),
  (req: AuthedRequest, res) => {
    handleRbacUserRolesUpdate({
      req,
      res,
      userIdParam: req.params.userId,
      body: req.body,
      getUserRoleNames: (userId) => rbacStore.getUserRoleNames(userId),
      setUserRolesByName: (userId, roleNames) => rbacStore.setUserRolesByName(userId, roleNames),
      writeRbacAudit,
    });
  },
);

app.get("/rbac/files/access", requirePermission("files:list"), (req, res) => {
  handleRbacFileAccessList({
    res,
    query: req.query,
    listFilePermissions: (filePath) => rbacStore.listFilePermissions(filePath),
  });
});

app.put("/rbac/files/access", requirePermission("files:share"), (req: AuthedRequest, res) => {
  handleRbacFileAccessUpsert({
    req,
    res,
    body: req.body,
    upsertFilePermission: (payload) => rbacStore.upsertFilePermission(payload),
    writeRbacAudit,
    sendError: (status, code, message) => sendError(res, status, code, message),
  });
});

app.get("/rbac/audit", requirePermission("rbac.permissions:list"), (req, res) => {
  handleRbacAuditList({
    res,
    query: req.query,
    readRbacAuditListFilters,
    listRbacAudit: (filters) => auditStore.list(filters),
  });
});

app.get("/audit/activity", requirePermission("audit.activity:list"), (req, res) => {
  handleActivityAuditList({
    res,
    query: req.query,
    readActivityAuditListFilters,
    listActivityAudit: (filters) => activityAuditStore.list(filters),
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
