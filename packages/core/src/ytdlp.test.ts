import { describe, expect, it } from "vitest";
import { buildDownloadArgs, parseSize, summarizeFormats } from "./ytdlp";

const url = "https://example.com/v";

describe("buildDownloadArgs", () => {
  it("extracts audio for mp3 with the chosen bitrate", () => {
    const args = buildDownloadArgs("mp3", "/tmp/x", url, 192);
    expect(args).toContain("-x");
    expect(args[args.indexOf("--audio-quality") + 1]).toBe("192K");
  });
  it("uses best mp3 quality when none is chosen", () => {
    const args = buildDownloadArgs("mp3", "/tmp/x", url);
    expect(args[args.indexOf("--audio-quality") + 1]).toBe("0");
  });
  it("sorts mp4 by the chosen resolution", () => {
    const args = buildDownloadArgs("mp4", "/tmp/x", url, 720);
    expect(args[args.indexOf("-S") + 1]).toMatch(/^res:720,/);
    expect(args).toContain("--merge-output-format");
  });
  it("never exceeds the server's max resolution", () => {
    const args = buildDownloadArgs("mp4", "/tmp/x", url, 4320);
    expect(args[args.indexOf("-S") + 1]).toMatch(/^res:1080,/);
  });
  it("enables the JS runtime YouTube needs", () => {
    const args = buildDownloadArgs("mp4", "/tmp/x", url, 480);
    expect(args[args.indexOf("--js-runtimes") + 1]).toBe("node");
  });
  it("always puts the URL after a -- separator", () => {
    const args = buildDownloadArgs("mp4", "/tmp/x", url, 480);
    expect(args.slice(-2)).toEqual(["--", url]);
  });
});

describe("parseSize", () => {
  it("parses common suffixes", () => {
    expect(parseSize("500M")).toBe(500 * 1024 * 1024);
    expect(parseSize("2G")).toBe(2 * 1024 ** 3);
    expect(parseSize("nonsense")).toBe(Infinity);
  });
});

describe("summarizeFormats", () => {
  const MB = 1024 * 1024;
  const formats = [
    { vcodec: "avc1", acodec: "none", width: 1920, height: 1080, filesize: 100 * MB },
    { vcodec: "vp9", acodec: "none", width: 1920, height: 1080, filesize: 80 * MB },
    { vcodec: "avc1", acodec: "none", width: 1280, height: 720, filesize: 40 * MB },
    { vcodec: "vp9", acodec: "none", width: 3840, height: 2160, filesize: 900 * MB },
    { vcodec: "none", acodec: "opus", filesize: 5 * MB },
  ];

  it("lists resolutions high to low, capped by the server limit", () => {
    const { videoOptions } = summarizeFormats(formats, 600);
    expect(videoOptions.map((o) => o.res)).toEqual([1080, 720]);
  });
  it("adds audio size to the video estimate", () => {
    const { videoOptions } = summarizeFormats(formats, 600);
    expect(videoOptions[0]?.sizeBytes).toBe(105 * MB);
  });
  it("labels vertical videos by their short side", () => {
    const { videoOptions } = summarizeFormats([{ vcodec: "avc1", acodec: "none", width: 1080, height: 1920 }]);
    expect(videoOptions.map((o) => o.res)).toEqual([1080]);
  });
  it("returns no video options for audio-only sources", () => {
    const { videoOptions, audioOptions } = summarizeFormats([{ vcodec: "none", acodec: "mp3" }], 100);
    expect(videoOptions).toEqual([]);
    expect(audioOptions.length).toBe(3);
  });
  it("estimates mp3 size from duration and bitrate", () => {
    const { audioOptions } = summarizeFormats([], 100);
    expect(audioOptions.find((o) => o.bitrate === 128)?.sizeBytes).toBe(1_600_000);
  });
  it("still offers MP4 when the source reports no resolution", () => {
    const { videoOptions } = summarizeFormats([{ vcodec: null, acodec: null }], 10);
    expect(videoOptions.map((o) => o.label)).toEqual(["Best available"]);
  });
});
