import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/speech/tts/route";
import { LANG_CODES } from "@/lib/langs";
import { clearTtsCache, TTS_MAX_CHARS, TTS_VOICES } from "@/lib/speech";
import { callBody, mockFetch } from "./fixtures";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/speech/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  clearTtsCache();
});

describe("POST /api/speech/tts", () => {
  it("calls Bulbul v4-flash with the verified female voice and caches normalized text", async () => {
    const fn = mockFetch([{ body: { audios: ["UklGRgAA"] } }]);
    const payload = { text: "नमस्ते, यह एक छोटा परीक्षण है।", lang: "hi-IN" };

    const first = await post(payload);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      audioBase64: "UklGRgAA",
      mime: "audio/mpeg",
      cached: false,
    });

    expect(fn.mock.calls[0][0]).toBe("https://api.sarvam.ai/text-to-speech");
    expect(callBody(fn, 0)).toEqual({
      text: "नमस्ते, यह एक छोटा परीक्षण है।",
      language_code: "hi-IN",
      speaker: "ishita_hi_edtech",
      model: "bulbul:v4-flash",
      pace: 0.95,
      output_audio_codec: "mp3",
    });

    // Extra whitespace normalizes to the same cache key and saves credits.
    const second = await post({ text: "  नमस्ते,   यह एक\nछोटा परीक्षण है।  ", lang: "hi-IN" });
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      audioBase64: "UklGRgAA",
      mime: "audio/mpeg",
      cached: true,
    });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("maps each supported language to its female v4-flash persona", async () => {
    const fn = mockFetch(LANG_CODES.map((_, i) => ({ body: { audios: [`AUDIO_${i}`] } })));
    for (let i = 0; i < LANG_CODES.length; i++) {
      const lang = LANG_CODES[i];
      const res = await post({ text: "Short line.", lang });
      expect(res.status).toBe(200);
      expect(callBody(fn, i).model).toBe("bulbul:v4-flash");
      expect(callBody(fn, i).speaker).toBe(TTS_VOICES[lang]);
    }
  });

  it("supports explicit valid persona override, custom pace, and separate cache keys", async () => {
    const fn = mockFetch([
      { body: { audios: ["AAA="] } },
      { body: { audios: ["BBB="] } },
    ]);

    const r1 = await post({
      text: "Hello",
      lang: "en-IN",
      speaker: "Meenakshi_TA_Narration",
      pace: 1.0,
    });
    expect(r1.status).toBe(200);
    expect(await r1.json()).toEqual({ audioBase64: "AAA=", mime: "audio/mpeg", cached: false });
    expect(callBody(fn, 0).speaker).toBe("meenakshi_ta_narration");
    expect(callBody(fn, 0).pace).toBe(1.0);

    const r2 = await post({ text: "Hello", lang: "en-IN", pace: 1.0 });
    expect(r2.status).toBe(200);
    expect(await r2.json()).toEqual({ audioBase64: "BBB=", mime: "audio/mpeg", cached: false });
    expect(callBody(fn, 1).speaker).toBe("aparna_en_edtech");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("rejects bad inputs and oversized text above the 450-char cap before calling Sarvam", async () => {
    expect(TTS_MAX_CHARS).toBe(450);
    const fn = mockFetch([]);
    const cases = [
      { text: "", lang: "hi-IN" },
      { text: "   ", lang: "hi-IN" },
      { text: "a".repeat(TTS_MAX_CHARS + 1), lang: "hi-IN" },
      { text: "Hi", lang: "ja-JP" },
      { text: "Hi", lang: "hi-IN", speaker: "ishita" },
      { text: "Hi", lang: "hi-IN", speaker: "unknown_voice" },
      { text: "Hi", lang: "hi-IN", pace: 0.2 },
      { text: "Hi", lang: "hi-IN", pace: 2.5 },
      { text: "Hi", lang: "hi-IN", pace: "fast" },
    ];
    for (const c of cases) {
      const res = await post(c);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("BAD_INPUT");
    }

    const badJson = await POST(
      new Request("http://localhost/api/speech/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad",
      }),
    );
    expect(badJson.status).toBe(400);
    expect(fn).not.toHaveBeenCalled();
  });

  it("converts maths, LaTeX, and minus symbols into everyday classroom speech before TTS and caching", async () => {
    const fn = mockFetch([{ body: { audios: ["MATH_WAV"] } }]);
    const r1 = await post({ text: "हल करें: $5 - 3 = 2$ और $\\frac{1}{2}$", lang: "hi-IN" });
    expect(r1.status).toBe(200);
    expect(callBody(fn, 0).text).toBe("हल करें: 5 माइनस 3 बराबर 2 और 1 बटा 2");

    // Plain equivalent hits the same cache entry.
    const r2 = await post({ text: "हल करें: 5 - 3 = 2 और 1/2", lang: "hi-IN" });
    expect(r2.status).toBe(200);
    expect((await r2.json()).cached).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("returns 502 when Sarvam omits audio", async () => {
    mockFetch([{ body: { audios: [] } }]);
    const res = await post({ text: "Hello", lang: "en-IN" });
    expect(res.status).toBe(502);
  });

  it("retries on 503 and maps 402", async () => {
    const fn = mockFetch([
      { status: 503, body: {} },
      { body: { audios: ["RETRY_OK"] } },
    ]);
    const ok = await post({ text: "Retry test", lang: "en-IN" });
    expect(ok.status).toBe(200);
    expect((await ok.json()).audioBase64).toBe("RETRY_OK");
    expect(fn).toHaveBeenCalledTimes(2);

    mockFetch([{ status: 402, body: {} }]);
    const noCredits = await post({ text: "Credits test", lang: "en-IN" });
    expect(noCredits.status).toBe(402);
  });
});
