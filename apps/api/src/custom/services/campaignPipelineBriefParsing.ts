export type CampaignPipelineParsedBrief<TTier extends string, TDates extends string> = {
  campaignName: string;
  campaignObjective: string;
  dates: TDates;
  targetAudience: string;
  locations: string[];
  keyMessaging: string;
  ctas: string[];
  assetTier: TTier;
  requiredFormats: string[];
  brandAssets: {
    cantoRef: string;
  };
  mainSponsor: string | null;
  referenceExample: {
    cantoRef: string | null;
  };
  deadlines: string;
  notes: string | null;
  isBespokeRequested: boolean;
  isConceptAutoEligible: boolean;
  mandatoryFieldsMissing: string[];
};

export const buildCampaignPipelineBriefFromPayload = <TTier extends string, TDates extends string>(input: {
  payload: unknown;
  profileConfig: {
    tierDefaults: Record<TTier, string[]>;
  };
  deps: {
    asRecord: (value: unknown) => Record<string, unknown> | null;
    asString: (value: unknown) => string | null;
    asStringArray: (value: unknown) => string[];
    normalizeTier: (value: unknown) => TTier | null;
    normalizeDatesType: (value: unknown) => TDates | null;
    defaultTier: TTier;
    defaultDates: TDates;
  };
}): {
  parsed: CampaignPipelineParsedBrief<TTier, TDates>;
  source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
} => {
  const payloadRecord = input.deps.asRecord(input.payload) ?? {};
  const trello = input.deps.asRecord(payloadRecord.trello);
  const trelloCard = input.deps.asRecord(trello?.card);
  const brief = input.deps.asRecord(payloadRecord.brief) ?? input.deps.asRecord(payloadRecord);

  const tier =
    input.deps.normalizeTier(brief?.assetTier) ??
    input.deps.normalizeTier(brief?.tier) ??
    input.deps.normalizeTier(brief?.assetTierSelection) ??
    input.deps.normalizeTier(trelloCard?.assetTier) ??
    input.deps.defaultTier;

  const campaignName =
    input.deps.asString(brief?.campaignName) ?? input.deps.asString(brief?.campaign) ?? input.deps.asString(trelloCard?.name) ?? "";
  const campaignObjective =
    input.deps.asString(brief?.campaignObjective) ?? input.deps.asString(brief?.objective) ?? input.deps.asString(brief?.campaignObjectiveText) ?? "";

  const dates =
    input.deps.normalizeDatesType(brief?.datesType) ??
    input.deps.normalizeDatesType(brief?.dates) ??
    input.deps.normalizeDatesType(brief?.dateType) ??
    input.deps.defaultDates;

  const targetAudience = input.deps.asString(brief?.targetAudience) ?? input.deps.asString(brief?.audience) ?? "";
  const locations = input.deps.asStringArray(brief?.locations ?? brief?.location);
  const keyMessaging = input.deps.asString(brief?.keyMessaging) ?? input.deps.asString(brief?.messaging) ?? "";
  const ctas = input.deps.asStringArray(brief?.ctas ?? brief?.cta);

  const explicitFormats = input.deps.asStringArray(brief?.requiredFormats ?? brief?.formats);
  const requiredFormats = explicitFormats.length > 0 ? explicitFormats : [...input.profileConfig.tierDefaults[tier]];

  const brandAssets = input.deps.asRecord(brief?.brandAssets) ?? {};
  const brandAssetsCantoRef =
    input.deps.asString(brandAssets.cantoRef) ??
    input.deps.asString(brief?.brandAssetsCantoRef) ??
    input.deps.asString(brief?.cantoRef) ??
    "";

  const deadlines =
    input.deps.asString(brief?.deadlines) ?? input.deps.asString(brief?.deadline) ?? input.deps.asString(trelloCard?.due) ?? "";

  const mainSponsor = input.deps.asString(brief?.mainSponsor);
  const referenceExample = input.deps.asRecord(brief?.referenceExample);
  const referenceExampleCantoRef = input.deps.asString(referenceExample?.cantoRef) ?? input.deps.asString(brief?.referenceExampleCantoRef);
  const notes = input.deps.asString(brief?.notes);

  const bespokeRequirements = input.deps.asStringArray(brief?.bespokeRequirements ?? brief?.bespokeAssets);

  const parsed: CampaignPipelineParsedBrief<TTier, TDates> = {
    campaignName,
    campaignObjective,
    dates,
    targetAudience,
    locations,
    keyMessaging,
    ctas,
    assetTier: tier,
    requiredFormats,
    brandAssets: {
      cantoRef: brandAssetsCantoRef,
    },
    mainSponsor,
    referenceExample: {
      cantoRef: referenceExampleCantoRef,
    },
    deadlines,
    notes,
    isBespokeRequested: bespokeRequirements.length > 0,
    isConceptAutoEligible: tier === "bronze" || tier === "silver",
    mandatoryFieldsMissing: [],
  };

  const sourceType = input.deps.asString(payloadRecord.sourceType) ?? "trello";
  const sourceRef =
    input.deps.asString(payloadRecord.sourceRef) ?? input.deps.asString(trelloCard?.id) ?? input.deps.asString(brief?.trelloCardId) ?? null;
  const boardId = input.deps.asString(trello?.boardId) ?? input.deps.asString(trelloCard?.idBoard) ?? input.deps.asString(brief?.trelloBoardId) ?? null;
  const cardId = input.deps.asString(trello?.cardId) ?? input.deps.asString(trelloCard?.id) ?? input.deps.asString(brief?.trelloCardId) ?? null;

  return {
    parsed,
    source: {
      type: sourceType,
      ref: sourceRef,
      boardId,
      cardId,
    },
  };
};

export const validateCampaignPipelineParsedBrief = (parsed: {
  campaignName: string;
  campaignObjective: string;
  targetAudience: string;
  locations: string[];
  keyMessaging: string;
  ctas: string[];
  requiredFormats: string[];
  brandAssets: {
    cantoRef: string;
  };
  deadlines: string;
}): string[] => {
  const missing: string[] = [];
  if (!parsed.campaignName) {
    missing.push("campaignName");
  }
  if (!parsed.campaignObjective) {
    missing.push("campaignObjective");
  }
  if (!parsed.targetAudience) {
    missing.push("targetAudience");
  }
  if (parsed.locations.length === 0) {
    missing.push("locations");
  }
  if (!parsed.keyMessaging) {
    missing.push("keyMessaging");
  }
  if (parsed.ctas.length === 0) {
    missing.push("ctas");
  }
  if (parsed.requiredFormats.length === 0) {
    missing.push("requiredFormats");
  }
  if (!parsed.brandAssets.cantoRef) {
    missing.push("brandAssets.cantoRef");
  }
  if (!parsed.deadlines) {
    missing.push("deadlines");
  }
  return missing;
};
