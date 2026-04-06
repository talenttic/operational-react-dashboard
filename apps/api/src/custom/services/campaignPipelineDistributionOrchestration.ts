export type CampaignPipelineDistributionPublishResult<TStatus extends string> =
  | {
      distributionId: string;
      briefId: string;
      provider: "canto";
      status: TStatus;
      folderPath: string;
      assetCount: number;
      nextStage: "stage_f_monitoring";
    }
  | { error: "brief_not_found" | "qa_not_ready" | "production_artifacts_missing" };

export const publishCampaignPipelineDistribution = <TTier extends string, TStatus extends string>(input: {
  briefId: string;
  provider?: "canto";
  deps: {
    getBrief: (briefId: string) => {
      id: string;
      profileId: string;
      parsed: {
        campaignName: string;
        assetTier: TTier;
        dates: string;
        locations: string[];
        targetAudience: string;
        keyMessaging: string;
        ctas: string[];
        requiredFormats: string[];
        brandAssets: {
          cantoRef: string;
        };
      };
    } | null;
    getApprovedQaReview: (briefId: string) => {
      productionJobId: string;
      status: string;
    } | null;
    getProductionArtifacts: (jobId: string) => Array<Record<string, unknown>> | null;
    getFolderPattern: (profileId: string) => string;
    nowIso: () => string;
    generateDistributionId: () => string;
    insertPublishedDistribution: (input: {
      distributionId: string;
      briefId: string;
      provider: "canto";
      folderPath: string;
      assets: Array<Record<string, unknown>>;
      metadata: Record<string, unknown>;
      trelloNotification: Record<string, unknown>;
      nowIso: string;
    }) => void;
    updateBriefStatus: (input: { briefId: string; status: string; nowIso: string }) => void;
    recordDistributionPublished: (input: {
      briefId: string;
      distributionId: string;
      provider: "canto";
      folderPath: string;
      assetCount: number;
    }) => void;
    queueDistributionPublishedUpdate: (input: {
      briefId: string;
      provider: "canto";
      distributionId: string;
      folderPath: string;
      assetCount: number;
    }) => void;
  };
}): CampaignPipelineDistributionPublishResult<TStatus> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return { error: "brief_not_found" };
  }

  const review = input.deps.getApprovedQaReview(input.briefId);
  if (!review || review.status !== "approved") {
    return { error: "qa_not_ready" };
  }

  const artifactsRaw = input.deps.getProductionArtifacts(review.productionJobId);
  if (!artifactsRaw) {
    return { error: "production_artifacts_missing" };
  }

  const provider: "canto" = input.provider ?? "canto";
  const pattern = input.deps.getFolderPattern(brief.profileId);
  const safeCampaignName = brief.parsed.campaignName.replace(/[^a-z0-9]+/gi, "_");
  const folderPath = pattern.replaceAll("{campaignId}", brief.id).replaceAll("{campaignName}", safeCampaignName);

  const assets = artifactsRaw.map((asset, index) => ({
    index: index + 1,
    formatKey: String(asset.formatKey ?? ""),
    fileName: String(asset.fileName ?? ""),
    storageRef: `canto://${folderPath}/${String(asset.fileName ?? `asset_${index + 1}`)}`,
  }));

  const keywords = [brief.parsed.targetAudience, brief.parsed.keyMessaging, ...brief.parsed.ctas]
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  const metadata = {
    campaignName: brief.parsed.campaignName,
    tier: brief.parsed.assetTier,
    dates: brief.parsed.dates,
    locations: brief.parsed.locations,
    requiredFormats: brief.parsed.requiredFormats,
    keywords,
    brandAssetsRef: brief.parsed.brandAssets.cantoRef,
  };
  const trelloNotification = {
    message: `Assets published to ${provider}.`,
    folderPath,
    links: assets.map((asset) => asset.storageRef),
    status: "campaign_complete",
  };

  const now = input.deps.nowIso();
  const distributionId = input.deps.generateDistributionId();
  input.deps.insertPublishedDistribution({
    distributionId,
    briefId: brief.id,
    provider,
    folderPath,
    assets,
    metadata,
    trelloNotification,
    nowIso: now,
  });
  input.deps.updateBriefStatus({
    briefId: brief.id,
    status: "completed",
    nowIso: now,
  });
  input.deps.recordDistributionPublished({
    briefId: brief.id,
    distributionId,
    provider,
    folderPath,
    assetCount: assets.length,
  });
  input.deps.queueDistributionPublishedUpdate({
    briefId: brief.id,
    provider,
    distributionId,
    folderPath,
    assetCount: assets.length,
  });

  return {
    distributionId,
    briefId: brief.id,
    provider,
    status: "published" as TStatus,
    folderPath,
    assetCount: assets.length,
    nextStage: "stage_f_monitoring",
  };
};
