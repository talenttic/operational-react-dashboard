export type DatabaseProvider = "sqlite" | "postgres" | "supabase-direct";

export type AuthProviderKey = "direct" | "oidc" | "saml";

export type UserRole = "admin" | "user";

export interface AuthProviderConfig {
  enabled: boolean;
  label: string;
}

export interface BrandingConfig {
  appName: string;
  logoUrl: string;
  primaryColor: string;
  theme?: BrandingThemeConfig;
  navLabels: {
    dashboard: string;
    workflows: string;
    logs: string;
    settings: string;
    admin: string;
    users: string;
    authDiagnostics: string;
    rbac: string;
    rbacAudit: string;
  };
}

export type ThemePreset = "default" | "ocean" | "ember" | "forest" | "noir";

export interface ThemePalette {
  surface50: string;
  surface100: string;
  surface200: string;
  ink900: string;
  ink700: string;
  ink500: string;
}

export interface BrandingThemeConfig {
  preset: ThemePreset;
  highContrast: boolean;
  useCustom: boolean;
  customLight: ThemePalette;
  customDark: ThemePalette;
}

export interface DiscoveryConfig {
  allowClientSessionCreation: boolean;
  aiAssistEnabled: boolean;
  verificationCodeLength: number;
  verificationMaxAttempts: number;
  verificationLockMinutes: number;
  customGuardrailPrompts: string[];
  customGuardrailRules: DiscoveryGuardrailRuleTemplate[];
}

export type DiscoveryGuardrailSeverity = "low" | "medium" | "high";

export interface DiscoveryGuardrailRuleTemplate {
  id: string;
  label: string;
  description: string;
  severity: DiscoveryGuardrailSeverity;
  required: boolean;
}

export interface RuntimePublicConfig {
  source: "env" | "db";
  dbConfigEnabled: boolean;
  activeConfigProfile: string;
  availableConfigProfiles: string[];
  databaseProvider: DatabaseProvider;
  authProviders: Record<AuthProviderKey, AuthProviderConfig>;
  branding: BrandingConfig;
  discovery: DiscoveryConfig;
  oidc: {
    discoveryUrl: string;
    clientId: string;
  };
  saml: {
    entryPoint: string;
    entityId: string;
  };
}

export interface RuntimeAdminConfig extends RuntimePublicConfig {
  allowConfigWrites: boolean;
}

export interface RuntimeConfigPatch {
  dbConfigEnabled?: boolean;
  databaseProvider?: DatabaseProvider;
  authProviders?: Partial<Record<AuthProviderKey, Partial<AuthProviderConfig>>>;
  branding?: Partial<Omit<BrandingConfig, "navLabels" | "theme">> & {
    navLabels?: Partial<BrandingConfig["navLabels"]>;
    theme?: Partial<NonNullable<BrandingConfig["theme"]>> & {
      customLight?: Partial<NonNullable<BrandingConfig["theme"]>["customLight"]>;
      customDark?: Partial<NonNullable<BrandingConfig["theme"]>["customDark"]>;
    };
  };
  discovery?: Partial<DiscoveryConfig>;
  oidc?: Partial<RuntimePublicConfig["oidc"]>;
  saml?: Partial<RuntimePublicConfig["saml"]>;
}
