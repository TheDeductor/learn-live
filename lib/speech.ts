import { createHash } from "node:crypto";
import { spokenMaths } from "./aloud";
import type { LangCode } from "./langs";
import { fromLatex } from "./mathtext";

export const STT_MAX_BYTES = 10 * 1024 * 1024;
export const STT_MAX_SECONDS = 30;
export const STT_MAX_KEYTERMS = 50;
export const STT_MAX_KEYTERM_CHARS = 64;

export const TTS_MAX_CHARS = 450;
export const TTS_DEFAULT_PACE = 0.95;
/** Verified female bulbul:v4-flash personas (one per supported language). */
export const TTS_VOICES: Record<LangCode, string> = {
  "hi-IN": "ishita_hi_edtech",
  "te-IN": "kavitha_te_conversation",
  "ta-IN": "meenakshi_ta_narration",
  "en-IN": "aparna_en_edtech",
};
export const TTS_ALLOWED_SPEAKERS = new Set(Object.values(TTS_VOICES));
export const TTS_CACHE_MAX_ENTRIES = 100;

export function speakerForLang(lang: LangCode): string {
  return TTS_VOICES[lang];
}

/**
 * Collapse extra whitespace and, when `lang` is provided, convert LaTeX, minus signs,
 * and math symbols into everyday Indian classroom speech before caching and TTS.
 */
export function normalizeTtsText(text: string, lang?: LangCode): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (!collapsed) return "";
  return lang ? spokenMaths(fromLatex(collapsed), lang) : collapsed;
}

const ALLOWED_AUDIO_EXT = /\.(wav|mp3|m4a|ogg|oga|opus|webm|flac|aac|mp4)$/i;
const ALLOWED_AUDIO_MIME_EXACT = new Set([
  "video/webm",
  "video/mp4",
  "application/ogg",
]);

/** Accepts audio/* MIME types, browser webm/mp4 recording variants, or known audio extensions. */
export function isAllowedAudioFile(file: File): boolean {
  const mime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (mime.startsWith("audio/")) return true;
  if (ALLOWED_AUDIO_MIME_EXACT.has(mime)) return true;
  if (!mime || mime === "application/octet-stream") {
    return ALLOWED_AUDIO_EXT.test(file.name || "");
  }
  return false;
}

const EXT_TO_MIME: Record<string, string> = {
  wav: "audio/wav",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  webm: "audio/webm",
  flac: "audio/flac",
  aac: "audio/aac",
};

/**
 * Normalizes MIME type for Sarvam STT, stripping codec parameters like ";codecs=opus"
 * (Sarvam rejects "audio/webm;codecs=opus" with HTTP 400, but accepts "audio/webm").
 */
export function cleanAudioMime(file: File): string {
  const base = (file.type || "").split(";")[0].trim().toLowerCase();
  if (base === "video/webm") return "audio/webm";
  if (base === "video/mp4") return "audio/mp4";
  if (base === "application/ogg") return "audio/ogg";
  if (base.startsWith("audio/")) return base;
  const extMatch = /\.([a-z0-9]+)$/i.exec(file.name || "");
  if (extMatch) {
    const mapped = EXT_TO_MIME[extMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }
  return "audio/webm";
}

/**
 * Reads duration from a RIFF/WAVE header without decoding audio.
 * Returns null for non-WAV data or incomplete headers.
 */
export function getWavDurationSeconds(bytes: Uint8Array): number | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;

  let byteRate = 0;
  let dataSize = -1;
  let offset = 12;

  while (offset + 8 <= bytes.byteLength) {
    const id = tag(offset);
    const size = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;

    if (id === "fmt " && size >= 12 && bodyStart + 12 <= bytes.byteLength) {
      byteRate = view.getUint32(bodyStart + 8, true);
    } else if (id === "data") {
      dataSize = size;
      break;
    }

    const padded = size + (size & 1);
    if (bodyStart + padded <= offset) return null;
    offset = bodyStart + padded;
  }

  if (byteRate <= 0 || dataSize < 0) return null;
  return dataSize / byteRate;
}

export type KeytermsResult = { ok: true; keyterms: string[] } | { ok: false; message: string };

/**
 * Parses keyterms from multipart form entries.
 * Supports a JSON-encoded string array, repeated form fields, or a single comma-separated string.
 */
export function parseKeyterms(entries: FormDataEntryValue[]): KeytermsResult {
  const rawItems: string[] = [];

  for (const entry of entries) {
    if (typeof entry !== "string") {
      return { ok: false, message: "keyterms must be text values." };
    }
    const trimmed = entry.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        return { ok: false, message: "keyterms JSON must be an array of strings." };
      }
      if (!Array.isArray(parsed)) {
        return { ok: false, message: "keyterms JSON must be an array of strings." };
      }
      for (const item of parsed) {
        if (typeof item !== "string") {
          return { ok: false, message: "Every keyterm must be a string." };
        }
        rawItems.push(item);
      }
    } else if (entries.length === 1 && trimmed.includes(",")) {
      for (const part of trimmed.split(",")) rawItems.push(part);
    } else {
      rawItems.push(trimmed);
    }
  }

  const seen = new Set<string>();
  const keyterms: string[] = [];
  for (const item of rawItems) {
    const clean = item.trim();
    if (!clean) continue;
    if (clean.length > STT_MAX_KEYTERM_CHARS) {
      return {
        ok: false,
        message: `Each keyterm must be at most ${STT_MAX_KEYTERM_CHARS} characters.`,
      };
    }
    if (seen.has(clean)) continue;
    seen.add(clean);
    keyterms.push(clean);
  }

  if (keyterms.length > STT_MAX_KEYTERMS) {
    return { ok: false, message: `At most ${STT_MAX_KEYTERMS} keyterms are allowed.` };
  }

  return { ok: true, keyterms };
}

export type TtsCacheParams = {
  model: string;
  lang: LangCode;
  speaker: string;
  pace: number;
  text: string;
};

export function ttsCacheKey(params: TtsCacheParams): string {
  return createHash("sha256")
    .update(JSON.stringify([params.model, params.lang, params.speaker, params.pace, params.text]))
    .digest("hex");
}

const ttsCache = new Map<string, string>();

export function getCachedTts(key: string): string | null {
  const hit = ttsCache.get(key);
  if (hit === undefined) return null;
  // Refresh insertion order for simple LRU eviction.
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

export function setCachedTts(key: string, audioBase64: string): void {
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, audioBase64);
  while (ttsCache.size > TTS_CACHE_MAX_ENTRIES) {
    const oldest = ttsCache.keys().next().value;
    if (oldest === undefined) break;
    ttsCache.delete(oldest);
  }
}

export function clearTtsCache(): void {
  ttsCache.clear();
}

/** English units the voice would spell out: "10 m/s squared" is said as "10 metres per second squared". */
export function unitsAloud(text: string): string {
  return text.replace(/(\d) ?(km\/h|m\/s)(?![\w/])/g, (_, digit: string, unit: string) => `${digit} ${unit === "m/s" ? "metres per second" : "kilometres per hour"}`);
}
