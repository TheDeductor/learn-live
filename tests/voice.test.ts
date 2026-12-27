import { shareAt } from "@/lib/mouth";
import { describe, expect, it } from "vitest";
import {
  audioFilenameForMime,
  base64ToAudioUrl,
  extractKeytermsFromPlan,
  formatSeconds,
  MAX_RECORD_SECONDS,
  pickAudioMimeType,
  stepCaptionAt,
  stepFallbackMs,
  wordAt,
} from "@/lib/voice";
import { testPlan } from "./fixtures";

describe("lib/voice helpers", () => {
  it("computes the fallback timer duration using 600 + 55 * length", () => {
    expect(stepFallbackMs("")).toBe(600);
    expect(stepFallbackMs("hello")).toBe(600 + 55 * 5);
    expect(stepFallbackMs("a".repeat(100))).toBe(6100);
    expect(MAX_RECORD_SECONDS).toBe(30);
  });

  it("picks the first supported recording MIME type", () => {
    expect(pickAudioMimeType((m) => m === "audio/webm")).toBe("audio/webm");
    expect(pickAudioMimeType((m) => m === "audio/mp4")).toBe("audio/mp4");
    expect(pickAudioMimeType(() => false)).toBe("");
    expect(pickAudioMimeType()).toBe("");
  });

  it("maps MIME types to file extensions", () => {
    expect(audioFilenameForMime("audio/webm;codecs=opus")).toBe("clip.webm");
    expect(audioFilenameForMime("audio/mp4")).toBe("clip.mp4");
    expect(audioFilenameForMime("audio/ogg;codecs=opus")).toBe("clip.ogg");
    expect(audioFilenameForMime("audio/wav")).toBe("clip.wav");
  });

  it("formats recording timer seconds as m:ss", () => {
    expect(formatSeconds(-2)).toBe("0:00");
    expect(formatSeconds(0)).toBe("0:00");
    expect(formatSeconds(7)).toBe("0:07");
    expect(formatSeconds(30)).toBe("0:30");
    expect(formatSeconds(65)).toBe("1:05");
  });

  it("extracts keyterms only when topic fits the 64-char limit", () => {
    expect(extractKeytermsFromPlan(null)).toEqual([]);
    expect(extractKeytermsFromPlan(testPlan)).toEqual(["Why plants need sunlight"]);
    expect(extractKeytermsFromPlan({ ...testPlan, topic: "x".repeat(65) })).toEqual([]);
  });

  it("returns clamped captions for SVG and text fallback drawings", () => {
    const svgDrawing = {
      kind: "svg" as const,
      svg: "",
      steps: [
        { step: 1, caption: "First", fix: false },
        { step: 2, caption: "Second", fix: true },
      ],
    };
    expect(stepCaptionAt(svgDrawing, 0)).toBe("First");
    expect(stepCaptionAt(svgDrawing, 2)).toBe("Second");
    expect(stepCaptionAt(svgDrawing, 9)).toBe("Second");

    const textDrawing = { kind: "text" as const, captions: ["One", "Two"] };
    expect(stepCaptionAt(textDrawing, 1)).toBe("One");
    expect(stepCaptionAt(textDrawing, 5)).toBe("Two");
    expect(stepCaptionAt(null, 1)).toBe("");
  });

  it("finds the word being spoken from the clip position", () => {
    expect(wordAt("Plants make food.", 0)).toBe(0);
    expect(wordAt("Plants make food.", 0.5)).toBe(1);
    expect(wordAt("Plants make food.", 1)).toBe(2);
    expect(wordAt("", 0.5)).toBe(-1);
    // "=" is said as "equals", so x is still far away at the middle.
    expect(wordAt("y = 2 x", 0.4)).toBe(1);
    expect(shareAt([0, 1, 1, 0, 0, 1, 1].map((open) => ({ open, wide: 0 })), 5 / 50)).toBe(0.5);
  });

  it("formats WAV base64 data URLs", () => {
    expect(base64ToAudioUrl("UklGRg==")).toBe("data:audio/wav;base64,UklGRg==");
  });
});

