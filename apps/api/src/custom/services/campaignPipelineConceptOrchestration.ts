export type CampaignPipelineGenerateConceptResult<TConceptMode extends string, TConceptStatus extends string> =
  | {
      conceptId: string;
      briefId: string;
      conceptMode: TConceptMode;
      status: TConceptStatus;
      amendRound: number;
      maxAmendRounds: number;
      concept: Record<string, unknown>;
      nextStage: "stage_b_review";
    }
  | { error: "brief_not_found" | "brief_not_ready" };

export const generateCampaignPipelineConcept = <TTier extends string, TConceptMode extends string, TConceptStatus extends string>(input: {
  briefId: string;
  deps: {
    getBrief: (briefId: string) => {
      id: string;
      profileId: string;
      status: string;
      conceptMode: TConceptMode | null;
      parsed: {
        isConceptAutoEligible: boolean;
        referenceExample: { cantoRef: string | null };
        campaignName: string;
        campaignObjective: string;
        assetTier: TTier;
        requiredFormats: string[];
        brandAssets: { cantoRef: string };
      };
    } | null;
    getLatestConcept: (briefId: string) => {
      status: string;
      amendRound: number;
    } | null;
    getMaxAmendRounds: (input: { profileId: string; tier: TTier }) => number;
    nowIso: () => string;
    generateConceptId: () => string;
    insertDraftConcept: (input: {
      conceptId: string;
      briefId: string;
      concept: Record<string, unknown>;
      amendRound: number;
      maxAmendRounds: number;
      nowIso: string;
    }) => void;
    updateBriefStatus: (input: { briefId: string; status: string; nowIso: string }) => void;
    recordConceptGenerated: (input: {
      briefId: string;
      conceptId: string;
      conceptMode: TConceptMode;
      amendRound: number;
      maxAmendRounds: number;
    }) => void;
    queueConceptGeneratedUpdate: (input: {
      briefId: string;
      conceptId: string;
      conceptMode: TConceptMode;
      amendRound: number;
      maxAmendRounds: number;
    }) => void;
  };
}): CampaignPipelineGenerateConceptResult<TConceptMode, TConceptStatus> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return { error: "brief_not_found" };
  }
  if (brief.status !== "validated" && brief.status !== "concept_approved") {
    return { error: "brief_not_ready" };
  }

  const now = input.deps.nowIso();
  const maxAmendRounds = input.deps.getMaxAmendRounds({
    profileId: brief.profileId,
    tier: brief.parsed.assetTier,
  });
  const latestConcept = input.deps.getLatestConcept(brief.id);
  const amendRound =
    latestConcept?.status === "amend_requested"
      ? Math.min(latestConcept.amendRound + 1, maxAmendRounds)
      : latestConcept?.amendRound ?? 1;
  const conceptId = input.deps.generateConceptId();

  const conceptMode: TConceptMode = brief.conceptMode ?? ((brief.parsed.isConceptAutoEligible ? "automated" : "manual") as TConceptMode);
  const concept =
    conceptMode === "automated"
      ? {
          mode: "automated",
          variantCount: 1,
          template: {
            source: brief.parsed.referenceExample.cantoRef ? "reference_example" : "semantic_match_stub",
            reference: brief.parsed.referenceExample.cantoRef ?? "library://templates/default",
          },
          campaign: {
            name: brief.parsed.campaignName,
            objective: brief.parsed.campaignObjective,
            tier: brief.parsed.assetTier,
          },
          rulesApplied: {
            requiredFormats: brief.parsed.requiredFormats,
            brandAssetsRef: brief.parsed.brandAssets.cantoRef,
          },
        }
      : {
          mode: "manual",
          assignment: {
            required: true,
            reason: "Tier requires designer concept creation.",
          },
          campaign: {
            name: brief.parsed.campaignName,
            objective: brief.parsed.campaignObjective,
            tier: brief.parsed.assetTier,
          },
        };

  input.deps.insertDraftConcept({
    conceptId,
    briefId: brief.id,
    concept,
    amendRound,
    maxAmendRounds,
    nowIso: now,
  });
  input.deps.updateBriefStatus({
    briefId: brief.id,
    status: "validated",
    nowIso: now,
  });
  input.deps.recordConceptGenerated({
    briefId: brief.id,
    conceptId,
    conceptMode,
    amendRound,
    maxAmendRounds,
  });
  input.deps.queueConceptGeneratedUpdate({
    briefId: brief.id,
    conceptId,
    conceptMode,
    amendRound,
    maxAmendRounds,
  });

  return {
    conceptId,
    briefId: brief.id,
    conceptMode,
    status: "draft" as TConceptStatus,
    amendRound,
    maxAmendRounds,
    concept,
    nextStage: "stage_b_review",
  };
};

export type CampaignPipelineConceptFeedbackResult<TConceptStatus extends string> =
  | {
      conceptId: string;
      briefId: string;
      status: TConceptStatus;
      escalationRequired: boolean;
      amendRound: number;
      maxAmendRounds: number;
      nextStage: "stage_c_ready" | "stage_b_review" | "manual_intervention_required";
    }
  | { error: "brief_not_found" | "concept_not_found" };

export const applyCampaignPipelineConceptFeedback = <TConceptStatus extends string>(input: {
  briefId: string;
  decision: "approve" | "amend";
  notes: string;
  deps: {
    getBrief: (briefId: string) => { id: string; profileId: string } | null;
    getLatestDraftConcept: (briefId: string) => {
      id: string;
      status: TConceptStatus;
      feedback: Array<Record<string, unknown>>;
      amendRound: number;
      maxAmendRounds: number;
    } | null;
    isManualTriggerEnabled: (profileId: string) => boolean;
    nowIso: () => string;
    updateConceptApproved: (input: {
      conceptId: string;
      feedback: Array<Record<string, unknown>>;
      nowIso: string;
    }) => void;
    updateConceptAmend: (input: {
      conceptId: string;
      status: "amend_requested" | "escalated_manual";
      feedback: Array<Record<string, unknown>>;
      escalationRequired: boolean;
      nowIso: string;
    }) => void;
    updateBriefStatus: (input: { briefId: string; status: string; nowIso: string }) => void;
    recordConceptApproved: (input: { briefId: string; conceptId: string; amendRound: number }) => void;
    queueConceptApprovedUpdate: (input: { briefId: string; conceptId: string }) => void;
    recordConceptAmendOrEscalated: (input: {
      briefId: string;
      escalated: boolean;
      conceptId: string;
      amendRound: number;
      maxAmendRounds: number;
    }) => void;
    queueConceptAmendOrEscalatedUpdate: (input: {
      briefId: string;
      escalated: boolean;
      conceptId: string;
      status: "amend_requested" | "escalated_manual";
      nextStage: "manual_intervention_required" | "stage_b_review";
      amendRound: number;
    }) => void;
  };
}): CampaignPipelineConceptFeedbackResult<TConceptStatus> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return { error: "brief_not_found" };
  }
  const concept = input.deps.getLatestDraftConcept(input.briefId);
  if (!concept || concept.status !== ("draft" as TConceptStatus)) {
    return { error: "concept_not_found" };
  }

  const now = input.deps.nowIso();
  const feedback = [
    ...concept.feedback,
    {
      at: now,
      decision: input.decision,
      notes: input.notes,
    },
  ];

  if (input.decision === "approve") {
    input.deps.updateConceptApproved({
      conceptId: concept.id,
      feedback,
      nowIso: now,
    });
    input.deps.updateBriefStatus({
      briefId: brief.id,
      status: "concept_approved",
      nowIso: now,
    });
    input.deps.recordConceptApproved({
      briefId: brief.id,
      conceptId: concept.id,
      amendRound: concept.amendRound,
    });
    input.deps.queueConceptApprovedUpdate({
      briefId: brief.id,
      conceptId: concept.id,
    });

    return {
      conceptId: concept.id,
      briefId: brief.id,
      status: "approved" as TConceptStatus,
      escalationRequired: false,
      amendRound: concept.amendRound,
      maxAmendRounds: concept.maxAmendRounds,
      nextStage: "stage_c_ready",
    };
  }

  const manualTriggerEnabled = input.deps.isManualTriggerEnabled(brief.profileId);
  const escalationRequired = concept.amendRound >= concept.maxAmendRounds && manualTriggerEnabled;
  const status: "amend_requested" | "escalated_manual" = escalationRequired ? "escalated_manual" : "amend_requested";
  const nextStage = escalationRequired ? "manual_intervention_required" : "stage_b_review";

  input.deps.updateConceptAmend({
    conceptId: concept.id,
    status,
    feedback,
    escalationRequired,
    nowIso: now,
  });
  input.deps.updateBriefStatus({
    briefId: brief.id,
    status: escalationRequired ? "failed" : "validated",
    nowIso: now,
  });
  input.deps.recordConceptAmendOrEscalated({
    briefId: brief.id,
    escalated: escalationRequired,
    conceptId: concept.id,
    amendRound: concept.amendRound,
    maxAmendRounds: concept.maxAmendRounds,
  });
  input.deps.queueConceptAmendOrEscalatedUpdate({
    briefId: brief.id,
    escalated: escalationRequired,
    conceptId: concept.id,
    status,
    nextStage,
    amendRound: concept.amendRound,
  });

  return {
    conceptId: concept.id,
    briefId: brief.id,
    status: status as TConceptStatus,
    escalationRequired,
    amendRound: concept.amendRound,
    maxAmendRounds: concept.maxAmendRounds,
    nextStage,
  };
};
