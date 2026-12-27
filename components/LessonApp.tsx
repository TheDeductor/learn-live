"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import Board, { type BoardDrawing } from "./Board";
import Classroom, { DeskThings, WallClock } from "./Classroom";
import Handwriting from "./Handwriting";
import HeroSketch from "./HeroSketch";
import ScoreStars from "./ScoreStars";
import SoundMenu, { DEFAULT_PREFS, type SoundPrefs } from "./SoundMenu";
import WipeBoard from "./WipeBoard";
import { bandForClass, paceForClass, type BandId } from "@/lib/bands";
import MicButton from "./MicButton";
import BoardHead from "./BoardHead";
import StickyNote from "./StickyNote";
import Teacher, { type TeacherMood } from "./Teacher";
import {
  DOC_MAX_BYTES,
  DOC_POLL_INTERVAL_MS,
  DOC_POLL_TIMEOUT_MS,
} from "@/lib/document";
import { examplesFor, EXAMPLES_SHOWN } from "@/lib/examples";
import { addLesson, loadLessons, saveLessons, type PastLesson } from "@/lib/history";
import { LANGS, type LangCode } from "@/lib/langs";
import { speakWith } from "@/lib/mouth";
import { playSound, setSounds } from "@/lib/sounds";
import { fitSubject, isSubject, SUBJECTS, subjectsForClass, type SubjectId } from "@/lib/subjects";
import type { LessonPlan, Verdict, CheckQuestion } from "@/lib/types";
import {
  base64ToAudioUrl,
  extractKeytermsFromPlan,
  stepCaptionAt,
  stepFallbackMs,
  wordAt,
} from "@/lib/voice";
import styles from "./LessonApp.module.css";

const SESSION_KEY = "whiteboard-teacher:session:v1";
const SOUND_KEY = "whiteboard-teacher:sound";
const STUDENT_KEY = "whiteboard-teacher:student";
const SLOW_RATE = 0.8;
const TTS_CLIENT_CACHE_MAX = 50;
const TTS_MAX_CHARS = 300;
const NEXT_STEP_PAUSE_MS = 700;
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
  | "done"
  | "quiz";

const STAGES = ["Your doubt", "Your idea", "The drawing", "Quick check"];

const STAGE_OF: Record<Phase, number> = {
  start: 0,
  planning: 0,
  notice: 0,
  collect: 1,
  judging: 1,
  drawing: 2,
  drawFailed: 2,
  board: 2,
  check: 3,
  done: 3,
  quiz: 3,
};

/** What the class choice changes, shown beside it. */
const CLASS_NOTE: Record<BandId, string> = {
  primary: "Short steps, easy words and a slower voice",
  middle: "Everyday examples, with new words explained",
  senior: "Exact terms, formulas and an exam-style question",
};

type Doubt = { q: string; a: string };

/** Common follow-ups, one tap away. */
const QUICK_DOUBTS = ["Explain it in easier words", "Give me an example", "Why does this happen?"];

type Quiz = { questions: CheckQuestion[]; at: number; picks: number[] };

/** Said aloud after a wrong answer, in the lesson language. */
const TRY_AGAIN: Record<LangCode, string> = {
  "hi-IN": "कोई बात नहीं। बोर्ड को एक बार फिर देखते हैं।",
  "te-IN": "పర్వాలేదు. బోర్డును మరోసారి చూద్దాం.",
  "ta-IN": "பரவாயில்லை. பலகையை மீண்டும் ஒருமுறை பார்ப்போம்.",
  "en-IN": "That's okay. Let's look at the board once more.",
};

type DrawResponse =
  | { ok: true; fallback: false; svg: string; wide?: string; steps: { step: number; caption: string; fix: boolean }[] }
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
  levelNow: number | null;
  classLevel: number;
  subject: SubjectId | null;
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
  if (phase === "quiz") return "done";
  return phase;
}

function savePref(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The choice then lasts only for this visit.
  }
}

/** Young readers hear the choices too, when they fit in one clip. */
function questionAloud(q: CheckQuestion | undefined, classLevel: number): string {
  if (!q) return "";
  const full = `${q.question} ${q.options.join(". ")}.`;
  return classLevel <= 5 && full.length <= TTS_MAX_CHARS ? full : q.question;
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

function PageIcon() {
  return (
    <svg className={styles.speaker} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M6 3.2 L14.6 3 L19 7.6 L18.8 20.8 L5.6 21 Z M14.4 3.4 L14.6 8 L18.8 7.8 M12.1 18 V11.8 M9.4 14.2 L12.1 11.4 L14.9 14.1" />
    </svg>
  );
}

function NextIcon() {
  return (
    <svg className={`${styles.speaker} ${styles.nextIcon}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3.5 12.6 C9 11.4 14 12.4 20 11.9 M14 5.8 C16 8.4 18 10.2 20.4 11.8 C18 13.6 16 15.6 14.6 18.4" />
    </svg>
  );
}

function ReplayIcon() {
  return (
    <svg className={styles.speaker} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d="M5 12a7 7 0 1 0 2.2-5.1M4.5 4.5v4h4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Markers and the eraser resting on the ledge. */
function TrayPens() {
  return (
    <svg className={styles.pens} viewBox="0 0 430 24" aria-hidden="true" focusable="false">
      {(["--blue", "--red", "--green"] as const).map((color, i) => (
        <g key={color} transform={`translate(${2 + i * 104 + (i === 1 ? 6 : 0)} ${i === 2 ? 1 : 0}) rotate(${[0, -1.2, 0.8][i]} 46 16)`}>
          <ellipse cx="47" cy="23" rx="46" ry="1.6" fill="#1c2733" opacity="0.22" />
          <rect x="31" y="9.5" width="56" height="13" rx="2" fill="#fbfcfd" stroke="#8b99a2" strokeWidth="0.8" />
          <rect x="60" y="9.5" width="17" height="13" fill={`var(${color})`} />
          <rect x="86" y="10.5" width="5" height="11" rx="1.5" fill={`var(${color})`} />
          <rect x="2" y="8.5" width="31" height="15" rx="3.5" fill={`var(${color})`} />
          <path d="M6 7.4 H27 V10 H6 Z" fill={`var(${color})`} />
          <path d="M5 12 H31 M36 12 H57" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />
        </g>
      ))}
      <ellipse cx="376" cy="23" rx="41" ry="1.6" fill="#1c2733" opacity="0.22" />
      <path d="M338 5 C338 2 340 1 343 1 H409 C412 1 414 2 414 5 V14 H338 Z" fill="#2f4756" />
      <path d="M344 4.5 H408" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity="0.35" />
      <rect x="337" y="13" width="78" height="10" rx="1.5" fill="#e7eaea" />
      <path d="M340 21.5 H412" stroke="#3b5fae" strokeWidth="2.4" opacity="0.4" />
    </svg>
  );
}

/** Waiting state: a marker line draws itself while the teacher works. */
function Writing({ topic, title, note }: { topic?: string; title: string; note?: string }) {
  return (
    <div className={styles.written} role="status">
      {topic && <p className={styles.writtenTopic}>{topic}</p>}
      <p className={styles.writtenMain}>
        <Handwriting text={title} />
      </p>
      <svg className={styles.stroke} viewBox="0 0 240 24" aria-hidden="true" focusable="false">
        <path d="M4 14 C 30 4, 44 22, 68 13 S 108 4, 130 13 S 176 21, 196 12 S 226 9, 236 12" pathLength="1" />
      </svg>
      {note && <p className={styles.hint}>{note}</p>}
    </div>
  );
}

export default function LessonApp() {
  const [myClass, setMyClass] = useState(7);
  // Set only while a topic is being taught again at another level.
  const [levelNow, setLevelNow] = useState<number | null>(null);
  const classLevel = levelNow ?? myClass;
  /** The subject picked on the start screen. Null lets the teacher work it out. */
  const [mySubject, setMySubject] = useState<SubjectId | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const [doubt, setDoubt] = useState("");
  const [doubts, setDoubts] = useState<Doubt[]>([]);
  const [wrongPicks, setWrongPicks] = useState<number[]>([]);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const askedRef = useRef<string[]>([]);
  /** Questions being written while the student reads the result. */
  const quizReadyRef = useRef<Promise<{ questions: CheckQuestion[] } | null> | null>(null);
  const threadEndRef = useRef<HTMLLIElement>(null);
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
  const [prefs, setPrefs] = useState<SoundPrefs>(DEFAULT_PREFS);
  const voiceOn = prefs.voice;
  /** Read inside running clips, so changing a setting does not restart the voice. */
  const prefsRef = useRef(prefs);
  const [listening, setListening] = useState(false);
  const [lessons, setLessons] = useState<PastLesson[]>([]);
  const [notesView, setNotesView] = useState<"ideas" | "lessons">("ideas");
  const [notesPage, setNotesPage] = useState(0);
  const [wordNow, setWordNow] = useState<number | null>(null);
  const [whySaid, setWhySaid] = useState(false);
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
  const boardRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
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
    setAudioState("idle");
    setWordNow(null);
  }, []);

  useEffect(() => {
    prefsRef.current = prefs;
    setSounds(prefs.effects);
    if (audioRef.current) audioRef.current.playbackRate = prefs.slow ? SLOW_RATE : 1;
  }, [prefs]);

  /** Mark each word as the clip reaches it. Stops when the clip is replaced or stopped. */
  const followWords = useCallback((audio: HTMLAudioElement, text: string) => {
    speakWith(audio);
    const tick = () => {
      if (audioRef.current !== audio) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setWordNow(audio.ended ? null : wordAt(text, audio.currentTime / audio.duration));
      }
      if (!audio.ended) window.requestAnimationFrame(tick);
    };
    tick();
  }, []);

  const fetchTtsAudio = useCallback(
    (text: string, myRun: number): Promise<string | null> => {
      // An arrow in an equation is a short pause when spoken.
      const trimmed = text.replace(/→/g, ",").trim().slice(0, TTS_MAX_CHARS);
      if (!trimmed) return Promise.resolve(null);
      const pace = paceForClass(classLevel);
      const cacheKey = `${lang}|${pace}|${trimmed}`;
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
            body: JSON.stringify({ text: trimmed, lang, pace }),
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
    [classLevel, lang, light],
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
        setLessons(loadLessons());
        const sound = JSON.parse(window.localStorage.getItem(SOUND_KEY) ?? "null") as Partial<SoundPrefs> | null;
        if (sound) {
          const pick = (key: keyof SoundPrefs) => (typeof sound[key] === "boolean" ? sound[key] : DEFAULT_PREFS[key]);
          setPrefs({ voice: pick("voice"), slow: pick("slow"), auto: pick("auto"), effects: pick("effects") });
        }
        const student = JSON.parse(window.localStorage.getItem(STUDENT_KEY) ?? "null") as { classLevel?: unknown; lang?: unknown; subject?: unknown } | null;
        if (student) {
          if (CLASSES.includes(student.classLevel as number)) setMyClass(student.classLevel as number);
          const known = LANGS.find((l) => l.code === student.lang);
          if (known) setLang(known.code);
          if (isSubject(student.subject)) setMySubject(student.subject);
        }
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        if (raw) {
          const s = JSON.parse(raw) as Partial<SavedLessonState>;
          if (typeof s.classLevel === "number" && s.classLevel >= 1 && s.classLevel <= 12) {
            setMyClass(s.classLevel);
          }
          if (s.subject === null || isSubject(s.subject)) setMySubject(s.subject);
          if (typeof s.levelNow === "number" && s.levelNow >= 1 && s.levelNow <= 12) setLevelNow(s.levelNow);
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
      classLevel: myClass,
      subject: mySubject,
      levelNow,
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
    myClass,
    mySubject,
    levelNow,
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

  const closeAsk = useCallback(() => {
    setAskOpen(false);
    setDoubt("");
  }, []);

  /** Clears what belongs to one lesson: the conversation, the quiz and the wrong tries. */
  const clearPractice = useCallback(() => {
    closeAsk();
    setAsking(false);
    setDoubts([]);
    setWrongPicks([]);
    setQuiz(null);
    setQuizLoading(false);
    askedRef.current = [];
    quizReadyRef.current = null;
  }, [closeAsk]);

  const resetLesson = useCallback(
    (keepTopic = false) => {
      runId.current += 1;
      stopStepPlayback();
      stopDocPolling();
      clearPractice();
      setLevelNow(null);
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
    [clearPractice, pageText, stopDocPolling, stopStepPlayback],
  );

  const totalSteps = drawing ? (drawing.kind === "svg" ? drawing.steps.length : drawing.captions.length) : 0;
  const lastAnswer = answersSoFar[answersSoFar.length - 1] ?? "";
  const keyterms = extractKeytermsFromPlan(plan);

  useEffect(() => {
    // No speech is requested while the Voice switch is off, or while the student asks a doubt.
    if (askOpen) return;
    if (phase !== "board" || !drawing || totalSteps === 0 || !voiceOn) return;

    let cancelled = false;
    const myRun = runId.current;
    const currentStep = step;
    const caption = stepCaptionAt(drawing, currentStep);
    const nextCaption = currentStep < totalSteps ? stepCaptionAt(drawing, currentStep + 1) : "";

    const scheduleAdvance = () => {
      if (cancelled || currentStep >= totalSteps || !prefsRef.current.auto) return;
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
      audio.playbackRate = prefsRef.current.slow ? SLOW_RATE : 1;
      audioRef.current = audio;

      audio.onplaying = () => {
        if (cancelled) return;
        setAudioState("playing");
        followWords(audio, caption);
      };
      audio.onended = () => {
        if (cancelled) return;
        setAudioState("ended");
        setWordNow(null);
        // The student moves on when ready, unless all steps were asked to play.
        if (currentStep < totalSteps && prefsRef.current.auto) {
          fallbackTimerRef.current = window.setTimeout(() => {
            fallbackTimerRef.current = null;
            setStep((s) => (s === currentStep ? s + 1 : s));
          }, NEXT_STEP_PAUSE_MS);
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
      }
    })();

    return () => {
      cancelled = true;
      stopStepPlayback();
    };
  }, [phase, step, drawing, totalSteps, voiceOn, askOpen, replayNonce, fetchTtsAudio, followWords, stopStepPlayback]);

  // Everything the teacher says outside the drawing: the opening question, the check and the result.
  let spokenLine = "";
  const quizNow = quiz?.questions[quiz.at];
  const quizPick = quiz?.picks[quiz.at];
  if (askOpen) spokenLine = doubts[doubts.length - 1]?.a ?? "";
  else if (phase === "quiz") spokenLine = (quizPick === undefined ? questionAloud(quizNow, classLevel) : quizNow?.why) ?? "";
  else if (phase === "collect" || phase === "notice") spokenLine = teacherLine ?? "";
  else if (phase === "check") spokenLine = questionAloud(plan?.check, classLevel);
  else if (phase === "done" && outcome === "wrong") spokenLine = TRY_AGAIN[lang];
  else if (phase === "done") spokenLine = (whySaid ? recap : plan?.check.why) ?? "";

  useEffect(() => {
    if (!voiceOn || !spokenLine.trim()) return;
    let cancelled = false;
    const myRun = runId.current;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setAudioState("loading");
      const url = await fetchTtsAudio(spokenLine, myRun);
      if (cancelled) return;
      if (!url) {
        setAudioState("fallback");
        setWhySaid(true);
        return;
      }
      const audio = new Audio(url);
      audio.playbackRate = prefsRef.current.slow ? SLOW_RATE : 1;
      audioRef.current = audio;
      audio.onplaying = () => {
        if (cancelled) return;
        setAudioState("playing");
        followWords(audio, spokenLine);
      };
      audio.onended = () => {
        if (cancelled) return;
        setAudioState("ended");
        setWordNow(null);
        // The recap follows the reason, never on top of it.
        setWhySaid(true);
      };
      audio.onerror = () => {
        if (!cancelled) setAudioState("fallback");
      };
      try {
        await audio.play();
      } catch {
        if (!cancelled) setAudioState("blocked");
      }
    })();

    return () => {
      cancelled = true;
      stopStepPlayback();
    };
  }, [phase, spokenLine, voiceOn, replayNonce, fetchTtsAudio, followWords, stopStepPlayback]);

  // Arrow keys move through the drawing.
  useEffect(() => {
    if (phase !== "board") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") setStep((s) => Math.min(s + 1, totalSteps));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(s - 1, 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, totalSteps]);

  function requireConsent() {
    setConsentWarn(true);
    setError(null);
    window.setTimeout(() => consentRef.current?.focus(), 0);
  }

  function handleConsentChange(checked: boolean) {
    setConsent(checked);
    if (checked) setConsentWarn(false);
  }

  function handleReplay() {
    setReplayNonce((n) => n + 1);
  }

  function changePrefs(next: SoundPrefs) {
    if (!next.voice) stopStepPlayback();
    setPrefs(next);
    savePref(SOUND_KEY, next);
  }

  function changeStudent(change: Partial<{ classLevel: number; lang: LangCode; subject: SubjectId | null }>) {
    const next = { classLevel: myClass, lang, subject: mySubject, ...change };
    next.subject = fitSubject(next.subject, next.classLevel);
    setMyClass(next.classLevel);
    setLang(next.lang);
    setMySubject(next.subject);
    setNotesPage(0);
    savePref(STUDENT_KEY, next);
  }

  function handleListen(on: boolean) {
    setListening(on);
    if (on) stopStepPlayback();
  }

  /** Keeps this lesson on the device. The student's own answers are left out. */
  function keepLesson(extra: Partial<Pick<PastLesson, "recap" | "score">> = {}) {
    if (!plan || !drawing) return;
    const lesson: PastLesson = { topic: topic.trim() || plan.topic, classLevel, lang, plan, drawing, recap: null, score: null, ...extra };
    const next = addLesson(loadLessons(), lesson);
    saveLessons(next);
    setLessons(next);
  }

  function openLesson(l: PastLesson) {
    runId.current += 1;
    stopStepPlayback();
    stopDocPolling();
    clearPractice();
    setError(null);
    setDocError(null);
    setPageText(null);
    setLang(l.lang);
    setLevelNow(l.classLevel === myClass ? null : l.classLevel);
    setTopic(l.topic);
    setPlan(l.plan);
    setTeacherLine(null);
    setAnswersSoFar([]);
    setProbeCount(0);
    setVerdict("unclear");
    setMisconceptionId(null);
    setDrawing(l.drawing);
    setOutcome(null);
    setRecap(l.recap);
    setLit({ ...EMPTY_LIT });
    setStep(1);
    setPhase("board");
  }

  function forgetLessons() {
    saveLessons([]);
    setLessons([]);
    setNotesView("ideas");
    setNotesPage(0);
  }

  function appendTranscript(target: "topic" | "answer" | "doubt", text: string) {
    if (target === "doubt") {
      setDoubt((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      return;
    }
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
    setError(null);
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

  function handleStart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void startLesson(null);
  }

  /** `level` teaches this topic at another class, without changing the student's own class. */
  async function startLesson(level: number | null) {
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
    setConsentWarn(false);
    clearPractice();
    setLevelNow(level);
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
        classLevel: level ?? myClass,
        subject: mySubject,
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
          ? { kind: "svg", svg: res.svg, wide: res.wide, steps: res.steps }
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

  function submitDoubt(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendDoubt(doubt);
  }

  async function sendDoubt(text: string) {
    const q = text.trim();
    if (!plan || asking) return;
    if (!q) {
      setError("Write your question first.");
      return;
    }
    const myRun = runId.current;
    setError(null);
    setAsking(true);
    const onBoard = drawing ? stepCaptionAt(drawing, step) : "";
    try {
      const res = await postJson<ChatResponse>("/api/chat", {
        classLevel,
        lang,
        plan,
        messages: [
          ...doubts.slice(-2).flatMap((d) => [
            { role: "user", content: d.q },
            { role: "assistant", content: d.a },
          ]),
          { role: "user", content: `The board now shows: "${onBoard}"\nMy question: ${q}` },
        ],
      });
      if (runId.current !== myRun) return;
      light("sarvam105b");
      setDoubts((all) => [...all, { q, a: res.reply }]);
      setDoubt("");
    } catch (err) {
      if (runId.current === myRun) setError(messageOf(err));
    } finally {
      if (runId.current === myRun) setAsking(false);
    }
  }

  function fetchQuiz(): Promise<{ questions: CheckQuestion[] }> {
    return postJson<{ questions: CheckQuestion[] }>("/api/quiz", { classLevel, lang, plan, asked: askedRef.current });
  }

  async function startQuiz() {
    if (!plan || quizLoading) return;
    const myRun = runId.current;
    setError(null);
    closeAsk();
    setQuizLoading(true);
    try {
      const ready = quizReadyRef.current;
      quizReadyRef.current = null;
      const res = (await ready) ?? (await fetchQuiz());
      if (runId.current !== myRun) return;
      askedRef.current.push(...res.questions.map((q) => q.question));
      setQuiz({ questions: res.questions, at: 0, picks: [] });
      setPhase("quiz");
    } catch (err) {
      if (runId.current === myRun) setError(messageOf(err));
    } finally {
      if (runId.current === myRun) setQuizLoading(false);
    }
  }

  function pickQuiz(index: number) {
    if (quizNow && quizPick === undefined) playSound(index === quizNow.correct_index ? "right" : "again");
    setQuiz((q) => (q && q.picks[q.at] === undefined ? { ...q, picks: [...q.picks, index] } : q));
  }

  function nextQuiz() {
    if (quiz && quiz.at + 1 === quiz.questions.length) {
      const right = quiz.picks.filter((pick, i) => pick === quiz.questions[i].correct_index).length;
      keepLesson({ recap, score: { right, total: quiz.questions.length } });
      if (right > 0) playSound("finish");
    }
    setQuiz((q) => (q ? { ...q, at: q.at + 1 } : q));
  }

  function goCheck() {
    closeAsk();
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
    playSound(right ? "right" : "again");
    keepLesson();

    if (!right) {
      setWrongPicks((all) => [...all, index]);
      setOutcome("wrong");
      setPhase("done");
      return;
    }

    setOutcome("correct");
    setWhySaid(false);
    quizReadyRef.current = fetchQuiz().catch(() => null);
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
      keepLesson({ recap: res.reply });
    } catch {
      // The why line already explains the answer.
    }
  }

  // The newest reply stays in view.
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [doubts.length, asking]);

  // Panel and board stack on small screens: bring the part that changed into view.
  useEffect(() => {
    if (phase === "start" || !window.matchMedia("(max-width: 900px)").matches) return;
    const target = phase === "check" || phase === "done" || phase === "quiz" ? panelRef.current : boardRef.current;
    target?.scrollIntoView({ block: "start" });
  }, [phase]);

  // ---------- shared pieces ----------

  const errorLine = error && (
    <p className={styles.error} role="alert">
      {error}
    </p>
  );

  // Asked only when the student first reaches for the microphone.
  const consentLine = (consentWarn || consent) && (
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
      <span>
        {consentWarn && <strong>Tick this box, then tap the microphone again. </strong>}
        {consentWarn ? "For a student under 18: my parent or guardian knows and agrees to voice recording." : "Voice recording allowed"}
      </span>
    </label>
  );

  // ---------- board: the teacher writes here ----------

  // The voice has finished this step, so the next button asks for a tap.
  const stepHeard = phase === "board" && !askOpen && voiceOn && (audioState === "ended" || audioState === "fallback");

  let surface: ReactNode;
  let tray: ReactNode = null;

  if (phase === "start") {
    const tooLong =
      topic.trim() &&
      pageText?.trim() &&
      topic.trim().length + pageText.trim().length + 16 > COMBINED_INPUT_MAX;

    const ideas = examplesFor(myClass, mySubject);
    const noteCount = notesView === "ideas" ? ideas.length : lessons.length;
    /** The three notes on show. Past the last page it starts again. */
    const pageOf = <T,>(all: T[]): T[] => {
      const page = notesPage % Math.max(1, Math.ceil(all.length / EXAMPLES_SHOWN));
      return all.slice(page * EXAMPLES_SHOWN, (page + 1) * EXAMPLES_SHOWN);
    };

    surface = (
      <div className={styles.ask}>
        <fieldset className={styles.subjects}>
          <legend className={styles.srOnly}>Subject</legend>
          {[null, ...subjectsForClass(myClass)].map((id) => (
            <label key={id ?? "any"} className={styles.subject}>
              <input type="radio" name="subject" value={id ?? "any"} checked={mySubject === id} onChange={() => changeStudent({ subject: id })} />
              <span>
                {id ? SUBJECTS[id].label : "Any subject"}
                {mySubject === id && (
                  <svg viewBox="0 0 120 44" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                    <path d="M 26 8 C 52 1 98 2 113 14 C 124 28 96 41 58 41 C 22 42 0 33 4 20 C 8 9 34 3 72 5" pathLength="1" />
                  </svg>
                )}
              </span>
            </label>
          ))}
        </fieldset>

        <div className={styles.askBody}>
        <div className={styles.askMain}>
          <label className={styles.askTitle} htmlFor="topic-input">
            What do you want to understand?
            <svg className={styles.askLine} viewBox="0 0 420 16" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M3 10 C 70 3, 150 12, 224 7 S 360 4, 417 9" pathLength="1" />
            </svg>
          </label>
          <textarea
            id="topic-input"
            name="topic"
            ref={topicRef}
            className={styles.topicInput}
            rows={2}
            maxLength={3000}
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              if (error === "Type a topic, speak a doubt, or upload a textbook page first.") {
                setError(null);
              }
            }}
            placeholder={mySubject ? `Write your ${SUBJECTS[mySubject].label} doubt here` : "Write your doubt here"}
          />
          {errorLine}
          {!topic.trim() && pageText === null && !docReading && (
            <div className={styles.noteArea}>
              <div key={`${notesView}-${notesPage}-${lang}-${myClass}-${mySubject}`} className={styles.examples}>
                {notesView === "ideas"
                  ? pageOf(ideas).map((example) => (
                      <StickyNote
                        key={example.text[lang]}
                        art={example.art}
                        text={example.text[lang]}
                        lang={lang}
                        onPick={() => {
                          setTopic(example.text[lang]);
                          setError(null);
                          topicRef.current?.focus();
                        }}
                      />
                    ))
                  : pageOf(lessons).map((l) => (
                      <StickyNote
                        key={`${l.plan.topic}-${l.classLevel}-${l.lang}`}
                        tag={`Class ${l.classLevel}${l.plan.subject ? ` ${SUBJECTS[l.plan.subject].label}` : ""}${l.score ? `, quiz ${l.score.right} of ${l.score.total}` : ""}`}
                        text={l.plan.topic}
                        lang={l.lang}
                        onPick={() => openLesson(l)}
                      />
                    ))}
              </div>
              <div className={styles.noteLinks}>
                {noteCount > EXAMPLES_SHOWN && (
                  <button type="button" className={styles.btnText} onClick={() => setNotesPage((n) => n + 1)}>
                    {notesView === "ideas" ? "More ideas" : "More lessons"}
                  </button>
                )}
                {lessons.length > 0 && (
                  <button
                    type="button"
                    className={styles.btnText}
                    onClick={() => {
                      setNotesView(notesView === "ideas" ? "lessons" : "ideas");
                      setNotesPage(0);
                    }}
                  >
                    {notesView === "ideas" ? `My past lessons (${lessons.length})` : "Back to ideas"}
                  </button>
                )}
                {notesView === "lessons" && (
                  <button type="button" className={styles.btnText} onClick={forgetLessons}>
                    Remove my lessons
                  </button>
                )}
              </div>
            </div>
          )}
          {docError && (
            <p className={styles.error} role="alert">
              {docError}
            </p>
          )}
          {pageText !== null && (
            <div className={styles.docPreview}>
              <div className={styles.docPreviewHead}>
                <label htmlFor="page-text" className={styles.label}>
                  Text from your page{docPageCount > 1 ? ` (${docPageCount} pages)` : ""}
                </label>
                <button type="button" className={styles.btnText} onClick={removePageText}>
                  Remove page
                </button>
              </div>
              <textarea
                id="page-text"
                name="pageText"
                className={styles.textarea}
                rows={4}
                maxLength={3000}
                value={pageText}
                onChange={(e) => setPageText(e.target.value)}
              />
              {docTruncated && (
                <p className={styles.hint}>
                  Only the first {pageText.length} characters were kept to fit one lesson.
                </p>
              )}
              {tooLong && (
                <p className={styles.hint}>
                  Your topic and page together exceed {COMBINED_INPUT_MAX} characters, so the end will be trimmed.
                </p>
              )}
            </div>
          )}
          {consentLine}
        </div>
        <div className={styles.askSketch}>
          <div className={styles.askDrawing}>
            <HeroSketch lang={lang} subject={mySubject} />
          </div>
          <div className={styles.askTeacher} data-stays>
            <Teacher mood={listening ? "listening" : "idle"} />
          </div>
        </div>
        </div>
      </div>
    );

    tray = (
      <>
        <div className={styles.trayGroup}>
          <MicButton
            lang={lang}
            consent={consent}
            onRequireConsent={requireConsent}
            idleLabel="Speak"
            onTranscript={(text) => appendTranscript("topic", text)}
            onListen={handleListen}
            onSaarasUsed={() => light("saaras")}
            onError={setError}
          />
          <input
            id="page-upload"
            name="pageUpload"
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/tiff,image/webp"
            aria-label="Textbook page"
            hidden
            onChange={handleFileChange}
          />
          <button
            type="button"
            className={styles.btnGhost}
            disabled={docReading}
            onClick={() => fileInputRef.current?.click()}
          >
            <PageIcon />
            {docReading ? `Reading page, ${docElapsed} s` : pageText !== null ? "Replace page" : "Upload textbook page"}
          </button>
          {docReading ? (
            <button type="button" className={styles.btnGhost} onClick={cancelDocRead}>
              Cancel
            </button>
          ) : (
            <span className={styles.trayHint}>PDF or photo, up to 10 MB</span>
          )}
        </div>
        <TrayPens />
        <button type="submit" className={styles.btnPrimary}>
          Start lesson
        </button>
      </>
    );
  } else if (phase === "planning") {
    surface = (
      <Writing title="Planning your lesson" note="The teacher will first ask what you already know." />
    );
  } else if (phase === "drawFailed") {
    surface = (
      <div className={styles.written}>
        <p className={styles.writtenMain}>The drawing did not load.</p>
        {errorLine}
        <p className={styles.hint}>Your answer is saved. Ask the teacher to draw it again.</p>
      </div>
    );
    tray = (
      <button
        type="button"
        className={`${styles.btnPrimary} ${styles.trayEnd}`}
        onClick={() => runDraw(verdict ?? "unclear", misconceptionId, answersSoFar)}
      >
        Draw again
      </button>
    );
  } else if (drawing && (phase === "board" || phase === "check" || phase === "done" || phase === "quiz")) {
    surface = <Board drawing={drawing} step={step} lang={lang} now={phase === "board" && !askOpen ? wordNow : null} plain={phase === "check" || phase === "quiz" || outcome === "wrong"} replay={replayNonce} />;

    tray =
      phase === "board" ? (
        <>
          <div className={styles.trayGroup}>
            <button type="button" className={`${styles.btnGhost} ${styles.btnReplay}`} onClick={handleReplay}>
              <ReplayIcon />
              <span>Replay</span>
            </button>
          </div>
          <ol className={styles.steps} aria-label="Steps">
            {Array.from({ length: totalSteps }, (_, i) => i + 1).map((n) => {
              const isFix = drawing.kind === "svg" && drawing.steps[n - 1]?.fix;
              const classes = [styles.step];
              if (n <= step) classes.push(styles.stepSeen);
              if (n === step) classes.push(styles.stepNow);
              if (isFix) classes.push(styles.stepFix);
              return (
                <li key={n}>
                  <button
                    type="button"
                    className={classes.join(" ")}
                    aria-current={n === step ? "step" : undefined}
                    aria-label={`Step ${n} of ${totalSteps}${isFix ? ", the idea to fix" : ""}`}
                    onClick={() => setStep(n)}
                  >
                    {n}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className={styles.trayGroup}>
            <button type="button" className={styles.btnGhost} onClick={prevStep} disabled={step <= 1}>
              Back
            </button>
            <button type="button" className={`${styles.btnPrimary} ${styles.btnNext} ${stepHeard ? styles.btnReady : ""}`} onClick={nextStep}>
              {step < totalSteps ? "Next" : "Check question"}
              <NextIcon />
            </button>
          </div>
        </>
      ) : null;
  } else if (plan && (phase === "judging" || phase === "drawing")) {
    surface = (
      <Writing
        topic={plan.topic}
        title={phase === "judging" ? "Reading your answer" : "Drawing it for you"}
        note={phase === "drawing" ? "This can take up to a minute." : undefined}
      />
    );
  } else {
    // collect and notice: the teacher's own words are the main thing on the board.
    surface = (
      <div className={styles.written} aria-live="polite">
        {plan && <p className={styles.writtenTopic}>{plan.topic}</p>}
        <p className={styles.writtenMain}>
          <Handwriting text={teacherLine ?? ""} now={wordNow} />
        </p>
      </div>
    );
    if (phase === "notice") {
      tray = (
        <button
          type="button"
          className={`${styles.btnPrimary} ${styles.trayEnd}`}
          onClick={() => resetLesson(true)}
        >
          Change topic
        </button>
      );
    }
  }

  // ---------- panel: the student answers here ----------

  let panel: ReactNode = null;
  if (phase === "collect") {
    panel = (
      <form className={styles.form} onSubmit={sendAnswer}>
        <label className={styles.panelTitle} htmlFor="answer-input">
          Your answer
        </label>
        <p className={styles.hint}>A guess is fine. It helps the teacher see how you think.</p>
        <textarea
          id="answer-input"
          name="answer"
          ref={answerRef}
          className={styles.textarea}
          rows={5}
          maxLength={1500}
          value={answer}
          onChange={(e) => {
            setAnswer(e.target.value);
            if (error === "Write your answer first. A guess is fine too.") {
              setError(null);
            }
          }}
          placeholder="Write what you think"
        />
        {errorLine}
        {consentLine}
        <div className={styles.actions}>
          <button type="submit" className={styles.btnPrimary}>
            Send answer
          </button>
          <MicButton
            lang={lang}
            consent={consent}
            onRequireConsent={requireConsent}
            keyterms={keyterms}
            idleLabel="Speak"
            onTranscript={(text) => appendTranscript("answer", text)}
            onListen={handleListen}
            onSaarasUsed={() => light("saaras")}
            onError={setError}
          />
        </div>
        <button type="button" className={styles.btnText} onClick={skipToTeach}>
          I don&apos;t know, just teach me
        </button>
      </form>
    );
  } else if (phase === "judging" || phase === "drawing" || phase === "drawFailed") {
    panel = (
      <>
        <h2 className={styles.panelTitle}>You said</h2>
        <p className={styles.quote}>{lastAnswer}</p>
      </>
    );
  } else if (phase === "board") {
    panel =
      verdict === "misconception" ? (
        <>
          <h2 className={`${styles.panelTitle} ${styles.textRed}`}>Let&apos;s fix one idea</h2>
          <p>Watch for the red step on the board.</p>
          <div>
            <p className={styles.label}>You said</p>
            <p className={`${styles.quote} ${styles.quoteFix}`}>{lastAnswer}</p>
          </div>
        </>
      ) : verdict === "correct" ? (
        <>
          <h2 className={`${styles.panelTitle} ${styles.textGreen}`}>You got the idea!</h2>
          <p>Let&apos;s draw it on the board to be sure.</p>
        </>
      ) : verdict === "partial" ? (
        <>
          <h2 className={styles.panelTitle}>Good start</h2>
          <p>Let&apos;s add the missing idea.</p>
        </>
      ) : (
        <>
          <h2 className={styles.panelTitle}>Let&apos;s look at this together</h2>
          <p>Go through each step at your own speed. One question comes at the end.</p>
        </>
      );
  } else if (phase === "check" && plan) {
    panel = (
      <>
        <h2 className={styles.panelTitle}>{plan.check.question}</h2>
        <ol className={styles.options}>
          {plan.check.options.map((opt, i) => (
            <li key={`${opt}-${i}`}>
              <button
                type="button"
                className={wrongPicks.includes(i) ? `${styles.option} ${styles.optionTried}` : styles.option}
                disabled={wrongPicks.includes(i)}
                onClick={() => chooseOption(i)}
              >
                <span className={styles.optionLetter}>{String.fromCharCode(65 + i)}</span>
                <span>{opt}</span>
              </button>
            </li>
          ))}
        </ol>
      </>
    );
  } else if (phase === "done" && plan) {
    panel =
      outcome === "correct" ? (
        <>
          <h2 className={`${styles.result} ${styles.textGreen}`} role="status">
            <svg className={styles.tick} viewBox="0 0 44 40" aria-hidden="true" focusable="false">
              <path d="M5 22 C10 25 14 30 16 35 C22 21 30 11 40 5" pathLength="1" />
            </svg>
            Yes, that&apos;s right!
          </h2>
          <p>{plan.check.why}</p>
          <div className={styles.recap}>
            <h3 className={styles.label}>Remember this</h3>
            <p className={styles.recapText} aria-live="polite">
              {recap ?? "Writing a quick recap..."}
            </p>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.btnPrimary} onClick={startQuiz} disabled={quizLoading}>
              {quizLoading ? "Writing your questions" : "Practise with a quiz"}
            </button>
            <button type="button" className={styles.btnGhost} onClick={() => setAskOpen(true)}>
              Ask a question
            </button>
          </div>
          {errorLine}
          <div className={styles.again}>
            {classLevel > 1 && (
              <button type="button" className={styles.btnText} onClick={() => startLesson(Math.max(1, classLevel - 3))}>
                Teach it simpler
              </button>
            )}
            {classLevel < 12 && (
              <button type="button" className={styles.btnText} onClick={() => startLesson(Math.min(12, classLevel + 3))}>
                Go deeper
              </button>
            )}
            <button type="button" className={styles.btnText} onClick={() => window.print()}>
              Print or save my notes
            </button>
            <button type="button" className={styles.btnText} onClick={() => resetLesson(false)}>
              Try another topic
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className={`${styles.result} ${styles.textRed}`} role="status">
            Not quite.
          </h2>
          <p>Look at the board once more, then try the question again.</p>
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

  if (phase === "quiz" && quiz) {
    const total = quiz.questions.length;
    const score = quiz.picks.filter((pick, i) => pick === quiz.questions[i].correct_index).length;
    panel = quizNow ? (
      <>
        <ol className={styles.quizDots} aria-label={`Question ${quiz.at + 1} of ${total}`}>
          {quiz.questions.map((q, i) => (
            <li
              key={q.question}
              className={
                quiz.picks[i] === undefined
                  ? i === quiz.at
                    ? styles.dotNow
                    : undefined
                  : quiz.picks[i] === q.correct_index
                    ? styles.dotRight
                    : styles.dotWrong
              }
            />
          ))}
        </ol>
        <h2 className={styles.panelTitle}>{quizNow.question}</h2>
        <ol className={styles.options}>
          {quizNow.options.map((opt, i) => {
            const answered = quizPick !== undefined;
            const right = answered && i === quizNow.correct_index;
            const wrong = answered && i === quizPick && !right;
            return (
              <li key={opt}>
                <button
                  type="button"
                  className={`${styles.option} ${right ? styles.optionRight : ""} ${wrong ? styles.optionWrong : ""}`}
                  disabled={answered}
                  onClick={() => pickQuiz(i)}
                >
                  <span className={styles.optionLetter}>{String.fromCharCode(65 + i)}</span>
                  <span>
                    {opt}
                    {right && <span className={styles.srOnly}> (right answer)</span>}
                    {wrong && <span className={styles.srOnly}> (your answer, not right)</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {quizPick !== undefined && (
          <div className={quizPick === quizNow.correct_index ? `${styles.verdict} ${styles.verdictRight}` : styles.verdict} role="status">
            <p className={styles.label}>{quizPick === quizNow.correct_index ? "That's right" : "Not this time"}</p>
            <p>{quizNow.why}</p>
          </div>
        )}
        {quizPick !== undefined && (
          <button type="button" className={`${styles.btnPrimary} ${styles.quizNext}`} onClick={nextQuiz} autoFocus>
            {quiz.at + 1 < total ? "Next question" : "See my score"}
          </button>
        )}
      </>
    ) : (
      <>
        <ScoreStars score={score} total={total} />
        <h2 className={`${styles.result} ${score === total ? styles.textGreen : ""}`} role="status">
          You got {score} out of {total}
        </h2>
        <p>
          {score === total
            ? "You know this topic well. Try it one level deeper, or pick a new doubt."
            : score > 0
              ? "Good work. Read the ones you missed, then try new questions."
              : "This one needs another look. Go through the drawing again, then try new questions."}
        </p>
        {score < total && (
          <ul className={styles.missed}>
            {quiz.questions.map((q, i) =>
              quiz.picks[i] === q.correct_index ? null : (
                <li key={q.question}>
                  <p className={styles.label}>{q.question}</p>
                  <p>{q.options[q.correct_index]}</p>
                </li>
              ),
            )}
          </ul>
        )}
        {errorLine}
        <div className={styles.actions}>
          <button type="button" className={styles.btnPrimary} onClick={startQuiz} disabled={quizLoading}>
            {quizLoading ? "Writing your questions" : "Try new questions"}
          </button>
          <button type="button" className={styles.btnGhost} onClick={reviewBoard}>
            See the drawing again
          </button>
        </div>
        <div className={styles.again}>
          {classLevel < 12 && (
            <button type="button" className={styles.btnText} onClick={() => startLesson(Math.min(12, classLevel + 3))}>
              Go deeper
            </button>
          )}
          <button type="button" className={styles.btnText} onClick={() => resetLesson(false)}>
            Try another topic
          </button>
        </div>
      </>
    );
  }

  const canAsk = plan !== null && (phase === "board" || (phase === "done" && outcome === "correct"));
  if (canAsk && askOpen) {
    panel = (
      <form className={styles.form} onSubmit={submitDoubt}>
        <label className={styles.panelTitle} htmlFor="doubt-input">
          Ask the teacher
        </label>
        {(doubts.length > 0 || asking) && (
          <ol className={styles.thread} aria-live="polite">
            {doubts.map((d, i) => (
              <li key={i} className={styles.turn} ref={i === doubts.length - 1 ? threadEndRef : undefined}>
                <p className={styles.said}>{d.q}</p>
                <p className={styles.reply}>
                  <Handwriting text={d.a} now={i === doubts.length - 1 ? wordNow : null} />
                </p>
              </li>
            ))}
            {asking && <li className={styles.hint}>The teacher is thinking...</li>}
          </ol>
        )}
        <div className={styles.quick}>
          {QUICK_DOUBTS.map((q) => (
            <button key={q} type="button" className={styles.quickItem} disabled={asking} onClick={() => void sendDoubt(q)}>
              {q}
            </button>
          ))}
        </div>
        <textarea
          id="doubt-input"
          name="doubt"
          className={styles.textarea}
          rows={2}
          maxLength={500}
          value={doubt}
          onChange={(e) => setDoubt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={doubts.length ? "Ask one more thing" : "What is not clear?"}
          autoFocus
        />
        {errorLine}
        {consentLine}
        <div className={styles.actions}>
          <button type="submit" className={styles.btnPrimary} disabled={asking}>
            {asking ? "Thinking" : "Ask"}
          </button>
          <MicButton
            lang={lang}
            consent={consent}
            onRequireConsent={requireConsent}
            keyterms={keyterms}
            idleLabel="Speak"
            onTranscript={(text) => appendTranscript("doubt", text)}
            onListen={handleListen}
            onSaarasUsed={() => light("saaras")}
            onError={setError}
          />
        </div>
        <button
          type="button"
          className={styles.btnText}
          onClick={() => {
            closeAsk();
            setError(null);
          }}
        >
          {phase === "board" ? "Back to the drawing" : "Close"}
        </button>
      </form>
    );
  } else if (phase === "board") {
    panel = (
      <>
        {panel}
        <div className={styles.actions}>
          <button type="button" className={styles.btnGhost} onClick={() => setAskOpen(true)}>
            Ask about this step
          </button>
        </div>
      </>
    );
  }

  // ---------- the teacher ----------

  let mood: TeacherMood = "idle";
  if (phase === "planning" || phase === "judging" || phase === "drawing" || asking || quizLoading) mood = "thinking";
  else if (listening) mood = "listening";
  else if (audioState === "playing") mood = "talking";
  else if (phase === "done" && outcome === "correct") mood = "happy";
  else if (phase === "quiz" && quiz && !quizNow) {
    const right = quiz.picks.filter((pick, i) => pick === quiz.questions[i].correct_index).length;
    if (right * 2 > quiz.questions.length) mood = "happy";
  }

  const canSpeak = voiceOn && !listening && ((phase === "board" && !askOpen) || spokenLine !== "");
  const voiceNote = !canSpeak
    ? ""
    : audioState === "loading" && mood !== "happy"
      ? "Getting ready to speak"
      : audioState === "blocked"
        ? "Tap me to hear this"
        : audioState === "fallback"
          ? "My voice is not working. Please read along."
          : audioState === "ended"
            ? "Tap me to hear it again"
            : "";

  // Each new name rubs the board clean first.
  const boardName =
    phase === "start" || phase === "planning" || phase === "drawFailed"
      ? phase
      : phase === "judging" || phase === "drawing"
        ? "writing"
        : phase === "collect" || phase === "notice"
          ? `asks-${probeCount}`
          : "drawing";

  const stage = STAGE_OF[phase];
  const sheetSubject = phase === "start" ? mySubject : (plan?.subject ?? mySubject);
  const board = (
    <>
      <div className={styles.board} data-sheet={sheetSubject ? SUBJECTS[sheetSubject].sheet : "dots"}>
        <BoardHead
          classLevel={classLevel}
          lang={lang}
          subject={sheetSubject}
          note={CLASS_NOTE[bandForClass(classLevel).id]}
          onChange={phase === "start" ? changeStudent : undefined}
        />
        <WipeBoard name={boardName}>{surface}</WipeBoard>
      </div>
      <div className={tray ? styles.tray : `${styles.tray} ${styles.trayEmpty}`}>{tray ?? <TrayPens />}</div>
    </>
  );

  return (
    <div
      className={styles.page}
      onClickCapture={(e) => {
        const hit = (e.target as Element).closest("button, input[type=radio]");
        if (hit && !hit.hasAttribute("data-own-sound")) playSound("tap");
      }}
    >
      <Classroom branch={phase === "start"} />
      <header className={styles.topbar}>
        <h1 className={styles.brand}>
          <svg className={styles.logo} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <rect x="2" y="4" width="44" height="33" rx="6" fill="#fff" stroke="#7f8f99" strokeWidth="3" />
            <path d="M10 25C14 13 19 13 21 20S27 29 31 20 36 14 39 16" fill="none" stroke="var(--blue)" strokeWidth="4" strokeLinecap="round" />
            <rect x="7" y="38" width="34" height="6" rx="2.5" fill="#7f8f99" />
            <rect x="27" y="36.5" width="9" height="4" rx="1.5" fill="var(--red)" />
          </svg>
          Whiteboard Teacher
        </h1>
        {phase !== "start" && phase !== "notice" && (
          <ol className={styles.stages} aria-label="Lesson progress">
            {STAGES.map((label, i) => (
              <li
                key={label}
                className={i === stage ? styles.stageNow : i < stage ? styles.stagePast : undefined}
                aria-current={i === stage ? "step" : undefined}
              >
                {i < stage && <CheckIcon />}
                {label}
              </li>
            ))}
          </ol>
        )}
        <div className={styles.lessonInfo}>
          {phase !== "start" && (
            <span className={styles.lessonClass}>
              <span lang={lang}>{LANGS.find((l) => l.code === lang)?.label}</span>
            </span>
          )}
          <WallClock />
          <SoundMenu prefs={prefs} onChange={changePrefs} />
          {phase !== "start" && (
            <button type="button" className={styles.btnGhost} onClick={() => resetLesson(false)}>
              New lesson
            </button>
          )}
        </div>
      </header>

      <main className={phase !== "start" ? `${styles.main} ${styles.mainSplit}` : styles.main}>
        <section ref={boardRef} className={styles.boardArea} aria-label="Whiteboard">
          {/* One form throughout, so the board itself is never replaced and can be rubbed clean. */}
          <form onSubmit={(e) => (phase === "start" ? handleStart(e) : e.preventDefault())}>{board}</form>
        </section>
        {phase !== "start" && (
          <section ref={panelRef} className={styles.panel} aria-label="Your side">
            {panel}
            <div className={mood === "happy" || (phase === "done" && outcome === "correct") ? `${styles.teacherSpot} ${styles.teacherCheer}` : styles.teacherSpot}>
              <p className={voiceNote ? styles.bubble : `${styles.bubble} ${styles.bubbleOff}`} role="status">
                {voiceNote}
              </p>
              <button
                type="button"
                className={styles.teacherButton}
                onClick={handleReplay}
                disabled={!canSpeak}
                aria-label="Hear the teacher again"
              >
                <Teacher mood={mood} />
              </button>
            </div>
          </section>
        )}
      </main>

      {phase === "done" && plan && drawing && (
        <div className={styles.notes} lang={lang}>
          <h2>What the teacher said</h2>
          <ol>
            {Array.from({ length: totalSteps }, (_, i) => (
              <li key={i}>{stepCaptionAt(drawing, i + 1)}</li>
            ))}
          </ol>
          <h2>Remember this</h2>
          <p>{recap ?? plan.check.why}</p>
        </div>
      )}

      <footer className={styles.band}>
        {phase !== "start" && !tray && <DeskThings />}
        <p id="products-label">Sarvam AI used in this lesson</p>
        <ul className={styles.products} aria-labelledby="products-label">
          {PRODUCTS.map((p) => (
            <li key={p.key} className={lit[p.key] ? styles.productOn : undefined}>
              {lit[p.key] && <CheckIcon />}
              {p.label}
              {lit[p.key] && <span className={styles.srOnly}> used</span>}
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}
