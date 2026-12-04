import { z } from "zod";

export const FORMATS = ["mp3", "mp4"] as const;
export const FormatSchema = z.enum(FORMATS);
export type Format = z.infer<typeof FormatSchema>;

/** Everything a job can produce. */
export const JOB_FORMATS = ["mp3", "mp4", "transcript"] as const;
export const JobFormatSchema = z.enum(JOB_FORMATS);
export type JobFormat = z.infer<typeof JobFormatSchema>;

export const CaptionKindSchema = z.enum(["uploaded", "auto", "translated"]);
export type CaptionKind = z.infer<typeof CaptionKindSchema>;
export const LangSchema = z.string().regex(/^[A-Za-z0-9-]{2,24}$/);

/** MP3 bitrates (kbps) users can choose from. */
export const AUDIO_BITRATES = [320, 192, 128] as const;

export const UrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), "Only http(s) links are allowed.");

/**
 * `quality` means: for mp4 the target resolution in "p" (e.g. 720),
 * for mp3 the bitrate in kbps (e.g. 192). Optional: the server picks a default.
 */
export const CreateJobSchema = z
  .object({
    url: UrlSchema,
    format: JobFormatSchema,
    quality: z.number().int().positive().optional(),
    /** Transcript jobs: the caption track key (e.g. "en", "en-orig", "bn") and its kind. */
    lang: LangSchema.optional(),
    captionKind: CaptionKindSchema.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.format === "transcript") {
      if (!v.lang || !v.captionKind) {
        ctx.addIssue({ code: "custom", path: ["lang"], message: "A caption language is required." });
      }
      return;
    }
    if (v.quality === undefined) return;
    const ok =
      v.format === "mp3"
        ? (AUDIO_BITRATES as readonly number[]).includes(v.quality)
        : v.quality >= 144 && v.quality <= 4320;
    if (!ok) ctx.addIssue({ code: "custom", path: ["quality"], message: "Unsupported quality." });
  });
export type CreateJobInput = z.infer<typeof CreateJobSchema>;

export type JobState = "queued" | "active" | "done" | "failed";

export interface JobView {
  id: string;
  state: JobState;
  progress: number; // 0-100
  error?: string;
  filename?: string;
}

export interface VideoOption {
  /** Resolution in "p" (short side of the frame, so vertical videos work too). */
  res: number;
  label: string;
  /** Estimated file size, if the site reports it. */
  sizeBytes?: number;
  /** True if the estimate exceeds the server's file size limit. */
  tooLarge?: boolean;
}

export interface AudioOption {
  bitrate: number;
  sizeBytes?: number;
}

export interface CaptionTrack {
  /** Exact key yt-dlp uses, e.g. "en", "en-orig", "bn". */
  lang: string;
  /** Human-readable language name, e.g. "Bangla". */
  name: string;
  kind: CaptionKind;
}

export interface MediaInfo {
  title: string;
  thumbnail?: string;
  duration?: number;
  uploader?: string;
  /** Empty for audio-only sources. */
  videoOptions: VideoOption[];
  audioOptions: AudioOption[];
  /** Caption tracks: uploaded, auto-generated, and auto-translated. Empty if none. */
  captions: CaptionTrack[];
}

export * from "./transcript";
