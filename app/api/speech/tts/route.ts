import { hedged } from "@/lib/model";
import { guardRequest, spendOne } from "@/lib/guard";
import { isLangCode, LANG_CODES, type LangCode } from "@/lib/langs";
import {
  apiErrorResponse,
  badInput,
  SarvamError,
  sarvamJson,
  TTS_MODEL,
} from "@/lib/sarvam";
import {
  getCachedTts,
  normalizeTtsText,
  setCachedTts,
  speakerForLang,
  unitsAloud,
  TTS_ALLOWED_SPEAKERS,
  TTS_DEFAULT_PACE,
  TTS_MAX_CHARS,
  ttsCacheKey,
} from "@/lib/speech";

export const maxDuration = 30;

type TtsResponse = {
  audios?: unknown;
};

/** A spoken lesson needs about ten clips, and one classroom can share one address. */
const TTS_REQUESTS_PER_MINUTE = 400;

export async function POST(req: Request) {
  const blocked = guardRequest(req, "tts", { checkOrigin: true, max: TTS_REQUESTS_PER_MINUTE, free: true });
  if (blocked) return blocked;

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badInput("Request body must be JSON.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return badInput("Request body must be a JSON object.");
    }
    const b = body as Record<string, unknown>;

    if (!isLangCode(b.lang)) {
      return badInput(`lang must be one of ${LANG_CODES.join(", ")}.`);
    }
    const lang: LangCode = b.lang;

    const rawText = typeof b.text === "string" ? b.text.replace(/\s+/g, " ").trim() : "";
    if (!rawText) {
      return badInput("text is required.");
    }
    const text = normalizeTtsText(rawText, lang);
    if (!text) {
      return badInput("text is required.");
    }
    if (text.length > TTS_MAX_CHARS) {
      return badInput(`text must be ${TTS_MAX_CHARS} characters or fewer.`);
    }

    let speaker = speakerForLang(lang);
    if (b.speaker !== undefined && b.speaker !== null && b.speaker !== "") {
      if (typeof b.speaker !== "string") {
        return badInput("speaker must be a string.");
      }
      const normalized = b.speaker.trim().toLowerCase();
      if (!TTS_ALLOWED_SPEAKERS.has(normalized)) {
        return badInput(
          `speaker must be one of ${Array.from(TTS_ALLOWED_SPEAKERS).join(", ")}.`,
        );
      }
      speaker = normalized;
    }

    let pace = TTS_DEFAULT_PACE;
    if (b.pace !== undefined && b.pace !== null) {
      if (typeof b.pace !== "number" || !Number.isFinite(b.pace) || b.pace < 0.5 || b.pace > 2) {
        return badInput("pace must be a number between 0.5 and 2.");
      }
      pace = b.pace;
    }

    const key = ttsCacheKey({ model: TTS_MODEL, lang, speaker, pace, text });
    const cached = getCachedTts(key);
    if (cached) {
      return Response.json({ audioBase64: cached, mime: "audio/mpeg", cached: true });
    }

    const overspent = spendOne("voice");
    if (overspent) return overspent;

    const deadlineAt = Date.now() + 27_000;
    // A silent teacher is worse than a second call: one that hangs is asked for again.
    const payload = await hedged(() => sarvamJson<TtsResponse>("/text-to-speech", {
      json: {
        text: lang === "en-IN" ? unitsAloud(text) : text,
        language_code: lang,
        speaker,
        model: TTS_MODEL,
        pace,
        // A third of the size of WAV, so the teacher starts sooner on a slow connection.
        output_audio_codec: "mp3",
      },
      timeoutMs: 12_500,
      retries: 1,
      deadlineAt,
    }), 6_000);

    const first = Array.isArray(payload.audios) ? payload.audios[0] : undefined;
    if (typeof first !== "string" || !first.trim()) {
      throw new SarvamError("UPSTREAM", "Sarvam did not return any audio. Please try again.", {
        status: 502,
      });
    }

    setCachedTts(key, first);
    return Response.json({ audioBase64: first, mime: "audio/mpeg", cached: false });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

