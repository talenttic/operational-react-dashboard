import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import {
  insertCampaignPipelinePendingTrelloUpdate,
  listCampaignPipelineTrelloUpdates,
  syncPendingCampaignPipelineTrelloUpdates,
} from "./campaignPipelineTrelloStore";

const setupDb = (): DatabaseSync => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE campaign_pipeline_trello_updates (
      id TEXT PRIMARY KEY,
      brief_id TEXT NOT NULL,
      stage TEXT NOT NULL,
      status TEXT NOT NULL,
      message TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sent_at TEXT
    );
  `);
  return db;
};

test("trello store inserts, lists, and syncs pending updates", () => {
  const db = setupDb();
  insertCampaignPipelinePendingTrelloUpdate(db, {
    id: "trello_1",
    briefId: "brief_1",
    stage: "stage_b_concept",
    message: "first",
    payload: { runId: "run_1" },
    createdAt: "2026-04-04T00:00:00.000Z",
  });
  insertCampaignPipelinePendingTrelloUpdate(db, {
    id: "trello_2",
    briefId: "brief_1",
    stage: "stage_d_qa",
    message: "second",
    payload: { runId: "run_2" },
    createdAt: "2026-04-04T00:01:00.000Z",
  });

  const beforeSync = listCampaignPipelineTrelloUpdates(db, "brief_1");
  assert.equal(beforeSync.length, 2);
  assert.equal(beforeSync[0].status, "pending");
  assert.deepEqual(beforeSync[1].payload, { runId: "run_2" });

  const synced = syncPendingCampaignPipelineTrelloUpdates(db, {
    briefId: "brief_1",
    sentAt: "2026-04-04T00:02:00.000Z",
  });
  assert.equal(synced.syncedCount, 2);
  assert.equal(synced.updates[0].sentAt, "2026-04-04T00:02:00.000Z");

  const afterSync = listCampaignPipelineTrelloUpdates(db, "brief_1");
  assert.equal(afterSync[0].status, "sent");
  assert.equal(afterSync[0].sentAt, "2026-04-04T00:02:00.000Z");
  assert.equal(afterSync[1].status, "sent");
});

test("trello store sync returns zero updates when brief has no pending rows", () => {
  const db = setupDb();
  const synced = syncPendingCampaignPipelineTrelloUpdates(db, {
    briefId: "brief_missing",
    sentAt: "2026-04-04T00:02:00.000Z",
  });
  assert.equal(synced.syncedCount, 0);
  assert.deepEqual(synced.updates, []);
});
