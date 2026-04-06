export type CampaignAutomationSuggestedAction =
  | "wait_for_brief_completion"
  | "generate_concept"
  | "approve_concept"
  | "dispatch_and_execute_production"
  | "create_qa_review"
  | "approve_qa"
  | "publish_distribution"
  | "noop_completed"
  | "manual_intervention_required"
  | "unknown";

export type CampaignAutomationPauseReason =
  | "brief_not_found"
  | "validation_failed"
  | "concept_manual_required"
  | "concept_review_required"
  | "qa_approval_required"
  | "manual_intervention_required"
  | "unknown_state";

export type CampaignAutomationPlanningResult<TBriefStatus extends string, TConceptMode extends string> = {
  briefId: string;
  status: TBriefStatus | "not_found";
  conceptMode: TConceptMode | null;
  suggestedAction: CampaignAutomationSuggestedAction;
  pauseReason: CampaignAutomationPauseReason | null;
};

export const planCampaignPipelineAutomationStep = <TBriefStatus extends string, TConceptMode extends string>(input: {
  briefId: string;
  brief: {
    id: string;
    status: TBriefStatus;
    conceptMode: TConceptMode | null;
  } | null;
  concept: {
    status: string;
  } | null;
  qa: {
    status: string;
  } | null;
  autoConceptApprove?: boolean;
  autoQaApprove?: boolean;
}): CampaignAutomationPlanningResult<TBriefStatus, TConceptMode> => {
  const brief = input.brief;
  if (!brief) {
    return {
      briefId: input.briefId,
      status: "not_found",
      conceptMode: null,
      suggestedAction: "wait_for_brief_completion",
      pauseReason: "brief_not_found",
    };
  }

  if (brief.status === "validation_failed") {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "wait_for_brief_completion",
      pauseReason: "validation_failed",
    };
  }

  if (brief.status === "failed") {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "manual_intervention_required",
      pauseReason: "manual_intervention_required",
    };
  }

  if (brief.status === "validated" && !input.concept) {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "generate_concept",
      pauseReason: null,
    };
  }

  if (input.concept?.status === "draft") {
    if ((brief.conceptMode ?? "manual") === "manual") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "approve_concept",
        pauseReason: "concept_manual_required",
      };
    }
    if (input.autoConceptApprove === false) {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "approve_concept",
        pauseReason: "concept_review_required",
      };
    }
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "approve_concept",
      pauseReason: null,
    };
  }

  if (brief.status === "concept_approved" || brief.status === "qa_amend") {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "dispatch_and_execute_production",
      pauseReason: null,
    };
  }

  if (brief.status === "production_in_progress") {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "create_qa_review",
      pauseReason: null,
    };
  }

  if (brief.status === "qa_review") {
    if (!input.qa || input.qa.status !== "pending_approval") {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "create_qa_review",
        pauseReason: null,
      };
    }
    if (input.autoQaApprove === false) {
      return {
        briefId: brief.id,
        status: brief.status,
        conceptMode: brief.conceptMode,
        suggestedAction: "approve_qa",
        pauseReason: "qa_approval_required",
      };
    }
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "approve_qa",
      pauseReason: null,
    };
  }

  if (brief.status === "distribution_in_progress") {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "publish_distribution",
      pauseReason: null,
    };
  }

  if (brief.status === "completed") {
    return {
      briefId: brief.id,
      status: brief.status,
      conceptMode: brief.conceptMode,
      suggestedAction: "noop_completed",
      pauseReason: null,
    };
  }

  return {
    briefId: brief.id,
    status: brief.status,
    conceptMode: brief.conceptMode,
    suggestedAction: "unknown",
    pauseReason: "unknown_state",
  };
};
