import { z } from "zod";

export const FORMATS = ["mp3", "mp4"] as const;
export const FormatSchema = z.enum(FORMATS);
export type Format = z.infer<typeof FormatSchema>;

export const UrlSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((u) => /^https?:\/\//i.test(u), "Only http(s) links are allowed.");

export const CreateJobSchema = z.object({ url: UrlSchema, format: FormatSchema });
export type CreateJobInput = z.infer<typeof CreateJobSchema>;

export type JobState = "queued" | "active" | "done" | "failed";

export interface JobView {
  id: string;
  state: JobState;
  progress: number; // 0-100
  error?: string;
  filename?: string;
}

export interface MediaInfo {
  title: string;
  thumbnail?: string;
  duration?: number;
  uploader?: string;
}
