import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { config } from "./config";

const run = promisify(execFile);

/** Errors whose message is safe to show to end users. */
export class MediaError extends Error {}

/** Flags every yt-dlp call needs. */
export function baseArgs(): string[] {
  return config.YTDLP_JS_RUNTIME ? ["--js-runtimes", config.YTDLP_JS_RUNTIME] : [];
}

/** The parts of yt-dlp's JSON we use. */
export interface RawInfo {
  title?: string;
  thumbnail?: string;
  duration?: number;
  uploader?: string;
  language?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  formats?: any[];
  subtitles?: Record<string, unknown> | null;
  automatic_captions?: Record<string, unknown> | null;
}

export async function fetchRawInfo(url: string): Promise<RawInfo> {
  const { stdout } = await run(
    config.YTDLP_BIN,
    [...baseArgs(), "-J", "--no-playlist", "--no-warnings", "--", url],
    { timeout: 30_000, maxBuffer: 20 * 1024 * 1024 },
  );
  return JSON.parse(stdout) as RawInfo;
}
