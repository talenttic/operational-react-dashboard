import type { BrandingThemeConfig, RuntimeConfigPatch, RuntimePublicConfig } from "@shared";

export const DEFAULT_CONFIG_PROFILE = "default";

const DEFAULT_THEME: BrandingThemeConfig = {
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
};

export const normalizeConfigProfile = (
  raw: string | undefined,
  fallback = DEFAULT_CONFIG_PROFILE,
): string => {
  const candidate = (raw ?? "").trim().toLowerCase();
  if (!candidate) {
    return fallback;
  }
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(candidate)) {
    return fallback;
  }
  return candidate;
};

export const applyRuntimeConfigPatch = (
  base: RuntimePublicConfig,
  patch: RuntimeConfigPatch,
): RuntimePublicConfig => {
  const baseTheme = base.branding.theme ?? DEFAULT_THEME;
  const merged: RuntimePublicConfig = {
    ...base,
    dbConfigEnabled: patch.dbConfigEnabled ?? base.dbConfigEnabled,
    databaseProvider: patch.databaseProvider ?? base.databaseProvider,
    authProviders: {
      direct: {
        enabled: patch.authProviders?.direct?.enabled ?? base.authProviders.direct.enabled,
        label: patch.authProviders?.direct?.label ?? base.authProviders.direct.label,
      },
      oidc: {
        enabled: patch.authProviders?.oidc?.enabled ?? base.authProviders.oidc.enabled,
        label: patch.authProviders?.oidc?.label ?? base.authProviders.oidc.label,
      },
      saml: {
        enabled: patch.authProviders?.saml?.enabled ?? base.authProviders.saml.enabled,
        label: patch.authProviders?.saml?.label ?? base.authProviders.saml.label,
      },
    },
    branding: {
      appName: patch.branding?.appName ?? base.branding.appName,
      logoUrl: patch.branding?.logoUrl ?? base.branding.logoUrl,
      primaryColor: patch.branding?.primaryColor ?? base.branding.primaryColor,
      theme: {
        preset: patch.branding?.theme?.preset ?? baseTheme.preset,
        highContrast: patch.branding?.theme?.highContrast ?? baseTheme.highContrast,
        useCustom: patch.branding?.theme?.useCustom ?? baseTheme.useCustom,
        customLight: {
          surface50: patch.branding?.theme?.customLight?.surface50 ?? baseTheme.customLight.surface50,
          surface100: patch.branding?.theme?.customLight?.surface100 ?? baseTheme.customLight.surface100,
          surface200: patch.branding?.theme?.customLight?.surface200 ?? baseTheme.customLight.surface200,
          ink900: patch.branding?.theme?.customLight?.ink900 ?? baseTheme.customLight.ink900,
          ink700: patch.branding?.theme?.customLight?.ink700 ?? baseTheme.customLight.ink700,
          ink500: patch.branding?.theme?.customLight?.ink500 ?? baseTheme.customLight.ink500,
        },
        customDark: {
          surface50: patch.branding?.theme?.customDark?.surface50 ?? baseTheme.customDark.surface50,
          surface100: patch.branding?.theme?.customDark?.surface100 ?? baseTheme.customDark.surface100,
          surface200: patch.branding?.theme?.customDark?.surface200 ?? baseTheme.customDark.surface200,
          ink900: patch.branding?.theme?.customDark?.ink900 ?? baseTheme.customDark.ink900,
          ink700: patch.branding?.theme?.customDark?.ink700 ?? baseTheme.customDark.ink700,
          ink500: patch.branding?.theme?.customDark?.ink500 ?? baseTheme.customDark.ink500,
        },
      },
      navLabels: {
        dashboard: patch.branding?.navLabels?.dashboard ?? base.branding.navLabels.dashboard,
        workflows: patch.branding?.navLabels?.workflows ?? base.branding.navLabels.workflows,
        logs: patch.branding?.navLabels?.logs ?? base.branding.navLabels.logs,
        settings: patch.branding?.navLabels?.settings ?? base.branding.navLabels.settings,
        admin: patch.branding?.navLabels?.admin ?? base.branding.navLabels.admin,
        authDiagnostics: patch.branding?.navLabels?.authDiagnostics ?? base.branding.navLabels.authDiagnostics,
        rbac: patch.branding?.navLabels?.rbac ?? base.branding.navLabels.rbac,
        rbacAudit: patch.branding?.navLabels?.rbacAudit ?? base.branding.navLabels.rbacAudit,
      },
    },
    discovery: {
      allowClientSessionCreation:
        patch.discovery?.allowClientSessionCreation ?? base.discovery.allowClientSessionCreation,
      aiAssistEnabled: patch.discovery?.aiAssistEnabled ?? base.discovery.aiAssistEnabled,
      verificationCodeLength:
        patch.discovery?.verificationCodeLength ?? base.discovery.verificationCodeLength,
      verificationMaxAttempts:
        patch.discovery?.verificationMaxAttempts ?? base.discovery.verificationMaxAttempts,
      verificationLockMinutes:
        patch.discovery?.verificationLockMinutes ?? base.discovery.verificationLockMinutes,
      customGuardrailPrompts: patch.discovery?.customGuardrailPrompts ?? base.discovery.customGuardrailPrompts,
      customGuardrailRules: patch.discovery?.customGuardrailRules ?? base.discovery.customGuardrailRules,
    },
    oidc: {
      discoveryUrl: patch.oidc?.discoveryUrl ?? base.oidc.discoveryUrl,
      clientId: patch.oidc?.clientId ?? base.oidc.clientId,
    },
    saml: {
      entryPoint: patch.saml?.entryPoint ?? base.saml.entryPoint,
      entityId: patch.saml?.entityId ?? base.saml.entityId,
    },
  };

  return merged;
};

export const sanitizeRuntimeConfigPatch = (input: unknown): RuntimeConfigPatch => {
  if (!input || typeof input !== "object") {
    return {};
  }

  const source = input as RuntimeConfigPatch;
  const patch: RuntimeConfigPatch = {};

  if (typeof source.dbConfigEnabled === "boolean") {
    patch.dbConfigEnabled = source.dbConfigEnabled;
  }

  if (
    source.databaseProvider === "sqlite" ||
    source.databaseProvider === "postgres" ||
    source.databaseProvider === "supabase-direct"
  ) {
    patch.databaseProvider = source.databaseProvider;
  }

  if (source.authProviders && typeof source.authProviders === "object") {
    patch.authProviders = {};

    for (const key of ["direct", "oidc", "saml"] as const) {
      const config = source.authProviders[key];
      if (!config || typeof config !== "object") {
        continue;
      }

      patch.authProviders[key] = {};

      if (typeof config.enabled === "boolean") {
        patch.authProviders[key]!.enabled = config.enabled;
      }

      if (typeof config.label === "string") {
        patch.authProviders[key]!.label = config.label;
      }
    }
  }

  if (source.branding && typeof source.branding === "object") {
    patch.branding = {};

    if (typeof source.branding.appName === "string") {
      patch.branding.appName = source.branding.appName;
    }
    if (typeof source.branding.logoUrl === "string") {
      patch.branding.logoUrl = source.branding.logoUrl;
    }
    if (typeof source.branding.primaryColor === "string") {
      patch.branding.primaryColor = source.branding.primaryColor;
    }
    if (source.branding.theme && typeof source.branding.theme === "object") {
      patch.branding.theme = {};
      const theme = source.branding.theme as RuntimeConfigPatch["branding"]["theme"];
      if (theme && typeof theme.preset === "string") {
        patch.branding.theme.preset = theme.preset;
      }
      if (theme && typeof theme.highContrast === "boolean") {
        patch.branding.theme.highContrast = theme.highContrast;
      }
      if (theme && typeof theme.useCustom === "boolean") {
        patch.branding.theme.useCustom = theme.useCustom;
      }
      if (theme?.customLight && typeof theme.customLight === "object") {
        patch.branding.theme.customLight = {};
        for (const key of ["surface50", "surface100", "surface200", "ink900", "ink700", "ink500"] as const) {
          const value = theme.customLight[key];
          if (typeof value === "string") {
            patch.branding.theme.customLight[key] = value;
          }
        }
      }
      if (theme?.customDark && typeof theme.customDark === "object") {
        patch.branding.theme.customDark = {};
        for (const key of ["surface50", "surface100", "surface200", "ink900", "ink700", "ink500"] as const) {
          const value = theme.customDark[key];
          if (typeof value === "string") {
            patch.branding.theme.customDark[key] = value;
          }
        }
      }
    }

  if (source.branding.navLabels && typeof source.branding.navLabels === "object") {
      const navLabelsPatch: NonNullable<RuntimeConfigPatch["branding"]>["navLabels"] = {};
      for (const key of [
        "dashboard",
        "workflows",
        "logs",
        "settings",
        "admin",
        "authDiagnostics",
        "rbac",
        "rbacAudit",
      ] as const) {
        const value = source.branding.navLabels[key];
        if (typeof value === "string") {
          navLabelsPatch[key] = value;
        }
      }
      patch.branding.navLabels = navLabelsPatch;
    }
  }

  if (source.discovery && typeof source.discovery === "object") {
    patch.discovery = {};
    if (typeof source.discovery.allowClientSessionCreation === "boolean") {
      patch.discovery.allowClientSessionCreation = source.discovery.allowClientSessionCreation;
    }
    if (typeof source.discovery.aiAssistEnabled === "boolean") {
      patch.discovery.aiAssistEnabled = source.discovery.aiAssistEnabled;
    }
    if (typeof source.discovery.verificationCodeLength === "number" && Number.isFinite(source.discovery.verificationCodeLength)) {
      patch.discovery.verificationCodeLength = source.discovery.verificationCodeLength;
    }
    if (
      typeof source.discovery.verificationMaxAttempts === "number" &&
      Number.isFinite(source.discovery.verificationMaxAttempts)
    ) {
      patch.discovery.verificationMaxAttempts = source.discovery.verificationMaxAttempts;
    }
    if (
      typeof source.discovery.verificationLockMinutes === "number" &&
      Number.isFinite(source.discovery.verificationLockMinutes)
    ) {
      patch.discovery.verificationLockMinutes = source.discovery.verificationLockMinutes;
    }
    if (Array.isArray(source.discovery.customGuardrailPrompts)) {
      patch.discovery.customGuardrailPrompts = source.discovery.customGuardrailPrompts
        .filter((item) => typeof item === "string")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }
    if (Array.isArray(source.discovery.customGuardrailRules)) {
      patch.discovery.customGuardrailRules = source.discovery.customGuardrailRules
        .filter((rule) => rule && typeof rule === "object")
        .map((rule) => ({
          id: typeof rule.id === "string" ? rule.id.trim() : "",
          label: typeof rule.label === "string" ? rule.label.trim() : "",
          description: typeof rule.description === "string" ? rule.description.trim() : "",
          severity:
            rule.severity === "low" || rule.severity === "medium" || rule.severity === "high"
              ? rule.severity
              : "medium",
          required: Boolean(rule.required),
        }))
        .filter((rule) => rule.id.length > 0 && rule.label.length > 0);
    }
  }

  if (source.oidc && typeof source.oidc === "object") {
    patch.oidc = {};

    if (typeof source.oidc.discoveryUrl === "string") {
      patch.oidc.discoveryUrl = source.oidc.discoveryUrl;
    }

    if (typeof source.oidc.clientId === "string") {
      patch.oidc.clientId = source.oidc.clientId;
    }
  }

  if (source.saml && typeof source.saml === "object") {
    patch.saml = {};

    if (typeof source.saml.entryPoint === "string") {
      patch.saml.entryPoint = source.saml.entryPoint;
    }

    if (typeof source.saml.entityId === "string") {
      patch.saml.entityId = source.saml.entityId;
    }
  }

  return patch;
};

export const resolveImportRuntimeConfigPatch = (input: unknown): RuntimeConfigPatch => {
  if (!input || typeof input !== "object") {
    return {};
  }

  const source = input as { patch?: unknown };
  if (source.patch && typeof source.patch === "object") {
    return sanitizeRuntimeConfigPatch(source.patch);
  }

  return sanitizeRuntimeConfigPatch(input);
};

export const mergeRuntimeConfigPatches = (
  currentPatch: RuntimeConfigPatch,
  patch: RuntimeConfigPatch,
): RuntimeConfigPatch => {
  return {
    ...currentPatch,
    ...patch,
    authProviders: {
      ...currentPatch.authProviders,
      ...patch.authProviders,
    },
    branding: {
      ...currentPatch.branding,
      ...patch.branding,
      navLabels: {
        ...currentPatch.branding?.navLabels,
        ...patch.branding?.navLabels,
      },
    },
    discovery: {
      ...currentPatch.discovery,
      ...patch.discovery,
    },
    oidc: {
      ...currentPatch.oidc,
      ...patch.oidc,
    },
    saml: {
      ...currentPatch.saml,
      ...patch.saml,
    },
  };
};
