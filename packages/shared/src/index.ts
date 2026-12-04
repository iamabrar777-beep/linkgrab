import { z } from "zod";

export const FORMATS = ["mp3", "mp4"] as const;
export const FormatSchema = z.enum(FORMATS);
export type Format = z.infer<typeof FormatSchema>;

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
    format: FormatSchema,
    quality: z.number().int().positive().optional(),
  })
  .superRefine((v, ctx) => {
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

export interface MediaInfo {
  title: string;
  thumbnail?: string;
  duration?: number;
  uploader?: string;
  /** Empty for audio-only sources. */
  videoOptions: VideoOption[];
  audioOptions: AudioOption[];
}
