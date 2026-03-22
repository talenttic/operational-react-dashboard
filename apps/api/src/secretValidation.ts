export type SecretValidationMode = "off" | "warn" | "strict";

export interface SecretValidationInput {
  mode: SecretValidationMode;
  authProviders: {
    directEnabled: boolean;
    oidcEnabled: boolean;
  };
  databaseProvider: "sqlite" | "postgres" | "supabase-direct";
  directAuthPassword: string;
  oidcClientSecret: string;
  supabaseServiceRoleKey: string;
}

export interface SecretValidationIssue {
  key: string;
  severity: "high" | "medium";
  message: string;
}

export interface SecretValidationResult {
  mode: SecretValidationMode;
  enabled: boolean;
  issueCount: number;
  highSeverityCount: number;
  issues: SecretValidationIssue[];
}

const weakPasswords = new Set([
  "admin",
  "admin123",
  "admin123!",
  "password",
  "password123",
  "changeme",
  "123456",
  "qwerty",
]);

const hasLowEntropyPattern = (value: string): boolean => {
  const trimmed = value.trim();
  if (trimmed.length < 12) {
    return true;
  }
  return new Set(trimmed).size < 6;
};

export const validateSecrets = (input: SecretValidationInput): SecretValidationResult => {
  const issues: SecretValidationIssue[] = [];

  if (input.mode === "off") {
    return {
      mode: input.mode,
      enabled: false,
      issueCount: 0,
      highSeverityCount: 0,
      issues,
    };
  }

  const directPassword = input.directAuthPassword.trim();
  if (input.authProviders.directEnabled) {
    if (!directPassword) {
      issues.push({
        key: "DIRECT_AUTH_PASSWORD",
        severity: "high",
        message: "Direct auth is enabled but DIRECT_AUTH_PASSWORD is empty.",
      });
    } else if (weakPasswords.has(directPassword.toLowerCase()) || hasLowEntropyPattern(directPassword)) {
      issues.push({
        key: "DIRECT_AUTH_PASSWORD",
        severity: "high",
        message: "DIRECT_AUTH_PASSWORD appears weak/default. Use a high-entropy password.",
      });
    }
  }

  if (input.authProviders.oidcEnabled) {
    const oidcSecret = input.oidcClientSecret.trim();
    if (!oidcSecret) {
      issues.push({
        key: "OIDC_CLIENT_SECRET",
        severity: "medium",
        message: "OIDC is enabled but OIDC_CLIENT_SECRET is empty (only valid for public clients).",
      });
    } else if (hasLowEntropyPattern(oidcSecret)) {
      issues.push({
        key: "OIDC_CLIENT_SECRET",
        severity: "medium",
        message: "OIDC_CLIENT_SECRET appears weak; rotate to a strong secret.",
      });
    }
  }

  if (input.databaseProvider === "supabase-direct") {
    const key = input.supabaseServiceRoleKey.trim();
    if (!key) {
      issues.push({
        key: "SUPABASE_SERVICE_ROLE_KEY",
        severity: "high",
        message: "DATABASE_PROVIDER=supabase-direct requires SUPABASE_SERVICE_ROLE_KEY.",
      });
    } else if (hasLowEntropyPattern(key)) {
      issues.push({
        key: "SUPABASE_SERVICE_ROLE_KEY",
        severity: "high",
        message: "SUPABASE_SERVICE_ROLE_KEY appears weak; use a strong key and rotate.",
      });
    }
  }

  const highSeverityCount = issues.filter((issue) => issue.severity === "high").length;
  return {
    mode: input.mode,
    enabled: true,
    issueCount: issues.length,
    highSeverityCount,
    issues,
  };
};
