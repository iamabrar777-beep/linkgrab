import { Worker } from "bullmq";
import { mkdir } from "node:fs/promises";
import {
  MediaError,
  QUEUE_NAME,
  cleanupExpired,
  config,
  download,
  jobDir,
  redisConnection,
  type DownloadJobData,
  type DownloadJobResult,
} from "@linkgrab/core";

await mkdir(config.STORAGE_DIR, { recursive: true });

const worker = new Worker<DownloadJobData, DownloadJobResult>(
  QUEUE_NAME,
  async (job) => {
    const dir = jobDir(String(job.id));
    await mkdir(dir, { recursive: true });
    try {
      return await download(job.data.url, job.data.format, job.data.quality, dir, (p) => {
        void job.updateProgress(p).catch(() => {});
      });
    } catch (err) {
      if (err instanceof MediaError) throw err; // safe to show users
      console.error(err);
      throw new Error("Something went wrong on our side. Please try again.");
    }
  },
  { connection: redisConnection(), concurrency: config.WORKER_CONCURRENCY },
);

worker.on("completed", (job) => console.log(`job ${job.id} done`));
worker.on("failed", (job, err) => console.log(`job ${job?.id} failed: ${err.message}`));

const sweep = setInterval(() => void cleanupExpired(), 60_000);

const shutdown = async () => {
  clearInterval(sweep);
  await worker.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log(`worker ready (concurrency ${config.WORKER_CONCURRENCY}, storage ${config.STORAGE_DIR})`);
