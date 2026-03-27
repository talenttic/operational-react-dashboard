import { Worker } from "bullmq";
import IORedis from "ioredis";

const queueNames = [
  "trello_ingest",
  "ai_processing",
  "rag_enrichment",
  "indesign_push",
  "canto_push",
] as const;

const redisUrl = process.env.REDIS_URL?.trim();
if (!redisUrl) {
  throw new Error("REDIS_URL is required to run queue workers");
}

const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });

const workers = queueNames.map(
  (queueName) =>
    new Worker(
      `workflow:${queueName}`,
      async (job) => {
        // Placeholder worker for queue visibility and integration hardening.
        // Replace with real Trello/AI/RAG/InDesign/Canto step handlers.
        // eslint-disable-next-line no-console
        console.log(`[queue-worker] processing ${queueName} job=${job.id} name=${job.name}`);
        await new Promise((resolve) => setTimeout(resolve, 150));
        return {
          queueName,
          processedAt: new Date().toISOString(),
        };
      },
      { connection },
    ),
);

for (const worker of workers) {
  worker.on("completed", (job) => {
    // eslint-disable-next-line no-console
    console.log(`[queue-worker] completed queue=${worker.name} job=${job?.id ?? "unknown"}`);
  });

  worker.on("failed", (job, error) => {
    // eslint-disable-next-line no-console
    console.error(
      `[queue-worker] failed queue=${worker.name} job=${job?.id ?? "unknown"} error=${error?.message ?? "unknown"}`,
    );
  });
}

const shutdown = async () => {
  await Promise.all(workers.map((worker) => worker.close()));
  await connection.quit();
};

process.on("SIGINT", () => {
  void shutdown().finally(() => process.exit(0));
});
process.on("SIGTERM", () => {
  void shutdown().finally(() => process.exit(0));
});

// eslint-disable-next-line no-console
console.log("[queue-worker] started for queues:", queueNames.join(", "));
