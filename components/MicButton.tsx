"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LangCode } from "@/lib/langs";
import {
  audioFilenameForMime,
  formatSeconds,
  MAX_RECORD_SECONDS,
  pickAudioMimeType,
} from "@/lib/voice";
import styles from "./MicButton.module.css";

type Props = {
  lang: LangCode;
  consent: boolean;
  onRequireConsent: () => void;
  keyterms?: string[];
  disabled?: boolean;
  idleLabel?: string;
  /** Called with true as recording starts, so other sound can stop, and false when it ends. */
  onListen?: (listening: boolean) => void;
  onTranscript: (text: string) => void;
  onSaarasUsed: () => void;
  onError: (message: string | null) => void;
};

type MicState = "idle" | "recording" | "transcribing";

function MicIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  );
}

export default function MicButton({
  lang,
  consent,
  onRequireConsent,
  keyterms,
  disabled = false,
  idleLabel = "Tap to speak",
  onListen,
  onTranscript,
  onSaarasUsed,
  onError,
}: Props) {
  const [micState, setMicState] = useState<MicState>("idle");
  const [elapsed, setElapsed] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const discardRef = useRef(false);
  const mountedRef = useRef(true);
  const onListenRef = useRef(onListen);

  useEffect(() => {
    onListenRef.current = onListen;
  }, [onListen]);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const releaseStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      discardRef.current = true;
      stopTimer();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore stop errors during unmount.
        }
      }
      if (recorderRef.current) onListenRef.current?.(false);
      recorderRef.current = null;
      releaseStream();
    };
  }, [releaseStream, stopTimer]);

  const stopRecording = useCallback(() => {
    stopTimer();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        releaseStream();
        if (mountedRef.current) setMicState("idle");
      }
    } else {
      releaseStream();
      if (mountedRef.current) setMicState("idle");
    }
  }, [releaseStream, stopTimer]);

  async function uploadAudio(blob: Blob, durationSeconds: number, mime: string) {
    if (!mountedRef.current) return;
    setMicState("transcribing");
    onError(null);

    try {
      const form = new FormData();
      form.append("audio", blob, audioFilenameForMime(mime));
      form.append("lang", lang);
      form.append("durationSeconds", String(Math.min(MAX_RECORD_SECONDS, Math.max(0.2, durationSeconds))));
      if (keyterms && keyterms.length > 0) {
        form.append("keyterms", JSON.stringify(keyterms));
      }

      const res = await fetch("/api/speech/stt", { method: "POST", body: form });
      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        // Non-JSON response handled below.
      }
      if (!mountedRef.current) return;

      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? (data as { error?: { message?: string } }).error?.message
            : undefined;
        onError(message || "Could not turn your voice into text. You can type your answer instead.");
        setMicState("idle");
        return;
      }

      onSaarasUsed();
      const transcript =
        data && typeof data === "object" && "transcript" in data
          ? String((data as { transcript?: unknown }).transcript ?? "").trim()
          : "";

      if (!transcript) {
        onError("Could not hear words clearly. Try speaking closer or type your answer.");
      } else {
        onTranscript(transcript);
      }
    } catch {
      if (mountedRef.current) {
        onError("Could not reach the server. You can type your answer instead.");
      }
    } finally {
      if (mountedRef.current) {
        setMicState("idle");
        setElapsed(0);
      }
    }
  }

  async function startRecording() {
    if (disabled || micState !== "idle") return;
    if (!consent) {
      onRequireConsent();
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      onError("This browser cannot record audio. You can type your answer instead.");
      return;
    }

    onError(null);
    discardRef.current = false;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (!mountedRef.current) return;
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        onError("Microphone permission was blocked. Allow it or type your answer.");
      } else if (name === "NotFoundError") {
        onError("No microphone found. You can type your answer instead.");
      } else {
        onError("Could not open the microphone. You can type your answer instead.");
      }
      return;
    }

    if (!mountedRef.current) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    streamRef.current = stream;
    const preferredMime = pickAudioMimeType((m) => MediaRecorder.isTypeSupported(m));
    let recorder: MediaRecorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        releaseStream();
        if (mountedRef.current) {
          onError("Could not start voice recording in this browser. You can type your answer instead.");
        }
        return;
      }
    }

    chunksRef.current = [];
    startedAtRef.current = Date.now();
    recorderRef.current = recorder;

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };

    recorder.onstop = () => {
      stopTimer();
      releaseStream();
      recorderRef.current = null;
      if (mountedRef.current) onListenRef.current?.(false);
      const durationSeconds = (Date.now() - startedAtRef.current) / 1000;
      const rawMime = recorder.mimeType || preferredMime || "audio/webm";
      const mime = rawMime.split(";")[0].trim().toLowerCase() || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: mime });
      chunksRef.current = [];

      if (discardRef.current) return;
      if (blob.size === 0) {
        if (mountedRef.current) {
          onError("Nothing was recorded. Try again or type your answer.");
          setMicState("idle");
          setElapsed(0);
        }
        return;
      }
      void uploadAudio(blob, durationSeconds, mime);
    };

    recorder.onerror = () => {
      stopTimer();
      releaseStream();
      recorderRef.current = null;
      if (mountedRef.current) {
        onListenRef.current?.(false);
        onError("Recording stopped unexpectedly. Try again or type your answer.");
        setMicState("idle");
        setElapsed(0);
      }
    };

    onListenRef.current?.(true);
    recorder.start();
    setElapsed(0);
    setMicState("recording");

    timerRef.current = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAtRef.current) / 1000);
      if (secs >= MAX_RECORD_SECONDS) {
        setElapsed(MAX_RECORD_SECONDS);
        stopRecording();
      } else {
        setElapsed(secs);
      }
    }, 250);
  }

  function handleClick() {
    if (micState === "recording") stopRecording();
    else void startRecording();
  }

  const isRecording = micState === "recording";
  const isBusy = micState === "transcribing";

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={isRecording ? `${styles.micBtn} ${styles.micBtnRecording}` : styles.micBtn}
        onClick={handleClick}
        disabled={disabled || isBusy}
        aria-pressed={isRecording}
      >
        {isRecording ? <StopIcon /> : <MicIcon />}
        <span>
          {isRecording
            ? `Stop ${formatSeconds(elapsed)} / ${formatSeconds(MAX_RECORD_SECONDS)}`
            : isBusy
              ? "Turning voice into text..."
              : idleLabel}
        </span>
      </button>
      {isRecording && (
        <span className={styles.counter} aria-live="polite">
          <span className={styles.dot} aria-hidden="true" />
          Listening
        </span>
      )}
    </div>
  );
}

