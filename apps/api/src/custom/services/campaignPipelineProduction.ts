import { asFiniteNumber, asRecord, asString, asStringArray } from "./campaignPipelinesPrimitives";

type CampaignTier = "bronze" | "silver" | "gold" | "platinum" | "diamond";

export type ProductionDispatchTarget = {
  formatKey: string;
  outputExt?: string;
};

export type ProductionFormatRule = {
  dimensions: {
    width: number;
    height: number;
    unit: "px" | "mm" | "in";
  };
  safeZone: { top: number; right: number; bottom: number; left: number };
  bleed: { top: number; right: number; bottom: number; left: number };
  colorMode: "rgb" | "cmyk";
  resolutionDpi: number;
  logoPolicy: {
    minSizePx: number;
    placementZones: string[];
    clearspacePx: number;
  };
  textPolicy: {
    maxLines: number;
    reflowStrategy: "truncate" | "scale" | "wrap";
  };
  imagePolicy: {
    cropMode: "cover" | "contain";
    focalPointStrategy: "center" | "metadata";
    minPixelQuality: number;
  };
  qaChecks: string[];
};

export type ProductionDispatchPayload = {
  masterAsset: string;
  targets: ProductionDispatchTarget[];
  rules: Record<string, ProductionFormatRule>;
  campaignContext: {
    campaignId: string;
    campaignName: string;
    tier: CampaignTier;
  };
  simulateFailure?: boolean;
};

export const buildDefaultCampaignFormatRule = (formatKey: string): ProductionFormatRule => {
  const normalized = formatKey.toLowerCase();
  if (normalized.includes("facebook")) {
    return {
      dimensions: { width: 1200, height: 628, unit: "px" },
      safeZone: { top: 48, right: 48, bottom: 48, left: 48 },
      bleed: { top: 0, right: 0, bottom: 0, left: 0 },
      colorMode: "rgb",
      resolutionDpi: 72,
      logoPolicy: { minSizePx: 56, placementZones: ["top_left", "bottom_right"], clearspacePx: 12 },
      textPolicy: { maxLines: 4, reflowStrategy: "wrap" },
      imagePolicy: { cropMode: "cover", focalPointStrategy: "metadata", minPixelQuality: 0.8 },
      qaChecks: ["dimensions", "color_mode", "logo_presence", "text_overflow"],
    };
  }
  if (normalized.includes("instagram")) {
    return {
      dimensions: { width: 1080, height: 1080, unit: "px" },
      safeZone: { top: 48, right: 48, bottom: 48, left: 48 },
      bleed: { top: 0, right: 0, bottom: 0, left: 0 },
      colorMode: "rgb",
      resolutionDpi: 72,
      logoPolicy: { minSizePx: 56, placementZones: ["top_left", "bottom_right"], clearspacePx: 12 },
      textPolicy: { maxLines: 5, reflowStrategy: "wrap" },
      imagePolicy: { cropMode: "cover", focalPointStrategy: "metadata", minPixelQuality: 0.8 },
      qaChecks: ["dimensions", "color_mode", "logo_presence", "text_overflow"],
    };
  }
  return {
    dimensions: { width: 210, height: 297, unit: "mm" },
    safeZone: { top: 10, right: 10, bottom: 10, left: 10 },
    bleed: { top: 3, right: 3, bottom: 3, left: 3 },
    colorMode: "cmyk",
    resolutionDpi: 300,
    logoPolicy: { minSizePx: 120, placementZones: ["top_left", "bottom_right"], clearspacePx: 16 },
    textPolicy: { maxLines: 8, reflowStrategy: "wrap" },
    imagePolicy: { cropMode: "cover", focalPointStrategy: "metadata", minPixelQuality: 0.85 },
    qaChecks: ["dimensions", "color_mode", "resolution", "logo_presence", "text_overflow"],
  };
};

export const parseCampaignProductionDispatchPayload = (
  candidate: unknown,
  fallbackBrief: {
    id: string;
    parsed: { campaignName: string; requiredFormats: string[]; assetTier: CampaignTier };
    tier: CampaignTier | null;
  } | null,
  normalizeTier: (value: unknown) => CampaignTier | null,
): { payload: ProductionDispatchPayload | null; errors: string[] } => {
  const errors: string[] = [];
  const row = asRecord(candidate) ?? {};
  const campaignContext = asRecord(row.campaignContext) ?? {};

  const masterAsset = asString(row.masterAsset) ?? "";
  if (!masterAsset) {
    errors.push("masterAsset is required");
  }

  const inputTargets = Array.isArray(row.targets) ? row.targets : [];
  const parsedTargets: ProductionDispatchTarget[] = inputTargets.flatMap((target) => {
    const targetRow = asRecord(target);
    if (!targetRow) {
      return [];
    }
    const formatKey = asString(targetRow.formatKey);
    if (!formatKey) {
      return [];
    }
    const outputExt = asString(targetRow.outputExt);
    return outputExt ? [{ formatKey, outputExt }] : [{ formatKey }];
  });

  const fallbackFormats = fallbackBrief?.parsed.requiredFormats ?? [];
  const targets = parsedTargets.length > 0 ? parsedTargets : fallbackFormats.map((formatKey) => ({ formatKey }));
  if (targets.length === 0) {
    errors.push("targets must include at least one format");
  }

  const tier = normalizeTier(campaignContext.tier) ?? fallbackBrief?.tier ?? fallbackBrief?.parsed.assetTier ?? null;
  if (!tier) {
    errors.push("campaignContext.tier is required");
  }

  const campaignId = asString(campaignContext.campaignId) ?? fallbackBrief?.id ?? "";
  if (!campaignId) {
    errors.push("campaignContext.campaignId is required");
  }

  const campaignName = asString(campaignContext.campaignName) ?? fallbackBrief?.parsed.campaignName ?? "";
  if (!campaignName) {
    errors.push("campaignContext.campaignName is required");
  }

  const rawRules = asRecord(row.rules) ?? {};
  const parsedRules: Record<string, ProductionFormatRule> = {};

  for (const target of targets) {
    const existingRule = asRecord(rawRules[target.formatKey]);
    const baseRule = existingRule ?? buildDefaultCampaignFormatRule(target.formatKey);

    const dimensions = asRecord(baseRule.dimensions) ?? {};
    const safeZone = asRecord(baseRule.safeZone) ?? {};
    const bleed = asRecord(baseRule.bleed) ?? {};
    const logoPolicy = asRecord(baseRule.logoPolicy) ?? {};
    const textPolicy = asRecord(baseRule.textPolicy) ?? {};
    const imagePolicy = asRecord(baseRule.imagePolicy) ?? {};

    const unit = asString(dimensions.unit);
    const colorMode = asString(baseRule.colorMode);
    const reflowStrategy = asString(textPolicy.reflowStrategy);
    const cropMode = asString(imagePolicy.cropMode);
    const focalPointStrategy = asString(imagePolicy.focalPointStrategy);

    const parsedRule: ProductionFormatRule = {
      dimensions: {
        width: asFiniteNumber(dimensions.width) ?? -1,
        height: asFiniteNumber(dimensions.height) ?? -1,
        unit: unit === "px" || unit === "mm" || unit === "in" ? unit : "px",
      },
      safeZone: {
        top: asFiniteNumber(safeZone.top) ?? -1,
        right: asFiniteNumber(safeZone.right) ?? -1,
        bottom: asFiniteNumber(safeZone.bottom) ?? -1,
        left: asFiniteNumber(safeZone.left) ?? -1,
      },
      bleed: {
        top: asFiniteNumber(bleed.top) ?? -1,
        right: asFiniteNumber(bleed.right) ?? -1,
        bottom: asFiniteNumber(bleed.bottom) ?? -1,
        left: asFiniteNumber(bleed.left) ?? -1,
      },
      colorMode: colorMode === "rgb" || colorMode === "cmyk" ? colorMode : "rgb",
      resolutionDpi: asFiniteNumber(baseRule.resolutionDpi) ?? -1,
      logoPolicy: {
        minSizePx: asFiniteNumber(logoPolicy.minSizePx) ?? -1,
        placementZones: asStringArray(logoPolicy.placementZones),
        clearspacePx: asFiniteNumber(logoPolicy.clearspacePx) ?? -1,
      },
      textPolicy: {
        maxLines: asFiniteNumber(textPolicy.maxLines) ?? -1,
        reflowStrategy:
          reflowStrategy === "truncate" || reflowStrategy === "scale" || reflowStrategy === "wrap"
            ? reflowStrategy
            : "wrap",
      },
      imagePolicy: {
        cropMode: cropMode === "cover" || cropMode === "contain" ? cropMode : "cover",
        focalPointStrategy: focalPointStrategy === "center" || focalPointStrategy === "metadata" ? focalPointStrategy : "metadata",
        minPixelQuality: asFiniteNumber(imagePolicy.minPixelQuality) ?? -1,
      },
      qaChecks: asStringArray(baseRule.qaChecks),
    };

    const key = target.formatKey;
    if (parsedRule.dimensions.width <= 0 || parsedRule.dimensions.height <= 0) {
      errors.push(`rules.${key}.dimensions width/height must be > 0`);
    }
    if (parsedRule.safeZone.top < 0 || parsedRule.safeZone.right < 0 || parsedRule.safeZone.bottom < 0 || parsedRule.safeZone.left < 0) {
      errors.push(`rules.${key}.safeZone values must be >= 0`);
    }
    if (parsedRule.bleed.top < 0 || parsedRule.bleed.right < 0 || parsedRule.bleed.bottom < 0 || parsedRule.bleed.left < 0) {
      errors.push(`rules.${key}.bleed values must be >= 0`);
    }
    if (parsedRule.resolutionDpi <= 0) {
      errors.push(`rules.${key}.resolutionDpi must be > 0`);
    }
    if (parsedRule.logoPolicy.minSizePx <= 0 || parsedRule.logoPolicy.clearspacePx < 0) {
      errors.push(`rules.${key}.logoPolicy values are invalid`);
    }
    if (parsedRule.logoPolicy.placementZones.length === 0) {
      errors.push(`rules.${key}.logoPolicy.placementZones must include at least one zone`);
    }
    if (parsedRule.textPolicy.maxLines <= 0) {
      errors.push(`rules.${key}.textPolicy.maxLines must be > 0`);
    }
    if (parsedRule.imagePolicy.minPixelQuality <= 0 || parsedRule.imagePolicy.minPixelQuality > 1) {
      errors.push(`rules.${key}.imagePolicy.minPixelQuality must be between 0 and 1`);
    }
    if (parsedRule.qaChecks.length === 0) {
      errors.push(`rules.${key}.qaChecks must include at least one check`);
    }

    parsedRules[key] = parsedRule;
  }

  if (errors.length > 0 || !tier) {
    return { payload: null, errors };
  }

  return {
    payload: {
      masterAsset,
      targets,
      rules: parsedRules,
      campaignContext: {
        campaignId,
        campaignName,
        tier,
      },
      simulateFailure: row.simulateFailure === true,
    },
    errors,
  };
};
