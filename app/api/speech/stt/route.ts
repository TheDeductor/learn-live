import { guardRequest } from "@/lib/guard";
import { isLangCode, LANG_CODES } from "@/lib/langs";
import { apiErrorResponse, badInput, sarvamForm, STT_MODEL } from "@/lib/sarvam";
import {
  cleanAudioMime,
  getWavDurationSeconds,
  isAllowedAudioFile,
  parseKeyterms,
  STT_MAX_BYTES,
  STT_MAX_SECONDS,
} from "@/lib/speech";

export const maxDuration = 30;

type SttResponse = {
  transcript?: string;
  language_code?: string | null;
};

export async function POST(req: Request) {
  const blocked = guardRequest(req, "stt", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return badInput("Request body must be multipart form data.");
    }

    const audio = form.get("audio") ?? form.get("file");
    if (!(audio instanceof File)) {
      return badInput("Upload an audio file in the 'audio' field.");
    }
    if (audio.size === 0) {
      return badInput("Audio clip is empty.");
    }
    if (audio.size > STT_MAX_BYTES) {
      return badInput("Audio file is too large (max 10 MB).");
    }
    if (!isAllowedAudioFile(audio)) {
      return badInput("Unsupported audio format. Use WAV, WebM, MP3, M4A, OGG, FLAC, or AAC.");
    }

    const rawDuration = form.get("durationSeconds") ?? form.get("duration");
    if (rawDuration !== null && rawDuration !== "") {
      const seconds = Number(rawDuration);
      if (!Number.isFinite(seconds) || seconds <= 0) {
        return badInput("durationSeconds must be a positive number.");
      }
      if (seconds > STT_MAX_SECONDS) {
        return badInput(`Audio clip must be ${STT_MAX_SECONDS} seconds or shorter.`);
      }
    }

    const rawLang = form.get("lang") ?? form.get("language_code");
    let languageCode: string | null = null;
    if (rawLang !== null) {
      if (typeof rawLang !== "string") {
        return badInput("lang must be a string.");
      }
      const trimmed = rawLang.trim();
      if (trimmed && trimmed.toLowerCase() !== "auto") {
        if (!isLangCode(trimmed)) {
          return badInput(`lang must be one of ${LANG_CODES.join(", ")}.`);
        }
        languageCode = trimmed;
      }
    }

    const keytermsResult = parseKeyterms(form.getAll("keyterms"));
    if (!keytermsResult.ok) {
      return badInput(keytermsResult.message);
    }

    // Keep audio in memory only; drop the buffer as soon as the request finishes.
    const bytes = new Uint8Array(await audio.arrayBuffer());
    const wavDuration = getWavDurationSeconds(bytes);
    if (wavDuration !== null && wavDuration > STT_MAX_SECONDS + 0.5) {
      return badInput(`Audio clip must be ${STT_MAX_SECONDS} seconds or shorter.`);
    }

    const outbound = new FormData();
    outbound.append(
      "file",
      new Blob([bytes], { type: cleanAudioMime(audio) }),
      audio.name || "clip.webm",
    );
    outbound.append("model", STT_MODEL);
    outbound.append("mode", "transcribe");
    if (languageCode) {
      outbound.append("language_code", languageCode);
    }
    if (keytermsResult.keyterms.length > 0) {
      outbound.append("keyterms", JSON.stringify(keytermsResult.keyterms));
    }

    const payload = await sarvamForm<SttResponse>("/speech-to-text", outbound, {
      timeoutMs: 12_500,
      retries: 1,
      deadlineAt: Date.now() + 27_000,
    });

    const transcript = typeof payload.transcript === "string" ? payload.transcript.trim() : "";
    const detected =
      typeof payload.language_code === "string" && payload.language_code.trim()
        ? payload.language_code.trim()
        : null;

    return Response.json({ transcript, languageCode: detected });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

