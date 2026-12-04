import { execFile } from "node:child_process";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { CaptionKind, CaptionTrack, Cue, TranscriptResult } from "@linkgrab/shared";
import { baseArgs, fetchRawInfo, MediaError } from "./common";
import { config } from "./config";

const run = promisify(execFile);

type TrackMap = Record<string, unknown> | null | undefined;

const baseLang = (code: string) => (code.replace(/-orig$/, "").split("-")[0] ?? code).toLowerCase();

function languageName(code: string): string {
  const base = code.replace(/-orig$/, "");
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(base) ?? base;
  } catch {
    return base;
  }
}

/**
 * The caption tracks a video really has: the creator's uploaded captions, and YouTube's
 * auto-generated captions of the spoken language ("xx-orig"). Machine translations are ignored.
 */
export function summarizeCaptions(subtitles: TrackMap, automatic: TrackMap): CaptionTrack[] {
  const keys = (m: TrackMap) => Object.keys(m ?? {}).filter((k) => k !== "live_chat");
  const manual = keys(subtitles);
  const auto = keys(automatic);
  const tracks: CaptionTrack[] = [];
  const add = (lang: string, kind: CaptionKind) => tracks.push({ lang, name: languageName(lang), kind });

  manual.forEach((k) => add(k, "uploaded"));

  const orig = auto.filter((k) => k.endsWith("-orig"));
  if (orig.length) {
    orig.forEach((k) => add(k, "auto"));
  } else if (manual.length === 0) {
    // No captions anywhere else, so these are the video's own automatic captions.
    auto.forEach((k) => add(k, "auto"));
  }
  return tracks;
}

/**
 * Pick the caption track in the language that is actually spoken.
 * Returns null when there isn't one (the video should be transcribed from its audio instead).
 */
export function chooseCaption(tracks: CaptionTrack[], spoken?: string | null): CaptionTrack | null {
  const uploaded = tracks.filter((t) => t.kind === "uploaded");
  const auto = tracks.filter((t) => t.kind === "auto");
  const orig = auto.find((t) => t.lang.endsWith("-orig"));

  // YouTube's speech recognition tells us the spoken language; otherwise trust the metadata.
  const spokenBase = orig ? baseLang(orig.lang) : spoken ? baseLang(spoken) : null;
  if (spokenBase) {
    const matches = (t: CaptionTrack) => baseLang(t.lang) === spokenBase;
    return uploaded.find(matches) ?? orig ?? auto.find(matches) ?? null;
  }
  // Spoken language unknown: use the creator's captions, or a single automatic track.
  return uploaded[0] ?? (auto.length === 1 ? (auto[0] as CaptionTrack) : null);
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

/** Download one caption track with yt-dlp and parse it into cues. */
export async function fetchCues(url: string, lang: string, kind: CaptionKind, dir: string): Promise<Cue[]> {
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
    throw new MediaError("Couldn't get the captions for this video.");
  }

  const files = await readdir(dir);
  const pick = ["json3", "vtt", "srt"].map((ext) => files.find((f) => f.endsWith(`.${ext}`))).find(Boolean);
  if (!pick) throw new MediaError("No captions were found for this video.");

  const cues = parseCaptionFile(pick, await readFile(path.join(dir, pick), "utf8"));
  if (cues.length === 0) throw new MediaError("The captions for this video are empty.");
  return cues;
}

export interface TranscriptFile {
  filePath: string;
  filename: string;
}

/**
 * Transcript job: look the video up, pick the caption track in the spoken language,
 * fetch it, and save `transcript.json` (metadata + cues) in `dir`.
 */
export async function buildTranscript(url: string, dir: string): Promise<TranscriptFile> {
  let info;
  try {
    info = await fetchRawInfo(url);
  } catch (err) {
    console.error(err);
    throw new MediaError("Couldn't read that link. It may be private, unsupported, or blocked.");
  }

  const track = chooseCaption(summarizeCaptions(info.subtitles, info.automatic_captions), info.language);
  if (!track) {
    throw new MediaError(
      "This video has no captions we can use. Generating a transcript from the audio is coming soon.",
    );
  }

  const cues = await fetchCues(url, track.lang, track.kind, dir);
  const result: TranscriptResult = {
    title: info.title ?? "Untitled",
    thumbnail: info.thumbnail,
    uploader: info.uploader,
    duration: info.duration,
    lang: track.lang.replace(/-orig$/, ""),
    langName: track.name,
    source: track.kind,
    cues,
  };
  const filePath = path.join(dir, "transcript.json");
  await writeFile(filePath, JSON.stringify(result));
  return { filePath, filename: "transcript.json" };
}
