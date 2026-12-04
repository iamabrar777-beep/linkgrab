import { describe, expect, it } from "vitest";
import { CreateJobSchema } from "./index";

const url = "https://example.com/v";

describe("CreateJobSchema", () => {
  it("accepts http(s) links with a known format", () => {
    expect(CreateJobSchema.safeParse({ url, format: "mp3" }).success).toBe(true);
  });
  it("rejects other protocols", () => {
    for (const u of ["ftp://x.com/a", "javascript:alert(1)", "file:///etc/passwd"]) {
      expect(CreateJobSchema.safeParse({ url: u, format: "mp4" }).success).toBe(false);
    }
  });
  it("rejects unknown formats", () => {
    expect(CreateJobSchema.safeParse({ url, format: "exe" }).success).toBe(false);
  });
  it("accepts valid qualities", () => {
    expect(CreateJobSchema.safeParse({ url, format: "mp4", quality: 720 }).success).toBe(true);
    expect(CreateJobSchema.safeParse({ url, format: "mp3", quality: 192 }).success).toBe(true);
  });
  it("rejects invalid qualities", () => {
    expect(CreateJobSchema.safeParse({ url, format: "mp3", quality: 999 }).success).toBe(false);
    expect(CreateJobSchema.safeParse({ url, format: "mp4", quality: 5 }).success).toBe(false);
    expect(CreateJobSchema.safeParse({ url, format: "mp4", quality: 720.5 }).success).toBe(false);
  });
  it("accepts a transcript job with nothing else", () => {
    expect(CreateJobSchema.safeParse({ url, format: "transcript" }).success).toBe(true);
  });
});
