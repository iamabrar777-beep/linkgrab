import { execFile, spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  AUDIO_BITRATES,
  type AudioOption,
  type Format,
  type MediaInfo,
  type VideoOption,
} from "@linkgrab/shared";
import { config } from "./config";

const run = promisify(execFile);

/** Flags every yt-dlp call needs. */
function baseArgs(): string[] {
  return config.YTDLP_JS_RUNTIME ? ["--js-runtimes", config.YTDLP_JS_RUNTIME] : [];
}

/** Errors whose message is safe to show to end users. */
export class MediaError extends Error {}

/** "500M" -> bytes. Unknown formats mean "no limit". */
export function parseSize(s: string): number {
  const m = /^(\d+(?:\.\d+)?)\s*([KMG]?)B?$/i.exec(s.trim());
  if (!m) return Infinity;
  const mult: Record<string, number> = { "": 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3 };
  return Number(m[1]) * (mult[(m[2] ?? "").toUpperCase()] ?? 1);
}

interface RawFormat {
  vcodec?: string | null;
  acodec?: string | null;
  width?: number | null;
  height?: number | null;
  filesize?: number | null;
  filesize_approx?: number | null;
}

/** Turn yt-dlp's raw format list into the options shown in the UI. */
export function summarizeFormats(formats: RawFormat[] = [], duration?: number) {
  const size = (f: RawFormat) => f.filesize ?? f.filesize_approx ?? undefined;
  const hasVideo = (f: RawFormat) => !!f.vcodec && f.vcodec !== "none" && !!f.height;
  const isAudioOnly = (f: RawFormat) =>
    (!f.vcodec || f.vcodec === "none") && !!f.acodec && f.acodec !== "none";

  const bestAudio = Math.max(0, ...formats.filter(isAudioOnly).map((f) => size(f) ?? 0)) || undefined;

  // "Resolution" is the short side of the frame, so vertical videos (Shorts) get sane labels.
  const byRes = new Map<number, number | undefined>();
  for (const f of formats.filter(hasVideo)) {
    const res = Math.min(f.width || Infinity, f.height as number);
    const s = size(f);
    const prev = byRes.get(res);
    byRes.set(res, s === undefined ? prev : Math.max(prev ?? 0, s));
  }

  const limit = parseSize(config.MAX_FILESIZE);
  let videoOptions: VideoOption[] = [...byRes.entries()]
    .filter(([res]) => res <= config.MAX_VIDEO_HEIGHT)
    .sort((a, b) => b[0] - a[0])
    .map(([res, s]) => {
      const sizeBytes = s === undefined ? undefined : s + (bestAudio ?? 0);
      return { res, label: `${res}p`, sizeBytes, tooLarge: sizeBytes !== undefined && sizeBytes > limit };
    });

  // Some sources (e.g. direct file links) report no resolution. Unless they are clearly
  // audio-only, still offer MP4 with a single "best available" choice.
  const audioOnly = formats.length > 0 && formats.every(isAudioOnly);
  if (videoOptions.length === 0 && byRes.size === 0 && !audioOnly) {
    videoOptions = [{ res: config.MAX_VIDEO_HEIGHT, label: "Best available" }];
  }

  const audioOptions: AudioOption[] = AUDIO_BITRATES.map((bitrate) => ({
    bitrate,
    sizeBytes: duration ? Math.round((duration * bitrate * 1000) / 8) : undefined,
  }));

  return { videoOptions, audioOptions };
}

export async function getInfo(url: string): Promise<MediaInfo> {
  const { stdout } = await run(
    config.YTDLP_BIN,
    [...baseArgs(), "-J", "--no-playlist", "--no-warnings", "--", url],
    { timeout: 30_000, maxBuffer: 20 * 1024 * 1024 },
  );
  const d = JSON.parse(stdout);
  return {
    title: d.title ?? "Untitled",
    thumbnail: d.thumbnail,
    duration: d.duration,
    uploader: d.uploader,
    ...summarizeFormats(d.formats, d.duration),
  };
}

export function buildDownloadArgs(
  format: Format,
  outDir: string,
  url: string,
  quality?: number,
): string[] {
  let formatArgs: string[];
  if (format === "mp3") {
    formatArgs = ["-x", "--audio-format", "mp3", "--audio-quality", quality ? `${quality}K` : "0"];
  } else {
    // -S res:N picks the best resolution at or below N (short side), preferring H.264 + AAC
    // so the file plays everywhere. Never exceeds the server-side cap.
    const res = Math.min(quality ?? config.MAX_VIDEO_HEIGHT, config.MAX_VIDEO_HEIGHT);
    formatArgs = [
      "-f", "bv*+ba/b",
      "-S", `res:${res},vcodec:h264,acodec:aac`,
      "--merge-output-format", "mp4",
    ];
  }
  return [
    ...baseArgs(),
    ...formatArgs,
    "--newline",
    "--no-playlist",
    "--no-warnings",
    "--windows-filenames",
    "--max-filesize", config.MAX_FILESIZE,
    "--match-filter", `duration<=?${config.MAX_DURATION_SECONDS}`,
    "-o", path.join(outDir, "%(title).80B.%(ext)s"),
    "--", // everything after this is the URL, never a flag
    url,
  ];
}

export interface DownloadResult {
  filePath: string;
  filename: string;
}

export function download(
  url: string,
  format: Format,
  quality: number | undefined,
  dir: string,
  onProgress: (percent: number) => void,
): Promise<DownloadResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(config.YTDLP_BIN, buildDownloadArgs(format, dir, url, quality), {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), 10 * 60_000);
    let stderr = "";
    let buf = "";

    child.stdout.on("data", (chunk: Buffer) => {
      buf += chunk.toString();
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const m = /\[download\]\s+([\d.]+)%/.exec(line);
        if (m) onProgress(Math.min(99, Math.round(Number(m[1]))));
      }
    });
    child.stderr.on("data", (c: Buffer) => {
      stderr += c.toString();
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", async (code) => {
      clearTimeout(timer);
      try {
        if (code !== 0) {
          console.error(stderr.slice(-2000));
          throw new MediaError("Download failed. The link may be private, unsupported, or blocked.");
        }
        const files = (await readdir(dir)).filter((f) => !/\.(part|ytdl|temp)$/.test(f));
        const filename = files[0];
        if (!filename) throw new MediaError("Nothing was downloaded. The video may be too long or too large.");
        resolve({ filePath: path.join(dir, filename), filename });
      } catch (err) {
        reject(err);
      }
    });
  });
}
