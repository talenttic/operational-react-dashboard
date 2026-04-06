import type { RuntimePublicConfig } from "@shared";

type DatabaseStatus = {
  provider: "sqlite" | "postgres" | "supabase-direct";
  ready: boolean;
  message: string;
};

export const buildHealthResponse = (input: {
  runtimeConfig: RuntimePublicConfig;
  databaseStatus: DatabaseStatus;
}) => {
  return {
    ok: true as const,
    configSource: input.runtimeConfig.source,
    databaseProvider: input.runtimeConfig.databaseProvider,
    databaseStatus: input.databaseStatus,
  };
};

export const buildDatabaseStatusResponse = (databaseStatus: DatabaseStatus) => {
  return databaseStatus;
};
