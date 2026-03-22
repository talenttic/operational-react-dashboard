export interface StartupConfig {
  port: number;
  webUrl: string;
  apiPublicUrl: string;
  session: {
    ttlMinutes: number;
  };
  audit: {
    retentionDays: number;
    purgeIntervalMinutes: number;
  };
  rateLimit: {
    authWindowMs: number;
    authMax: number;
    adminWindowMs: number;
    adminMax: number;
  };
  configProfiles: {
    active: string;
    available: string[];
  };
}

const isAbsoluteHttpUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const isPositiveInt = (value: number): boolean => Number.isInteger(value) && value > 0;

export const validateStartupConfig = (config: StartupConfig): string[] => {
  const errors: string[] = [];

  if (!Number.isInteger(config.port) || config.port < 0 || config.port > 65535) {
    errors.push("PORT must be an integer between 0 and 65535");
  }

  if (!isAbsoluteHttpUrl(config.webUrl)) {
    errors.push("WEB_URL must be a valid absolute http/https URL");
  }

  if (!isAbsoluteHttpUrl(config.apiPublicUrl)) {
    errors.push("API_PUBLIC_URL must be a valid absolute http/https URL");
  }

  if (!isPositiveInt(config.session.ttlMinutes)) {
    errors.push("SESSION_TTL_MINUTES must be a positive integer");
  }

  if (!isPositiveInt(config.audit.retentionDays)) {
    errors.push("RBAC_AUDIT_RETENTION_DAYS must be a positive integer");
  }

  if (!isPositiveInt(config.audit.purgeIntervalMinutes)) {
    errors.push("RBAC_AUDIT_PURGE_INTERVAL_MINUTES must be a positive integer");
  }

  if (!isPositiveInt(config.rateLimit.authWindowMs)) {
    errors.push("RATE_LIMIT_AUTH_WINDOW_MS must be a positive integer");
  }

  if (!isPositiveInt(config.rateLimit.authMax)) {
    errors.push("RATE_LIMIT_AUTH_MAX must be a positive integer");
  }

  if (!isPositiveInt(config.rateLimit.adminWindowMs)) {
    errors.push("RATE_LIMIT_ADMIN_WINDOW_MS must be a positive integer");
  }

  if (!isPositiveInt(config.rateLimit.adminMax)) {
    errors.push("RATE_LIMIT_ADMIN_MAX must be a positive integer");
  }

  if (!config.configProfiles.active.trim()) {
    errors.push("CONFIG_PROFILE must be non-empty");
  }

  if (config.configProfiles.available.length === 0) {
    errors.push("CONFIG_PROFILES must include at least one profile");
  }

  if (!config.configProfiles.available.includes(config.configProfiles.active)) {
    errors.push("CONFIG_PROFILE must be included in CONFIG_PROFILES");
  }

  return errors;
};
