import type {
  AppUser,
  LoginSuccessResponse,
} from "./auth";
import type {
  AuthProviderKey,
  RuntimeAdminConfig,
  RuntimeConfigPatch,
  RuntimePublicConfig,
} from "./config";
import type { ExtensionContractsResponse } from "./extensions";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

const hasStringKey = (value: Record<string, unknown>, key: string): boolean => isString(value[key]);

const hasBooleanKey = (value: Record<string, unknown>, key: string): boolean =>
  isBoolean(value[key]);
const hasNumberKey = (value: Record<string, unknown>, key: string): boolean =>
  isNumber(value[key]);

export interface ApiErrorInfo {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiErrorResponse {
  ok: false;
  error: string;
  errorInfo: ApiErrorInfo;
}

export interface ApiSuccessEnvelope {
  ok: true;
}

export const isApiErrorResponse = (value: unknown): value is ApiErrorResponse => {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok !== false || !hasStringKey(value, "error")) {
    return false;
  }
  const info = value.errorInfo;
  return isRecord(info) && hasStringKey(info, "code") && hasStringKey(info, "message");
};

const isAuthProviderKey = (value: string): value is AuthProviderKey =>
  value === "direct" || value === "oidc" || value === "saml";

const isAppUser = (value: unknown): value is AppUser => {
  if (!isRecord(value)) {
    return false;
  }
  return (
    hasStringKey(value, "id") &&
    hasStringKey(value, "email") &&
    hasStringKey(value, "name") &&
    (value.role === "admin" || value.role === "user")
  );
};

const isAuthProviderConfigMap = (value: unknown): boolean => {
  if (!isRecord(value)) {
    return false;
  }
  if (!("direct" in value) || !("oidc" in value) || !("saml" in value)) {
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!isAuthProviderKey(key)) {
      return false;
    }
    const config = value[key];
    if (!isRecord(config) || !hasBooleanKey(config, "enabled") || !hasStringKey(config, "label")) {
      return false;
    }
  }
  return true;
};

const isBrandingConfig = (value: unknown): boolean => {
  if (!isRecord(value)) {
    return false;
  }
  if (!hasStringKey(value, "appName") || !hasStringKey(value, "logoUrl") || !hasStringKey(value, "primaryColor")) {
    return false;
  }
  if ("theme" in value) {
    const theme = value.theme;
    if (!isRecord(theme) || !hasStringKey(theme, "preset") || !hasBooleanKey(theme, "highContrast") || !hasBooleanKey(theme, "useCustom")) {
      return false;
    }
    const customLight = (theme as Record<string, unknown>).customLight;
    const customDark = (theme as Record<string, unknown>).customDark;
    const paletteKeys = ["surface50", "surface100", "surface200", "ink900", "ink700", "ink500"];
    if (!isRecord(customLight) || !paletteKeys.every((key) => hasStringKey(customLight, key))) {
      return false;
    }
    if (!isRecord(customDark) || !paletteKeys.every((key) => hasStringKey(customDark, key))) {
      return false;
    }
  }
  const navLabels = value.navLabels;
  if (!isRecord(navLabels)) {
    return false;
  }
const keys = [
    "dashboard",
    "workflows",
    "logs",
    "settings",
    "admin",
    "authDiagnostics",
    "rbac",
    "rbacAudit",
];
  return keys.every((key) => hasStringKey(navLabels, key));
};

const isDiscoveryGuardrailRuleTemplate = (value: unknown): boolean => {
  if (!isRecord(value)) {
    return false;
  }
  const severity = value.severity;
  if (!(severity === "low" || severity === "medium" || severity === "high")) {
    return false;
  }
  return (
    hasStringKey(value, "id") &&
    hasStringKey(value, "label") &&
    hasStringKey(value, "description") &&
    hasBooleanKey(value, "required")
  );
};

export const isRuntimePublicConfig = (value: unknown): value is RuntimePublicConfig => {
  if (!isRecord(value)) {
    return false;
  }
  if (!(value.source === "env" || value.source === "db")) {
    return false;
  }
  if (
    !hasBooleanKey(value, "dbConfigEnabled") ||
    !hasStringKey(value, "activeConfigProfile") ||
    !Array.isArray(value.availableConfigProfiles) ||
    !value.availableConfigProfiles.every(isString)
  ) {
    return false;
  }
  if (
    !(value.databaseProvider === "sqlite" ||
      value.databaseProvider === "postgres" ||
      value.databaseProvider === "supabase-direct")
  ) {
    return false;
  }
  if (!isAuthProviderConfigMap(value.authProviders) || !isBrandingConfig(value.branding)) {
    return false;
  }
  if (
    !isRecord(value.discovery) ||
    !hasBooleanKey(value.discovery, "allowClientSessionCreation") ||
    !hasBooleanKey(value.discovery, "aiAssistEnabled") ||
    !hasNumberKey(value.discovery, "verificationCodeLength") ||
    !hasNumberKey(value.discovery, "verificationMaxAttempts") ||
    !hasNumberKey(value.discovery, "verificationLockMinutes") ||
    !Array.isArray(value.discovery.customGuardrailPrompts) ||
    !value.discovery.customGuardrailPrompts.every(isString) ||
    !Array.isArray(value.discovery.customGuardrailRules) ||
    !value.discovery.customGuardrailRules.every(isDiscoveryGuardrailRuleTemplate)
  ) {
    return false;
  }
  if (!isRecord(value.oidc) || !hasStringKey(value.oidc, "discoveryUrl") || !hasStringKey(value.oidc, "clientId")) {
    return false;
  }
  if (!isRecord(value.saml) || !hasStringKey(value.saml, "entryPoint") || !hasStringKey(value.saml, "entityId")) {
    return false;
  }
  return true;
};

export const isRuntimeAdminConfig = (value: unknown): value is RuntimeAdminConfig => {
  if (!isRuntimePublicConfig(value) || !isRecord(value)) {
    return false;
  }
  return hasBooleanKey(value, "allowConfigWrites");
};

export const isLoginSuccessResponse = (value: unknown): value is LoginSuccessResponse => {
  if (!isRecord(value)) {
    return false;
  }
  return hasStringKey(value, "token") && isAppUser(value.user);
};

export interface AuthMeResponse {
  user: AppUser;
}

export const isAuthMeResponse = (value: unknown): value is AuthMeResponse => {
  if (!isRecord(value)) {
    return false;
  }
  return isAppUser(value.user);
};

export interface AuthPermissionsResponse {
  roles: string[];
  permissions: string[];
}

export const isAuthPermissionsResponse = (value: unknown): value is AuthPermissionsResponse => {
  if (!isRecord(value)) {
    return false;
  }
  return (
    Array.isArray(value.roles) &&
    value.roles.every(isString) &&
    Array.isArray(value.permissions) &&
    value.permissions.every(isString)
  );
};

export interface RuntimeConfigExportPayload {
  version: number;
  profile: string;
  exportedAt: string;
  patch: RuntimeConfigPatch;
  runtime: RuntimePublicConfig;
}

export const isRuntimeConfigExportPayload = (
  value: unknown,
): value is RuntimeConfigExportPayload => {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.version === "number" &&
    hasStringKey(value, "profile") &&
    hasStringKey(value, "exportedAt") &&
    isRecord(value.patch) &&
    isRuntimePublicConfig(value.runtime)
  );
};

export const isExtensionContractsResponse = (value: unknown): value is ExtensionContractsResponse => {
  if (!isRecord(value)) {
    return false;
  }
  return (
    hasStringKey(value, "extensionContractVersion") &&
    hasStringKey(value, "minimumSupportedVersion") &&
    typeof value.deprecationWindowDays === "number" &&
    hasStringKey(value, "changelogPath") &&
    hasStringKey(value, "upgradeGuidePath")
  );
};
