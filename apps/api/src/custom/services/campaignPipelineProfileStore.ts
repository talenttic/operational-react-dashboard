import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineProfileSummary = {
  id: string;
  name: string;
  status: string;
  description: string | null;
};

export type CampaignPipelineProfileSettings<TConfig> = {
  profileId: string;
  name: string;
  status: string;
  description: string | null;
  config: TConfig;
};

export const listCampaignPipelineProfiles = (
  db: DatabaseSync,
): CampaignPipelineProfileSummary[] => {
  return db
    .prepare(
      `
        SELECT id, name, status, description
        FROM campaign_pipeline_profiles
        ORDER BY id ASC
      `,
    )
    .all() as CampaignPipelineProfileSummary[];
};

export const getCampaignPipelineProfileSettings = <TConfig>(
  db: DatabaseSync,
  input: {
    profileId: string;
    defaultConfig: TConfig;
    parseConfig: (value: unknown) => TConfig;
  },
): CampaignPipelineProfileSettings<TConfig> | null => {
  const row = db
    .prepare(
      `
        SELECT id, name, status, description, config_json AS configJson
        FROM campaign_pipeline_profiles
        WHERE id = ?
        LIMIT 1
      `,
    )
    .get(input.profileId) as
    | {
        id: string;
        name: string;
        status: string;
        description: string | null;
        configJson: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  let config = input.defaultConfig;
  try {
    config = input.parseConfig(JSON.parse(row.configJson) as unknown);
  } catch {
    config = input.defaultConfig;
  }

  return {
    profileId: row.id,
    name: row.name,
    status: row.status,
    description: row.description,
    config,
  };
};

export const validateCampaignPipelineSettingsConfig = <TConfig>(
  rawConfig: unknown,
  input: {
    parseConfig: (value: unknown) => TConfig;
    validateConfig: (value: TConfig) => string[];
  },
): { config: TConfig; errors: string[] } => {
  const config = input.parseConfig(rawConfig);
  const errors = input.validateConfig(config);
  return { config, errors };
};

export const updateCampaignPipelineProfileSettings = <TConfig>(
  db: DatabaseSync,
  input: {
    profileId: string;
    rawConfig: unknown;
    defaultConfig: TConfig;
    parseConfig: (value: unknown) => TConfig;
    validateConfig: (value: TConfig) => string[];
    nowIso: () => string;
    recordEvent: (eventType: string, payload: Record<string, unknown>) => void;
  },
): {
  profileId: string;
  config: TConfig;
  errors: string[];
} | null => {
  const current = getCampaignPipelineProfileSettings(db, {
    profileId: input.profileId,
    defaultConfig: input.defaultConfig,
    parseConfig: input.parseConfig,
  });
  if (!current) {
    return null;
  }

  const { config, errors } = validateCampaignPipelineSettingsConfig(input.rawConfig, {
    parseConfig: input.parseConfig,
    validateConfig: input.validateConfig,
  });
  if (errors.length > 0) {
    return {
      profileId: input.profileId,
      config,
      errors,
    };
  }

  db
    .prepare(
      `
        UPDATE campaign_pipeline_profiles
        SET config_json = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(JSON.stringify(config), input.nowIso(), input.profileId);

  input.recordEvent("profile.settings.updated", { profileId: input.profileId });

  return {
    profileId: input.profileId,
    config,
    errors: [],
  };
};
