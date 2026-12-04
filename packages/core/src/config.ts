import { config as loadEnv } from "dotenv";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

// Works whether started from the repo root or from an app folder.
loadEnv({ path: path.resolve(process.cwd(), ".env") });
loadEnv({ path: path.resolve(process.cwd(), "../../.env") });

const Env = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  STORAGE_DIR: z.string().default(path.join(os.tmpdir(), "linkgrab-files")),
  FILE_TTL_MINUTES: z.coerce.number().default(30),
  MAX_FILESIZE: z.string().default("500M"),
  MAX_VIDEO_HEIGHT: z.coerce.number().default(1080),
  MAX_DURATION_SECONDS: z.coerce.number().default(3 * 60 * 60),
  MAX_QUEUE_SIZE: z.coerce.number().default(50),
  WORKER_CONCURRENCY: z.coerce.number().default(2),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().default(30),
  YTDLP_BIN: z.string().default("yt-dlp"),
  // YouTube needs a JS runtime to expose all formats. yt-dlp only enables deno by default, so we opt in to node. Set empty to disable.
  YTDLP_JS_RUNTIME: z.string().default("node"),
});

export const config = Env.parse(process.env);
