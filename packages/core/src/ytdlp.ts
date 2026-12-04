import { execFile, spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { Format, MediaInfo } from "@linkgrab/shared";
import { config } from "./config";

const run = promisify(execFile);

/** Errors whose message is safe to show to end users. */
export class MediaError extends Error {}

export async function getInfo(url: string): Promise<MediaInfo> {
  const { stdout } = await run(
    config.YTDLP_BIN,
    ["-J", "--no-playlist", "--no-warnings", "--", url],
    { timeout: 30_000, maxBuffer: 20 * 1024 * 1024 },
  );
  const d = JSON.parse(stdout);
  return {
    title: d.title ?? "Untitled",
    thumbnail: d.thumbnail,
    duration: d.duration,
    uploader: d.uploader,
  };
}

export function buildDownloadArgs(format: Format, outDir: string, url: string): string[] {
  const formatArgs =
    format === "mp3"
      ? ["-x", "--audio-format", "mp3", "--audio-quality", "0"]
      : [
          "-f", "bv*[ext=mp4][height<=1080]+ba[ext=m4a]/b[ext=mp4]/b",
          "--merge-output-format", "mp4",
        ];
  return [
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
  dir: string,
  onProgress: (percent: number) => void,
): Promise<DownloadResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(config.YTDLP_BIN, buildDownloadArgs(format, dir, url), {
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
