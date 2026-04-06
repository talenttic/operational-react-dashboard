import { DatabaseSync } from "node:sqlite";

export type CampaignPipelineConceptRecord<TStatus extends string = string> = {
  id: string;
  briefId: string;
  status: TStatus;
  concept: Record<string, unknown>;
  feedback: Array<Record<string, unknown>>;
  amendRound: number;
  maxAmendRounds: number;
  escalationRequired: boolean;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
};

export const getCampaignPipelineLatestConcept = <TStatus extends string>(
  db: DatabaseSync,
  briefId: string,
): CampaignPipelineConceptRecord<TStatus> | null => {
  const row = db
    .prepare(
      `
        SELECT
          id,
          brief_id AS briefId,
          status,
          concept_json AS conceptJson,
          feedback_json AS feedbackJson,
          amend_round AS amendRound,
          max_amend_rounds AS maxAmendRounds,
          escalation_required AS escalationRequired,
          created_at AS createdAt,
          updated_at AS updatedAt,
          approved_at AS approvedAt
        FROM campaign_pipeline_concepts
        WHERE brief_id = ?
        ORDER BY updated_at DESC
        LIMIT 1
      `,
    )
    .get(briefId) as
    | {
        id: string;
        briefId: string;
        status: TStatus;
        conceptJson: string;
        feedbackJson: string;
        amendRound: number;
        maxAmendRounds: number;
        escalationRequired: number;
        createdAt: string;
        updatedAt: string;
        approvedAt: string | null;
      }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    briefId: row.briefId,
    status: row.status,
    concept: JSON.parse(row.conceptJson) as Record<string, unknown>,
    feedback: JSON.parse(row.feedbackJson) as Array<Record<string, unknown>>,
    amendRound: Number(row.amendRound),
    maxAmendRounds: Number(row.maxAmendRounds),
    escalationRequired: Number(row.escalationRequired) === 1,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    approvedAt: row.approvedAt,
  };
};

export const insertCampaignPipelineDraftConcept = (
  db: DatabaseSync,
  input: {
    conceptId: string;
    briefId: string;
    concept: Record<string, unknown>;
    amendRound: number;
    maxAmendRounds: number;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        INSERT INTO campaign_pipeline_concepts (
          id, brief_id, status, concept_json, feedback_json, amend_round, max_amend_rounds,
          escalation_required, created_at, updated_at, approved_at
        ) VALUES (?, ?, 'draft', ?, '[]', ?, ?, 0, ?, ?, NULL)
      `,
    )
    .run(input.conceptId, input.briefId, JSON.stringify(input.concept), input.amendRound, input.maxAmendRounds, input.nowIso, input.nowIso);
};

export const updateCampaignPipelineConceptApproved = (
  db: DatabaseSync,
  input: {
    conceptId: string;
    feedback: Array<Record<string, unknown>>;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_concepts
        SET status = 'approved', feedback_json = ?, escalation_required = 0, approved_at = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(JSON.stringify(input.feedback), input.nowIso, input.nowIso, input.conceptId);
};

export const updateCampaignPipelineConceptAmend = (
  db: DatabaseSync,
  input: {
    conceptId: string;
    status: "amend_requested" | "escalated_manual";
    feedback: Array<Record<string, unknown>>;
    escalationRequired: boolean;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_concepts
        SET status = ?, feedback_json = ?, escalation_required = ?, approved_at = NULL, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.status, JSON.stringify(input.feedback), input.escalationRequired ? 1 : 0, input.nowIso, input.conceptId);
};

export const updateCampaignPipelineBriefStatus = (
  db: DatabaseSync,
  input: {
    briefId: string;
    status: string;
    nowIso: string;
  },
): void => {
  db
    .prepare(
      `
        UPDATE campaign_pipeline_briefs
        SET status = ?, updated_at = ?
        WHERE id = ?
      `,
    )
    .run(input.status, input.nowIso, input.briefId);
};
