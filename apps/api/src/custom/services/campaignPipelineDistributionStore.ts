import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineDistributionRecord<TStatus extends string = string> = {
  id: string;
  briefId: string;
  provider: string;
  status: TStatus;
  folderPath: string;
  assets: Array<Record<string, unknown>>;
  metadata: Record<string, unknown>;
  trelloNotification: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  publishedAt: string;
};

export const getCampaignPipelineLatestDistribution = <TStatus extends string>(
  db: DatabaseSync,
  briefId: string,
): CampaignPipelineDistributionRecord<TStatus> | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          brief_id AS briefId,
          provider,
          status,
          folder_path AS folderPath,
          assets_json AS assetsJson,
          metadata_json AS metadataJson,
          trello_notification_json AS trelloNotificationJson,
          created_at AS createdAt,
          updated_at AS updatedAt,
          published_at AS publishedAt
        FROM campaign_pipeline_distributions
        WHERE brief_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `,
    )
    .get(briefId) as
    | {
        id: string;
        briefId: string;
        provider: string;
        status: TStatus;
        folderPath: string;
        assetsJson: string;
        metadataJson: string;
        trelloNotificationJson: string;
        createdAt: string;
        updatedAt: string;
        publishedAt: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    briefId: row.briefId,
    provider: row.provider,
    status: row.status,
    folderPath: row.folderPath,
    assets: JSON.parse(row.assetsJson) as Array<Record<string, unknown>>,
    metadata: JSON.parse(row.metadataJson) as Record<string, unknown>,
    trelloNotification: JSON.parse(row.trelloNotificationJson) as Record<string, unknown>,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
  };
};

export const insertCampaignPipelinePublishedDistribution = (
  db: DatabaseSync,
  input: {
    id: string;
    briefId: string;
    provider: string;
    folderPath: string;
    assets: Array<Record<string, unknown>>;
    metadata: Record<string, unknown>;
    trelloNotification: Record<string, unknown>;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_distributions (
          id, brief_id, provider, status, folder_path, assets_json, metadata_json, trello_notification_json,
          created_at, updated_at, published_at
        ) VALUES (?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      input.id,
      input.briefId,
      input.provider,
      input.folderPath,
      JSON.stringify(input.assets),
      JSON.stringify(input.metadata),
      JSON.stringify(input.trelloNotification),
      input.nowIso,
      input.nowIso,
      input.nowIso,
    );
};
