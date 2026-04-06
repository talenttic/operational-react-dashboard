import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  getCampaignPipelineIngestEventByIdempotencyKey,
  getCampaignPipelineTrelloPollerState,
  getCampaignPipelineTrelloIngestCursorState,
  insertCampaignPipelineIngestEvent,
  upsertCampaignPipelineTrelloIngestCursorState,
} from "./campaignPipelineIngestStore";

const setupDb = (): DatabaseSync => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE campaign_pipeline_ingest_events (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      source_ref TEXT,
      brief_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE campaign_pipeline_ingest_cursors (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      profile_id TEXT NOT NULL,
      cursor TEXT,
      last_polled_at TEXT,
      total_ingested INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX idx_campaign_pipeline_ingest_cursor_unique
      ON campaign_pipeline_ingest_cursors(source_type, profile_id);
  `);
  return db;
};

test("ingest event store supports idempotency-key lookup", () => {
  const db = setupDb();
  assert.equal(getCampaignPipelineIngestEventByIdempotencyKey(db, "idempotent_1"), null);

  insertCampaignPipelineIngestEvent(db, {
    id: "ingest_1",
    sourceType: "trello",
    idempotencyKey: "idempotent_1",
    sourceRef: "card_1",
    briefId: "brief_1",
    payload: { cardId: "card_1" },
    createdAt: "2026-04-04T00:00:00.000Z",
  });

  const existing = getCampaignPipelineIngestEventByIdempotencyKey(db, "idempotent_1");
  assert.ok(existing);
  assert.equal(existing.briefId, "brief_1");
});

test("trello ingest cursor store supports read and upsert", () => {
  const db = setupDb();
  assert.equal(getCampaignPipelineTrelloIngestCursorState(db, "profile_1"), null);
  assert.deepEqual(getCampaignPipelineTrelloPollerState(db, "profile_1"), {
    profileId: "profile_1",
    cursor: null,
    lastPolledAt: null,
    totalIngested: 0,
  });

  upsertCampaignPipelineTrelloIngestCursorState(db, {
    id: "cursor_profile_1",
    profileId: "profile_1",
    cursor: "cursor_1",
    lastPolledAt: "2026-04-04T00:10:00.000Z",
    totalIngested: 2,
    updatedAt: "2026-04-04T00:10:00.000Z",
  });

  const created = getCampaignPipelineTrelloIngestCursorState(db, "profile_1");
  assert.ok(created);
  assert.equal(created.totalIngested, 2);
  assert.equal(created.cursor, "cursor_1");

  upsertCampaignPipelineTrelloIngestCursorState(db, {
    id: "cursor_profile_1",
    profileId: "profile_1",
    cursor: "cursor_2",
    lastPolledAt: "2026-04-04T00:20:00.000Z",
    totalIngested: 5,
    updatedAt: "2026-04-04T00:20:00.000Z",
  });

  const updated = getCampaignPipelineTrelloIngestCursorState(db, "profile_1");
  assert.ok(updated);
  assert.equal(updated.totalIngested, 5);
  assert.equal(updated.cursor, "cursor_2");
  assert.equal(updated.lastPolledAt, "2026-04-04T00:20:00.000Z");
  assert.deepEqual(getCampaignPipelineTrelloPollerState(db, "profile_1"), {
    profileId: "profile_1",
    cursor: "cursor_2",
    lastPolledAt: "2026-04-04T00:20:00.000Z",
    totalIngested: 5,
  });
});
