"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import Board, { type BoardDrawing } from "./Board";
import MicButton from "./MicButton";
import {
  DOC_MAX_BYTES,
  DOC_POLL_INTERVAL_MS,
  DOC_POLL_TIMEOUT_MS,
} from "@/lib/document";
import { LANGS, type LangCode } from "@/lib/langs";
import type { LessonPlan, Verdict } from "@/lib/types";
import {
  base64ToAudioUrl,
  extractKeytermsFromPlan,
  stepCaptionAt,
  stepFallbackMs,
} from "@/lib/voice";
import styles from "./LessonApp.module.css";

const SESSION_KEY = "whiteboard-teacher:session:v1";
const TTS_CLIENT_CACHE_MAX = 50;
const COMBINED_INPUT_MAX = 4000;

const PRODUCTS = [
  { key: "docai", label: "Document AI" },
  { key: "deepseek", label: "DeepSeek" },
  { key: "sarvam105b", label: "Sarvam 105B" },
  { key: "saaras", label: "Saaras" },
  { key: "bulbul", label: "Bulbul" },
  { key: "prism", label: "Prism" },
] as const;

type ProductKey = (typeof PRODUCTS)[number]["key"];

const EMPTY_LIT: Record<ProductKey, boolean> = {
  docai: false,
  deepseek: false,
  sarvam105b: false,
  saaras: false,
  bulbul: false,
  prism: false,
};

const CLASSES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

type Phase =
  | "start"
  | "planning"
  | "notice"
  | "collect"
  | "judging"
  | "drawing"
  | "drawFailed"
  | "board"
  | "check"
  | "done";

type DrawResponse =
  | { ok: true; fallback: false; svg: string; steps: { step: number; caption: string; fix: boolean }[] }
  | { ok: false; fallback: true; captions: string[] };

type JudgeResponse = {
  verdict: Verdict;
  misconceptionId: string | null;
  confidence: number;
  degraded?: boolean;
};
type ChatResponse = { reply: string };
type TtsResponse = { audioBase64: string; mime?: string };
type AudioState = "idle" | "loading" | "playing" | "ended" | "fallback" | "blocked";

type SavedLessonState = {
  classLevel: number;
  lang: LangCode;
  topic: string;
  phase: Phase;
  plan: LessonPlan | null;
  teacherLine: string | null;
  answersSoFar: string[];
  probeCount: number;
  verdict: Verdict | null;
  misconceptionId: string | null;
  drawing: BoardDrawing | null;
  step: number;
  outcome: "correct" | "wrong" | null;
  recap: string | null;
  lit: Record<ProductKey, boolean>;
  pageText: string | null;
  docPageCount: number;
  docTruncated: boolean;
};

function settlePhase(phase: Phase, hasPlan: boolean): Phase {
  if (phase === "planning") return "start";
  if (phase === "judging" || phase === "drawing") return hasPlan ? "collect" : "start";
  return phase;
}

function clearSavedLesson() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage unavailability.
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON: keep the friendly default below.
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data
        ? (data as { error?: { message?: string } }).error?.message
        : undefined;
    throw new Error(message || "The teacher could not answer. Please try again.");
  }
  return data as T;
}

function messageOf(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Something went wrong. Please try again.";
}

function CheckIcon() {
  return (
    <svg className={styles.check} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M3 8.5 L6.5 12 L13 4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function LessonApp() {
  const [classLevel, setClassLevel] = useState(7);
  const [lang, setLang] = useState<LangCode>("hi-IN");
  const [topic, setTopic] = useState("");
  const [phase, setPhase] = useState<Phase>("start");
  const [plan, setPlan] = useState<LessonPlan | null>(null);
  const [teacherLine, setTeacherLine] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [answersSoFar, setAnswersSoFar] = useState<string[]>([]);
  const [probeCount, setProbeCount] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [misconceptionId, setMisconceptionId] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<BoardDrawing | null>(null);
  const [step, setStep] = useState(1);
  const [outcome, setOutcome] = useState<"correct" | "wrong" | null>(null);
  const [recap, setRecap] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lit, setLit] = useState<Record<ProductKey, boolean>>({ ...EMPTY_LIT });
  const [consent, setConsent] = useState(false);
  const [consentWarn, setConsentWarn] = useState(false);
  const [voiceOn, setVoiceOn] = useState(false);
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [replayNonce, setReplayNonce] = useState(0);
  const [pageText, setPageText] = useState<string | null>(null);
  const [docPageCount, setDocPageCount] = useState(0);
  const [docTruncated, setDocTruncated] = useState(false);
  const [docReading, setDocReading] = useState(false);
  const [docElapsed, setDocElapsed] = useState(0);
  const [docError, setDocError] = useState<string | null>(null);

  const topicRef = useRef<HTMLTextAreaElement>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docRunRef = useRef(0);
  const docPollTimerRef = useRef<number | null>(null);
  const docElapsedTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsInFlightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const runId = useRef(0);
  const sessionReadyRef = useRef(false);

  const light = useCallback((key: ProductKey) => {
    setLit((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const stopStepPlayback = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    const audio = audioRef.current;
    if (audio) {
      audio.onplaying = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
      } catch {
        // Ignore pause errors.
      }
      audioRef.current = null;
    }
  }, []);

  const fetchTtsAudio = useCallback(
    (text: string, myRun: number): Promise<string | null> => {
      const trimmed = text.trim();
      if (!trimmed) return Promise.resolve(null);
      const cacheKey = `${lang}|${trimmed}`;
      const cached = ttsCacheRef.current.get(cacheKey);
      if (cached) {
        ttsCacheRef.current.delete(cacheKey);
        ttsCacheRef.current.set(cacheKey, cached);
        if (runId.current === myRun) light("bulbul");
        return Promise.resolve(cached);
      }
      const inFlight = ttsInFlightRef.current.get(cacheKey);
      if (inFlight) return inFlight;

      const promise = (async () => {
        try {
          const res = await fetch("/api/speech/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: trimmed, lang }),
          });
          if (!res.ok) return null;
          const data = (await res.json()) as Partial<TtsResponse>;
          if (typeof data.audioBase64 !== "string" || !data.audioBase64) return null;
          const url = base64ToAudioUrl(data.audioBase64, data.mime || "audio/wav");
          if (ttsCacheRef.current.has(cacheKey)) ttsCacheRef.current.delete(cacheKey);
          ttsCacheRef.current.set(cacheKey, url);
          while (ttsCacheRef.current.size > TTS_CLIENT_CACHE_MAX) {
            const oldest = ttsCacheRef.current.keys().next().value;
            if (oldest === undefined) break;
            ttsCacheRef.current.delete(oldest);
          }
          if (runId.current === myRun) light("bulbul");
          return url;
        } catch {
          return null;
        } finally {
          ttsInFlightRef.current.delete(cacheKey);
        }
      })();

      ttsInFlightRef.current.set(cacheKey, promise);
      return promise;
    },
    [lang, light],
  );

  const stopDocPolling = useCallback(() => {
    docRunRef.current += 1;
    if (docPollTimerRef.current !== null) {
      window.clearTimeout(docPollTimerRef.current);
      docPollTimerRef.current = null;
    }
    if (docElapsedTimerRef.current !== null) {
      window.clearInterval(docElapsedTimerRef.current);
      docElapsedTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const s = JSON.parse(raw) as Partial<SavedLessonState>;
          if (typeof s.classLevel === "number" && s.classLevel >= 1 && s.classLevel <= 12) {
            setClassLevel(s.classLevel);
          }
          if (typeof s.lang === "string" && LANGS.some((l) => l.code === s.lang)) {
            setLang(s.lang as LangCode);
          }
          if (typeof s.topic === "string") setTopic(s.topic);
          const restoredPlan = s.plan ?? null;
          setPlan(restoredPlan);
          if (typeof s.phase === "string") {
            setPhase(settlePhase(s.phase as Phase, Boolean(restoredPlan)));
          }
          setTeacherLine(typeof s.teacherLine === "string" ? s.teacherLine : null);
          if (Array.isArray(s.answersSoFar)) setAnswersSoFar(s.answersSoFar);
          if (typeof s.probeCount === "number") setProbeCount(s.probeCount);
          setVerdict(s.verdict ?? null);
          setMisconceptionId(typeof s.misconceptionId === "string" ? s.misconceptionId : null);
          setDrawing(s.drawing ?? null);
          if (typeof s.step === "number" && s.step >= 1) setStep(s.step);
          setOutcome(s.outcome === "correct" || s.outcome === "wrong" ? s.outcome : null);
          setRecap(typeof s.recap === "string" ? s.recap : null);
          if (s.lit && typeof s.lit === "object") setLit({ ...EMPTY_LIT, ...s.lit });
          setPageText(typeof s.pageText === "string" ? s.pageText : null);
          setDocPageCount(typeof s.docPageCount === "number" ? s.docPageCount : 0);
          setDocTruncated(Boolean(s.docTruncated));
        }
      } catch {
        clearSavedLesson();
      } finally {
        sessionReadyRef.current = true;
      }
    });

    return () => {
      cancelled = true;
      stopDocPolling();
    };
  }, [stopDocPolling]);

  useEffect(() => {
    if (!sessionReadyRef.current) return;
    if (phase === "start" && !topic.trim() && !pageText) {
      clearSavedLesson();
      return;
    }
    const payload: SavedLessonState = {
      classLevel,
      lang,
      topic,
      phase,
      plan,
      teacherLine,
      answersSoFar,
      probeCount,
      verdict,
      misconceptionId,
      drawing,
      step,
      outcome,
      recap,
      lit,
      pageText,
      docPageCount,
      docTruncated,
    };
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors on large SVG drawings.
    }
  }, [
    classLevel,
    lang,
    topic,
    phase,
    plan,
    teacherLine,
    answersSoFar,
    probeCount,
    verdict,
    misconceptionId,
    drawing,
    step,
    outcome,
    recap,
    lit,
    pageText,
    docPageCount,
    docTruncated,
  ]);

  const resetLesson = useCallback(
    (keepTopic = false) => {
      runId.current += 1;
      stopStepPlayback();
      stopDocPolling();
      setPhase("start");
      setPlan(null);
      setTeacherLine(null);
      setAnswer("");
      setAnswersSoFar([]);
      setProbeCount(0);
      setVerdict(null);
      setMisconceptionId(null);
      setDrawing(null);
      setStep(1);
      setOutcome(null);
      setRecap(null);
      setError(null);
      setAudioState("idle");
      setConsentWarn(false);
      setDocReading(false);
      setDocElapsed(0);
      setDocError(null);
      if (keepTopic) {
        const hasPage = (pageText ?? "").trim().length >= 2;
        setLit({ ...EMPTY_LIT, docai: hasPage });
      } else {
        setPageText(null);
        setDocPageCount(0);
        setDocTruncated(false);
        setLit({ ...EMPTY_LIT });
        setTopic("");
        clearSavedLesson();
      }
      window.setTimeout(() => topicRef.current?.focus(), 0);
    },
    [pageText, stopDocPolling, stopStepPlayback],
  );

  const totalSteps = drawing ? (drawing.kind === "svg" ? drawing.steps.length : drawing.captions.length) : 0;
  const lastAnswer = answersSoFar[answersSoFar.length - 1] ?? "";
  const keyterms = extractKeytermsFromPlan(plan);

  useEffect(() => {
    // Only request/play TTS audio when the user opts in via the Voice toggle.
    if (phase !== "board" || !drawing || totalSteps === 0 || !voiceOn) return;

    let cancelled = false;
    const myRun = runId.current;
    const currentStep = step;
    const caption = stepCaptionAt(drawing, currentStep);
    const nextCaption = currentStep < totalSteps ? stepCaptionAt(drawing, currentStep + 1) : "";

    const scheduleAdvance = () => {
      if (cancelled || currentStep >= totalSteps) return;
      fallbackTimerRef.current = window.setTimeout(() => {
        fallbackTimerRef.current = null;
        if (cancelled) return;
        setStep((s) => (s === currentStep ? s + 1 : s));
      }, stepFallbackMs(caption));
    };

    if (!caption.trim()) {
      scheduleAdvance();
      return () => {
        cancelled = true;
        stopStepPlayback();
      };
    }

    // Prefetch the next step's audio while the current step plays.
    if (nextCaption.trim()) {
      void fetchTtsAudio(nextCaption, myRun);
    }

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setAudioState("loading");

      const url = await fetchTtsAudio(caption, myRun);
      if (cancelled) return;
      if (!url) {
        setAudioState("fallback");
        scheduleAdvance();
        return;
      }

      const audio = new Audio(url);
      audioRef.current = audio;

      audio.onplaying = () => {
        if (!cancelled) setAudioState("playing");
      };
      audio.onended = () => {
        if (cancelled) return;
        setAudioState("ended");
        if (currentStep < totalSteps) {
          setStep((s) => (s === currentStep ? s + 1 : s));
        }
      };
      audio.onerror = () => {
        if (cancelled) return;
        setAudioState("fallback");
        scheduleAdvance();
      };

      try {
        await audio.play();
      } catch {
        if (cancelled) return;
        setAudioState("blocked");
        scheduleAdvance();
      }
    })();

    return () => {
      cancelled = true;
      stopStepPlayback();
    };
  }, [phase, step, drawing, totalSteps, voiceOn, replayNonce, fetchTtsAudio, stopStepPlayback]);

  function requireConsent() {
    setConsentWarn(true);
    setError("Tick the parent/guardian consent box below before recording your voice.");
    window.setTimeout(() => consentRef.current?.focus(), 0);
  }

  function handleConsentChange(checked: boolean) {
    setConsent(checked);
    if (checked) {
      setConsentWarn(false);
      setError((prev) =>
        prev === "Tick the parent/guardian consent box below before recording your voice."
          ? null
          : prev,
      );
    }
  }

  function handleReplay() {
    if (phase !== "board") return;
    if (!voiceOn) setVoiceOn(true);
    setReplayNonce((n) => n + 1);
  }

  function handleToggleVoice() {
    setVoiceOn((on) => {
      if (on) {
        stopStepPlayback();
        setAudioState("idle");
      }
      return !on;
    });
  }

  function appendTranscript(target: "topic" | "answer", text: string) {
    if (target === "topic") {
      setTopic((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      window.setTimeout(() => topicRef.current?.focus(), 0);
    } else {
      setAnswer((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      window.setTimeout(() => answerRef.current?.focus(), 0);
    }
  }

  function cancelDocRead() {
    stopDocPolling();
    setDocReading(false);
    setDocElapsed(0);
  }

  function removePageText() {
    stopDocPolling();
    setPageText(null);
    setDocPageCount(0);
    setDocTruncated(false);
    setDocError(null);
    setLit((prev) => ({ ...prev, docai: false }));
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size === 0) {
      setDocError("That file is empty. Pick a PDF or photo, or paste the text above.");
      return;
    }
    if (file.size > DOC_MAX_BYTES) {
      setDocError("That file is over 10 MB. Pick a smaller page or paste the text above.");
      return;
    }

    stopDocPolling();
    const myDocRun = docRunRef.current;
    const startedAt = Date.now();
    setDocError(null);
    setPageText(null);
    setDocPageCount(0);
    setDocTruncated(false);
    setDocElapsed(0);
    setDocReading(true);

    docElapsedTimerRef.current = window.setInterval(() => {
      if (docRunRef.current === myDocRun) {
        setDocElapsed(Math.floor((Date.now() - startedAt) / 1000));
      }
    }, 1000);

    try {
      const form = new FormData();
      form.append("file", file);
      form.append("lang", lang);

      const startRes = await fetch("/api/document", { method: "POST", body: form });
      const startData = (await startRes.json().catch(() => null)) as {
        jobId?: string;
        error?: { message?: string };
      } | null;
      if (docRunRef.current !== myDocRun) return;
      if (!startRes.ok || !startData?.jobId) {
        throw new Error(
          startData?.error?.message ||
            "Could not upload this page. You can paste the text in the box above instead.",
        );
      }

      const jobId = startData.jobId;
      const poll = async () => {
        if (docRunRef.current !== myDocRun) return;
        if (Date.now() - startedAt >= DOC_POLL_TIMEOUT_MS) {
          stopDocPolling();
          setDocReading(false);
          setDocError("Reading took too long. You can paste the page text in the box above instead.");
          return;
        }

        try {
          const statusRes = await fetch(`/api/document?jobId=${encodeURIComponent(jobId)}`);
          const statusData = (await statusRes.json().catch(() => null)) as {
            status?: string;
            text?: string;
            pageCount?: number;
            truncated?: boolean;
            message?: string;
            error?: { message?: string };
          } | null;
          if (docRunRef.current !== myDocRun) return;

          if (!statusRes.ok) {
            throw new Error(
              statusData?.error?.message ||
                "Could not read this page. You can paste the text in the box above instead.",
            );
          }

          if (statusData?.status === "completed" && typeof statusData.text === "string") {
            stopDocPolling();
            setDocReading(false);
            setPageText(statusData.text);
            setDocPageCount(typeof statusData.pageCount === "number" ? statusData.pageCount : 1);
            setDocTruncated(Boolean(statusData.truncated));
            light("docai");
            return;
          }

          if (statusData?.status === "failed") {
            stopDocPolling();
            setDocReading(false);
            setDocError(
              statusData.message ||
                "Could not read this page. Try a clearer photo or paste the text above.",
            );
            return;
          }

          docPollTimerRef.current = window.setTimeout(poll, DOC_POLL_INTERVAL_MS);
        } catch (err) {
          if (docRunRef.current !== myDocRun) return;
          stopDocPolling();
          setDocReading(false);
          setDocError(messageOf(err));
        }
      };

      docPollTimerRef.current = window.setTimeout(poll, DOC_POLL_INTERVAL_MS);
    } catch (err) {
      if (docRunRef.current !== myDocRun) return;
      stopDocPolling();
      setDocReading(false);
      setDocError(messageOf(err));
    }
  }

  async function handleStart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (docReading) {
      setError("Wait for the page to finish reading, or click Cancel.");
      return;
    }
    const text = topic.trim();
    const page = (pageText ?? "").trim();
    if (text.length < 2 && page.length < 2) {
      setError("Type a topic, speak a doubt, or upload a textbook page first.");
      topicRef.current?.focus();
      return;
    }
    const rawCombined =
      text && page ? `${text}\n\nTextbook page:\n${page}` : page || text;
    const combinedInput = rawCombined.slice(0, COMBINED_INPUT_MAX);

    const myRun = ++runId.current;
    setError(null);
    setPhase("planning");
    setLit({ ...EMPTY_LIT, docai: page.length >= 2 });
    setPlan(null);
    setDrawing(null);
    setAnswersSoFar([]);
    setProbeCount(0);
    setTeacherLine(null);
    setVerdict(null);
    setMisconceptionId(null);
    setOutcome(null);
    setRecap(null);
    setAnswer("");
    setStep(1);

    try {
      const res = await postJson<{ plan: LessonPlan }>("/api/lesson", {
        mode: "plan",
        classLevel,
        lang,
        input: combinedInput,
      });
      if (runId.current !== myRun) return;
      light("deepseek");
      setPlan(res.plan);
      setTeacherLine(res.plan.ask_first);
      setPhase(res.plan.school_topic ? "collect" : "notice");
    } catch (err) {
      if (runId.current !== myRun) return;
      setError(messageOf(err));
      setPhase("start");
    }
  }

  async function runDraw(v: Verdict, misId: string | null, spoken: string[]) {
    if (!plan) return;
    const myRun = runId.current;
    setError(null);
    setPhase("drawing");
    setDrawing(null);
    setStep(1);
    setOutcome(null);
    setRecap(null);

    try {
      const res = await postJson<DrawResponse>("/api/lesson", {
        mode: "draw",
        classLevel,
        lang,
        plan,
        verdict: v,
        misconceptionId: misId,
        studentAnswer: spoken.join(" ").slice(0, 2000),
      });
      if (runId.current !== myRun) return;
      light("deepseek");
      setDrawing(
        res.ok
          ? { kind: "svg", svg: res.svg, steps: res.steps }
          : { kind: "text", captions: res.captions },
      );
      setPhase("board");
    } catch (err) {
      if (runId.current !== myRun) return;
      setError(messageOf(err));
      setPhase("drawFailed");
    }
  }

  async function sendAnswer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!plan) return;
    const text = answer.trim();
    if (!text) {
      setError("Write your answer first. A guess is fine too.");
      return;
    }
    const myRun = runId.current;
    setError(null);
    const allAnswers = [...answersSoFar, text];
    const combinedAnswer = allAnswers.join(" ").slice(0, 2000);
    setAnswersSoFar(allAnswers);
    setAnswer("");
    setPhase("judging");

    try {
      const judgement = await postJson<JudgeResponse>("/api/judge", {
        classLevel,
        lang,
        plan,
        studentAnswer: combinedAnswer,
      });
      if (runId.current !== myRun) return;
      if (!judgement.degraded) light("prism");

      if (judgement.verdict === "unclear" && probeCount < 1) {
        try {
          const probe = await postJson<ChatResponse>("/api/chat", {
            classLevel,
            lang,
            plan,
            messages: [
              {
                role: "user",
                content: `The student answered: "${combinedAnswer}". Ask one short, kind question that helps the student say more about their idea. Do not teach yet. Do not name any mistake. One sentence.`,
              },
            ],
          });
          if (runId.current !== myRun) return;
          light("sarvam105b");
          setTeacherLine(probe.reply);
          setProbeCount((c) => c + 1);
          setPhase("collect");
          return;
        } catch {
          if (runId.current !== myRun) return;
          // 105B is down: teach gently, without naming any mistake.
          setVerdict("unclear");
          setMisconceptionId(null);
          await runDraw("unclear", null, allAnswers);
          return;
        }
      }

      if (judgement.verdict === "misconception") {
        const mis = plan.common_misconceptions.find((m) => m.id === judgement.misconceptionId) ?? null;
        if (mis) {
          setVerdict("misconception");
          setMisconceptionId(mis.id);
          await runDraw("misconception", mis.id, allAnswers);
          return;
        }
        // No matching mistake in the plan: teach gently, do not accuse.
      }

      const safe: Verdict = judgement.verdict === "misconception" ? "unclear" : judgement.verdict;
      setVerdict(safe);
      setMisconceptionId(null);
      await runDraw(safe, null, allAnswers);
    } catch (err) {
      if (runId.current !== myRun) return;
      setError(messageOf(err));
      setAnswer(text);
      setPhase("collect");
    }
  }

  async function skipToTeach() {
    if (!plan) return;
    const typed = answer.trim();
    const spoken = typed
      ? [...answersSoFar, typed]
      : answersSoFar.length
        ? answersSoFar
        : ["I am not sure yet, please teach me."];
    setAnswersSoFar(spoken);
    setAnswer("");
    setVerdict("unclear");
    setMisconceptionId(null);
    await runDraw("unclear", null, spoken);
  }

  function prevStep() {
    if (phase === "board" && step > 1) setStep(step - 1);
  }

  function nextStep() {
    if (phase !== "board") return;
    if (step < totalSteps) setStep(step + 1);
    else goCheck();
  }

  function goCheck() {
    setError(null);
    setOutcome(null);
    setPhase("check");
  }

  function reviewBoard() {
    const target = drawing?.kind === "svg" ? drawing.steps.find((s) => s.fix)?.step ?? 1 : 1;
    setStep(target);
    setOutcome(null);
    setPhase("board");
  }

  async function chooseOption(index: number) {
    if (!plan || phase !== "check") return;
    const myRun = runId.current;
    const right = index === plan.check.correct_index;

    if (!right) {
      setOutcome("wrong");
      setPhase("done");
      return;
    }

    setOutcome("correct");
    setRecap(null);
    setPhase("done");

    try {
      const res = await postJson<ChatResponse>("/api/chat", {
        classLevel,
        lang,
        plan,
        messages: [
          {
            role: "user",
            content: `The student answered the check question correctly: "${plan.check.question}" -> "${plan.check.options[index]}". Give a two-line recap of the main idea in very simple words. Start with a kind word.`,
          },
        ],
      });
      if (runId.current !== myRun) return;
      light("sarvam105b");
      setRecap(res.reply);
    } catch {
      // The why line already explains the answer.
    }
  }

  // ---------- board sheet ----------

  let boardArea: ReactNode;
  if (drawing && (phase === "board" || phase === "check" || phase === "done")) {
    const audioStatus = !voiceOn
      ? "Voice off · click Listen to hear"
      : audioState === "loading"
        ? "Loading voice..."
        : audioState === "playing"
          ? "Speaking..."
          : audioState === "fallback"
            ? "Voice unavailable · reading timer"
            : audioState === "blocked"
              ? "Tap Replay to hear this step"
              : audioState === "ended" && step === totalSteps
                ? "Tap Check question when ready."
                : "";

    boardArea = (
      <div className={styles.boardWrap}>
        <Board drawing={drawing} step={step} lang={lang} />
        <div className={styles.boardControls}>
          {phase === "board" ? (
            <>
              <button type="button" className={styles.btnGhost} onClick={prevStep} disabled={step <= 1}>
                Back
              </button>
              <span className={styles.stepCount}>
                Step {step} of {totalSteps}
              </span>
              <button type="button" className={styles.btnPrimary} onClick={nextStep}>
                {step < totalSteps ? "Next" : "Check question"}
              </button>
            </>
          ) : (
            <span className={`${styles.stepCount} ${styles.stepCountSolo}`}>
              Step {step} of {totalSteps}
            </span>
          )}
        </div>
        {phase === "board" && (
          <div className={styles.audioBar}>
            <div className={styles.audioButtons}>
              <button
                type="button"
                className={voiceOn ? `${styles.btnSmall} ${styles.btnSmallOn}` : styles.btnSmall}
                onClick={handleToggleVoice}
                aria-pressed={voiceOn}
              >
                {voiceOn ? "Voice on" : "Listen"}
              </button>
              {voiceOn && (
                <button type="button" className={styles.btnSmall} onClick={handleReplay}>
                  Replay
                </button>
              )}
            </div>
            {audioStatus && (
              <span className={styles.audioStatus}>
                {audioStatus}
              </span>
            )}
          </div>
        )}
      </div>
    );
  } else if (phase === "drawFailed") {
    boardArea = (
      <div className={styles.emptyBoard}>
        <p className={styles.displayBig}>The pencil slipped.</p>
        <p className={styles.emptyHint}>The board could not load. The teacher can try once more.</p>
        {error && (
          <p className={styles.boardError} role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={() => runDraw(verdict ?? "unclear", misconceptionId, answersSoFar)}
        >
          Draw again
        </button>
      </div>
    );
  } else if (plan && phase !== "start" && phase !== "planning") {
    const hint =
      phase === "judging"
        ? "Checking your idea..."
        : phase === "drawing"
          ? "The teacher is drawing..."
          : phase === "notice"
            ? "Let's pick a school topic."
            : "The drawing comes after your answer.";
    boardArea = (
      <div className={styles.topicPage}>
        <p className={styles.topicLabel}>Today</p>
        <p className={styles.topicText}>{plan.topic}</p>
        <p className={styles.topicHint} aria-live="polite">
          {hint}
        </p>
      </div>
    );
  } else {
    boardArea = (
      <div className={styles.emptyBoard}>
        <p className={styles.displayBig}>
          {phase === "planning" ? "Opening the notebook..." : "What shall we draw today?"}
        </p>
        <p className={styles.emptyHint}>
          {phase === "planning"
            ? "Finding the best way to explain your topic."
            : "Type a topic or a doubt. We will sketch it step by step."}
        </p>
      </div>
    );
  }

  // ---------- teacher sheet ----------

  let panel: ReactNode = null;
  if (phase === "start") {
    panel = (
      <>
        <h2 className={styles.panelTitle}>Pick a topic</h2>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <form className={styles.form} onSubmit={handleStart}>
          <label className={styles.label} htmlFor="topic-input">
            Topic or doubt
          </label>
          <textarea
            id="topic-input"
            name="topic"
            ref={topicRef}
            className={styles.textarea}
            rows={2}
            maxLength={3000}
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              if (error === "Type a topic, speak a doubt, or upload a textbook page first.") {
                setError(null);
              }
            }}
            placeholder="Example: Why do plants need sunlight? Or paste text from a textbook page."
          />
          <p className={styles.hint}>Type, speak, paste textbook text, or upload a page below.</p>
          <div className={styles.docBox}>
            <input
              id="page-upload"
              name="pageUpload"
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/tiff,image/webp"
              hidden
              onChange={handleFileChange}
            />
            <div className={styles.docRow}>
              <button
                type="button"
                className={styles.btnSmall}
                disabled={docReading}
                onClick={() => fileInputRef.current?.click()}
              >
                {docReading ? `Reading page... ${docElapsed} s` : pageText ? "Replace page" : "Upload a page"}
              </button>
              {docReading ? (
                <button type="button" className={styles.btnSmall} onClick={cancelDocRead}>
                  Cancel
                </button>
              ) : (
                <span className={styles.docHint}>PDF or photo · max 10 MB</span>
              )}
            </div>
            {docError && (
              <p className={styles.docError} role="alert">
                {docError}
              </p>
            )}
            {pageText !== null && (
              <div className={styles.docPreview}>
                <div className={styles.docPreviewHead}>
                  <span className={styles.panelLabel}>
                    From your page{docPageCount > 1 ? ` (${docPageCount} pages)` : ""}
                  </span>
                  <button type="button" className={styles.docRemove} onClick={removePageText}>
                    Remove
                  </button>
                </div>
                <textarea
                  id="page-text"
                  name="pageText"
                  className={styles.docTextarea}
                  rows={4}
                  maxLength={3000}
                  value={pageText}
                  onChange={(e) => setPageText(e.target.value)}
                  aria-label="Text read from uploaded page"
                />
                {docTruncated && (
                  <p className={styles.docHint}>
                    Only the first {pageText.length} characters were kept to fit one lesson.
                  </p>
                )}
                {topic.trim() &&
                  pageText.trim() &&
                  topic.trim().length + pageText.trim().length + 16 > COMBINED_INPUT_MAX && (
                    <p className={styles.docHint}>
                      Your topic and page together exceed {COMBINED_INPUT_MAX} characters, so the end will be trimmed.
                    </p>
                  )}
              </div>
            )}
          </div>
          <label className={consentWarn ? `${styles.consent} ${styles.consentWarn}` : styles.consent}>
            <input
              id="voice-consent"
              name="voiceConsent"
              ref={consentRef}
              type="checkbox"
              className={styles.consentBox}
              checked={consent}
              onChange={(e) => handleConsentChange(e.target.checked)}
            />
            <span>For a student under 18: my parent or guardian knows and agrees to voice recording.</span>
          </label>
          <div className={styles.actions}>
            <MicButton
              lang={lang}
              consent={consent}
              onRequireConsent={requireConsent}
              idleLabel="Speak topic"
              onTranscript={(text) => appendTranscript("topic", text)}
              onSaarasUsed={() => light("saaras")}
              onError={setError}
            />
            <button type="submit" className={styles.btnPrimary}>
              Start lesson
            </button>
          </div>
        </form>
      </>
    );
  } else if (phase === "planning") {
    panel = (
      <>
        <h2 className={styles.panelTitle}>Planning the lesson...</h2>
        <p className={styles.note}>The teacher will ask what you already know.</p>
      </>
    );
  } else if (phase === "notice") {
    panel = (
      <>
        <p className={styles.panelLabel}>Teacher</p>
        <p className={styles.speech} aria-live="polite">
          {teacherLine}
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.btnPrimary} onClick={() => resetLesson(true)}>
            Change topic
          </button>
        </div>
      </>
    );
  } else if (phase === "collect") {
    panel = (
      <>
        <p className={styles.panelLabel}>Teacher</p>
        <p className={styles.speech} aria-live="polite">
          {teacherLine}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <form className={styles.form} onSubmit={sendAnswer}>
          <label className={styles.label} htmlFor="answer-input">
            Your answer
          </label>
          <textarea
            id="answer-input"
            name="answer"
            ref={answerRef}
            className={styles.textarea}
            rows={4}
            maxLength={1500}
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value);
              if (error === "Write your answer first. A guess is fine too.") {
                setError(null);
              }
            }}
            placeholder="Write what you think, or speak and edit your words here."
          />
          <p className={styles.hint}>Even a guess is fine. Spoken words appear here so you can edit them first.</p>
          {!consent && (
            <label className={consentWarn ? `${styles.consent} ${styles.consentWarn}` : styles.consent}>
              <input
                id="voice-consent"
                name="voiceConsent"
                ref={consentRef}
                type="checkbox"
                className={styles.consentBox}
                checked={consent}
                onChange={(e) => handleConsentChange(e.target.checked)}
              />
              <span>For a student under 18: my parent or guardian knows and agrees to voice recording.</span>
            </label>
          )}
          <div className={styles.actions}>
            <MicButton
              lang={lang}
              consent={consent}
              onRequireConsent={requireConsent}
              keyterms={keyterms}
              idleLabel="Speak answer"
              onTranscript={(text) => appendTranscript("answer", text)}
              onSaarasUsed={() => light("saaras")}
              onError={setError}
            />
            <button type="submit" className={styles.btnPrimary}>
              Send answer
            </button>
            <button type="button" className={styles.btnGhost} onClick={skipToTeach}>
              Just teach me
            </button>
          </div>
        </form>
      </>
    );
  } else if (phase === "judging") {
    panel = (
      <>
        <h2 className={styles.panelTitle}>Checking your idea...</h2>
        <p className={styles.note}>Just a moment.</p>
      </>
    );
  } else if (phase === "drawing" || phase === "drawFailed") {
    panel = (
      <>
        <p className={styles.panelLabel}>You said</p>
        <p className={styles.quoteSpeech}>{lastAnswer}</p>
      </>
    );
  } else if (phase === "board") {
    panel = (
      <>
        {verdict === "misconception" ? (
          <div className={`${styles.verdict} ${styles.verdictFix}`}>
            <h2 className={styles.verdictTitle}>Let&apos;s fix one idea.</h2>
            <p className={styles.verdictQuote}>You said: &ldquo;{lastAnswer}&rdquo;</p>
            <p className={styles.verdictNote}>Watch the red step on the board. We will fix it together.</p>
          </div>
        ) : verdict === "correct" ? (
          <div className={styles.verdict}>
            <h2 className={styles.verdictTitle}>You got the idea!</h2>
            <p className={styles.verdictNote}>Let&apos;s draw it on the board to be sure.</p>
          </div>
        ) : verdict === "partial" ? (
          <div className={styles.verdict}>
            <h2 className={styles.verdictTitle}>Good start.</h2>
            <p className={styles.verdictNote}>Let&apos;s add the missing idea.</p>
          </div>
        ) : (
          <div className={styles.verdict}>
            <h2 className={styles.verdictTitle}>Let&apos;s look at this idea together.</h2>
            <p className={styles.verdictNote}>Watch each step on the board.</p>
          </div>
        )}
        <p className={styles.hint}>Use Back and Next under the board. Tap Check question on the last step.</p>
      </>
    );
  } else if (phase === "check" && plan) {
    panel = (
      <>
        <h2 className={styles.question}>{plan.check.question}</h2>
        <p className={styles.panelLabel}>Choose one answer</p>
        <div className={styles.options}>
          {plan.check.options.map((opt, i) => (
            <button key={`${opt}-${i}`} type="button" className={styles.option} onClick={() => chooseOption(i)}>
              {String.fromCharCode(65 + i)}. {opt}
            </button>
          ))}
        </div>
      </>
    );
  } else if (phase === "done" && plan) {
    panel =
      outcome === "correct" ? (
        <>
          <h2 className={styles.resultOk}>Yes, that&apos;s right!</h2>
          <p className={styles.why}>{plan.check.why}</p>
          <div className={styles.recap}>
            <p className={styles.recapLabel}>Quick recap</p>
            <p className={styles.recapText}>{recap ?? "Writing a quick recap..."}</p>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.btnPrimary} onClick={() => resetLesson(false)}>
              Try another topic
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className={styles.resultNo}>Not quite.</h2>
          <p className={styles.note}>Look at the board once more, then try the question again.</p>
          <div className={styles.actions}>
            <button type="button" className={styles.btnPrimary} onClick={reviewBoard}>
              Look at the board again
            </button>
            <button type="button" className={styles.btnGhost} onClick={goCheck}>
              Try the question again
            </button>
          </div>
        </>
      );
  }

  const lessonActive = phase !== "start";

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <div>
          <h1 className={styles.brandTitle}>Whiteboard Teacher</h1>
          <p className={styles.tagline}>Draw your doubt, see the idea.</p>
        </div>
        <div className={styles.controls}>
          <label className={styles.field} htmlFor="class-select">
            <span className={styles.fieldLabel}>Class</span>
            <select
              id="class-select"
              name="classLevel"
              className={styles.select}
              value={classLevel}
              disabled={phase !== "start"}
              onChange={(e) => setClassLevel(Number(e.target.value))}
            >
              {CLASSES.map((n) => (
                <option key={n} value={n}>
                  Class {n}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field} htmlFor="lang-select">
            <span className={styles.fieldLabel}>Language</span>
            <select
              id="lang-select"
              name="lang"
              className={styles.select}
              value={lang}
              disabled={phase !== "start"}
              onChange={(e) => setLang(e.target.value as LangCode)}
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={voiceOn ? `${styles.voiceToggle} ${styles.voiceToggleOn}` : styles.voiceToggle}
            onClick={handleToggleVoice}
            aria-pressed={voiceOn}
            title="Turn teacher voice on or off (saves credits when off)"
          >
            {voiceOn ? "Voice: On" : "Voice: Off"}
          </button>
          {lessonActive && (
            <button type="button" className={styles.btnGhost} onClick={() => resetLesson(false)}>
              New lesson
            </button>
          )}
        </div>
      </header>

      <div className={styles.strip} role="status" aria-label="Sarvam products used in this lesson">
        <span className={styles.stripLabel}>Used in this lesson</span>
        <ul className={styles.tags}>
          {PRODUCTS.map((p) => (
            <li key={p.key} className={lit[p.key] ? `${styles.tag} ${styles.tagOn}` : styles.tag}>
              {lit[p.key] && <CheckIcon />}
              {p.label}
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.grid}>
        <section className={styles.sheet} aria-label="Whiteboard">
          {boardArea}
        </section>
        <section className={styles.sheet} aria-label="Teacher">
          <div className={styles.panel}>{panel}</div>
        </section>
      </div>
    </main>
  );
}
