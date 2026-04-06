import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineQaReviewRecord<TStatus extends string = string> = {
  id: string;
  briefId: string;
  productionJobId: string;
  status: TStatus;
  amendRound: number;
  maxAmendRounds: number;
  escalationRequired: boolean;
  contactSheet: Record<string, unknown>;
  decisionNotes: string | null;
  createdAt: string;
  updatedAt: string;
  decidedAt: string | null;
};

export const getCampaignPipelineLatestQaReview = <TStatus extends string>(
  db: DatabaseSync,
  briefId: string,
): CampaignPipelineQaReviewRecord<TStatus> | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          brief_id AS briefId,
          production_job_id AS productionJobId,
          status,
          amend_round AS amendRound,
          max_amend_rounds AS maxAmendRounds,
          escalation_required AS escalationRequired,
          contact_sheet_json AS contactSheetJson,
          decision_notes AS decisionNotes,
          created_at AS createdAt,
          updated_at AS updatedAt,
          decided_at AS decidedAt
        FROM campaign_pipeline_qa_reviews
        WHERE brief_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `,
    )
    .get(briefId) as
    | {
        id: string;
        briefId: string;
        productionJobId: string;
        status: TStatus;
        amendRound: number;
        maxAmendRounds: number;
        escalationRequired: number;
        contactSheetJson: string;
        decisionNotes: string | null;
        createdAt: string;
        updatedAt: string;
        decidedAt: string | null;
      }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    briefId: row.briefId,
    productionJobId: row.productionJobId,
    status: row.status,
    amendRound: Number(row.amendRound),
    maxAmendRounds: Number(row.maxAmendRounds),
    escalationRequired: Number(row.escalationRequired) === 1,
    contactSheet: JSON.parse(row.contactSheetJson) as Record<string, unknown>,
    decisionNotes: row.decisionNotes,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    decidedAt: row.decidedAt,
  };
};

export const insertCampaignPipelinePendingQaReview = (
  db: DatabaseSync,
  input: {
    id: string;
    briefId: string;
    productionJobId: string;
    amendRound: number;
    maxAmendRounds: number;
    contactSheet: Record<string, unknown>;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_qa_reviews (
          id, brief_id, production_job_id, status, amend_round, max_amend_rounds, escalation_required,
          contact_sheet_json, decision_notes, created_at, updated_at, decided_at
        ) VALUES (?, ?, ?, 'pending_approval', ?, ?, 0, ?, NULL, ?, ?, NULL)
      `,
    )
    .run(
      input.id,
      input.briefId,
      input.productionJobId,
      input.amendRound,
      input.maxAmendRounds,
      JSON.stringify(input.contactSheet),
      input.nowIso,
      input.nowIso,
    );
};

export const markCampaignPipelineQaReviewApproved = (
  db: DatabaseSync,
  input: {
    reviewId: string;
    notes: string | null;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_qa_reviews
        SET status = 'approved', decision_notes = ?, escalation_required = 0, decided_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.notes, input.nowIso, input.nowIso, input.reviewId);
};

export const markCampaignPipelineQaReviewDecision = (
  db: DatabaseSync,
  input: {
    reviewId: string;
    status: "rework_required" | "escalated_manual";
    notes: string | null;
    escalationRequired: boolean;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_qa_reviews
        SET status = ?, decision_notes = ?, escalation_required = ?, decided_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.status, input.notes, input.escalationRequired ? 1 : 0, input.nowIso, input.nowIso, input.reviewId);
};
