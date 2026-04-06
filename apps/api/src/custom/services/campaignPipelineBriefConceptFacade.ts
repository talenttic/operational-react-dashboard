import { createCampaignPipelineValidatedBrief } from "./campaignPipelineBriefCreation";
import { applyCampaignPipelineConceptFeedback, generateCampaignPipelineConcept } from "./campaignPipelineConceptOrchestration";
import { buildCampaignPipelineBriefFromPayload, validateCampaignPipelineParsedBrief } from "./campaignPipelineBriefParsing";
import { CAMPAIGN_PIPELINE_EVENT_TYPES } from "./campaignPipelineEventTypes";
import type { CampaignPipelineQueueTrelloUpdateInput } from "./campaignPipelineTrelloStore";
import {
  buildCampaignTrelloConceptAmendOrEscalatedUpdate,
  buildCampaignTrelloConceptApprovedUpdate,
  buildCampaignTrelloConceptGeneratedUpdate,
  buildCampaignTrelloValidationUpdate,
} from "./campaignPipelineTrelloMessages";
import {
  insertCampaignPipelineDraftConcept,
  updateCampaignPipelineBriefStatus,
  updateCampaignPipelineConceptAmend,
  updateCampaignPipelineConceptApproved,
} from "./campaignPipelineConceptStore";

export const createCampaignPipelineValidatedBriefFacade = <
  TCampaignTier extends string,
  TProfileConfig extends { tierDefaults: Record<TCampaignTier, string[]> },
  TParsedBrief extends {
    dates: string;
    assetTier: TCampaignTier;
    isConceptAutoEligible: boolean;
    mandatoryFieldsMissing: string[];
  },
  TBriefStatus extends string,
  TConceptMode extends string,
>(input: {
  profileId: string;
  payload: unknown;
  deps: {
    getProfile: (profileId: string) => { id: string; config: TProfileConfig } | null;
    dbInsertBrief: (input: {
      id: string;
      profileId: string;
      source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
      payload: unknown;
      parsed: TParsedBrief;
      status: TBriefStatus;
      validationErrors: string[];
      tier: TCampaignTier;
      conceptMode: TConceptMode;
      nowIso: string;
    }) => void;
    recordEvent: (input: { briefId: string | null; eventType: string; payload: Record<string, unknown> }) => void;
    queueTrelloUpdate: (input: CampaignPipelineQueueTrelloUpdateInput) => void;
    asRecord: (value: unknown) => Record<string, unknown> | null;
    asString: (value: unknown) => string | null;
    asStringArray: (value: unknown) => string[];
    normalizeTier: (value: unknown) => TCampaignTier | null;
    normalizeDatesType: (value: unknown) => string | null;
    defaultTier: TCampaignTier;
    defaultDates: TParsedBrief["dates"];
    nowIso: () => string;
    createBriefId: () => string;
    resolveStatus: (validationErrors: string[]) => TBriefStatus;
    resolveConceptMode: (parsed: TParsedBrief) => TConceptMode;
  };
}) =>
  createCampaignPipelineValidatedBrief<TCampaignTier, TProfileConfig, TParsedBrief, TBriefStatus, TConceptMode>({
    profileId: input.profileId,
    payload: input.payload,
    deps: {
      getProfile: input.deps.getProfile,
      buildParsedBrief: (buildInput) =>
        buildCampaignPipelineBriefFromPayload<TCampaignTier, TParsedBrief["dates"]>({
          payload: buildInput.payload,
          profileConfig: buildInput.profileConfig,
          deps: {
            asRecord: input.deps.asRecord,
            asString: input.deps.asString,
            asStringArray: input.deps.asStringArray,
            normalizeTier: input.deps.normalizeTier,
            normalizeDatesType: input.deps.normalizeDatesType,
            defaultTier: input.deps.defaultTier,
            defaultDates: input.deps.defaultDates,
          },
        }) as unknown as {
          parsed: TParsedBrief;
          source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
        },
      validateParsedBrief: (parsed) => validateCampaignPipelineParsedBrief(parsed as any),
      resolveStatus: input.deps.resolveStatus,
      resolveConceptMode: input.deps.resolveConceptMode,
      nowIso: input.deps.nowIso,
      generateBriefId: input.deps.createBriefId,
      insertBrief: input.deps.dbInsertBrief,
      recordValidated: (payload) =>
        input.deps.recordEvent({
          briefId: payload.briefId,
          eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.BRIEF_VALIDATED,
          payload: {
            status: payload.status,
            validationErrors: payload.validationErrors,
          },
        }),
      queueValidationUpdate: (payload) =>
        input.deps.queueTrelloUpdate(
          buildCampaignTrelloValidationUpdate({
            briefId: payload.briefId,
            status: payload.status,
            validationErrors: payload.validationErrors,
            nextStage: payload.nextStage,
          }),
        ),
    },
  });

export const generateCampaignPipelineConceptFacade = <TCampaignTier extends string, TConceptMode extends string, TConceptStatus extends string, TBriefStatus extends string>(input: {
  briefId: string;
  deps: {
    getBrief: (briefId: string) => {
      id: string;
      profileId: string;
      status: TBriefStatus;
      conceptMode: TConceptMode | null;
      parsed: {
        isConceptAutoEligible: boolean;
        referenceExample: { cantoRef: string | null };
        campaignName: string;
        campaignObjective: string;
        assetTier: TCampaignTier;
        requiredFormats: string[];
        brandAssets: { cantoRef: string };
      };
    } | null;
    getLatestConcept: (briefId: string) => { status: TConceptStatus; amendRound: number } | null;
    getMaxAmendRounds: (input: { profileId: string; tier: TCampaignTier }) => number;
    nowIso: () => string;
    createConceptId: () => string;
    db: {
      insertDraftConcept: (input: {
        conceptId: string;
        briefId: string;
        concept: Record<string, unknown>;
        amendRound: number;
        maxAmendRounds: number;
        nowIso: string;
      }) => void;
      updateBriefStatus: (input: {
        briefId: string;
        status: TBriefStatus;
        nowIso: string;
      }) => void;
    };
    recordEvent: (input: { briefId: string | null; eventType: string; payload: Record<string, unknown> }) => void;
    queueTrelloUpdate: (input: CampaignPipelineQueueTrelloUpdateInput) => void;
  };
}) =>
  generateCampaignPipelineConcept<TCampaignTier, TConceptMode, TConceptStatus>({
    briefId: input.briefId,
    deps: {
      getBrief: input.deps.getBrief,
      getLatestConcept: input.deps.getLatestConcept,
      getMaxAmendRounds: input.deps.getMaxAmendRounds,
      nowIso: input.deps.nowIso,
      generateConceptId: input.deps.createConceptId,
      insertDraftConcept: (payload) => input.deps.db.insertDraftConcept(payload),
      updateBriefStatus: (payload) =>
        input.deps.db.updateBriefStatus({
          briefId: payload.briefId,
          status: payload.status as TBriefStatus,
          nowIso: payload.nowIso,
        }),
      recordConceptGenerated: (payload) =>
        input.deps.recordEvent({
          briefId: payload.briefId,
          eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.CONCEPT_GENERATED,
          payload: {
            conceptId: payload.conceptId,
            conceptMode: payload.conceptMode,
            amendRound: payload.amendRound,
            maxAmendRounds: payload.maxAmendRounds,
          },
        }),
      queueConceptGeneratedUpdate: (payload) =>
        input.deps.queueTrelloUpdate(
          buildCampaignTrelloConceptGeneratedUpdate({
            briefId: payload.briefId,
            conceptId: payload.conceptId,
            conceptMode: payload.conceptMode,
            amendRound: payload.amendRound,
            maxAmendRounds: payload.maxAmendRounds,
          }),
        ),
    },
  });

export const applyCampaignPipelineConceptFeedbackFacade = <TConceptStatus extends string, TBriefStatus extends string>(input: {
  briefId: string;
  decision: "approve" | "amend";
  notes?: string | null;
  deps: {
    asString: (value: unknown) => string | null;
    getBrief: (briefId: string) => { id: string; profileId: string } | null;
    getLatestConcept: (briefId: string) => {
      id: string;
      status: TConceptStatus;
      feedback: Array<Record<string, unknown>>;
      amendRound: number;
      maxAmendRounds: number;
    } | null;
    isManualTriggerEnabled: (profileId: string) => boolean;
    nowIso: () => string;
    db: {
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
      updateBriefStatus: (input: {
        briefId: string;
        status: TBriefStatus;
        nowIso: string;
      }) => void;
    };
    recordEvent: (input: { briefId: string | null; eventType: string; payload: Record<string, unknown> }) => void;
    queueTrelloUpdate: (input: CampaignPipelineQueueTrelloUpdateInput) => void;
  };
}) =>
  applyCampaignPipelineConceptFeedback<TConceptStatus>({
    briefId: input.briefId,
    decision: input.decision,
    notes: input.deps.asString(input.notes) ?? "",
    deps: {
      getBrief: input.deps.getBrief,
      getLatestDraftConcept: input.deps.getLatestConcept,
      isManualTriggerEnabled: input.deps.isManualTriggerEnabled,
      nowIso: input.deps.nowIso,
      updateConceptApproved: (payload) => input.deps.db.updateConceptApproved(payload),
      updateConceptAmend: (payload) => input.deps.db.updateConceptAmend(payload),
      updateBriefStatus: (payload) =>
        input.deps.db.updateBriefStatus({
          briefId: payload.briefId,
          status: payload.status as TBriefStatus,
          nowIso: payload.nowIso,
        }),
      recordConceptApproved: (payload) =>
        input.deps.recordEvent({
          briefId: payload.briefId,
          eventType: CAMPAIGN_PIPELINE_EVENT_TYPES.CONCEPT_APPROVED,
          payload: {
            conceptId: payload.conceptId,
            amendRound: payload.amendRound,
          },
        }),
      queueConceptApprovedUpdate: (payload) =>
        input.deps.queueTrelloUpdate(
          buildCampaignTrelloConceptApprovedUpdate({
            briefId: payload.briefId,
            conceptId: payload.conceptId,
          }),
        ),
      recordConceptAmendOrEscalated: (payload) =>
        input.deps.recordEvent({
          briefId: payload.briefId,
          eventType: payload.escalated
            ? CAMPAIGN_PIPELINE_EVENT_TYPES.CONCEPT_ESCALATED_MANUAL
            : CAMPAIGN_PIPELINE_EVENT_TYPES.CONCEPT_AMEND_REQUESTED,
          payload: {
            conceptId: payload.conceptId,
            amendRound: payload.amendRound,
            maxAmendRounds: payload.maxAmendRounds,
          },
        }),
      queueConceptAmendOrEscalatedUpdate: (payload) =>
        input.deps.queueTrelloUpdate(
          buildCampaignTrelloConceptAmendOrEscalatedUpdate({
            briefId: payload.briefId,
            conceptId: payload.conceptId,
            escalated: payload.escalated,
            status: payload.status,
            nextStage: payload.nextStage,
            amendRound: payload.amendRound,
          }),
        ),
    },
  });

export const dbInsertCampaignPipelineBrief = (input: {
  db: any;
  id: string;
  profileId: string;
  source: { type: string; ref: string | null; boardId: string | null; cardId: string | null };
  payload: unknown;
  parsed: unknown;
  status: string;
  validationErrors: string[];
  tier: string;
  conceptMode: string;
  nowIso: string;
}): void => {
  input.db
    .prepare(
      `
        INSERT INTO campaign_pipeline_briefs (
          id, profile_id, source_type, source_ref, trello_board_id, trello_card_id,
          payload_json, parsed_json, status, validation_errors_json, tier, concept_mode, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
    )
    .run(
      input.id,
      input.profileId,
      input.source.type,
      input.source.ref,
      input.source.boardId,
      input.source.cardId,
      JSON.stringify(input.payload ?? {}),
      JSON.stringify(input.parsed),
      input.status,
      JSON.stringify(input.validationErrors),
      input.tier,
      input.conceptMode,
      input.nowIso,
      input.nowIso,
    );
};
