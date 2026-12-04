import { describe, expect, it } from "vitest";
import { buildDownloadArgs } from "./ytdlp";

describe("buildDownloadArgs", () => {
  it("extracts audio for mp3", () => {
    const args = buildDownloadArgs("mp3", "/tmp/x", "https://example.com/v");
    expect(args).toContain("-x");
    expect(args).toContain("mp3");
  });
  it("merges to mp4 for video", () => {
    const args = buildDownloadArgs("mp4", "/tmp/x", "https://example.com/v");
    expect(args).toContain("--merge-output-format");
  });
  it("always puts the URL after a -- separator", () => {
    const args = buildDownloadArgs("mp4", "/tmp/x", "https://example.com/v");
    expect(args.slice(-2)).toEqual(["--", "https://example.com/v"]);
  });
});
