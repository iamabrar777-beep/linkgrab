import { describe, expect, it } from "vitest";
import { CreateJobSchema } from "./index";

describe("CreateJobSchema", () => {
  it("accepts http(s) links with a known format", () => {
    expect(CreateJobSchema.safeParse({ url: "https://example.com/v", format: "mp3" }).success).toBe(true);
  });
  it("rejects other protocols", () => {
    for (const url of ["ftp://x.com/a", "javascript:alert(1)", "file:///etc/passwd"]) {
      expect(CreateJobSchema.safeParse({ url, format: "mp4" }).success).toBe(false);
    }
  });
  it("rejects unknown formats", () => {
    expect(CreateJobSchema.safeParse({ url: "https://example.com", format: "exe" }).success).toBe(false);
  });
});
