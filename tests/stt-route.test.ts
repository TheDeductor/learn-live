import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/speech/stt/route";
import { cleanAudioMime, getWavDurationSeconds, parseKeyterms, STT_MAX_BYTES } from "@/lib/speech";
import { mockFetch } from "./fixtures";

function makeWavBytes(seconds: number, rate = 8000): Uint8Array<ArrayBuffer> {
  const dataBytes = Math.floor(rate * seconds) * 2;
  const buf = new ArrayBuffer(44 + Math.min(dataBytes, 32));
  const view = new DataView(buf);
  const writeTag = (offset: number, s: string) => {
    for (let i = 0; i < 4; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeTag(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeTag(8, "WAVE");
  writeTag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, "data");
  view.setUint32(40, dataBytes, true);
  return new Uint8Array(buf);
}

function postForm(form: FormData) {
  return POST(new Request("http://localhost/api/speech/stt", { method: "POST", body: form }));
}

describe("lib/speech STT helpers", () => {
  it("reads WAV duration from header and ignores non-WAV bytes", () => {
    expect(getWavDurationSeconds(makeWavBytes(12))).toBeCloseTo(12, 2);
    expect(getWavDurationSeconds(makeWavBytes(32))).toBeCloseTo(32, 2);
    expect(getWavDurationSeconds(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it("strips codec suffixes from MIME types for Sarvam STT", () => {
    expect(cleanAudioMime(new File([new Uint8Array([1])], "a.webm", { type: "audio/webm;codecs=opus" }))).toBe("audio/webm");
    expect(cleanAudioMime(new File([new Uint8Array([1])], "a.webm", { type: "video/webm;codecs=vp8,opus" }))).toBe("audio/webm");
    expect(cleanAudioMime(new File([new Uint8Array([1])], "a.ogg", { type: "audio/ogg;codecs=opus" }))).toBe("audio/ogg");
    expect(cleanAudioMime(new File([new Uint8Array([1])], "a.m4a", { type: "application/octet-stream" }))).toBe("audio/mp4");
  });

  it("parses JSON, repeated, and comma-separated keyterms with deduplication", () => {
    expect(parseKeyterms(['["chlorophyll", "stomata", "chlorophyll"]'])).toEqual({
      ok: true,
      keyterms: ["chlorophyll", "stomata"],
    });
    expect(parseKeyterms(["photosynthesis, carbon dioxide,  "])).toEqual({
      ok: true,
      keyterms: ["photosynthesis", "carbon dioxide"],
    });
    expect(parseKeyterms(["New Delhi", "Sarvam"])).toEqual({
      ok: true,
      keyterms: ["New Delhi", "Sarvam"],
    });
  });

  it("rejects malformed, oversized, or >50 keyterms", () => {
    expect(parseKeyterms(["[not json"]).ok).toBe(false);
    expect(parseKeyterms(['["ok", 42]']).ok).toBe(false);
    expect(parseKeyterms(["a".repeat(65)]).ok).toBe(false);
    expect(parseKeyterms([JSON.stringify(Array.from({ length: 51 }, (_, i) => `t${i}`))]).ok).toBe(
      false,
    );
  });
});

describe("POST /api/speech/stt", () => {
  it("forwards multipart audio to Saaras v4 in transcribe mode and returns transcript", async () => {
    const fn = mockFetch([{ body: { transcript: "  Plant ko sunlight chahiye  ", language_code: "hi-IN" } }]);
    const form = new FormData();
    form.append("audio", new File([makeWavBytes(3)], "clip.wav", { type: "audio/wav" }));
    form.append("lang", "hi-IN");
    form.append("keyterms", JSON.stringify(["chlorophyll", "photosynthesis", "chlorophyll"]));

    const res = await postForm(form);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      transcript: "Plant ko sunlight chahiye",
      languageCode: "hi-IN",
    });

    expect(fn.mock.calls[0][0]).toBe("https://api.sarvam.ai/speech-to-text");
    const init = fn.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["api-subscription-key"]).toBe("test-key");
    expect(headers["Content-Type"]).toBeUndefined();

    const outbound = init.body as FormData;
    expect(outbound.get("model")).toBe("saaras:v4");
    expect(outbound.get("mode")).toBe("transcribe");
    expect(outbound.get("language_code")).toBe("hi-IN");
    expect(outbound.get("keyterms")).toBe(JSON.stringify(["chlorophyll", "photosynthesis"]));
    expect(outbound.get("file")).toBeInstanceOf(Blob);
  });

  it("omits language_code for auto-detect and omits keyterms when absent", async () => {
    const fn = mockFetch([{ body: { transcript: "Hello", language_code: "en-IN" } }]);
    const form = new FormData();
    form.append("audio", new File([new Uint8Array([1, 2, 3, 4])], "voice.webm", { type: "video/webm" }));
    form.append("lang", "auto");

    const res = await postForm(form);
    expect(res.status).toBe(200);
    const outbound = (fn.mock.calls[0][1] as RequestInit).body as FormData;
    expect(outbound.get("language_code")).toBeNull();
    expect(outbound.get("keyterms")).toBeNull();
    expect((outbound.get("file") as Blob).type).toBe("audio/webm");
  });

  it("accepts generic octet-stream when filename has a supported audio extension", async () => {
    mockFetch([{ body: { transcript: "Test" } }]);
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array([1, 2, 3, 4])], "note.m4a", { type: "application/octet-stream" }),
    );
    const res = await postForm(form);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ transcript: "Test", languageCode: null });
  });

  it("rejects invalid inputs before calling Sarvam", async () => {
    const fn = mockFetch([]);

    const missing = new FormData();
    expect((await postForm(missing)).status).toBe(400);

    const empty = new FormData();
    empty.append("audio", new File([], "empty.wav", { type: "audio/wav" }));
    expect((await postForm(empty)).status).toBe(400);

    const badType = new FormData();
    badType.append("audio", new File(["hello"], "doc.pdf", { type: "application/pdf" }));
    expect((await postForm(badType)).status).toBe(400);

    const tooLongDuration = new FormData();
    tooLongDuration.append("audio", new File([new Uint8Array([1, 2, 3])], "clip.webm", { type: "audio/webm" }));
    tooLongDuration.append("durationSeconds", "31");
    expect((await postForm(tooLongDuration)).status).toBe(400);

    const tooLongWav = new FormData();
    tooLongWav.append("audio", new File([makeWavBytes(32)], "long.wav", { type: "audio/wav" }));
    expect((await postForm(tooLongWav)).status).toBe(400);

    const badLang = new FormData();
    badLang.append("audio", new File([makeWavBytes(2)], "clip.wav", { type: "audio/wav" }));
    badLang.append("lang", "fr-FR");
    expect((await postForm(badLang)).status).toBe(400);

    const badKeyterms = new FormData();
    badKeyterms.append("audio", new File([makeWavBytes(2)], "clip.wav", { type: "audio/wav" }));
    badKeyterms.append("keyterms", "{oops");
    expect((await postForm(badKeyterms)).status).toBe(400);

    const tooBig = new FormData();
    tooBig.append(
      "audio",
      new File([new Uint8Array(STT_MAX_BYTES + 1)], "huge.webm", { type: "audio/webm" }),
    );
    expect((await postForm(tooBig)).status).toBe(400);

    expect(fn).not.toHaveBeenCalled();
  });

  it("maps 402 credits error from Sarvam", async () => {
    mockFetch([{ status: 402, body: {} }]);
    const form = new FormData();
    form.append("audio", new File([makeWavBytes(1)], "clip.wav", { type: "audio/wav" }));
    const res = await postForm(form);
    expect(res.status).toBe(402);
  });
});

