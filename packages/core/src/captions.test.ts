import { describe, expect, it } from "vitest";
import { chooseCaption, dedupeCues, parseJson3, parseTimedText, summarizeCaptions } from "./captions";

describe("summarizeCaptions", () => {
  it("lists uploaded tracks with readable names", () => {
    const t = summarizeCaptions({ en: [{}], bn: [{}] }, {});
    expect(t.map((x) => [x.lang, x.kind])).toEqual([["en", "uploaded"], ["bn", "uploaded"]]);
    expect(t.find((x) => x.lang === "bn")?.name).toBe("Bangla");
  });
  it("keeps the spoken-language auto track and ignores machine translations", () => {
    const t = summarizeCaptions({}, { "hi-orig": [{}], hi: [{}], en: [{}], bn: [{}] });
    expect(t.map((x) => [x.lang, x.kind])).toEqual([["hi-orig", "auto"]]);
  });
  it("ignores automatic translations of uploaded captions", () => {
    const t = summarizeCaptions({ en: [{}] }, { en: [{}], bn: [{}], fr: [{}] });
    expect(t.map((x) => x.lang)).toEqual(["en"]);
  });
  it("treats plain automatic tracks as auto when nothing else exists", () => {
    expect(summarizeCaptions(null, { en: [{}] })[0]?.kind).toBe("auto");
  });
  it("ignores live chat and returns [] when there is nothing", () => {
    expect(summarizeCaptions({ live_chat: [{}] }, undefined)).toEqual([]);
  });
});

describe("chooseCaption", () => {
  const up = (lang: string) => ({ lang, name: lang, kind: "uploaded" as const });
  const auto = (lang: string) => ({ lang, name: lang, kind: "auto" as const });

  it("prefers the creator's captions in the spoken language", () => {
    expect(chooseCaption([up("en"), auto("en-orig")])?.kind).toBe("uploaded");
  });
  it("uses the auto track of the spoken language when there are no uploaded captions", () => {
    expect(chooseCaption([auto("hi-orig")])).toEqual(auto("hi-orig"));
  });
  it("does not use uploaded captions in a different language than the spoken one", () => {
    // Hindi video, creator only uploaded English subtitles: use the Hindi auto track.
    expect(chooseCaption([up("en"), auto("hi-orig")])?.lang).toBe("hi-orig");
  });
  it("returns null (generate instead) when no track matches the spoken language", () => {
    expect(chooseCaption([up("en")], "hi")).toBeNull();
  });
  it("matches regional variants like en-US to en", () => {
    expect(chooseCaption([up("en-US")], "en")?.lang).toBe("en-US");
  });
  it("falls back to uploaded captions when the spoken language is unknown", () => {
    expect(chooseCaption([up("fr")])?.lang).toBe("fr");
  });
  it("returns null when there are no tracks", () => {
    expect(chooseCaption([])).toBeNull();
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
