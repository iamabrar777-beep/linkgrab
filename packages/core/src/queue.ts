import { Queue, type ConnectionOptions } from "bullmq";
import type { CaptionKind, JobFormat } from "@linkgrab/shared";
import { config } from "./config";

export const QUEUE_NAME = "downloads";

export interface DownloadJobData {
  url: string;
  format: JobFormat;
  /** mp4: resolution in p; mp3: bitrate in kbps. */
  quality?: number;
  /** Transcript jobs only. */
  lang?: string;
  captionKind?: CaptionKind;
}
export interface DownloadJobResult {
  filePath: string;
  filename: string;
}

export function redisConnection(): ConnectionOptions {
  const u = new URL(config.REDIS_URL);
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username || undefined,
    password: u.password || undefined,
    maxRetriesPerRequest: null,
  };
}

export function createQueue() {
  return new Queue<DownloadJobData, DownloadJobResult>(QUEUE_NAME, {
    connection: redisConnection(),
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: { age: 3600 },
      removeOnFail: { age: 3600 },
    },
  });
}
