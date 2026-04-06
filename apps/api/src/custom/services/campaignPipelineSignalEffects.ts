import { DatabaseSync } from "node:sqlite";

export type CampaignSignalEvaluationDecision = "proceed" | "pause" | "ignore";
export type CampaignSignalReasonCode =
  | "brief_not_found"
  | "brief_not_validated"
  | "no_approval_signal"
  | "approval_signal_valid"
  | "conflicting_signals"
  | "unsupported_signal_type"
  | "rule_conflict";

export const resolveCampaignSignalNextStage = (
  decision: CampaignSignalEvaluationDecision,
): "stage_b_review" | "stage_c_ready" => {
  return decision === "proceed" ? "stage_c_ready" : "stage_b_review";
};

export const buildCampaignSignalRecommendation = (input: {
  decision: CampaignSignalEvaluationDecision;
  ruleConflict: boolean;
}): string => {
  if (input.ruleConflict) {
    return "Conflicting format-class rules detected. Resolve policy conflict or split assets by workflow.";
  }
  if (input.decision === "pause") {
    return "Signal policy requires clarification before Stage C.";
  }
  if (input.decision === "ignore") {
    return "Awaiting qualifying approval signal.";
  }
  return "Approval signal accepted.";
};

export const buildCampaignSignalTrelloMessage = (input: {
  decision: CampaignSignalEvaluationDecision;
  reasonCode: CampaignSignalReasonCode;
}): string => {
  if (input.decision === "proceed") {
    return "Concept approval signal accepted. Moving to Stage C production.";
  }
  if (input.decision === "pause" && input.reasonCode === "rule_conflict") {
    return "Signal rules conflict across format classes. Clarification requested.";
  }
  if (input.decision === "pause") {
    return "Concept approval signal conflict detected. Clarification requested.";
  }
  return "No qualifying approval signal detected yet.";
};

export const markCampaignPipelineBriefConceptApprovedFromSignal = (
  db: DatabaseSync,
  input: {
    briefId: string;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_briefs
        SET status = 'concept_approved', updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.nowIso, input.briefId);
};
