import { describe, expect, it } from "vitest";
import { formatClock, toSrt, toText } from "./transcript";

const cues = [
  { start: 0, end: 4, text: "Hello there." },
  { start: 4, end: 9, text: "Welcome back." },
  { start: 14, end: 18, text: "A new thought." },
];

describe("formatClock", () => {
  it("formats minutes and hours", () => {
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(3725)).toBe("1:02:05");
  });
});

describe("toText", () => {
  it("makes timestamped blocks of about ten seconds", () => {
    expect(toText(cues, { timestamps: true })).toBe(
      "[0:00] Hello there. Welcome back.\n[0:14] A new thought.",
    );
  });
  it("starts a new paragraph after a long pause", () => {
    expect(toText(cues, { timestamps: false })).toBe("Hello there. Welcome back.\n\nA new thought.");
  });
});

describe("toSrt", () => {
  it("numbers cues and uses comma milliseconds", () => {
    const srt = toSrt([{ start: 1.5, end: 3, text: "Hi" }]);
    expect(srt).toBe("1\n00:00:01,500 --> 00:00:03,000\nHi\n");
  });
});
