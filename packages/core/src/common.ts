import { config } from "./config";

/** Errors whose message is safe to show to end users. */
export class MediaError extends Error {}

/** Flags every yt-dlp call needs. */
export function baseArgs(): string[] {
  return config.YTDLP_JS_RUNTIME ? ["--js-runtimes", config.YTDLP_JS_RUNTIME] : [];
}
