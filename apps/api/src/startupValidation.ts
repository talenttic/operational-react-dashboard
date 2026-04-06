import type { MutableEnvConfig } from "./envConfig";
import { validateStartupConfig } from "./configValidation";
import { validateSecrets } from "./secretValidation";

export const runStartupValidation = (
  envConfig: MutableEnvConfig,
  deps?: {
    warn?: (message: string) => void;
  },
) => {
  const warn = deps?.warn ?? ((message: string) => console.warn(message));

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
      warn(`[SecretValidation:${issue.severity}] ${issue.key}: ${issue.message}`);
    }
    if (secretValidation.mode === "strict") {
      throw new Error(
        `Startup secret validation failed (${secretValidation.issueCount} issue(s)). Set SECRET_VALIDATION_MODE=warn to continue in non-blocking mode.`,
      );
    }
  }

  return {
    secretValidation,
  };
};
