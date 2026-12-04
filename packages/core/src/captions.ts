import { execFile } from "node:child_process";
import { readdir, writeFile } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { CaptionKind, CaptionTrack, Cue } from "@linkgrab/shared";
import { baseArgs, MediaError } from "./common";
import { config } from "./config";

const run = promisify(execFile);

type TrackMap = Record<string, unknown> | null | undefined;

/** Turn yt-dlp's `subtitles` / `automatic_captions` into a clean list of choices. */
export function summarizeCaptions(subtitles: TrackMap, automatic: TrackMap): CaptionTrack[] {
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(["en"], { type: "language" });
  } catch {
    /* fall back to codes */
  }
  const nameOf = (code: string) => {
    const base = code.replace(/-orig$/, "");
    try {
      return names?.of(base) ?? base;
    } catch {
      return base;
    }
  };

  const keys = (m: TrackMap) => Object.keys(m ?? {}).filter((k) => k !== "live_chat");
  const manual = keys(subtitles);
  const auto = keys(automatic);
  const manualSet = new Set(manual);
  const tracks: CaptionTrack[] = [];
  const add = (lang: string, kind: CaptionKind) => tracks.push({ lang, name: nameOf(lang), kind });

  manual.forEach((k) => add(k, "uploaded"));

  const orig = auto.filter((k) => k.endsWith("-orig"));
  if (orig.length) {
    // "xx-orig" is the speech-recognition track; the other keys are machine translations of it.
    const origBases = new Set(orig.map((k) => k.replace(/-orig$/, "")));
    orig.forEach((k) => add(k, "auto"));
    auto
      .filter((k) => !k.endsWith("-orig") && !origBases.has(k) && !manualSet.has(k))
      .forEach((k) => add(k, "translated"));
  } else if (manual.length) {
    // Captions exist, so the automatic ones are translations of them.
    auto.filter((k) => !manualSet.has(k)).forEach((k) => add(k, "translated"));
  } else {
    auto.forEach((k) => add(k, "auto"));
  }

  const order: Record<CaptionKind, number> = { uploaded: 0, auto: 1, translated: 2 };
  return tracks.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
}

// ---------- parsing ----------

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (m) => ENTITIES[m] ?? m);

/**
 * Auto-captions often repeat the previous line inside the next cue (rolling captions).
 * Keep only lines that are new, and join them into one cue.
 */
export function dedupeCues(cues: Cue[]): Cue[] {
  const out: Cue[] = [];
  let prevLines: string[] = [];
  let lastEmitted = "";
  for (const c of cues) {
    const lines = c.text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const fresh = lines.filter((l) => !prevLines.includes(l) && l !== lastEmitted);
    prevLines = lines;
    if (!fresh.length) continue;
    lastEmitted = fresh[fresh.length - 1] as string;
    out.push({ start: c.start, end: c.end, text: fresh.join(" ") });
  }
  return out;
}

/** YouTube "json3" captions. */
export function parseJson3(raw: string): Cue[] {
  const data = JSON.parse(raw) as { events?: { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string }[] }[] };
  const cues: Cue[] = [];
  for (const ev of data.events ?? []) {
    if (!ev.segs) continue;
    const text = ev.segs.map((s) => s.utf8 ?? "").join("").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const start = (ev.tStartMs ?? 0) / 1000;
    cues.push({ start, end: start + (ev.dDurationMs ?? 0) / 1000, text });
  }
  return dedupeCues(cues);
}

const TIME = /(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})/;
const secs = (h: string | undefined, m: string, s: string, ms: string) =>
  Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;

/** WebVTT or SRT. */
export function parseTimedText(raw: string): Cue[] {
  const lines = raw.replace(/\r/g, "").split("\n");
  const cues: Cue[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = TIME.exec(lines[i] ?? "");
    i++;
    if (!m) continue;
    const body: string[] = [];
    while (i < lines.length && (lines[i] ?? "").trim() !== "") {
      body.push(decode((lines[i] as string).replace(/<[^>]+>/g, "")));
      i++;
    }
    cues.push({
      start: secs(m[1], m[2] as string, m[3] as string, m[4] as string),
      end: secs(m[5], m[6] as string, m[7] as string, m[8] as string),
      text: body.join("\n"),
    });
  }
  return dedupeCues(cues);
}

export function parseCaptionFile(filename: string, raw: string): Cue[] {
  if (filename.endsWith(".json3")) return parseJson3(raw);
  if (filename.endsWith(".vtt") || filename.endsWith(".srt")) return parseTimedText(raw);
  throw new MediaError("That caption format isn't supported yet.");
}

// ---------- fetching ----------

export interface TranscriptResult {
  filePath: string;
  filename: string;
}

/** Download one caption track with yt-dlp, parse it, and save `transcript.json` in `dir`. */
export async function fetchTranscript(
  url: string,
  lang: string,
  kind: CaptionKind,
  dir: string,
): Promise<TranscriptResult> {
  const args = [
    ...baseArgs(),
    "--skip-download",
    "--no-playlist",
    "--no-warnings",
    kind === "uploaded" ? "--write-subs" : "--write-auto-subs",
    "--sub-langs", lang,
    "--sub-format", "json3/vtt/srt/best",
    "-o", path.join(dir, "sub.%(ext)s"),
    "--",
    url,
  ];
  try {
    await run(config.YTDLP_BIN, args, { timeout: 60_000, maxBuffer: 20 * 1024 * 1024 });
  } catch (err) {
    const detail = String((err as { stderr?: string }).stderr ?? err);
    console.error(detail.slice(-2000));
    if (/429|Too Many Requests/i.test(detail)) {
      throw new MediaError("YouTube is limiting caption requests right now. Please try again in a minute.");
    }
    throw new MediaError("Couldn't get captions for that language.");
  }

  const files = await readdir(dir);
  const pick = ["json3", "vtt", "srt"].map((ext) => files.find((f) => f.endsWith(`.${ext}`))).find(Boolean);
  if (!pick) throw new MediaError("No captions were found for that language.");

  const cues = parseCaptionFile(pick, await readFile(path.join(dir, pick), "utf8"));
  if (cues.length === 0) throw new MediaError("The captions for that language are empty.");

  const filePath = path.join(dir, "transcript.json");
  await writeFile(filePath, JSON.stringify({ cues }));
  return { filePath, filename: "transcript.json" };
}
