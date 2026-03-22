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
  navLabels: {
    dashboard: string;
    workflows: string;
    logs: string;
    settings: string;
    admin: string;
    authDiagnostics: string;
    rbac: string;
    rbacAudit: string;
  };
}

export interface RuntimePublicConfig {
  source: "env" | "db";
  dbConfigEnabled: boolean;
  activeConfigProfile: string;
  availableConfigProfiles: string[];
  databaseProvider: DatabaseProvider;
  authProviders: Record<AuthProviderKey, AuthProviderConfig>;
  branding: BrandingConfig;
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
  branding?: Partial<Omit<BrandingConfig, "navLabels">> & {
    navLabels?: Partial<BrandingConfig["navLabels"]>;
  };
  oidc?: Partial<RuntimePublicConfig["oidc"]>;
  saml?: Partial<RuntimePublicConfig["saml"]>;
}
