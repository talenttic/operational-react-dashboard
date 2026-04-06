export type CampaignPipelineIngestTrelloBriefResult<
  TBriefStatus extends string,
  TParsedBrief extends Record<string, unknown>,
  TConceptMode extends string,
> =
  | {
      replayed: boolean;
      idempotencyKey: string;
      brief: {
        id: string;
        status: TBriefStatus;
        parsed: TParsedBrief;
        validationErrors: string[];
        conceptMode: TConceptMode;
        nextStage: "stage_a_rework" | "stage_b_ready";
      };
    }
  | { error: "profile_not_found"; idempotencyKey: string };

export const ingestCampaignPipelineTrelloBrief = <
  TBriefStatus extends string,
  TParsedBrief extends Record<string, unknown>,
  TConceptMode extends string,
>(input: {
  profileId: string;
  trelloEvent: unknown;
  idempotencyKey?: string | null;
  sourceRef?: string | null;
  deps: {
    getProfile: (profileId: string) => { id: string } | null;
    asString: (value: unknown) => string | null;
    asRecord: (value: unknown) => Record<string, unknown> | null;
    makeFallbackIdempotencyKey: () => string;
    getIngestEventByIdempotencyKey: (idempotencyKey: string) => { briefId: string } | null;
    getBrief: (briefId: string) => {
      id: string;
      status: TBriefStatus;
      parsed: TParsedBrief;
      validationErrors: string[];
      conceptMode: TConceptMode | null;
    } | null;
    resolveConceptMode: (input: {
      conceptMode: TConceptMode | null;
      parsed: TParsedBrief;
    }) => TConceptMode;
    buildTrelloIngestPayload: (input: { trelloEvent: unknown; sourceRefFallback?: string | null }) => Record<string, unknown>;
    createValidatedBrief: (input: {
      profileId: string;
      payload: Record<string, unknown>;
    }) => {
      id: string;
      status: TBriefStatus;
      parsed: TParsedBrief;
      validationErrors: string[];
      conceptMode: TConceptMode;
      nextStage: "stage_a_rework" | "stage_b_ready";
    } | null;
    insertIngestEvent: (input: {
      idempotencyKey: string;
      sourceRef: string | null;
      briefId: string;
      payload: Record<string, unknown>;
    }) => void;
    recordIngestReceivedEvent: (input: {
      briefId: string;
      idempotencyKey: string;
      sourceRef: string | null;
    }) => void;
  };
}): CampaignPipelineIngestTrelloBriefResult<TBriefStatus, TParsedBrief, TConceptMode> => {
  const profile = input.deps.getProfile(input.profileId);
  const idempotencyKey =
    input.deps.asString(input.idempotencyKey) ??
    input.deps.asString(input.sourceRef) ??
    input.deps.asString(input.deps.asRecord(input.trelloEvent)?.id) ??
    input.deps.makeFallbackIdempotencyKey();
  if (!profile) {
    return { error: "profile_not_found", idempotencyKey };
  }

  const existing = input.deps.getIngestEventByIdempotencyKey(idempotencyKey);
  if (existing) {
    const brief = input.deps.getBrief(existing.briefId);
    if (brief) {
      return {
        replayed: true,
        idempotencyKey,
        brief: {
          id: brief.id,
          status: brief.status,
          parsed: brief.parsed,
          validationErrors: brief.validationErrors,
          conceptMode: input.deps.resolveConceptMode({
            conceptMode: brief.conceptMode,
            parsed: brief.parsed,
          }),
          nextStage: brief.status === "validation_failed" ? "stage_a_rework" : "stage_b_ready",
        },
      };
    }
  }

  const payload = input.deps.buildTrelloIngestPayload({
    trelloEvent: input.trelloEvent,
    sourceRefFallback: input.sourceRef ?? null,
  });
  const validated = input.deps.createValidatedBrief({
    profileId: profile.id,
    payload,
  });
  if (!validated) {
    return { error: "profile_not_found", idempotencyKey };
  }

  const sourceRef = input.deps.asString(payload.sourceRef);
  input.deps.insertIngestEvent({
    idempotencyKey,
    sourceRef,
    briefId: validated.id,
    payload,
  });
  input.deps.recordIngestReceivedEvent({
    briefId: validated.id,
    idempotencyKey,
    sourceRef,
  });

  return {
    replayed: false,
    idempotencyKey,
    brief: validated,
  };
};

export type CampaignPipelinePollIngestItem<TBriefStatus extends string> = {
  sourceRef: string;
  replayed: boolean;
  briefId: string;
  status: TBriefStatus;
};

export type CampaignPipelinePollIngestResult<TBriefStatus extends string> =
  | {
      profileId: string;
      polledCount: number;
      createdCount: number;
      replayedCount: number;
      cursor: string | null;
      items: Array<CampaignPipelinePollIngestItem<TBriefStatus>>;
    }
  | { error: "profile_not_found" };

export const pollCampaignPipelineTrelloIngest = <TBriefStatus extends string>(input: {
  profileId: string;
  events: unknown[];
  cursor?: string | null;
  deps: {
    getProfile: (profileId: string) => { id: string } | null;
    buildTrelloIngestPayload: (input: { trelloEvent: unknown }) => { sourceRef?: unknown };
    asString: (value: unknown) => string | null;
    asRecord: (value: unknown) => Record<string, unknown> | null;
    nowIso: () => string;
    ingestTrelloBrief: (input: {
      profileId: string;
      trelloEvent: unknown;
      idempotencyKey: string;
      sourceRef: string;
    }) =>
      | {
          replayed: boolean;
          idempotencyKey: string;
          brief: {
            id: string;
            status: TBriefStatus;
          };
        }
      | { error: "profile_not_found"; idempotencyKey: string };
    getTrelloPollerState: (profileId: string) => { totalIngested: number };
    upsertTrelloPollerState: (input: {
      profileId: string;
      cursor: string | null;
      lastPolledAt: string;
      totalIngested: number;
      updatedAt: string;
    }) => void;
    recordPollCompletedEvent: (input: {
      profileId: string;
      polledCount: number;
      createdCount: number;
      replayedCount: number;
      cursor: string | null;
    }) => void;
  };
}): CampaignPipelinePollIngestResult<TBriefStatus> => {
  const profile = input.deps.getProfile(input.profileId);
  if (!profile) {
    return { error: "profile_not_found" };
  }

  const events = Array.isArray(input.events) ? input.events : [];
  const items: Array<CampaignPipelinePollIngestItem<TBriefStatus>> = [];
  let replayedCount = 0;
  let createdCount = 0;

  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    const payload = input.deps.buildTrelloIngestPayload({
      trelloEvent: event,
    });
    const sourceRef = input.deps.asString(payload.sourceRef) ?? `poll_event_${index + 1}`;
    const idempotencyKey = `campaign_poll:${profile.id}:${sourceRef}`;
    const result = input.deps.ingestTrelloBrief({
      profileId: profile.id,
      trelloEvent: event,
      idempotencyKey,
      sourceRef,
    });
    if ("error" in result) {
      continue;
    }
    if (result.replayed) {
      replayedCount += 1;
    } else {
      createdCount += 1;
    }
    items.push({
      sourceRef,
      replayed: result.replayed,
      briefId: result.brief.id,
      status: result.brief.status,
    });
  }

  const latestEvent = events.length > 0 ? input.deps.asRecord(events[events.length - 1]) : null;
  const latestAction = input.deps.asRecord(latestEvent?.action);
  const resolvedCursor = input.deps.asString(input.cursor) ?? input.deps.asString(latestAction?.date) ?? input.deps.nowIso();
  const now = input.deps.nowIso();
  const currentState = input.deps.getTrelloPollerState(profile.id);
  const totalIngested = currentState.totalIngested + createdCount;

  input.deps.upsertTrelloPollerState({
    profileId: profile.id,
    cursor: resolvedCursor,
    lastPolledAt: now,
    totalIngested,
    updatedAt: now,
  });

  input.deps.recordPollCompletedEvent({
    profileId: profile.id,
    polledCount: events.length,
    createdCount,
    replayedCount,
    cursor: resolvedCursor,
  });

  return {
    profileId: profile.id,
    polledCount: events.length,
    createdCount,
    replayedCount,
    cursor: resolvedCursor,
    items,
  };
};
