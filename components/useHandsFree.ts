"use client";

import { useEffect, useRef, useState } from "react";
import { isEcho, loudness, SpeechGate, toWav } from "@/lib/gate";
import type { LangCode } from "@/lib/langs";
import { errorKeyFor, type ErrorKey } from "@/lib/strings";

export type HandsState = "off" | "ready" | "hearing" | "reading";

type Options = {
  on: boolean;
  /** The microphone stays open but nothing is acted on. */
  paused: boolean;
  teacherTalking: boolean;
  lang: LangCode;
  keyterms: string[];
  /** What the teacher is saying, to tell it apart from the student. Empty when silent. */
  spoken: string;
  onStart: () => void;
  onWords: (text: string) => void;
  /** It was only a noise, or the words were not clear. */
  onNothing: () => void;
  /** The microphone could not be used, so hands-free has to be switched off. */
  onFail: (key: ErrorKey) => void;
  onSaaras: () => void;
};

const BLOCK = 1024;
/** Sound kept from before the gate opened, so the first word is whole. */
const BEFORE_S = 0.6;

const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${BLOCK}); this.n = 0; }
  process([input]) {
    const ch = input[0];
    if (ch) for (const s of ch) {
      this.buf[this.n++] = s;
      if (this.n === ${BLOCK}) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
});`;

async function wordsOf(wav: ArrayBuffer, seconds: number, lang: LangCode, keyterms: string[]): Promise<string> {
  const form = new FormData();
  form.append("audio", new Blob([wav], { type: "audio/wav" }), "clip.wav");
  form.append("lang", lang);
  form.append("durationSeconds", String(Math.min(30, seconds)));
  if (keyterms.length) form.append("keyterms", JSON.stringify(keyterms));
  const res = await fetch("/api/speech/stt", { method: "POST", body: form });
  const data = (await res.json().catch(() => null)) as { transcript?: string; error?: { code?: string } } | null;
  if (!res.ok) throw new Error(errorKeyFor(data?.error?.code, "voiceText"));
  return (data?.transcript ?? "").trim();
}

/** Keeps the microphone open, notices when the student talks, and hands over the words. */
export function useHandsFree(options: Options): HandsState {
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const [state, setState] = useState<HandsState>("off");
  const { on } = options;

  useEffect(() => {
    if (!on) return;
    let closed = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    const gate = new SpeechGate();
    let kept: Float32Array[] = [];
    let reading = false;
    let spokenOver = "";

    const finish = async (chunks: Float32Array[], rate: number) => {
      reading = true;
      setState("reading");
      let text = "";
      try {
        const seconds = chunks.reduce((n, c) => n + c.length, 0) / rate;
        text = await wordsOf(toWav(chunks, rate), seconds, latest.current.lang, latest.current.keyterms);
        if (!closed) latest.current.onSaaras();
      } catch {
        // Treated as not heard: the lesson goes on and the student can say it again.
      }
      reading = false;
      if (closed) return;
      setState("ready");
      if (text && isEcho(text, spokenOver)) {
        gate.mistaken();
        latest.current.onNothing();
      } else if (text) latest.current.onWords(text);
      else latest.current.onNothing();
    };

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (closed) return stream.getTracks().forEach((track) => track.stop());
        context = new AudioContext();
        const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
        await context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
        if (closed) return;
        const rate = context.sampleRate;
        const ms = (BLOCK / rate) * 1000;
        const before = Math.ceil((BEFORE_S * rate) / BLOCK);
        const tap = new AudioWorkletNode(context, "tap", { numberOfOutputs: 0 });
        tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
          if (closed) return;
          if (latest.current.paused || reading) {
            if (gate.open) setState("ready");
            gate.reset();
            kept = [];
            return;
          }
          kept.push(e.data);
          const heard = gate.push(loudness(e.data), ms, latest.current.teacherTalking);
          if (heard === "start") {
            setState("hearing");
            spokenOver = latest.current.spoken;
            latest.current.onStart();
          } else if (heard === "stop") {
            const said = kept;
            kept = [];
            void finish(said, rate);
          } else if (!gate.open && kept.length > before) kept.shift();
        };
        context.createMediaStreamSource(stream).connect(tap);
        await context.resume();
        setState("ready");
      } catch (err) {
        if (closed) return;
        const name = err instanceof Error ? err.name : "";
        latest.current.onFail(name === "NotAllowedError" ? "micBlocked" : name === "NotFoundError" ? "micMissing" : "micFailed");
      }
    })();

    return () => {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (context && context.state !== "closed") void context.close();
      setState("off");
    };
  }, [on]);

  return state;
}
