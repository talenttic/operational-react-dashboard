export type CampaignPipelineValidatedBriefResult<TBriefStatus extends string, TConceptMode extends string, TParsedBrief> = {
  id: string;
  status: TBriefStatus;
  parsed: TParsedBrief;
  validationErrors: string[];
  conceptMode: TConceptMode;
  nextStage: "stage_a_rework" | "stage_b_ready";
};

export const createCampaignPipelineValidatedBrief = <
  TTier extends string,
  TProfileConfig extends { tierDefaults: Record<TTier, string[]> },
  TParsedBrief extends { assetTier: TTier; isConceptAutoEligible: boolean; mandatoryFieldsMissing: string[] },
  TBriefStatus extends string,
  TConceptMode extends string,
>(input: {
  profileId: string;
  payload: unknown;
  deps: {
    getProfile: (profileId: string) => { id: string; config: TProfileConfig } | null;
    buildParsedBrief: (input: {
      payload: unknown;
      profileConfig: TProfileConfig;
    }) => {
      parsed: TParsedBrief;
      source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
    };
    validateParsedBrief: (parsed: TParsedBrief) => string[];
    resolveStatus: (validationErrors: string[]) => TBriefStatus;
    resolveConceptMode: (parsed: TParsedBrief) => TConceptMode;
    nowIso: () => string;
    generateBriefId: () => string;
    insertBrief: (input: {
      id: string;
      profileId: string;
      source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
      payload: unknown;
      parsed: TParsedBrief;
      status: TBriefStatus;
      validationErrors: string[];
      tier: TTier;
      conceptMode: TConceptMode;
      nowIso: string;
    }) => void;
    recordValidated: (input: {
      briefId: string;
      status: TBriefStatus;
      validationErrors: string[];
    }) => void;
    queueValidationUpdate: (input: {
      briefId: string;
      status: TBriefStatus;
      validationErrors: string[];
      nextStage: "stage_a_rework" | "stage_b_ready";
    }) => void;
  };
}): CampaignPipelineValidatedBriefResult<TBriefStatus, TConceptMode, TParsedBrief> | null => {
  const profile = input.deps.getProfile(input.profileId);
  if (!profile) {
    return null;
  }

  const { parsed, source } = input.deps.buildParsedBrief({
    payload: input.payload,
    profileConfig: profile.config,
  });
  const validationErrors = input.deps.validateParsedBrief(parsed);
  parsed.mandatoryFieldsMissing = validationErrors;

  const status = input.deps.resolveStatus(validationErrors);
  const conceptMode = input.deps.resolveConceptMode(parsed);
  const now = input.deps.nowIso();
  const id = input.deps.generateBriefId();
  const nextStage = validationErrors.length > 0 ? "stage_a_rework" : "stage_b_ready";

  input.deps.insertBrief({
    id,
    profileId: profile.id,
    source,
    payload: input.payload,
    parsed,
    status,
    validationErrors,
    tier: parsed.assetTier,
    conceptMode,
    nowIso: now,
  });
  input.deps.recordValidated({
    briefId: id,
    status,
    validationErrors,
  });
  input.deps.queueValidationUpdate({
    briefId: id,
    status,
    validationErrors,
    nextStage,
  });

  return {
    id,
    status,
    parsed,
    validationErrors,
    conceptMode,
    nextStage,
  };
};
