import type { RuntimePublicConfig } from "@shared";

export const createDatabaseStatusResolver = (deps: {
  sqlitePath: string;
  postgresUrl: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
}) => {
  return (runtimeConfig: RuntimePublicConfig) => {
    if (runtimeConfig.databaseProvider === "sqlite") {
      return {
        provider: "sqlite" as const,
        ready: true,
        message: `Using sqlite file at ${deps.sqlitePath}`,
      };
    }

    if (runtimeConfig.databaseProvider === "postgres") {
      const ready = Boolean(deps.postgresUrl);
      return {
        provider: "postgres" as const,
        ready,
        message: ready ? "POSTGRES_URL configured" : "POSTGRES_URL is missing",
      };
    }

    const ready = Boolean(deps.supabaseUrl && deps.supabaseServiceRoleKey);
    return {
      provider: "supabase-direct" as const,
      ready,
      message: ready
        ? "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY configured"
        : "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing",
    };
  };
};
