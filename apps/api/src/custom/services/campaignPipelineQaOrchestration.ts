export type CampaignPipelineQaCreateResult<TQaStatus extends string> =
  | {
      reviewId: string;
      briefId: string;
      productionJobId: string;
      status: TQaStatus;
      amendRound: number;
      maxAmendRounds: number;
      nextStage: "qa_review";
    }
  | { error: "brief_not_found" | "production_job_not_found" | "production_not_ready" };

export const createCampaignPipelineQaReview = <TTier extends string, TQaStatus extends string>(input: {
  briefId: string;
  productionJobId?: string;
  deps: {
    getBrief: (briefId: string) => {
      id: string;
      profileId: string;
      parsed: {
        assetTier: TTier;
      };
    } | null;
    getLatestSucceededProductionJobId: (briefId: string) => string | null;
    getProductionJob: (jobId: string) => {
      id: string;
      status: string;
      result: Record<string, unknown> | null;
    } | null;
    getMaxAmendRounds: (input: { profileId: string; tier: TTier }) => number;
    getLatestQaReviewAmendRound: (briefId: string) => number | null;
    nowIso: () => string;
    generateReviewId: () => string;
    insertPendingQaReview: (input: {
      reviewId: string;
      briefId: string;
      productionJobId: string;
      amendRound: number;
      maxAmendRounds: number;
      contactSheet: Record<string, unknown>;
      nowIso: string;
    }) => void;
    updateBriefStatus: (input: { briefId: string; status: string; nowIso: string }) => void;
    recordQaReviewCreated: (input: { briefId: string; reviewId: string; productionJobId: string; amendRound: number }) => void;
    queueQaReviewCreatedUpdate: (input: {
      briefId: string;
      reviewId: string;
      productionJobId: string;
      amendRound: number;
      maxAmendRounds: number;
    }) => void;
  };
}): CampaignPipelineQaCreateResult<TQaStatus> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return { error: "brief_not_found" };
  }

  const selectedJobId = input.productionJobId ?? input.deps.getLatestSucceededProductionJobId(input.briefId);
  const selectedJob = selectedJobId ? input.deps.getProductionJob(selectedJobId) : null;
  if (!selectedJob) {
    return { error: "production_job_not_found" };
  }
  if (selectedJob.status !== "succeeded") {
    return { error: "production_not_ready" };
  }

  const maxAmendRounds = input.deps.getMaxAmendRounds({ profileId: brief.profileId, tier: brief.parsed.assetTier });
  const previousAmendRound = input.deps.getLatestQaReviewAmendRound(input.briefId);
  const amendRound = previousAmendRound ? previousAmendRound + 1 : 1;

  const artifacts = (selectedJob.result && Array.isArray(selectedJob.result.artifacts)
    ? (selectedJob.result.artifacts as Array<Record<string, unknown>>)
    : []) as Array<Record<string, unknown>>;

  const contactSheet = {
    generatedAt: input.deps.nowIso(),
    briefId: brief.id,
    productionJobId: selectedJob.id,
    assets: artifacts.map((asset) => ({
      formatKey: String(asset.formatKey ?? ""),
      fileName: String(asset.fileName ?? ""),
    })),
  };

  const now = input.deps.nowIso();
  const reviewId = input.deps.generateReviewId();
  input.deps.insertPendingQaReview({
    reviewId,
    briefId: brief.id,
    productionJobId: selectedJob.id,
    amendRound,
    maxAmendRounds,
    contactSheet,
    nowIso: now,
  });
  input.deps.updateBriefStatus({
    briefId: brief.id,
    status: "qa_review",
    nowIso: now,
  });
  input.deps.recordQaReviewCreated({
    briefId: brief.id,
    reviewId,
    productionJobId: selectedJob.id,
    amendRound,
  });
  input.deps.queueQaReviewCreatedUpdate({
    briefId: brief.id,
    reviewId,
    productionJobId: selectedJob.id,
    amendRound,
    maxAmendRounds,
  });

  return {
    reviewId,
    briefId: brief.id,
    productionJobId: selectedJob.id,
    status: "pending_approval" as TQaStatus,
    amendRound,
    maxAmendRounds,
    nextStage: "qa_review",
  };
};

export type CampaignPipelineQaDecisionResult<TQaStatus extends string> =
  | {
      reviewId: string;
      briefId: string;
      status: TQaStatus;
      escalationRequired: boolean;
      nextStage: "stage_e_ready" | "stage_c_rework" | "manual_intervention_required";
    }
  | { error: "brief_not_found" | "qa_review_not_found" };

export const decideCampaignPipelineQaReview = <TQaStatus extends string>(input: {
  briefId: string;
  decision: "approve" | "rework";
  notes: string | null;
  deps: {
    getBrief: (briefId: string) => { id: string; profileId: string } | null;
    getPendingQaReview: (briefId: string) => {
      id: string;
      status: TQaStatus;
      amendRound: number;
      maxAmendRounds: number;
    } | null;
    isManualTriggerEnabled: (profileId: string) => boolean;
    nowIso: () => string;
    markQaReviewApproved: (input: { reviewId: string; notes: string | null; nowIso: string }) => void;
    markQaReviewDecision: (input: {
      reviewId: string;
      status: "rework_required" | "escalated_manual";
      notes: string | null;
      escalationRequired: boolean;
      nowIso: string;
    }) => void;
    updateBriefStatus: (input: { briefId: string; status: string; nowIso: string }) => void;
    recordQaApproved: (input: { briefId: string; reviewId: string }) => void;
    recordQaReworkOrEscalated: (input: {
      briefId: string;
      escalated: boolean;
      reviewId: string;
      amendRound: number;
      maxAmendRounds: number;
    }) => void;
    queueQaApprovedUpdate: (input: { briefId: string; reviewId: string }) => void;
    queueQaReworkOrEscalatedUpdate: (input: {
      briefId: string;
      escalated: boolean;
      reviewId: string;
      status: "rework_required" | "escalated_manual";
      nextStage: "stage_c_rework" | "manual_intervention_required";
      amendRound: number;
    }) => void;
  };
}): CampaignPipelineQaDecisionResult<TQaStatus> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return { error: "brief_not_found" };
  }

  const review = input.deps.getPendingQaReview(input.briefId);
  if (!review || review.status !== ("pending_approval" as TQaStatus)) {
    return { error: "qa_review_not_found" };
  }

  const manualTriggerEnabled = input.deps.isManualTriggerEnabled(brief.profileId);
  const now = input.deps.nowIso();

  if (input.decision === "approve") {
    input.deps.markQaReviewApproved({
      reviewId: review.id,
      notes: input.notes,
      nowIso: now,
    });
    input.deps.updateBriefStatus({
      briefId: brief.id,
      status: "distribution_in_progress",
      nowIso: now,
    });
    input.deps.recordQaApproved({ briefId: brief.id, reviewId: review.id });
    input.deps.queueQaApprovedUpdate({ briefId: brief.id, reviewId: review.id });

    return {
      reviewId: review.id,
      briefId: brief.id,
      status: "approved" as TQaStatus,
      escalationRequired: false,
      nextStage: "stage_e_ready",
    };
  }

  const escalationRequired = review.amendRound >= review.maxAmendRounds;
  const escalated = escalationRequired && manualTriggerEnabled;
  const nextStatus = escalated ? "escalated_manual" : "rework_required";
  const nextStage = escalated ? "manual_intervention_required" : "stage_c_rework";
  input.deps.markQaReviewDecision({
    reviewId: review.id,
    status: nextStatus,
    notes: input.notes,
    escalationRequired: escalated,
    nowIso: now,
  });
  input.deps.updateBriefStatus({
    briefId: brief.id,
    status: escalated ? "failed" : "qa_amend",
    nowIso: now,
  });
  input.deps.recordQaReworkOrEscalated({
    briefId: brief.id,
    escalated,
    reviewId: review.id,
    amendRound: review.amendRound,
    maxAmendRounds: review.maxAmendRounds,
  });
  input.deps.queueQaReworkOrEscalatedUpdate({
    briefId: brief.id,
    escalated,
    reviewId: review.id,
    status: nextStatus,
    nextStage,
    amendRound: review.amendRound,
  });

  return {
    reviewId: review.id,
    briefId: brief.id,
    status: nextStatus as TQaStatus,
    escalationRequired: escalated,
    nextStage,
  };
};
