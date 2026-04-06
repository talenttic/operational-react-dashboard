import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineDashboardSummary = {
  campaignsByStatus: Array<{ status: string; total: number }>;
  totalCampaigns: number;
  completedCampaigns: number;
  failedCampaigns: number;
  productionJobs: { total: number; succeeded: number; failed: number };
  qa: { totalReviews: number; escalated: number };
  distributions: { published: number };
};

export type ConnectorHealthStatus = "connected" | "degraded" | "disconnected";

export type CampaignPipelineSystemHealth = {
  checkedAt: string;
  connectors: Array<{ provider: string; status: ConnectorHealthStatus; ready: boolean }>;
  queue: { ready: boolean };
  productionExecutor: { mode: "desktop_bridge"; ready: boolean };
  rag: { ready: boolean; status: ConnectorHealthStatus };
};

export const getCampaignPipelineDashboardSummary = (
  db: DatabaseSync,
): CampaignPipelineDashboardSummary => {
  const campaignRows = db
    .prepare(
      `
        SELECT status, COUNT(1) AS total
        FROM campaign_pipeline_briefs
        GROUP BY status
        ORDER BY total DESC
      `,
    )
    .all() as Array<{ status: string; total: number }>;

  const productionRow = db
    .prepare(
      `
        SELECT
          COUNT(1) AS total,
          SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
          SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed
        FROM campaign_pipeline_production_jobs
      `,
    )
    .get() as { total: number; succeeded: number | null; failed: number | null } | undefined;

  const qaRow = db
    .prepare(
      `
        SELECT
          COUNT(1) AS totalReviews,
          SUM(CASE WHEN status = 'escalated_manual' THEN 1 ELSE 0 END) AS escalated
        FROM campaign_pipeline_qa_reviews
      `,
    )
    .get() as { totalReviews: number; escalated: number | null } | undefined;

  const distRow = db
    .prepare(
      `
        SELECT COUNT(1) AS published
        FROM campaign_pipeline_distributions
        WHERE status = 'published'
      `,
    )
    .get() as { published: number } | undefined;

  const totalCampaigns = campaignRows.reduce((sum, row) => sum + Number(row.total), 0);
  const completedCampaigns = campaignRows
    .filter((row) => row.status === "completed")
    .reduce((sum, row) => sum + Number(row.total), 0);
  const failedCampaigns = campaignRows
    .filter((row) => row.status === "failed")
    .reduce((sum, row) => sum + Number(row.total), 0);

  return {
    campaignsByStatus: campaignRows.map((row) => ({ status: row.status, total: Number(row.total) })),
    totalCampaigns,
    completedCampaigns,
    failedCampaigns,
    productionJobs: {
      total: Number(productionRow?.total ?? 0),
      succeeded: Number(productionRow?.succeeded ?? 0),
      failed: Number(productionRow?.failed ?? 0),
    },
    qa: {
      totalReviews: Number(qaRow?.totalReviews ?? 0),
      escalated: Number(qaRow?.escalated ?? 0),
    },
    distributions: {
      published: Number(distRow?.published ?? 0),
    },
  };
};

export const getCampaignPipelineSystemHealth = (
  db: DatabaseSync,
  input: {
    hasIntegrationConnectorsTable: boolean;
    nowIso: () => string;
    connectorProviders: string[];
  },
): CampaignPipelineSystemHealth => {
  const connectorStatuses = new Map<string, ConnectorHealthStatus>();
  if (input.hasIntegrationConnectorsTable) {
    const rows = db
      .prepare(
        `
          SELECT provider, status
          FROM integration_connectors
        `,
      )
      .all() as Array<{ provider: string; status: string }>;

    for (const row of rows) {
      const provider = String(row.provider ?? "").trim().toLowerCase();
      if (!provider) {
        continue;
      }
      const status: ConnectorHealthStatus =
        row.status === "connected" || row.status === "degraded" || row.status === "disconnected"
          ? row.status
          : "disconnected";
      connectorStatuses.set(provider, status);
    }
  }

  const resolve = (provider: string): ConnectorHealthStatus => connectorStatuses.get(provider) ?? "disconnected";
  const connectors = input.connectorProviders.map((provider) => {
    const status = resolve(provider);
    return {
      provider,
      status,
      ready: status === "connected",
    };
  });

  const ragStatus = resolve("rag");
  return {
    checkedAt: input.nowIso(),
    connectors,
    queue: { ready: true },
    productionExecutor: { mode: "desktop_bridge", ready: true },
    rag: {
      ready: ragStatus === "connected" || ragStatus === "degraded",
      status: ragStatus,
    },
  };
};
