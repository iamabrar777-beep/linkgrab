/** One caption line with its time range (seconds). Browser-safe, used by web and server. */
export interface Cue {
  start: number;
  end: number;
  text: string;
}

/** What the worker saves and the API returns for a finished transcript job. */
export interface TranscriptResult {
  title: string;
  thumbnail?: string;
  uploader?: string;
  duration?: number;
  /** Language code of the transcript, e.g. "hi". */
  lang: string;
  /** Human-readable language, e.g. "Hindi". */
  langName: string;
  /** Where the text came from: the creator's captions or YouTube's auto-generated ones. */
  source: "uploaded" | "auto";
  cues: Cue[];
}

function pad(n: number, w = 2) {
  return String(n).padStart(w, "0");
}

/** 75 -> "1:15", 3725 -> "1:02:05" */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

function srtTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

const SENTENCE_END = /[.!?\u0964]$/; // includes the Bangla/Hindi danda

/**
 * Readable text. With timestamps: one line per ~10 s block. Without: flowing paragraphs.
 */
export function toText(cues: Cue[], opts: { timestamps: boolean }): string {
  if (opts.timestamps) {
    const lines: string[] = [];
    let blockStart = 0;
    let buf: string[] = [];
    const flush = () => {
      if (buf.length) lines.push(`[${formatClock(blockStart)}] ${buf.join(" ")}`);
      buf = [];
    };
    for (const c of cues) {
      // Start a new block once a cue begins 10+ seconds after the current block started.
      if (buf.length && c.start - blockStart >= 10) flush();
      if (buf.length === 0) blockStart = c.start;
      buf.push(c.text);
    }
    flush();
    return lines.join("\n");
  }

  const paragraphs: string[] = [];
  let cur = "";
  let lastEnd = 0;
  for (const c of cues) {
    const longPause = c.start - lastEnd > 2.5;
    if (cur && (longPause || (cur.length > 450 && SENTENCE_END.test(cur)) || cur.length > 700)) {
      paragraphs.push(cur);
      cur = "";
    }
    cur = cur ? `${cur} ${c.text}` : c.text;
    lastEnd = c.end;
  }
  if (cur) paragraphs.push(cur);
  return paragraphs.join("\n\n");
}

export function toSrt(cues: Cue[]): string {
  return (
    cues
      .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(Math.max(c.end, c.start + 0.5))}\n${c.text}\n`)
      .join("\n") 
  );
}
