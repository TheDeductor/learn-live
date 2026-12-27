import { aloud, spokenMaths } from "./aloud";
import { fromLatex } from "./mathtext";
import type { LangCode } from "./langs";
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


const bare = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/** Same word, allowing for a short ending: "leaf" and "leafs", "पौधा" and "पौधों". */
function sameWord(a: string, b: string): boolean {
  if (a.length < 3 || b.length < 3) return a === b && /\p{N}/u.test(a);
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return long.startsWith(short) && long.length - short.length <= 2;
}

/** Which labels hold the word being spoken. Little words such as "to" match nothing. */
export function labelsForWord(caption: string, at: number, labels: string[]): number[] {
  const word = bare(caption.split(/\s+/).filter(Boolean)[at] ?? "");
  if (!word || LITTLE.has(word)) return [];
  return labels.flatMap((label, i) => (label.split(/\s+/).some((w) => sameWord(bare(w), word)) ? [i] : []));
}

const LITTLE = new Set(["the", "and", "for", "are", "its", "this", "that", "with", "from", "into", "और", "है।", "है"]);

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

export const MAX_SPOKEN_CHARS = 300;
export const MAX_LIVE_SPOKEN_CHARS = 450;

/** The text as sent to the voice for recorded lessons (legacy aloud() keeps public/ready/ keys intact). */
export const spokenText = (text: string, lang: LangCode) => aloud(fromLatex(text), lang).slice(0, MAX_SPOKEN_CHARS).trim();

/** The text as sent to live TTS (matches /api/speech/tts: everyday classroom wording + 450 char limit). */
export const spokenLiveText = (text: string, lang: LangCode) =>
  spokenMaths(fromLatex(text), lang).slice(0, MAX_LIVE_SPOKEN_CHARS).trim();
