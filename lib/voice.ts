import type { BoardStep, LessonPlan } from "./types";

export const MAX_RECORD_SECONDS = 30;

const PREFERRED_RECORD_MIMES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
] as const;

/** Fallback reading time in ms when muted or TTS fails (PLAN.md §11). */
export function stepFallbackMs(caption: string): number {
  return 600 + 55 * caption.length;
}

export function pickAudioMimeType(isTypeSupported?: (mime: string) => boolean): string {
  if (!isTypeSupported) return "";
  for (const mime of PREFERRED_RECORD_MIMES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser quirks and try the next candidate.
    }
  }
  return "";
}

export function audioFilenameForMime(mime: string): string {
  const clean = mime.toLowerCase();
  if (clean.includes("mp4")) return "clip.mp4";
  if (clean.includes("ogg")) return "clip.ogg";
  if (clean.includes("wav")) return "clip.wav";
  return "clip.webm";
}

export function formatSeconds(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function extractKeytermsFromPlan(plan: LessonPlan | null): string[] {
  if (!plan) return [];
  const topic = plan.topic.trim();
  if (!topic || topic.length > 64) return [];
  return [topic];
}

export function stepCaptionAt(
  drawing: { kind: "svg"; steps: BoardStep[] } | { kind: "text"; captions: string[] } | null,
  step: number,
): string {
  if (!drawing) return "";
  if (drawing.kind === "text") {
    const total = drawing.captions.length;
    if (total === 0) return "";
    return drawing.captions[Math.min(Math.max(step, 1), total) - 1] ?? "";
  }
  const total = drawing.steps.length;
  if (total === 0) return "";
  return drawing.steps[Math.min(Math.max(step, 1), total) - 1]?.caption ?? "";
}

export function base64ToAudioUrl(audioBase64: string, mime = "audio/wav"): string {
  return `data:${mime};base64,${audioBase64}`;
}


/** Index of the word being spoken when a clip is `ratio` (0 to 1) of the way through. */
export function wordAt(text: string, ratio: number): number {
  const words = text.split(/\s+/).filter(Boolean);
  // Longer words take longer to say, and a sentence end adds a short pause.
  const weights = words.map((w) => w.length + 1 + (/[.!?।,]$/.test(w) ? 3 : 0));
  const target = Math.min(Math.max(ratio, 0), 1) * weights.reduce((a, b) => a + b, 0);
  let sum = 0;
  for (let i = 0; i < words.length; i++) {
    sum += weights[i];
    if (target < sum) return i;
  }
  return words.length - 1;
}
