import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ingestCampaignPipelineTrelloBrief,
  pollCampaignPipelineTrelloIngest,
} from "./campaignPipelineIngestOrchestration";

type BriefStatus = "validated" | "validation_failed";
type ConceptMode = "automated" | "manual";
type ParsedBrief = { isConceptAutoEligible: boolean; label: string };

test("ingestCampaignPipelineTrelloBrief returns replayed brief for existing idempotency key", () => {
  const result = ingestCampaignPipelineTrelloBrief<BriefStatus, ParsedBrief, ConceptMode>({
    profileId: "profile_1",
    trelloEvent: { id: "evt_1" },
    idempotencyKey: "idem_1",
    deps: {
      getProfile: () => ({ id: "profile_1" }),
      asString: (value) => (typeof value === "string" && value.length > 0 ? value : null),
      asRecord: (value) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null),
      makeFallbackIdempotencyKey: () => "fallback_1",
      getIngestEventByIdempotencyKey: () => ({ briefId: "brief_1" }),
      getBrief: () => ({
        id: "brief_1",
        status: "validated",
        parsed: { isConceptAutoEligible: true, label: "existing" },
        validationErrors: [],
        conceptMode: null,
      }),
      resolveConceptMode: ({ conceptMode, parsed }) => conceptMode ?? (parsed.isConceptAutoEligible ? "automated" : "manual"),
      buildTrelloIngestPayload: () => ({ sourceRef: "card_1" }),
      createValidatedBrief: () => null,
      insertIngestEvent: () => undefined,
      recordIngestReceivedEvent: () => undefined,
    },
  });

  assert.ok(!("error" in result));
  assert.equal(result.replayed, true);
  assert.equal(result.idempotencyKey, "idem_1");
  assert.equal(result.brief.id, "brief_1");
  assert.equal(result.brief.conceptMode, "automated");
});

test("ingestCampaignPipelineTrelloBrief creates brief, stores ingest event, and emits ingest event", () => {
  const inserts: Array<{ idempotencyKey: string; sourceRef: string | null; briefId: string }> = [];
  const emitted: Array<{ briefId: string; idempotencyKey: string; sourceRef: string | null }> = [];
  const result = ingestCampaignPipelineTrelloBrief<BriefStatus, ParsedBrief, ConceptMode>({
    profileId: "profile_2",
    trelloEvent: { id: "evt_2" },
    sourceRef: "source_2",
    deps: {
      getProfile: () => ({ id: "profile_2" }),
      asString: (value) => (typeof value === "string" && value.length > 0 ? value : null),
      asRecord: (value) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null),
      makeFallbackIdempotencyKey: () => "fallback_2",
      getIngestEventByIdempotencyKey: () => null,
      getBrief: () => null,
      resolveConceptMode: ({ conceptMode, parsed }) => conceptMode ?? (parsed.isConceptAutoEligible ? "automated" : "manual"),
      buildTrelloIngestPayload: ({ sourceRefFallback }) => ({
        sourceRef: sourceRefFallback,
        brief: { title: "new_brief" },
      }),
      createValidatedBrief: () => ({
        id: "brief_2",
        status: "validated",
        parsed: { isConceptAutoEligible: false, label: "new" },
        validationErrors: [],
        conceptMode: "manual",
        nextStage: "stage_b_ready",
      }),
      insertIngestEvent: (input) => {
        inserts.push({
          idempotencyKey: input.idempotencyKey,
          sourceRef: input.sourceRef,
          briefId: input.briefId,
        });
      },
      recordIngestReceivedEvent: (input) => {
        emitted.push(input);
      },
    },
  });

  assert.ok(!("error" in result));
  assert.equal(result.replayed, false);
  assert.equal(result.idempotencyKey, "source_2");
  assert.equal(result.brief.id, "brief_2");
  assert.deepEqual(inserts, [{ idempotencyKey: "source_2", sourceRef: "source_2", briefId: "brief_2" }]);
  assert.deepEqual(emitted, [{ briefId: "brief_2", idempotencyKey: "source_2", sourceRef: "source_2" }]);
});

test("pollCampaignPipelineTrelloIngest returns profile_not_found when profile is missing", () => {
  const result = pollCampaignPipelineTrelloIngest<BriefStatus>({
    profileId: "profile_missing",
    events: [],
    deps: {
      getProfile: () => null,
      buildTrelloIngestPayload: () => ({}),
      asString: () => null,
      asRecord: () => null,
      nowIso: () => "2026-04-04T00:00:00.000Z",
      ingestTrelloBrief: () => ({ error: "profile_not_found", idempotencyKey: "id_1" }),
      getTrelloPollerState: () => ({ totalIngested: 0 }),
      upsertTrelloPollerState: () => undefined,
      recordPollCompletedEvent: () => undefined,
    },
  });
  assert.deepEqual(result, { error: "profile_not_found" });
});

test("pollCampaignPipelineTrelloIngest aggregates created/replayed items and updates cursor state", () => {
  const upserts: Array<{ profileId: string; cursor: string | null; totalIngested: number }> = [];
  const events: Array<{ profileId: string; polledCount: number; createdCount: number; replayedCount: number; cursor: string | null }> = [];
  const result = pollCampaignPipelineTrelloIngest<BriefStatus>({
    profileId: "profile_1",
    events: [
      { action: { id: "act_1", date: "2026-04-04T00:01:00.000Z" } },
      { action: { id: "act_2", date: "2026-04-04T00:02:00.000Z" } },
    ],
    deps: {
      getProfile: (profileId) => ({ id: profileId }),
      buildTrelloIngestPayload: ({ trelloEvent }) => ({
        sourceRef: String((trelloEvent as { action?: { id?: string } }).action?.id ?? ""),
      }),
      asString: (value) => (typeof value === "string" && value.length > 0 ? value : null),
      asRecord: (value) => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null),
      nowIso: () => "2026-04-04T00:03:00.000Z",
      ingestTrelloBrief: ({ sourceRef }) => {
        if (sourceRef === "act_1") {
          return {
            replayed: false,
            idempotencyKey: "campaign_poll:profile_1:act_1",
            brief: { id: "brief_1", status: "validated" },
          };
        }
        return {
          replayed: true,
          idempotencyKey: "campaign_poll:profile_1:act_2",
          brief: { id: "brief_2", status: "validation_failed" },
        };
      },
      getTrelloPollerState: () => ({ totalIngested: 7 }),
      upsertTrelloPollerState: (input) => {
        upserts.push({
          profileId: input.profileId,
          cursor: input.cursor,
          totalIngested: input.totalIngested,
        });
      },
      recordPollCompletedEvent: (event) => {
        events.push(event);
      },
    },
  });

  assert.ok(!("error" in result));
  assert.equal(result.polledCount, 2);
  assert.equal(result.createdCount, 1);
  assert.equal(result.replayedCount, 1);
  assert.equal(result.cursor, "2026-04-04T00:02:00.000Z");
  assert.deepEqual(result.items, [
    { sourceRef: "act_1", replayed: false, briefId: "brief_1", status: "validated" },
    { sourceRef: "act_2", replayed: true, briefId: "brief_2", status: "validation_failed" },
  ]);
  assert.deepEqual(upserts, [{ profileId: "profile_1", cursor: "2026-04-04T00:02:00.000Z", totalIngested: 8 }]);
  assert.deepEqual(events, [
    {
      profileId: "profile_1",
      polledCount: 2,
      createdCount: 1,
      replayedCount: 1,
      cursor: "2026-04-04T00:02:00.000Z",
    },
  ]);
});
