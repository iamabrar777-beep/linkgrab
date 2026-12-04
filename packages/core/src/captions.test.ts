import { describe, expect, it } from "vitest";
import { dedupeCues, parseJson3, parseTimedText, summarizeCaptions } from "./captions";

describe("summarizeCaptions", () => {
  it("lists uploaded tracks first", () => {
    const t = summarizeCaptions({ en: [{}], bn: [{}] }, {});
    expect(t.map((x) => [x.lang, x.kind])).toEqual([["bn", "uploaded"], ["en", "uploaded"]]);
    expect(t.find((x) => x.lang === "bn")?.name).toBe("Bangla");
  });
  it("treats xx-orig as auto-generated and the rest as translations", () => {
    const t = summarizeCaptions({}, { "en-orig": [{}], en: [{}], bn: [{}], fr: [{}] });
    expect(t.find((x) => x.lang === "en-orig")?.kind).toBe("auto");
    expect(t.find((x) => x.lang === "bn")?.kind).toBe("translated");
    expect(t.some((x) => x.lang === "en")).toBe(false); // same as the original, hidden
    expect(t[0]?.lang).toBe("en-orig");
  });
  it("treats automatic tracks as translations when uploaded captions exist", () => {
    const t = summarizeCaptions({ en: [{}] }, { en: [{}], bn: [{}] });
    expect(t.map((x) => [x.lang, x.kind])).toEqual([["en", "uploaded"], ["bn", "translated"]]);
  });
  it("labels plain automatic tracks as auto when nothing else exists", () => {
    expect(summarizeCaptions(null, { en: [{}] })[0]?.kind).toBe("auto");
  });
  it("ignores live chat and returns [] when there is nothing", () => {
    expect(summarizeCaptions({ live_chat: [{}] }, undefined)).toEqual([]);
  });
});

describe("parseJson3", () => {
  const sample = JSON.stringify({
    events: [
      { tStartMs: 0, dDurationMs: 5000 },
      { tStartMs: 240, dDurationMs: 4560, segs: [{ utf8: "hello" }, { utf8: " world" }] },
      { tStartMs: 4800, dDurationMs: 100, aAppend: 1, segs: [{ utf8: "\n" }] },
      { tStartMs: 5000, dDurationMs: 2000, segs: [{ utf8: "second   line" }] },
    ],
  });
  it("joins segments and skips empty events", () => {
    const cues = parseJson3(sample);
    expect(cues.map((c) => c.text)).toEqual(["hello world", "second line"]);
    expect(cues[0]).toMatchObject({ start: 0.24, end: 4.8 });
  });
});

describe("parseTimedText", () => {
  const vtt = `WEBVTT

00:00:01.000 --> 00:00:03.000
Hello &amp; welcome

00:00:03.000 --> 00:00:05.000
Hello &amp; welcome
to the <c>show</c>

00:00:05.000 --> 00:00:07.000
to the show
see you
`;
  it("strips tags, decodes entities and removes rolling duplicates", () => {
    expect(parseTimedText(vtt).map((c) => c.text)).toEqual(["Hello & welcome", "to the show", "see you"]);
  });
  it("parses SRT with comma milliseconds and hours", () => {
    const srt = "1\n01:02:03,500 --> 01:02:05,000\nHi there\n";
    expect(parseTimedText(srt)[0]).toMatchObject({ start: 3723.5, end: 3725, text: "Hi there" });
  });
});

describe("dedupeCues", () => {
  it("keeps genuinely new lines only", () => {
    const out = dedupeCues([
      { start: 0, end: 1, text: "a\nb" },
      { start: 1, end: 2, text: "b\nc" },
    ]);
    expect(out.map((c) => c.text)).toEqual(["a b", "c"]);
  });
});
