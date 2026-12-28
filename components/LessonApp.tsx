"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import Board, { type BoardDrawing } from "./Board";
import ClickInk from "./ClickInk";
import Classroom, { DeskThings, WallClock } from "./Classroom";
import Icon from "./Icon";
import StartWall, { Belongings, SchoolBell } from "./StartWall";
import Handwriting from "./Handwriting";
import MathText from "./MathText";
import HeroSketch from "./HeroSketch";
import ScoreStars from "./ScoreStars";
import ExamSheet from "./ExamSheet";
import NotesSheet from "./NotesSheet";
import PartsList from "./PartsList";
import { EMPTY_PAD, SketchPad, SketchPanel, type Pad } from "./SketchPad";
import SoundMenu, { DEFAULT_PREFS, type SoundPrefs } from "./SoundMenu";
import WipeBoard from "./WipeBoard";
import { bandForClass, paceForClass } from "@/lib/bands";
import MicButton from "./MicButton";
import BoardHead from "./BoardHead";
import Sketch from "./Sketch";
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
import { speakWith, spokenShare } from "@/lib/mouth";
import type { Mark, PointQuestion } from "@/lib/point";
import Link from "next/link";
import { isMixStyle, mixOf, type Mix } from "@/lib/mix";
import type { Notes, NoteSection } from "@/lib/notePage";
import type { Photo } from "@/lib/pinned";
import { isInstalled, keepLessons, setUpOffline, watchOnline } from "@/lib/install";
import { applyView, DEFAULT_VIEW, loadView, saveView, type ViewPrefs } from "@/lib/view";
import { questionsIn, shrinkPhoto } from "@/lib/photo";
import { THEME_IDS, type Theme } from "@/lib/themes";
import { ideasOf, missLine, questionAloud, READY, readyFor, toldLine, type Idea, type ReadyLesson } from "@/lib/ready";
import { errorKeyFor, STRINGS, type ErrorKey } from "@/lib/strings";
import { playSound, setSounds } from "@/lib/sounds";
import { fitSubject, isSubject, SUBJECTS, subjectsForClass, type SubjectId } from "@/lib/subjects";
import type { Drawing, BoardStep, LessonPlan, Opener, PhotoCredit, Spots, ExamQuestion, ExamResult, Teachback, Verdict, CheckQuestion } from "@/lib/types";
import {
  base64ToAudioUrl,
  extractKeytermsFromPlan,
  spokenText,
  stepCaptionAt,
  stepFallbackMs,
  wordAt,
} from "@/lib/voice";
import { useHandsFree } from "./useHandsFree";
import styles from "./LessonApp.module.css";
import { newCourse, nextPart, planOfPart, taskOfPart, withBoard, withChecks, withMark, type Course, type PartBoard } from "@/lib/senior/course";
import { SENIOR_FIRST_CLASS } from "@/lib/senior/flag";
import type { SeniorOutline } from "@/lib/senior/outline";
import type { DetailMode } from "@/lib/senior/topics";

const SESSION_KEY = "whiteboard-teacher:session:v1";
const SOUND_KEY = "whiteboard-teacher:sound";
const STUDENT_KEY = "whiteboard-teacher:student";
const SLOW_RATE = 0.8;
const TTS_CLIENT_CACHE_MAX = 50;
/** With a recorded lesson at hand, live answers get this long before the saved one is used. */
const LIVE_LIMIT_MS = 12_000;
/** A photo that is still being looked for when the drawing starts gets a little longer. */
const PHOTO_WAIT_MS = 5000;
/** Most students take longer than this to answer, so the outline is usually ready. */
const OUTLINE_WAIT_MS = 15_000;
/** These are taught with drawings and lines of working, never from a photo. */
const NO_PHOTO: (SubjectId | undefined)[] = ["maths", "english", "computer", "economics"];
const MAX_MISSES = 2;
/** After a spoken answer, a moment for one more question before the lesson goes on. */
const RESUME_MS = 1400;
/** After this long without a voice, the page stops saying that the teacher is getting ready to speak. */
const VOICE_PATIENCE_MS = 8_000;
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
  | "show"
  | "check"
  | "done"
  | "teach"
  | "exam"
  | "sketch"
  | "quiz";

const STAGE_OF: Record<Phase, number> = {
  start: 0,
  planning: 0,
  notice: 0,
  collect: 1,
  judging: 1,
  drawing: 2,
  drawFailed: 2,
  board: 2,
  show: 2,
  check: 3,
  done: 3,
  teach: 3,
  exam: 3,
  sketch: 3,
  quiz: 3,
};

type Doubt = { q: string; a: string; /** Already said aloud. */ heard?: boolean };

type Showing = { at: number; misses: number; state: "ask" | "right" | "told"; said: string | null };
const FIRST_SHOWING: Showing = { at: 0, misses: 0, state: "ask", said: null };

type Exam = ExamQuestion & { result: ExamResult | null };

/** What the student said before the first drawing. */
type FirstAnswer = { verdict: Verdict; misconceptionId: string | null; spoken: string[] };

type Quiz = { questions: CheckQuestion[]; at: number; picks: number[] };

type DrawResponse =
  | { ok: true; fallback: false; svg: string; wide?: string; steps: BoardStep[]; spots?: Spots; photo?: PhotoCredit }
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
  mix: Mix | null;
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
  readyId: string | null;
  course: Course | null;
};

function settlePhase(phase: Phase, hasPlan: boolean): Phase {
  if (phase === "planning") return "start";
  if (phase === "judging" || phase === "drawing" || phase === "collect") return hasPlan ? "collect" : "start";
  if (phase === "quiz" || phase === "teach" || phase === "exam" || phase === "sketch") return "done";
  if (phase === "show") return "check";
  return phase;
}

function savePref(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // The choice then lasts only for this visit.
  }
}

function clearSavedLesson() {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage unavailability.
  }
}

/** A failure the student can be told about in their own language. */
class ShownError extends Error {
  constructor(readonly key: ErrorKey) {
    super(key);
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
    throw new ShownError("network");
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // Not JSON: keep the friendly default below.
  }
  if (!res.ok) {
    throw new ShownError(errorKeyFor((data as { error?: { code?: string } } | null)?.error?.code));
  }
  return data as T;
}

/** On a phone the questions found on a page can be below the edge of the board. */
const showQuestions = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

/** Gives up waiting after a while, so a saved answer can be used instead. */
/** A real photo that fits the lesson, already loaded so that it hangs on the board at once. */
async function seekPhoto({ topic, subject, start_from }: Pick<LessonPlan, "topic" | "subject" | "start_from">, classLevel: number, lang: LangCode): Promise<Photo | null> {
  if (NO_PHOTO.includes(subject)) return null;
  const { photo } = await postJson<{ photo: Photo | null }>("/api/photo", { classLevel, lang, topic, subject, start_from });
  if (!photo) return null;
  const picture = new Image();
  picture.src = photo.src;
  await picture.decode();
  return photo;
}

function within<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((done, fail) => {
    const timer = window.setTimeout(() => fail(new ShownError("slow")), ms);
    work.then(done, fail).finally(() => window.clearTimeout(timer));
  });
}

async function loadReady(id: string): Promise<ReadyLesson> {
  const res = await fetch(`/ready/${id}.json`).catch(() => null);
  if (!res?.ok) throw new ShownError("network");
  return (await res.json()) as ReadyLesson;
}

function keyOf(err: unknown, otherwise: ErrorKey = "generic"): ErrorKey {
  return err instanceof ShownError ? err.key : otherwise;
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

function CameraIcon() {
  return (
    <svg className={styles.speaker} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3.4 7.4 L7.8 7.1 L9.4 4.4 L14.8 4.3 L16.4 7.1 L20.8 7.4 L20.6 19.2 L3.6 19.4 Z M12 9.4 C9.8 9.4 8.3 11 8.3 13 C8.3 15.2 10 16.6 12 16.6 C14.2 16.6 15.8 15 15.7 12.9 C15.6 10.8 14 9.3 11.8 9.5" />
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

const Tick = () => (
  <svg className={styles.tick} viewBox="0 0 44 40" aria-hidden="true" focusable="false">
    <path d="M5 22 C10 25 14 30 16 35 C22 21 30 11 40 5" pathLength="1" />
  </svg>
);

/** Waiting state: a marker line draws itself while the teacher works. */
function Writing({ topic, title, note }: { topic?: string; title: string; note?: string }) {
  return (
    <div className={styles.written} role="status">
      {topic && <p className={styles.writtenTopic}><MathText text={topic} /></p>}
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
  const t = STRINGS[lang];
  /** Set when the student mixes languages. The lesson then follows their way of writing, and the screen stays as it is. */
  const [mix, setMix] = useState<Mix | null>(null);
  const talk = mix?.lang ?? lang;
  const tongue = { lang: talk, style: mix?.style };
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
  const [error, setError] = useState<ErrorKey | null>(null);
  const [lit, setLit] = useState<Record<ProductKey, boolean>>({ ...EMPTY_LIT });
  const [consent, setConsent] = useState(false);
  const [consentWarn, setConsentWarn] = useState(false);
  const [prefs, setPrefs] = useState<SoundPrefs>(DEFAULT_PREFS);
  const [view, setView] = useState<ViewPrefs>(DEFAULT_VIEW);
  const online = useSyncExternalStore(watchOnline, () => navigator.onLine, () => true);
  const langRef = useRef<LangCode>("hi-IN");
  const voiceOn = prefs.voice;
  /** Read inside running clips, so changing a setting does not restart the voice. */
  const prefsRef = useRef(prefs);
  const [listening, setListening] = useState(false);
  const [lessons, setLessons] = useState<PastLesson[]>([]);
  const [notesView, setNotesView] = useState<"ideas" | "lessons" | "ready">("ideas");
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
  const [docError, setDocError] = useState<ErrorKey | null>(null);

  const topicRef = useRef<HTMLTextAreaElement>(null);
  const answerRef = useRef<HTMLTextAreaElement>(null);
  const offstageRef = useRef<HTMLDivElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const docRunRef = useRef(0);
  const docPollTimerRef = useRef<number | null>(null);
  const docElapsedTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());
  const ttsInFlightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const runId = useRef(0);
  /** The opening question, shown while the full plan is still being written. */
  const [opening, setOpening] = useState<Opener | null>(null);
  const planRef = useRef<Promise<LessonPlan> | null>(null);
  const photoRef = useRef<Promise<Photo | null>>(Promise.resolve(null));
  /** The recorded lesson being played, if any. */
  const [readyId, setReadyId] = useState<string | null>(null);
  const readyRef = useRef<ReadyLesson | null>(null);
  /** Ideas to pick from in a recorded lesson. */
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [points, setPoints] = useState<PointQuestion[]>([]);
  const [showing, setShowing] = useState<Showing>(FIRST_SHOWING);
  const shownRef = useRef(false);
  const [byName, setByName] = useState(false);
  const [lecture, setLecture] = useState("");
  const [teachback, setTeachback] = useState<Teachback | null>(null);
  const [marking, setMarking] = useState(false);
  /** The everyday world the drawing on the board is told through, if one was picked. */
  const [theme, setTheme] = useState<Theme | null>(null);
  /** A board drawn a second time: both drawings, so the student can go back without a new request. */
  const [twice, setTwice] = useState<{ first: BoardDrawing; second: BoardDrawing; points: PointQuestion[] } | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const [written, setWritten] = useState("");
  const [pad, setPad] = useState<Pad>(EMPTY_PAD);
  const [notesOpen, setNotesOpen] = useState(false);
  /** The numbered questions found on an uploaded page. */
  const [found, setFound] = useState<string[]>([]);
  const [handsOn, setHandsOn] = useState(false);
  /** Set while a hard question is taught in several drawings. The ref is what running requests read. */
  const [course, setCourse] = useState<Course | null>(null);
  const courseRef = useRef<Course | null>(null);
  /** Whether the question needs parts. Asked for while the student answers the first question. */
  const outlineRef = useRef<Promise<SeniorOutline | null>>(Promise.resolve(null));
  const questionRef = useRef("");
  const boardJobs = useRef(new Map<number, Promise<PartBoard>>());
  const checkJobs = useRef(new Map<number, Promise<CheckQuestion[]>>());
  /** Which of a part's questions is being asked. */
  const [tryAt, setTryAt] = useState(0);
  /** The same idea in other words, after a wrong answer in a part. */
  const [otherWay, setOtherWay] = useState<string | null>(null);
  /** The result was reached without a right answer just now. */
  const [quietEnd, setQuietEnd] = useState(false);
  /** The open question was asked by voice, so the lesson goes on by itself after the answer. */
  const voiceTurnRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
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
        const heard = spokenShare(audio);
        setWordNow(audio.ended ? null : heard === null ? wordAt(text, audio.currentTime / audio.duration, talk) : wordAt(text, heard, talk, true));
      }
      if (!audio.ended) window.requestAnimationFrame(tick);
    };
    tick();
  }, [talk]);

  const fetchTtsAudio = useCallback(
    (text: string, myRun: number): Promise<string | null> => {
      const trimmed = spokenText(text, talk);
      if (!trimmed) return Promise.resolve(null);
      const recorded = readyRef.current?.clips[trimmed];
      if (recorded) return Promise.resolve(recorded);
      const pace = paceForClass(classLevel);
      const cacheKey = `${talk}|${pace}|${trimmed}`;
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
            body: JSON.stringify({ text: trimmed, lang: talk, pace }),
            signal: AbortSignal.timeout(30_000),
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
    [classLevel, talk, light],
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
        const seen = loadView();
        setView(seen);
        applyView(seen);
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
          if (s.mix && isMixStyle(s.mix.style) && LANGS.some((l) => l.code === s.mix?.lang)) setMix(s.mix);
          if (typeof s.topic === "string") setTopic(s.topic);
          const restoredPlan = s.plan ?? null;
          setPlan(restoredPlan);
          if (s.course) {
            courseRef.current = s.course;
            setCourse(s.course);
          }
          if (typeof s.phase === "string") {
            // The part that was being drawn can be asked for again.
            const midPart = s.course && s.phase === "drawing";
            setPhase(midPart ? "drawFailed" : settlePhase(s.phase as Phase, Boolean(restoredPlan)));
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
          if (typeof s.readyId === "string") {
            const id = s.readyId;
            setReadyId(id);
            void loadReady(id).then(
              (l) => {
                readyRef.current = l;
                setIdeas(ideasOf(l));
              },
              () => setReadyId(null),
            );
          }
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
      mix,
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
      readyId,
      course,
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
    mix,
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
    readyId,
    course,
  ]);

  const closeAsk = useCallback(() => {
    setAskOpen(false);
    setDoubt("");
    setDoubts((all) => all.map((d) => (d.heard ? d : { ...d, heard: true })));
    voiceTurnRef.current = false;
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = null;
  }, []);

  const changeCourse = useCallback((next: Course | null) => {
    courseRef.current = next;
    setCourse(next);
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
    setOpening(null);
    planRef.current = null;
    photoRef.current = Promise.resolve(null);
    readyRef.current = null;
    setReadyId(null);
    setIdeas([]);
    setPoints([]);
    setShowing(FIRST_SHOWING);
    shownRef.current = false;
    setByName(false);
    setLecture("");
    setTeachback(null);
    setMarking(false);
    setMix(null);
    setTheme(null);
    setExam(null);
    setPad(EMPTY_PAD);
    changeCourse(null);
    outlineRef.current = Promise.resolve(null);
    boardJobs.current = new Map();
    checkJobs.current = new Map();
    setTryAt(0);
    setOtherWay(null);
    setQuietEnd(false);
  }, [closeAsk, changeCourse]);

  // The buttons that send something have their own keys. Without one, React turned "Change topic" into "Start lesson"
  // in the middle of the click, and the browser sent the same question again.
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
        setFound([]);
        setDocPageCount(0);
        setDocTruncated(false);
        setLit({ ...EMPTY_LIT });
        setTopic("");
        clearSavedLesson();
      }
      window.setTimeout(() => {
        topicRef.current?.focus();
        // The old question stays, selected, so typing replaces it.
        if (keepTopic) topicRef.current?.select();
      }, 0);
    },
    [clearPractice, pageText, stopDocPolling, stopStepPlayback],
  );

  const totalSteps = drawing ? (drawing.kind === "svg" ? drawing.steps.length : drawing.captions.length) : 0;
  const sketchNames = drawing?.kind === "svg" ? [...new Set((drawing.spots?.tall ?? []).map((s) => s.label))] : [];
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


    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setAudioState("loading");

      const patience = window.setTimeout(() => {
        // The student can read on. If the voice still comes, it is played.
        if (cancelled) return;
        setAudioState("fallback");
        scheduleAdvance();
      }, VOICE_PATIENCE_MS);
      const url = await fetchTtsAudio(caption, myRun);
      window.clearTimeout(patience);
      if (cancelled) return;
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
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
  const pointNow = points[showing.at];
  const lastDoubt = doubts[doubts.length - 1];
  if (askOpen) spokenLine = lastDoubt && !lastDoubt.heard ? lastDoubt.a : "";
  else if (phase === "show" && pointNow)
    spokenLine =
      showing.state === "right" ? pointNow.why : showing.state === "told" ? toldLine(talk, pointNow.why) : (showing.said ?? pointNow.question);
  else if (phase === "teach") spokenLine = marking ? "" : (teachback?.reply ?? t.teachPrompt);
  else if (phase === "exam") spokenLine = marking ? "" : exam?.result ? exam.result.wrong_idea || exam.result.tip : (exam?.question ?? "");
  else if (phase === "quiz") spokenLine = (quizPick === undefined ? questionAloud(quizNow, classLevel) : quizNow?.why) ?? "";
  else if (phase === "collect" || phase === "notice") spokenLine = teacherLine ?? "";
  else if (phase === "check") spokenLine = questionAloud(plan?.check, classLevel);
  else if (phase === "done" && outcome === "wrong") spokenLine = course ? (otherWay ?? "") : t.tryAgainAloud;
  else if (phase === "done") spokenLine = (whySaid ? recap : plan?.check.why) ?? "";

  useEffect(() => {
    if (!voiceOn || !spokenLine.trim()) return;
    let cancelled = false;
    const myRun = runId.current;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setAudioState("loading");
      const patience = window.setTimeout(() => {
        if (!cancelled) setAudioState("fallback");
      }, VOICE_PATIENCE_MS);
      const url = await fetchTtsAudio(spokenLine, myRun);
      window.clearTimeout(patience);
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
        if (voiceTurnRef.current) resumeTimerRef.current = window.setTimeout(closeAsk, RESUME_MS);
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
  }, [phase, spokenLine, voiceOn, replayNonce, fetchTtsAudio, followWords, stopStepPlayback, closeAsk]);

  // The lines most likely to come next are fetched early, one at a time, so the teacher answers at once.
  const upcoming: string[] = [];
  if (phase === "board" && drawing) {
    for (let n = step + 1; n <= Math.min(step + 2, totalSteps); n++) upcoming.push(stepCaptionAt(drawing, n));
    if (step >= totalSteps - 1) upcoming.push(points[0]?.question ?? questionAloud(course ? course.checks[course.at]?.[0] : plan?.check, classLevel));
  } else if (phase === "show" && pointNow) {
    upcoming.push(pointNow.why, points[showing.at + 1]?.question ?? questionAloud(course ? course.checks[course.at]?.[0] : plan?.check, classLevel));
  } else if (phase === "check" && plan) {
    upcoming.push(plan.check.why);
  } else if (phase === "done" && outcome === "correct") {
    upcoming.push(recap ?? "");
  } else if (phase === "quiz" && quizNow) {
    upcoming.push(quizNow.why, questionAloud(quiz?.questions[quiz.at + 1], classLevel));
  }
  const upcomingKey = upcoming.filter((l) => l.trim()).join("\n");
  // The line being said now goes first.
  const warmUp = voiceOn && !listening && audioState !== "loading" && audioState !== "idle" ? upcomingKey : "";
  useEffect(() => {
    if (!warmUp) return;
    let cancelled = false;
    const myRun = runId.current;
    void (async () => {
      for (const next of warmUp.split("\n")) {
        if (cancelled) return;
        await fetchTtsAudio(next, myRun);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [warmUp, fetchTtsAudio]);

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
    // An idea picked from a note changes language with everything else.
    const picked = examplesFor(myClass, mySubject).find((e) => e.text[lang] === topic);
    if (picked) setTopic(picked.text[next.lang]);
    setNotesPage(0);
    savePref(STUDENT_KEY, next);
  }

  // Screen readers and the browser tab follow the chosen language too.
  useEffect(() => {
    document.documentElement.lang = lang;
    langRef.current = lang;
    document.title = t.app;
  }, [lang, t]);

  useEffect(() => setUpOffline(() => langRef.current), []);
  useEffect(() => {
    if (sessionReadyRef.current && isInstalled()) void keepLessons(lang);
  }, [lang, lessons]);

  function changeView(next: ViewPrefs) {
    setView(next);
    applyView(next);
    saveView(next);
  }

  function handleListen(on: boolean) {
    setListening(on);
    if (on) stopStepPlayback();
  }

  /** Keeps this lesson on the device. The student's own answers are left out. */
  function keepLesson(extra: Partial<Pick<PastLesson, "recap" | "score">> = {}) {
    const c = courseRef.current;
    const about = c?.whole ?? plan;
    const first = c ? c.boards[0]?.drawing : drawing;
    if (!about || !first) return;
    const lesson: PastLesson = { topic: topic.trim() || about.topic, classLevel, lang, ...(mix && { mix }), plan: about, drawing: first, recap: null, score: null, ...(c && { course: c }), ...extra };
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
    setMix(l.mix ?? null);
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
    if (l.course) {
      // The parts are drawn already, and the questions are asked again.
      changeCourse({ ...l.course, at: 0, marks: l.course.marks.map(() => null) });
      return void openPart(0, { verdict: "unclear", misconceptionId: null, spoken: [] });
    }
    setPhase("board");
    preparePoints(l.plan, l.drawing);
  }

  function forgetLessons() {
    saveLessons([]);
    setLessons([]);
    setNotesView("ideas");
    setNotesPage(0);
  }

  function appendTranscript(target: "topic" | "answer" | "doubt" | "lecture" | "exam", text: string) {
    if (target === "exam") {
      setWritten((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      return;
    }
    if (target === "lecture") {
      setLecture((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      return;
    }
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
    setFound([]);
    setDocPageCount(0);
    setDocTruncated(false);
    setDocError(null);
    setLit((prev) => ({ ...prev, docai: false }));
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    const file = await shrinkPhoto(picked);

    if (file.size === 0) {
      setDocError("fileEmpty");
      return;
    }
    if (file.size > DOC_MAX_BYTES) {
      setDocError("fileBig");
      return;
    }

    stopDocPolling();
    const myDocRun = docRunRef.current;
    const startedAt = Date.now();
    setError(null);
    setDocError(null);
    setPageText(null);
    setFound([]);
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
        error?: { code?: string };
      } | null;
      if (docRunRef.current !== myDocRun) return;
      if (!startRes.ok || !startData?.jobId) {
        throw new ShownError(errorKeyFor(startData?.error?.code, "pageFailed"));
      }

      const jobId = startData.jobId;
      const poll = async () => {
        if (docRunRef.current !== myDocRun) return;
        if (Date.now() - startedAt >= DOC_POLL_TIMEOUT_MS) {
          stopDocPolling();
          setDocReading(false);
          setDocError("pageSlow");
          return;
        }

        try {
          const statusRes = await fetch(`/api/document?jobId=${encodeURIComponent(jobId)}`);
          const statusData = (await statusRes.json().catch(() => null)) as {
            status?: string;
            text?: string;
            pageCount?: number;
            truncated?: boolean;
            error?: { code?: string };
          } | null;
          if (docRunRef.current !== myDocRun) return;

          if (!statusRes.ok) {
            throw new ShownError(errorKeyFor(statusData?.error?.code, "pageFailed"));
          }

          if (statusData?.status === "completed" && typeof statusData.text === "string") {
            stopDocPolling();
            setDocReading(false);
            setPageText(statusData.text);
            setFound(questionsIn(statusData.text));
            setDocPageCount(typeof statusData.pageCount === "number" ? statusData.pageCount : 1);
            setDocTruncated(Boolean(statusData.truncated));
            light("docai");
            return;
          }

          if (statusData?.status === "failed") {
            stopDocPolling();
            setDocReading(false);
            setDocError("pageFailed");
            return;
          }

          docPollTimerRef.current = window.setTimeout(poll, DOC_POLL_INTERVAL_MS);
        } catch (err) {
          if (docRunRef.current !== myDocRun) return;
          stopDocPolling();
          setDocReading(false);
          setDocError(keyOf(err, "pageFailed"));
        }
      };

      docPollTimerRef.current = window.setTimeout(poll, DOC_POLL_INTERVAL_MS);
    } catch (err) {
      if (docRunRef.current !== myDocRun) return;
      stopDocPolling();
      setDocReading(false);
      setDocError(keyOf(err, "pageFailed"));
    }
  }

  function handleStart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void startLesson(null);
  }

  /** `level` teaches this topic at another class, without changing the student's own class. */
  async function startLesson(level: number | null, detail: DetailMode = "normal") {
    if (docReading) {
      setError("pageBusy");
      return;
    }
    const text = topic.trim();
    const page = (pageText ?? "").trim();
    if (text.length < 2 && page.length < 2) {
      setError("needTopic");
      topicRef.current?.focus();
      return;
    }
    const rawCombined =
      text && page ? `${text}\n\nTextbook page:\n${page}` : page || text;
    const combinedInput = rawCombined.slice(0, COMBINED_INPUT_MAX);

    const myRun = ++runId.current;
    photoRef.current = Promise.resolve(null);
    setError(null);
    setConsentWarn(false);
    clearPractice();
    const mixed = text ? mixOf(text, lang) : null;
    setMix(mixed);
    setLevelNow(level);
    setPhase("planning");
    playSound("bell");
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

    const asked = { classLevel: level ?? myClass, subject: mySubject, lang: mixed?.lang ?? lang, style: mixed?.style, input: combinedInput };
    questionRef.current = combinedInput;
    if (asked.classLevel >= SENIOR_FIRST_CLASS) {
      outlineRef.current = postJson<{ outline: SeniorOutline | null }>("/api/senior/outline", { ...asked, detail }).then(
        (res) => res.outline,
        // One normal drawing still teaches it.
        () => null,
      );
    }
    let first: Opener | null = null;
    let planned = false;
    const askPlan = () => postJson<{ plan: LessonPlan }>("/api/lesson", { mode: "plan", ...asked });
    const whole = askPlan()
      // The student is already answering, so a failed plan gets one more try.
      .catch((err) => {
        if (first && runId.current === myRun) return askPlan();
        throw err;
      })
      .then(({ plan: made }): LessonPlan => {
        planned = true;
        if (!first) return made;
        // The student is already trying the opening example, so the lesson is taught through that one.
        const { topic: name, ask_first, start_from, start_answer, subject = made.subject } = first;
        return { ...made, topic: name, ask_first, start_from, start_answer, subject };
      });
    planRef.current = whole;

    // The opening question takes about two seconds. The full plan can take fifteen.
    const opens = postJson<Opener>("/api/opener", asked);
    // A real photo is looked for while the student answers. The drawing does not wait long for it.
    photoRef.current = opens
      .catch(() => whole)
      .then((p) => (p.school_topic ? seekPhoto(p, asked.classLevel, asked.lang) : null))
      .catch(() => null);
    opens.then(
      (opener) => {
        if (runId.current !== myRun || planned || !opener.school_topic) return;
        first = opener;
        light("deepseek");
        setOpening(opener);
        setTeacherLine(opener.ask_first);
        setPhase("collect");
      },
      () => {
        // The plan brings its own question.
      },
    );

    try {
      const made = await whole;
      if (runId.current !== myRun) return;
      light("deepseek");
      setPlan(made);
      if (!made.school_topic || !first) {
        setTeacherLine(made.ask_first);
        setPhase(made.school_topic ? "collect" : "notice");
      }
    } catch (err) {
      if (runId.current !== myRun) return;
      const saved = level === null ? readyFor(text, lang) : undefined;
      if (saved) return void openReady(saved.id);
      setError(keyOf(err));
      setPhase("start");
    }
  }

  /** Plays a recorded lesson. Only the reply to the student's own words is live. */
  async function openReady(id: string) {
    const note = READY.find((n) => n.id === id);
    if (!note) return;
    const myRun = ++runId.current;
    photoRef.current = Promise.resolve(null);
    stopStepPlayback();
    stopDocPolling();
    clearPractice();
    setError(null);
    setDocError(null);
    setPageText(null);
    try {
      const l = await loadReady(id);
      if (runId.current !== myRun) return;
      readyRef.current = l;
      setReadyId(id);
      setIdeas(ideasOf(l));
      setLevelNow(l.classLevel === myClass ? null : l.classLevel);
      setTopic(l.topic);
      setPlan(l.plan);
      setOpening({ topic: l.plan.topic, ask_first: l.plan.ask_first, school_topic: true, picture: l.picture });
      setTeacherLine(l.plan.ask_first);
      setAnswer("");
      setAnswersSoFar([]);
      setProbeCount(0);
      setVerdict(null);
      setMisconceptionId(null);
      setDrawing(null);
      setOutcome(null);
      setRecap(null);
      setLit({ ...EMPTY_LIT });
      setStep(1);
      setPhase("collect");
    } catch (err) {
      if (runId.current !== myRun) return;
      setError(keyOf(err));
      setPhase("start");
    }
  }

  /** Written while the student watches the drawing. With none, the lesson goes straight to the check. */
  function preparePoints(p: LessonPlan, d: BoardDrawing, saved?: PointQuestion[]) {
    const myRun = runId.current;
    setShowing(FIRST_SHOWING);
    shownRef.current = false;
    setPoints(saved ?? []);
    if (saved || d.kind !== "svg" || (d.spots?.tall.length ?? 0) < 2) return;
    postJson<{ questions: PointQuestion[] }>("/api/point", {
      classLevel,
      ...tongue,
      plan: p,
      parts: d.spots!.tall.map(({ id, label }) => ({ id, label })),
      captions: d.steps.map((s) => s.caption),
    }).then(
      (res) => {
        // Too late once the student has moved on.
        if (runId.current === myRun && !shownRef.current) setPoints(res.questions);
      },
      () => {
        // An extra. The lesson is complete without it.
      },
    );
  }

  async function runDraw(p: LessonPlan, v: Verdict, misId: string | null, spoken: string[]) {
    const myRun = runId.current;
    const saved = readyRef.current;
    const show = (d: BoardDrawing, asks?: PointQuestion[]) => {
      setDrawing(d);
      setPhase("board");
      preparePoints(p, d, asks);
    };
    setError(null);
    setPhase("drawing");
    setDrawing(null);
    setStep(1);
    setOutcome(null);
    setRecap(null);

    // A recorded lesson has its drawings ready, one for each common wrong idea too.
    const made = v === "misconception" ? saved?.fixes?.[misId ?? ""] : saved;
    if (made) return show(made.drawing, made.points);

    const outline = await within(outlineRef.current, OUTLINE_WAIT_MS).catch(() => null);
    if (runId.current !== myRun) return;
    if (outline) {
      changeCourse(newCourse(questionRef.current, outline, p));
      return openPart(0, { verdict: v, misconceptionId: misId, spoken });
    }

    try {
      const photo = await within(photoRef.current, PHOTO_WAIT_MS).catch(() => null);
      if (runId.current !== myRun) return;
      const drawn = postJson<DrawResponse>("/api/lesson", {
        mode: "draw",
        classLevel,
        ...tongue,
        plan: p,
        verdict: v,
        misconceptionId: misId,
        studentAnswer: spoken.join(" ").slice(0, 2000),
        photo: photo ?? undefined,
      });
      const res = await (saved ? within(drawn, LIVE_LIMIT_MS) : drawn);
      if (runId.current !== myRun) return;
      if (saved && !res.ok) throw new ShownError("generic");
      light("deepseek");
      show(
        res.ok
          ? { kind: "svg", svg: res.svg, wide: res.wide, steps: res.steps, spots: res.spots, photo: res.photo }
          : { kind: "text", captions: res.captions },
      );
    } catch (err) {
      if (runId.current !== myRun) return;
      if (saved) {
        // The saved drawing does not name the mistake, so the screen must not promise a red step.
        setVerdict("unclear");
        setMisconceptionId(null);
        return show(saved.drawing, saved.points);
      }
      setError(keyOf(err));
      setPhase("drawFailed");
    }
  }

  // ---------- a hard question, taught in parts ----------

  /** Draws one part. The next one is drawn while the student watches this one, so nobody waits for it. */
  function loadBoard(at: number, first: FirstAnswer): Promise<PartBoard> {
    const c = courseRef.current;
    if (!c) return Promise.reject(new ShownError("generic"));
    const saved = c.boards[at];
    if (saved) return Promise.resolve(saved);
    const running = boardJobs.current.get(at);
    if (running) return running;
    const jobs = boardJobs.current;
    const myRun = runId.current;
    const part = taskOfPart(c, at);
    const p = planOfPart(c, at);
    const answered = at === 0 ? first : { verdict: "unclear" as const, misconceptionId: null, spoken: [] };

    const job = (async (): Promise<PartBoard> => {
      // A wrong idea needs its red step, which only the usual drawing has.
      if (part.part.visual !== "drawing" && answered.verdict !== "misconception") {
        const exact = await postJson<{ drawing: Drawing | null; checked?: boolean | null }>("/api/senior/part", { classLevel, ...tongue, subject: p.subject, part }).catch(() => null);
        if (exact?.drawing) return { drawing: { kind: "svg", ...exact.drawing }, checked: exact.checked ?? null };
      }
      const photo = at === 0 ? await within(photoRef.current, PHOTO_WAIT_MS).catch(() => null) : null;
      const res = await postJson<DrawResponse>("/api/lesson", {
        mode: "draw", classLevel, ...tongue, plan: p, part,
        verdict: answered.verdict, misconceptionId: answered.misconceptionId,
        studentAnswer: answered.spoken.join(" ").slice(0, 2000) || "?",
        photo: photo ?? undefined,
      });
      const drawing: BoardDrawing = res.ok
        ? { kind: "svg", svg: res.svg, wide: res.wide, steps: res.steps, spots: res.spots, photo: res.photo }
        : { kind: "text", captions: res.captions };
      return { drawing, checked: null };
    })();
    jobs.set(at, job);
    job.then(
      (board) => {
        if (runId.current !== myRun || !courseRef.current) return;
        light("deepseek");
        changeCourse(withBoard(courseRef.current, at, board));
      },
      () => jobs.delete(at),
    );
    return job;
  }

  /** The questions about one part. Each has been solved a second time without its answer. */
  function loadChecks(at: number): Promise<CheckQuestion[]> {
    const c = courseRef.current;
    if (!c) return Promise.resolve([]);
    const saved = c.checks[at];
    if (saved) return Promise.resolve(saved);
    const running = checkJobs.current.get(at);
    if (running) return running;
    const jobs = checkJobs.current;
    const myRun = runId.current;
    const asked = c.checks.flatMap((list) => list?.map((q) => q.question) ?? []);
    const job = postJson<{ questions: CheckQuestion[] }>("/api/quiz", { classLevel, ...tongue, plan: planOfPart(c, at), asked }).then(({ questions }) => {
      if (runId.current === myRun && courseRef.current) changeCourse(withChecks(courseRef.current, at, questions));
      return questions;
    });
    jobs.set(at, job);
    job.catch(() => jobs.delete(at));
    return job;
  }

  async function openPart(at: number, first: FirstAnswer = { verdict: verdict ?? "unclear", misconceptionId, spoken: answersSoFar }) {
    const c = courseRef.current;
    if (!c) return;
    const myRun = runId.current;
    const here = () => runId.current === myRun && courseRef.current?.at === at;
    closeAsk();
    stopStepPlayback();
    setError(null);
    setTheme(null);
    setOutcome(null);
    setWrongPicks([]);
    setTryAt(0);
    setOtherWay(null);
    setQuietEnd(false);
    setPoints([]);
    setPad(EMPTY_PAD);
    setStep(1);
    changeCourse({ ...c, at });
    setPlan(planOfPart(c, at));
    if (!c.boards[at]) {
      setDrawing(null);
      setPhase("drawing");
    }
    try {
      const board = await loadBoard(at, first);
      if (!here()) return;
      setDrawing(board.drawing);
      setPhase("board");
      // Ringing things on the board comes once, in the first part.
      preparePoints(planOfPart(c, at), board.drawing, at === 0 && !c.marks[0] ? undefined : []);
      if (!c.marks[at]) void loadChecks(at).catch(() => {});
      if (at + 1 < c.outline.parts.length) void loadBoard(at + 1, first).catch(() => {});
    } catch (err) {
      if (!here()) return;
      setError(keyOf(err));
      setPhase("drawFailed");
    }
  }

  /** From a finished part to the next one, or to the result when it was the last. */
  function goOn() {
    const c = courseRef.current;
    if (!c) return;
    const next = nextPart(c);
    if (next !== null) return void openPart(next);
    closeAsk();
    setError(null);
    setOutcome("correct");
    setWhySaid(true);
    setQuietEnd(true);
    setPhase("done");
    wrapUp(c);
  }

  /** The quiz, the exam question and the recap after the last part are about the whole question. */
  function wrapUp(c: Course) {
    const whole: LessonPlan = { ...c.whole, check: planOfPart(c, c.at, tryAt).check };
    setPlan(whole);
    if (recap) return;
    askedRef.current = c.checks.flatMap((list) => list?.map((q) => q.question) ?? []);
    quizReadyRef.current = fetchQuiz(whole).catch(() => null);
    // The recap repeats what was taught. On its own the model once added that a big swing changes nothing.
    const taught = c.boards.flatMap((b) => (b?.drawing.kind === "svg" ? b.drawing.steps.slice(-2).map((s) => s.caption) : b?.drawing.captions.slice(-2) ?? []));
    void writeRecap(
      whole,
      `The student has finished all parts of the lesson: ${c.outline.parts.map((x) => x.title).join(", ")}. The teacher ended the parts with these words: "${taught.join(" ").slice(0, 1200)}" Give a two-line recap of the main idea in very simple words. Start with a kind word. Use only what the teacher said, and add no other claim, limit or exception.`,
    );
  }

  function newQuestion() {
    const c = courseRef.current;
    if (!c) return;
    setTryAt(tryAt + 1);
    setWrongPicks([]);
    setOtherWay(null);
    setPlan(planOfPart(c, c.at, tryAt + 1));
    setOutcome(null);
    setPhase("check");
  }

  /** The question in one drawing, for a student who has no time for all the parts. */
  function inOneDrawing() {
    const c = courseRef.current;
    if (!c) return;
    // Stops the parts that are still being drawn.
    runId.current += 1;
    stopStepPlayback();
    closeAsk();
    setQuizLoading(false);
    changeCourse(null);
    outlineRef.current = Promise.resolve(null);
    setPlan(c.whole);
    void runDraw(c.whole, verdict ?? "unclear", misconceptionId, answersSoFar);
  }

  /** The plan, waiting for it if the student was quicker. Null when it failed: startLesson then says so. */
  async function planReady(): Promise<LessonPlan | null> {
    const p = plan ?? (await planRef.current?.catch(() => null)) ?? null;
    return p?.school_topic ? p : null;
  }

  async function sendAnswer(said: string) {
    const text = said.trim();
    if (!text) {
      setError("needAnswer");
      return;
    }
    const myRun = runId.current;
    setError(null);
    const allAnswers = [...answersSoFar, text];
    const combinedAnswer = allAnswers.join(" ").slice(0, 2000);
    setAnswersSoFar(allAnswers);
    setAnswer("");
    setPhase("judging");

    const p = await planReady();
    if (!p || runId.current !== myRun) return;
    const saved = readyRef.current;

    try {
      const judged = postJson<JudgeResponse>("/api/judge", {
        classLevel,
        ...tongue,
        plan: p,
        studentAnswer: combinedAnswer,
      });
      const judgement: JudgeResponse = saved
        ? await within(judged, LIVE_LIMIT_MS).catch(() => ({ verdict: "unclear", misconceptionId: null, confidence: 0, degraded: true }))
        : await judged;
      if (runId.current !== myRun) return;
      if (!judgement.degraded) light("prism");

      if (judgement.verdict === "unclear" && probeCount < 1 && !saved) {
        try {
          const probe = await postJson<ChatResponse>("/api/chat", {
            classLevel,
            ...tongue,
            plan: p,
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
          await runDraw(p, "unclear", null, allAnswers);
          return;
        }
      }

      if (judgement.verdict === "misconception") {
        const mis = p.common_misconceptions.find((m) => m.id === judgement.misconceptionId) ?? null;
        if (mis) {
          setVerdict("misconception");
          setMisconceptionId(mis.id);
          await runDraw(p, "misconception", mis.id, allAnswers);
          return;
        }
        // No matching mistake in the plan: teach gently, do not accuse.
      }

      const safe: Verdict = judgement.verdict === "misconception" ? "unclear" : judgement.verdict;
      setVerdict(safe);
      setMisconceptionId(null);
      await runDraw(p, safe, null, allAnswers);
    } catch (err) {
      if (runId.current !== myRun) return;
      setError(keyOf(err));
      setAnswer(text);
      setPhase("collect");
    }
  }

  /** A picked idea needs no judging: the lesson was recorded for it. */
  function pickIdea(idea: Idea) {
    if (!plan) return;
    const v: Verdict = idea.mistake ? "misconception" : "correct";
    setAnswersSoFar([idea.text]);
    setAnswer("");
    setVerdict(v);
    setMisconceptionId(idea.mistake);
    void runDraw(plan, v, idea.mistake, [idea.text]);
  }

  async function skipToTeach() {
    const typed = answer.trim();
    const spoken = typed
      ? [...answersSoFar, typed]
      : answersSoFar.length
        ? answersSoFar
        : [t.dontKnowSaid];
    setAnswersSoFar(spoken);
    setAnswer("");
    setVerdict("unclear");
    setMisconceptionId(null);
    setPhase("drawing");
    const myRun = runId.current;
    const p = await planReady();
    if (p && runId.current === myRun) await runDraw(p, "unclear", null, spoken);
  }

  function prevStep() {
    if (phase === "board" && step > 1) setStep(step - 1);
  }

  function nextStep() {
    if (phase !== "board") return;
    if (step < totalSteps) setStep(step + 1);
    else if (theme) {
      closeAsk();
      setError(null);
      setOutcome("correct");
      setWhySaid(true);
      setPhase("done");
    }
    else goShow();
  }

  /** Puts one of the two drawings of the same idea on the board. */
  function putBoard(next: BoardDrawing, asks?: PointQuestion[]) {
    if (!plan) return;
    closeAsk();
    stopStepPlayback();
    setError(null);
    setPad(EMPTY_PAD);
    setStep(1);
    setDrawing(next);
    setPhase("board");
    const c = courseRef.current;
    if (c) changeCourse(withBoard(c, c.at, { drawing: next, checked: null }));
    preparePoints(plan, next, asks);
  }

  /** For a student who finds the drawing confusing: the same idea with less on the board. The old one stays if this fails. */
  async function drawAgain() {
    if (!plan || !drawing || phase !== "board" || theme) return;
    const first = drawing;
    const myRun = runId.current;
    const c = courseRef.current;
    const at = c?.at ?? 0;
    const here = () => runId.current === myRun && (courseRef.current?.at ?? 0) === at;
    // Ringing things comes once in a lesson, so a student who has done it is not asked again.
    const noRinging = shownRef.current || at > 0 || Boolean(c?.marks[0]);
    const wrongIdea = at === 0 && verdict === "misconception" && misconceptionId !== null;
    closeAsk();
    stopStepPlayback();
    setError(null);
    setPhase("drawing");
    const keepOld = (key: ErrorKey) => {
      setPhase("board");
      setError(key);
    };
    try {
      const res = await postJson<DrawResponse>("/api/lesson", {
        mode: "draw", classLevel, ...tongue, plan,
        ...(c && { part: taskOfPart(c, at) }),
        verdict: wrongIdea ? "misconception" : at === 0 && verdict && verdict !== "misconception" ? verdict : "unclear",
        misconceptionId: wrongIdea ? misconceptionId : null,
        studentAnswer: (at === 0 && answersSoFar.join(" ").trim().slice(0, 2000)) || "?",
        confusing: first.kind === "svg" ? first.steps.map((s) => s.caption) : first.captions,
      });
      if (!here()) return;
      if (!res.ok) return keepOld("generic");
      light("deepseek");
      const second: BoardDrawing = { kind: "svg", svg: res.svg, wide: res.wide, steps: res.steps, spots: res.spots };
      setTwice({ first, second, points: noRinging ? [] : points });
      putBoard(second, noRinging ? [] : undefined);
    } catch (err) {
      if (here()) keepOld(keyOf(err));
    }
  }

  /** The same idea again, told through cricket, cooking or a train. */
  async function explainWith(next: Theme) {
    if (!plan || !drawing) return;
    const myRun = runId.current;
    setError(null);
    closeAsk();
    stopStepPlayback();
    setPhase("drawing");
    const back = (key: ErrorKey) => {
      setWhySaid(true);
      setPhase("done");
      setError(key);
    };
    try {
      const res = await postJson<DrawResponse>("/api/lesson", {
        mode: "draw", classLevel, ...tongue, plan, verdict: "unclear", misconceptionId: null, studentAnswer: "?", theme: next,
      });
      if (runId.current !== myRun) return;
      if (!res.ok) return back("generic");
      light("deepseek");
      setTheme(next);
      setDrawing({ kind: "svg", svg: res.svg, wide: res.wide, steps: res.steps, spots: res.spots });
      setPad(EMPTY_PAD);
      setStep(1);
      setPhase("board");
    } catch (err) {
      if (runId.current === myRun) back(keyOf(err));
    }
  }

  async function startExam() {
    if (!plan || marking) return;
    const myRun = runId.current;
    setError(null);
    closeAsk();
    setWritten("");
    if (exam) {
      // The same question again, with a clean page.
      setExam({ ...exam, result: null });
      setPhase("exam");
      return;
    }
    setMarking(true);
    try {
      const res = await postJson<ExamQuestion>("/api/exam", { mode: "ask", classLevel, ...tongue, plan });
      if (runId.current !== myRun) return;
      light("deepseek");
      setExam({ ...res, result: null });
      setPhase("exam");
    } catch (err) {
      if (runId.current === myRun) setError(keyOf(err));
    } finally {
      if (runId.current === myRun) setMarking(false);
    }
  }

  async function sendExam() {
    const text = written.trim();
    if (!plan || !exam || marking) return;
    if (!text) {
      setError("needAnswer");
      return;
    }
    const myRun = runId.current;
    setError(null);
    setMarking(true);
    try {
      const { question, points: worth, model } = exam;
      const result = await postJson<ExamResult>("/api/exam", { mode: "mark", classLevel, ...tongue, plan, exam: { question, points: worth, model }, answer: text });
      if (runId.current !== myRun) return;
      light("deepseek");
      setExam({ ...exam, result });
      playSound(result.points.every((x) => x.got) ? "finish" : result.points.some((x) => x.got) ? "right" : "again");
    } catch (err) {
      if (runId.current === myRun) setError(keyOf(err));
    } finally {
      if (runId.current === myRun) setMarking(false);
    }
  }

  function startSketch() {
    closeAsk();
    setError(null);
    setPad(EMPTY_PAD);
    setPhase("sketch");
  }

  function backToResult() {
    setError(null);
    setWhySaid(true);
    setPhase("done");
  }

  function makeNotes(): Notes {
    const c = courseRef.current;
    // A wrong idea is put right in the first part.
    const fixedOn = c ? c.boards[0]?.drawing : drawing;
    const fix = fixedOn?.kind === "svg" ? fixedOn.steps.find((s) => s.fix) : undefined;
    const done = quiz && quiz.at >= quiz.questions.length ? quiz.picks.filter((pick, i) => pick === quiz.questions[i].correct_index).length : null;
    const svgIn = (el: Element | null | undefined) => el?.querySelector<SVGGElement>("svg > g[data-step]")?.ownerSVGElement ?? null;
    const section = (d: BoardDrawing | null | undefined, board: SVGSVGElement | null, title?: string): NoteSection => ({
      title,
      board,
      photo: d?.kind === "svg" && d.photo ? `${t.photoBy} ${[d.photo.credit, d.photo.licence].filter(Boolean).join(", ")}` : undefined,
      steps: Array.from({ length: d ? (d.kind === "svg" ? d.steps.length : d.captions.length) : 0 }, (_, i) => stepCaptionAt(d ?? null, i + 1)),
    });
    const sections = c
      ? c.outline.parts.map((part, i) => section(c.boards[i]?.drawing, svgIn(offstageRef.current?.children[i]), part.title))
      : [section(drawing, svgIn(boardRef.current))];
    const page = sections[0].board;
    // The right idea is written in green beside the crossed-out one.
    const rightIdea = fix && page?.querySelector(`g[data-step="${fix.step}"] text[fill="#2c6e4a" i]`)?.textContent?.trim();
    return {
      t,
      lang: talk,
      title: plan?.topic ?? topic,
      facts: [
        `${t.classWord} ${classLevel}`,
        ...(plan?.subject ? [t.subjects[plan.subject]] : []),
        new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric" }).format(new Date()),
      ],
      sections,
      remember: recap ?? plan?.check.why ?? "",
      fixed: fix && lastAnswer ? { before: lastAnswer, now: rightIdea || fix.caption } : null,
      score: quiz && done !== null ? t.notesScore(done, quiz.questions.length) : null,
      site: window.location.host,
    };
  }

  function submitDoubt(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void sendDoubt(doubt);
  }

  async function sendDoubt(text: string) {
    const q = text.trim();
    if (!plan || asking) return;
    if (!q) {
      setError("needQuestion");
      return;
    }
    const myRun = runId.current;
    setError(null);
    setAsking(true);
    const onBoard = drawing ? stepCaptionAt(drawing, step) : "";
    try {
      const res = await postJson<ChatResponse>("/api/chat", {
        classLevel,
        ...tongue,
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
      if (runId.current === myRun) setError(keyOf(err));
    } finally {
      if (runId.current === myRun) setAsking(false);
    }
  }

  function fetchQuiz(about = plan): Promise<{ questions: CheckQuestion[] }> {
    return postJson<{ questions: CheckQuestion[] }>("/api/quiz", { classLevel, ...tongue, plan: about, asked: askedRef.current });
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
      if (runId.current === myRun) setError(keyOf(err));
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

  /** This part is answered, and the student is only looking at it again. */
  const partSettled = course !== null && course.marks[course.at] !== null && wrongPicks.length === 0;
  const partLeft = course && nextPart(course);

  /** The student shows parts on the board, once, before the check question. */
  function goShow() {
    if (!points.length || shownRef.current) return void goCheck();
    closeAsk();
    setError(null);
    setByName(false);
    setPhase("show");
  }

  function takeMark(mark: Mark) {
    if (phase !== "show" || showing.state !== "ask" || !pointNow) return;
    if (!mark.hit) {
      playSound("again");
      setShowing((s) => ({ ...s, said: mark.why === "many" ? t.showMany : t.showNothing }));
      return;
    }
    const wanted = drawing?.kind === "svg" ? drawing.spots?.tall.find((s) => s.id === pointNow.answer)?.label : undefined;
    if (mark.hit.id === pointNow.answer || mark.hit.label === wanted) {
      playSound("right");
      setShowing((s) => ({ ...s, state: "right", said: null }));
      return;
    }
    playSound("again");
    const label = mark.hit.label;
    setShowing((s) =>
      s.misses + 1 >= MAX_MISSES
        ? { ...s, misses: s.misses + 1, state: "told", said: null }
        : { ...s, misses: s.misses + 1, said: missLine(talk, label) },
    );
  }

  function nextPoint() {
    if (showing.at + 1 < points.length) setShowing({ ...FIRST_SHOWING, at: showing.at + 1 });
    else void goCheck();
  }

  function startTeaching() {
    closeAsk();
    setError(null);
    setTeachback(null);
    setLecture("");
    setPhase("teach");
  }

  async function sendLecture(said: string) {
    const text = said.trim();
    if (!plan || marking) return;
    if (!text) {
      setError("needTeach");
      return;
    }
    const myRun = runId.current;
    setError(null);
    setMarking(true);
    try {
      const res = await postJson<Teachback>("/api/teachback", { classLevel, ...tongue, plan, explanation: text.slice(0, 2000) });
      if (runId.current !== myRun) return;
      light("deepseek");
      setTeachback(res);
      if (res.points.some((x) => x.covered) && !res.wrong_idea) playSound("finish");
    } catch (err) {
      if (runId.current === myRun) setError(keyOf(err));
    } finally {
      if (runId.current === myRun) setMarking(false);
    }
  }

  async function goCheck() {
    shownRef.current = true;
    closeAsk();
    setError(null);
    const c = courseRef.current;
    if (c) {
      if (partSettled) return goOn();
      const myRun = runId.current;
      setQuizLoading(true);
      const asks = await loadChecks(c.at).catch(() => []);
      if (runId.current !== myRun) return;
      setQuizLoading(false);
      const now = courseRef.current;
      if (now?.at !== c.at) return;
      if (!asks.length && nextPart({ ...now, marks: withMark(now, true).marks }) !== null) {
        // No question passed its second solve. A doubtful one is worse than none.
        changeCourse(withMark(now, true));
        return goOn();
      }
      setPlan(planOfPart(now, now.at, tryAt));
    }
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
    if (courseRef.current) changeCourse(withMark(courseRef.current, right));
    const c = courseRef.current;
    keepLesson();

    if (!right) {
      setWrongPicks((all) => [...all, index]);
      setOutcome("wrong");
      setPhase("done");
      if (!c) return;
      const said = await askChat(
        plan,
        `The student answered the check question "${plan.check.question}" with "${plan.check.options[index]}", which is wrong. Explain the idea behind the question from a different angle: an everyday comparison, or the first step to take in this same question. Use only the numbers and names of this question, never those of another example. Two or three short, kind sentences. Do not work out the answer or say which option is right.`,
      );
      if (runId.current === myRun && courseRef.current?.at === c.at) setOtherWay(said);
      return;
    }

    setOutcome("correct");
    setQuietEnd(false);
    if (c) {
      setWrongPicks([]);
      setOtherWay(null);
      setWhySaid(false);
      setPhase("done");
      if (nextPart(c) === null) wrapUp(c);
      return;
    }
    setWhySaid(false);
    const saved = readyRef.current;
    quizReadyRef.current = saved && !askedRef.current.length ? Promise.resolve({ questions: saved.quiz }) : fetchQuiz().catch(() => null);
    setRecap(saved?.recap ?? null);
    setPhase("done");
    if (saved) return keepLesson({ recap: saved.recap });

    await writeRecap(plan, `The student answered the check question correctly: "${plan.check.question}" -> "${plan.check.options[index]}". Give a two-line recap of the main idea in very simple words. Start with a kind word.`);
  }

  /** One line from 105B, or null: these lines are extras, and the lesson is complete without them. */
  async function askChat(about: LessonPlan, content: string): Promise<string | null> {
    const myRun = runId.current;
    const res = await postJson<ChatResponse>("/api/chat", { classLevel, ...tongue, plan: about, messages: [{ role: "user", content }] }).catch(() => null);
    if (res && runId.current === myRun) light("sarvam105b");
    return res?.reply ?? null;
  }

  async function writeRecap(about: LessonPlan, content: string) {
    const myRun = runId.current;
    const reply = await askChat(about, content);
    // Without a reply, the why line already explains the answer.
    if (!reply || runId.current !== myRun) return;
    setRecap(reply);
    keepLesson({ recap: reply });
  }

  // ---------- hands-free talking ----------

  const canAsk = plan !== null && (phase === "board" || (phase === "done" && outcome === "correct"));
  const handsState = useHandsFree({
    on: handsOn && consent,
    paused: listening || asking || marking || !(canAsk || phase === "collect" || (phase === "teach" && !teachback)),
    teacherTalking: audioState === "playing",
    spoken: audioState !== "playing" ? "" : phase === "board" && !askOpen ? stepCaptionAt(drawing, step) : spokenLine,
    lang: talk,
    keyterms,
    onStart: () => {
      if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
      stopStepPlayback();
      if (!canAsk) return;
      // A panel the student opened by hand stays open afterwards.
      if (!askOpen) voiceTurnRef.current = true;
      setAskOpen(true);
    },
    onWords: (text) => {
      if (phase === "collect") void sendAnswer(answer.trim() ? `${answer.trim()} ${text}` : text);
      else if (phase === "teach") appendTranscript("lecture", text);
      else if (canAsk) void sendDoubt(text);
    },
    onNothing: () => {
      if (voiceTurnRef.current) closeAsk();
      else handleReplay();
    },
    onFail: (key) => {
      setHandsOn(false);
      setError(key);
    },
    onSaaras: () => light("saaras"),
  });

  const handsToggle = (
    <button
      type="button"
      role="switch"
      aria-checked={handsOn && consent}
      className={handsOn && consent ? `${styles.hands} ${styles.handsOn}` : styles.hands}
      data-hearing={handsState === "hearing" || undefined}
      onClick={() => {
        if (!consent) {
          // Ticking the box is then all that is left to do.
          setHandsOn(true);
          return requireConsent();
        }
        setHandsOn((v) => !v);
      }}
    >
      <span className={styles.handsDot} aria-hidden="true" />
      <span>
        <strong>{t.handsFree}</strong>
        <span role="status">
          {handsState === "hearing" ? t.handsHearing : handsState === "reading" ? t.handsReading : t.handsOn}
        </span>
      </span>
    </button>
  );

  // The newest reply stays in view.
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [doubts.length, asking]);

  // The button just used is often gone on the next screen. Without this, the keyboard and a screen reader start again
  // from the top of the page. Focus moves only when it was lost, so typing and open menus are left alone.
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (lastPhase.current === phase) return;
    lastPhase.current = phase;
    const timer = window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      const next = phase === "board" ? boardRef.current?.closest("form, main")?.querySelector<HTMLElement>("[data-next]") : null;
      (next ?? panelRef.current)?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // A new question starts at its first line, wherever the last one was left.
  useEffect(() => {
    panelRef.current?.scrollTo(0, 0);
  }, [phase, quiz?.at, showing.at, showing.state, teachback]);

  // On its side, a phone scrolls the whole page: bring the part that changed into view.
  useEffect(() => {
    if (phase === "start" || !window.matchMedia("(max-width: 900px) and (max-height: 599px)").matches) return;
    const target = phase === "check" || phase === "done" || phase === "teach" || phase === "quiz" ? panelRef.current : boardRef.current;
    target?.scrollIntoView({ block: "start" });
  }, [phase]);

  // ---------- shared pieces ----------

  const partsList = course && (
    <PartsList course={course} t={t} open={phase === "board" || phase === "done"} busy={quizLoading} onOpen={(at) => void openPart(at)} />
  );

  const errorLine = error && (
    <p className={styles.error} role="alert">
      {t.errors[error]}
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
        {consentWarn && !handsOn && <strong>{t.consentFirst} </strong>}
        {consentWarn ? t.consentLong : t.consentShort}
      </span>
    </label>
  );

  // ---------- board: the teacher writes here ----------

  // The voice has finished this step, so the next button asks for a tap.
  const stepHeard = phase === "board" && !askOpen && voiceOn && (audioState === "ended" || audioState === "fallback");

  const replayButton = (
    <div className={styles.trayGroup}>
      <button type="button" className={`${styles.btnGhost} ${styles.btnReplay}`} onClick={handleReplay}>
        <ReplayIcon />
        <span>{t.replay}</span>
      </button>
    </div>
  );

  let surface: ReactNode;
  let tray: ReactNode = null;

  if (phase === "start") {
    const tooLong =
      topic.trim() &&
      pageText?.trim() &&
      topic.trim().length + pageText.trim().length + 16 > COMBINED_INPUT_MAX;

    const ideas = examplesFor(myClass, mySubject);
    const ready = READY.filter((n) => n.lang === lang);
    const noteCount = notesView === "ideas" ? ideas.length : notesView === "ready" ? ready.length : lessons.length;
    /** The three notes on show. Past the last page it starts again. */
    const pageOf = <T,>(all: T[]): T[] => {
      const page = notesPage % Math.max(1, Math.ceil(all.length / EXAMPLES_SHOWN));
      return all.slice(page * EXAMPLES_SHOWN, (page + 1) * EXAMPLES_SHOWN);
    };

    surface = (
      <div className={styles.ask}>
        <fieldset className={styles.subjects}>
          <legend className={styles.srOnly}>{t.subjectWord}</legend>
          {[null, ...subjectsForClass(myClass)].map((id) => (
            <label key={id ?? "any"} className={styles.subject}>
              <input type="radio" name="subject" value={id ?? "any"} checked={mySubject === id} onChange={() => changeStudent({ subject: id })} />
              <span>
                {id ? t.subjects[id] : t.anySubject}
                {mySubject === id && (
                  <svg viewBox="0 0 120 44" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                    <path d="M 26 8 C 52 1 98 2 113 14 C 124 28 96 41 58 41 C 22 42 0 33 4 20 C 8 9 34 3 72 5" pathLength="1" />
                  </svg>
                )}
              </span>
            </label>
          ))}
        </fieldset>

        <label className={styles.askTitle} htmlFor="topic-input">
          {t.askTitle}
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
            if (error === "needTopic") {
              setError(null);
            }
          }}
          placeholder={mySubject ? t.askHereIn(t.subjects[mySubject]) : t.askHere}
        />
        {errorLine}
        {!online && <p className={styles.offline} role="status">{t.offline}</p>}
        <div className={styles.askBody}>
        <div className={styles.askMain}>
          {!docReading && pageText === null && (
            <button type="button" className={`${styles.btnGhost} ${styles.camera}`} onClick={() => cameraRef.current?.click()}>
              <CameraIcon />
              {t.camera}
            </button>
          )}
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
                  : notesView === "ready"
                  ? pageOf(ready).map((n) => (
                      <StickyNote key={n.id} art={n.art} tag={t.readyTag(n.classLevel)} text={n.topic} lang={lang} onPick={() => void openReady(n.id)} />
                    ))
                  : pageOf(lessons).map((l) => (
                      <StickyNote
                        key={`${l.plan.topic}-${l.classLevel}-${l.lang}`}
                        tag={`${t.classWord} ${l.classLevel}${l.plan.subject ? `, ${t.subjects[l.plan.subject]}` : ""}${l.score ? `, ${t.quizScore(l.score.right, l.score.total)}` : ""}`}
                        text={l.plan.topic}
                        lang={l.lang}
                        onPick={() => openLesson(l)}
                      />
                    ))}
              </div>
              <div className={styles.noteLinks}>
                {noteCount > EXAMPLES_SHOWN && (
                  <button type="button" className={styles.btnText} onClick={() => setNotesPage((n) => n + 1)}>
                    {notesView === "ideas" ? t.moreIdeas : t.moreLessons}
                  </button>
                )}
                {(notesView === "ideas"
                  ? ([["ready", t.readyLessons, ready.length], ["lessons", t.pastLessons(lessons.length), lessons.length]] as const)
                  : ([["ideas", t.backToIdeas, 1]] as const)
                ).map(([view, label, count]) =>
                  count > 0 ? (
                    <button
                      key={view}
                      type="button"
                      className={styles.btnText}
                      onClick={() => {
                        setNotesView(view);
                        setNotesPage(0);
                      }}
                    >
                      {label}
                    </button>
                  ) : null,
                )}
                {notesView === "lessons" && (
                  <button type="button" className={styles.btnText} onClick={forgetLessons}>
                    {t.removeLessons}
                  </button>
                )}
              </div>
            </div>
          )}
          {docError && (
            <p className={styles.error} role="alert">
              {t.errors[docError]}
            </p>
          )}
          {pageText !== null && (
            <div className={styles.docPreview}>
              <div className={styles.docPreviewHead}>
                <label htmlFor="page-text" className={styles.label}>
                  {t.pageLabel}{docPageCount > 1 ? ` (${t.pages(docPageCount)})` : ""}
                </label>
                <button type="button" className={styles.btnText} onClick={removePageText}>
                  {t.removePage}
                </button>
              </div>
              {found.length > 0 && (
                <div role="group" aria-label={t.pickQuestion} ref={showQuestions}>
                  <p className={styles.label}>{t.pickQuestion}</p>
                  <div className={styles.quick}>
                    {found.map((q, i) => (
                      <button key={`${i}-${q}`} type="button" className={styles.quickItem} aria-pressed={pageText === q} onClick={() => setPageText(q)}>
                        {q.length > 90 ? `${q.slice(0, 88)}...` : q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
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
                  {t.pageCut(pageText.length)}
                </p>
              )}
              {tooLong && (
                <p className={styles.hint}>
                  {t.tooLong(COMBINED_INPUT_MAX)}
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
            aria-label={t.textbookPage}
            hidden
            onChange={handleFileChange}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            aria-label={t.camera}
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
            <span className={docReading ? undefined : styles.wordy}>{docReading ? t.readingPage(docElapsed) : pageText !== null ? t.replacePage : t.upload}</span>
          </button>
          {docReading ? (
            <button type="button" className={styles.btnGhost} onClick={cancelDocRead}>
              {t.cancel}
            </button>
          ) : (
            <span className={styles.trayHint}>{t.uploadHint}</span>
          )}
        </div>
        <button key="start" type="submit" className={styles.btnPrimary}>
          {t.start}
          <NextIcon />
        </button>
      </>
    );
  } else if (phase === "planning") {
    surface = (
      <Writing title={t.planning} note={t.planningNote} />
    );
  } else if (phase === "drawFailed") {
    surface = (
      <div className={styles.written}>
        <p className={styles.writtenMain}>{t.drawFailed}</p>
        {errorLine}
        <p className={styles.hint}>{t.drawFailedNote}</p>
      </div>
    );
    tray = (
      <button
        type="button"
        className={`${styles.btnPrimary} ${styles.trayEnd}`}
        onClick={() => (course ? void openPart(course.at) : plan && void runDraw(plan, verdict ?? "unclear", misconceptionId, answersSoFar))}
      >
        {t.drawAgain}
      </button>
    );
  } else if (drawing && (phase === "board" || phase === "show" || phase === "check" || phase === "done" || phase === "teach" || phase === "quiz" || phase === "exam" || phase === "sketch")) {
    surface = phase === "exam" && exam ? (
      <ExamSheet t={t} lang={talk} exam={exam} />
    ) : phase === "sketch" ? (
      <SketchPad t={t} drawing={drawing} lang={talk} pad={pad} onChange={setPad} />
    ) : (
      <Board
        drawing={drawing}
        step={step}
        lang={talk}
        // The words follow the voice only while it says this very sentence, not a reason or a hint after it.
        now={(phase === "board" && !askOpen) || (phase === "show" && spokenLine === pointNow?.question) ? wordNow : null}
        plain={phase === "show" || phase === "check" || phase === "teach" || phase === "quiz" || outcome === "wrong"}
        replay={replayNonce}
        quiet={phase !== "board"}
        line={phase === "show" ? pointNow?.question : phase === "teach" ? "" : undefined}
        pointing={
          phase === "show" && pointNow
            ? { round: pointNow.question, open: showing.state === "ask", ring: showing.state === "told" ? pointNow.answer : null, onMark: takeMark }
            : undefined
        }
      />
    );

    tray =
      phase === "board" ? (
        <>
          {replayButton}
          <ol className={styles.steps} aria-label={t.steps}>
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
                    aria-label={`${t.stepOf(n, totalSteps)}${isFix ? `, ${t.stepFix}` : ""}`}
                    onClick={() => setStep(n)}
                  >
                    {n}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className={styles.trayGroup}>
            <button type="button" className={`${styles.btnGhost} ${styles.btnBack}`} onClick={prevStep} disabled={step <= 1}>
              <Icon name="back" />
              {t.back}
            </button>
            <button data-next type="button" className={`${styles.btnPrimary} ${styles.btnNext} ${stepHeard ? styles.btnReady : ""}`} onClick={nextStep} disabled={quizLoading}>
              {step < totalSteps ? t.next : theme ? t.themeDone : quizLoading ? t.writingQuiz : partSettled ? (partLeft !== null ? t.nextPart : t.themeDone) : t.toCheck}
              <NextIcon />
            </button>
          </div>
        </>
      ) : phase === "sketch" ? null : (
        replayButton
      );
  } else if (phase === "judging" || phase === "drawing") {
    surface = (
      <Writing
        topic={plan?.topic ?? opening?.topic}
        title={phase === "judging" ? t.reading : t.drawingIt}
        note={phase === "drawing" ? t.drawingNote : undefined}
      />
    );
  } else {
    // collect and notice: the teacher's own words are the main thing on the board.
    surface = (
      <div className={styles.written} aria-live="polite" data-long={(teacherLine ?? "").length > 150 ? "very" : (teacherLine ?? "").length > 85 || undefined}>
        {(plan ?? opening) && <p className={styles.writtenTopic}><MathText text={(plan ?? opening)?.topic ?? ""} /></p>}
        {opening?.picture && probeCount === 0 && phase === "collect" && <Sketch svg={opening.picture} className={styles.openerPicture} />}
        <p className={styles.writtenMain}>
          <Handwriting text={teacherLine ?? ""} now={wordNow} />
        </p>
      </div>
    );
    tray = replayButton;
    if (phase === "notice") {
      tray = (
        <>
        {replayButton}
        <button
          key="change-topic"
          type="button"
          className={`${styles.btnPrimary} ${styles.trayEnd}`}
          onClick={() => resetLesson(true)}
        >
          {t.changeTopic}
        </button>
        </>
      );
    }
  }

  // ---------- panel: the student answers here ----------

  let panel: ReactNode = null;
  if (phase === "collect") {
    panel = (
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void sendAnswer(answer);
        }}
      >
        <label className={styles.panelTitle} htmlFor="answer-input">
          {t.yourAnswer}
        </label>
        <p className={styles.hint}>{ideas.length ? t.pickIdea : t.guessFine}</p>
        {ideas.length > 0 && (
          <ul className={styles.guesses}>
            {ideas.map((idea) => (
              <li key={idea.text}>
                <button type="button" className={styles.quickItem} onClick={() => pickIdea(idea)}>
                  <span><MathText text={idea.text} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea
          id="answer-input"
          name="answer"
          ref={answerRef}
          className={styles.textarea}
          rows={ideas.length ? 2 : 5}
          maxLength={1500}
          value={answer}
          onChange={(e) => {
            setAnswer(e.target.value);
            if (error === "needAnswer") {
              setError(null);
            }
          }}
          placeholder={t.writeThink}
        />
        {errorLine}
        {consentLine}
        <div className={styles.actions}>
          <button key="answer" type="submit" className={styles.btnPrimary}>
            {t.sendAnswer}
            <Icon name="send" />
          </button>
          <MicButton
            lang={talk}
            consent={consent}
            onRequireConsent={requireConsent}
            keyterms={keyterms}
            onTranscript={(text) => appendTranscript("answer", text)}
            onListen={handleListen}
            onSaarasUsed={() => light("saaras")}
            onError={setError}
          />
        </div>
        <button type="button" className={styles.btnText} onClick={skipToTeach}>
          {t.dontKnow}
        </button>
        {handsOn && handsToggle}
      </form>
    );
  } else if (phase === "judging" || phase === "drawing" || phase === "drawFailed") {
    panel = (
      <>
        <h2 className={styles.panelTitle}>{t.youSaid}</h2>
        <p className={styles.quote}>{lastAnswer}</p>
      </>
    );
  } else if (phase === "board") {
    panel =
      theme ? (
        <>
          <h2 className={styles.panelTitle}>{t.themes[theme]}</h2>
          <p>{plan?.topic}</p>
        </>
      ) : course && (course.at > 0 || verdict !== "misconception") ? (
        <h2 className={styles.panelTitle}>{t.partOf(course.at + 1, course.outline.parts.length)}</h2>
      ) : verdict === "misconception" ? (
        <>
          <h2 className={`${styles.panelTitle} ${styles.textRed}`}>{t.fixTitle}</h2>
          <p className={styles.aside}>{t.fixNote}</p>
          <div>
            <p className={styles.label}>{t.youSaid}</p>
            <p className={`${styles.quote} ${styles.quoteFix}`}>{lastAnswer}</p>
          </div>
        </>
      ) : verdict === "correct" ? (
        <>
          <h2 className={`${styles.panelTitle} ${styles.textGreen}`}>{t.gotIt}</h2>
          <p className={styles.aside}>{t.gotItNote}</p>
        </>
      ) : verdict === "partial" ? (
        <>
          <h2 className={styles.panelTitle}>{t.goodStart}</h2>
          <p className={styles.aside}>{t.goodStartNote}</p>
        </>
      ) : (
        <>
          <h2 className={styles.panelTitle}>{t.together}</h2>
          <p className={styles.aside}>{t.togetherNote}</p>
        </>
      );
  } else if (phase === "show" && pointNow && drawing?.kind === "svg") {
    const settled = showing.state !== "ask";
    panel = (
      <>
        <h2 className={showing.state === "right" ? `${styles.panelTitle} ${styles.textGreen}` : styles.panelTitle}>
          {showing.state === "right" ? t.showRight : t.showTitle}
        </h2>
        {settled ? (
          <p role="status"><MathText text={showing.state === "told" ? toldLine(talk, pointNow.why) : pointNow.why} /></p>
        ) : (
          <>
            <p className={styles.showAsk}><MathText text={pointNow.question} /></p>
            <p className={showing.said ? styles.showSaid : styles.hint} role="status">
              {showing.said ?? (byName ? t.showNamesHow : t.showHow)}
            </p>
          </>
        )}
        {settled ? (
          <button type="button" className={`${styles.btnPrimary} ${styles.quizNext}`} onClick={nextPoint} disabled={quizLoading} autoFocus>
            {showing.at + 1 < points.length ? t.nextQuestion : quizLoading ? t.writingQuiz : t.toCheck}
          </button>
        ) : byName ? (
          <ul className={styles.names}>
            {(drawing.spots?.tall ?? []).map((spot) => (
              <li key={spot.id}>
                <button type="button" className={styles.quickItem} onClick={() => takeMark({ hit: spot })}>
                  {spot.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {!settled && (
          <div className={styles.again}>
            {!byName && (
              <button type="button" className={styles.btnText} onClick={() => setByName(true)}>
                {t.showNames}
              </button>
            )}
            <button type="button" className={styles.btnText} onClick={goCheck}>
              {t.showSkip}
            </button>
          </div>
        )}
      </>
    );
  } else if (phase === "teach" && plan) {
    const covered = teachback?.points.filter((x) => x.covered).length ?? 0;
    panel = teachback ? (
      <>
        <h2 className={`${styles.panelTitle} ${covered === teachback.points.length && !teachback.wrong_idea ? styles.textGreen : ""}`} role="status">
          {covered === teachback.points.length && !teachback.wrong_idea ? t.teachAll : covered ? t.teachScore(covered, teachback.points.length) : t.goodStart}
        </h2>
        <p>{teachback.reply}</p>
        {teachback.wrong_idea && (
          <div className={styles.verdict}>
            <p className={styles.label}>{t.teachFix}</p>
            <p>{teachback.wrong_idea}</p>
          </div>
        )}
        <ul className={styles.ideas}>
          {teachback.points.map((x) => (
            <li key={x.text} className={x.covered ? styles.ideaSaid : undefined}>
              {x.covered ? <CheckIcon /> : <span className={styles.ideaOpen} aria-hidden="true" />}
              <span>
                {x.text}
                <span className={styles.srOnly}> ({x.covered ? t.teachSaid : t.teachMissing})</span>
              </span>
            </li>
          ))}
        </ul>
        {errorLine}
        <div className={styles.actions}>
          <button type="button" className={styles.btnPrimary} onClick={startQuiz} disabled={quizLoading}>
            {quizLoading ? t.writingQuiz : t.practise}
          </button>
          <button type="button" className={styles.btnGhost} onClick={() => setTeachback(null)}>
            {t.teachAgain}
          </button>
        </div>
        <button type="button" className={styles.btnText} onClick={() => resetLesson(false)}>
          {t.another}
        </button>
      </>
    ) : (
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void sendLecture(lecture);
        }}
      >
        <label className={styles.panelTitle} htmlFor="lecture-input">
          {t.teachPrompt}
        </label>
        <p className={styles.hint}>{t.teachHow}</p>
        <textarea
          id="lecture-input"
          name="lecture"
          className={styles.textarea}
          rows={5}
          maxLength={2000}
          value={lecture}
          onChange={(e) => {
            setLecture(e.target.value);
            if (error === "needTeach") setError(null);
          }}
          placeholder={t.teachWrite}
        />
        {errorLine}
        {consentLine}
        <div className={styles.actions}>
          <button key="teachback" type="submit" className={styles.btnPrimary} disabled={marking}>
            {marking ? t.teachReading : t.teachSend}
          </button>
          <MicButton
            lang={talk}
            consent={consent}
            onRequireConsent={requireConsent}
            keyterms={keyterms}
            onTranscript={(text) => appendTranscript("lecture", text)}
            onListen={handleListen}
            onSaarasUsed={() => light("saaras")}
            onError={setError}
          />
        </div>
        <button
          type="button"
          className={styles.btnText}
          onClick={() => {
            setError(null);
            setWhySaid(true);
            setPhase("done");
          }}
        >
          {t.close}
        </button>
      </form>
    );
  } else if (phase === "exam" && exam) {
    const { result } = exam;
    const got = result?.points.filter((x) => x.got).length ?? 0;
    panel = result ? (
      <>
        <h2 className={`${styles.result} ${got === result.points.length ? styles.textGreen : ""}`} role="status">
          {t.examScore(got, result.points.length)}
        </h2>
        {result.wrong_idea && <p className={styles.fixNote}>{result.wrong_idea}</p>}
        {result.tip && <p>{result.tip}</p>}
        <details className={styles.model}>
          <summary>{t.examModel}</summary>
          <p><MathText text={exam.model} /></p>
        </details>
        <div className={styles.actions}>
          <button type="button" className={styles.btnPrimary} onClick={() => void startExam()}>
            {t.examAgain}
          </button>
          <button type="button" className={styles.btnGhost} onClick={backToResult}>
            {t.themeDone}
          </button>
        </div>
      </>
    ) : (
      <form
        className={styles.stack}
        onSubmit={(e) => {
          e.preventDefault();
          void sendExam();
        }}
      >
        <label htmlFor="exam-answer" className={styles.panelTitle}>
          {t.examStart}
        </label>
        <p className={styles.hint}>{t.examHow}</p>
        <textarea
          id="exam-answer"
          name="examAnswer"
          className={`${styles.textarea} ${styles.ruled}`}
          rows={7}
          maxLength={2500}
          value={written}
          disabled={marking}
          onChange={(e) => {
            setWritten(e.target.value);
            if (error === "needAnswer") setError(null);
          }}
        />
        {errorLine}
        {consentLine}
        <div className={styles.actions}>
          <button key="exam" type="submit" className={styles.btnPrimary} disabled={marking}>
            {marking ? t.examReading : t.examSend}
          </button>
          <MicButton
            lang={talk}
            consent={consent}
            onRequireConsent={requireConsent}
            keyterms={keyterms}
            onTranscript={(text) => appendTranscript("exam", text)}
            onListen={handleListen}
            onSaarasUsed={() => light("saaras")}
            onError={setError}
          />
        </div>
        <button type="button" className={styles.btnText} onClick={backToResult}>
          {t.close}
        </button>
      </form>
    );
  } else if (phase === "sketch" && drawing?.kind === "svg") {
    panel = <SketchPanel t={t} pad={pad} onChange={setPad} names={sketchNames} className={{ main: styles.btnPrimary, other: styles.btnGhost, text: styles.btnText, chip: styles.quickItem, chips: styles.quick, title: styles.panelTitle, hint: styles.hint, actions: styles.actions }} onDone={backToResult} />;
  } else if (phase === "check" && plan) {
    panel = (
      <>
        <h2 className={styles.panelTitle}><MathText text={plan.check.question} /></h2>
        <ol className={styles.options}>
          {plan.check.options.map((opt, i) => (
            <li key={`${opt}-${i}`}>
              <button
                type="button"
                className={wrongPicks.includes(i) ? `${styles.option} ${styles.optionTried}` : styles.option}
                disabled={wrongPicks.includes(i)}
                onClick={() => chooseOption(i)}
              >
                <span className={styles.optionLetter}>{t.letters[i]}</span>
                <span><MathText text={opt} /></span>
              </button>
            </li>
          ))}
        </ol>
      </>
    );
  } else if (phase === "done" && plan) {
    panel =
      outcome === "correct" && partLeft !== null && course && !quietEnd ? (
        <>
          <h2 className={`${styles.result} ${styles.textGreen}`} role="status">
            <Tick />
            {t.right}
          </h2>
          <p><MathText text={plan.check.why} /></p>
          <div className={styles.actions}>
            <button type="button" className={styles.btnPrimary} onClick={goOn} autoFocus>
              {t.nextPart}
              <NextIcon />
            </button>
          </div>
          {partsList}
          <button type="button" className={styles.btnText} onClick={() => setAskOpen(true)}>
            {t.askQuestion}
          </button>
        </>
      ) : outcome === "correct" ? (
        <>
          <h2 className={`${styles.result} ${styles.textGreen}`} role="status">
            <Tick />
            {quietEnd ? t.partsDone : t.right}
          </h2>
          {!quietEnd && <p><MathText text={plan.check.why} /></p>}
          <div className={styles.actions}>
            <button type="button" className={styles.btnPrimary} onClick={startQuiz} disabled={quizLoading}>
              {!quizLoading && <Icon name="star" />}
              {quizLoading ? t.writingQuiz : t.practise}
            </button>
          </div>
          <div className={styles.tiles}>
            <button type="button" className={styles.tile} onClick={startTeaching}>
              <Icon name="teach" />
              {t.teachBack}
            </button>
            {drawing?.kind === "svg" && (
              <button type="button" className={styles.tile} onClick={startSketch}>
                <Icon name="pencil" />
                {t.drawStart}
              </button>
            )}
            {classLevel >= 9 && (
              <button type="button" className={styles.tile} onClick={() => void startExam()} disabled={marking}>
                <Icon name="exam" />
                {marking ? t.examMaking : t.examStart}
              </button>
            )}
            <button type="button" className={styles.tile} onClick={() => setAskOpen(true)}>
              <Icon name="hand" />
              {t.askQuestion}
            </button>
            <button type="button" className={styles.tile} onClick={() => setNotesOpen(true)}>
              <Icon name="notes" />
              {t.notes}
            </button>
          </div>
          <div className={styles.recap}>
            <h3 className={styles.label}>{t.remember}</h3>
            <p className={styles.recapText} aria-live="polite">
              <MathText text={recap ?? t.recapWait} />
            </p>
          </div>
          {errorLine}
          {partsList}
          <div role="group" aria-label={t.themeTitle}>
            <h3 className={styles.label}>{t.themeTitle}</h3>
            <div className={styles.quick}>
              {THEME_IDS.map((id) => (
                <button key={id} type="button" className={styles.quickItem} aria-pressed={theme === id} onClick={() => void explainWith(id)}>
                  {t.themes[id]}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.again}>
            {classLevel > 1 && (
              <button type="button" className={styles.btnText} onClick={() => startLesson(Math.max(1, classLevel - 3))}>
                {t.simpler}
              </button>
            )}
            {!course && !readyId && classLevel >= SENIOR_FIRST_CLASS ? (
              <button type="button" className={styles.btnText} onClick={() => startLesson(levelNow, "more")}>
                {t.moreDetail}
              </button>
            ) : classLevel < 12 && (
              <button type="button" className={styles.btnText} onClick={() => startLesson(Math.min(12, classLevel + 3))}>
                {t.deeper}
              </button>
            )}
            <button type="button" className={styles.btnText} onClick={() => resetLesson(false)}>
              {t.another}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 className={`${styles.result} ${styles.textRed}`} role="status">
            {t.notQuite}
          </h2>
          {otherWay ? <p role="status"><MathText text={otherWay} /></p> : <p>{t.notQuiteNote}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.btnPrimary} onClick={reviewBoard}>
              {t.lookAgain}
            </button>
            {course?.checks[course.at]?.[tryAt + 1] ? (
              <button type="button" className={styles.btnGhost} onClick={newQuestion}>
                {t.tryNew}
              </button>
            ) : (
              <button type="button" className={styles.btnGhost} onClick={() => void goCheck()}>
                {t.tryAgain}
              </button>
            )}
          </div>
          {course && (
            <button type="button" className={styles.btnText} onClick={goOn}>
              {partLeft !== null ? t.skipPart : t.finish}
            </button>
          )}
        </>
      );
  }

  if (phase === "quiz" && quiz) {
    const total = quiz.questions.length;
    const score = quiz.picks.filter((pick, i) => pick === quiz.questions[i].correct_index).length;
    panel = quizNow ? (
      <>
        <ol className={styles.quizDots} aria-label={t.questionOf(quiz.at + 1, total)}>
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
        <h2 className={styles.panelTitle}><MathText text={quizNow.question} /></h2>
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
                  <span className={styles.optionLetter}>{t.letters[i]}</span>
                  <span>
                    <MathText text={opt} />
                    {right && <span className={styles.srOnly}> ({t.rightAnswer})</span>}
                    {wrong && <span className={styles.srOnly}> ({t.yourWrongAnswer})</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {quizPick !== undefined && (
          <div className={quizPick === quizNow.correct_index ? `${styles.verdict} ${styles.verdictRight}` : styles.verdict} role="status">
            <p className={styles.label}>{quizPick === quizNow.correct_index ? t.thatsRight : t.notThisTime}</p>
            <p><MathText text={quizNow.why} /></p>
          </div>
        )}
        {quizPick !== undefined && (
          <button type="button" className={`${styles.btnPrimary} ${styles.quizNext}`} onClick={nextQuiz} autoFocus>
            {quiz.at + 1 < total ? t.nextQuestion : t.seeScore}
          </button>
        )}
      </>
    ) : (
      <>
        <ScoreStars score={score} total={total} />
        <h2 className={`${styles.result} ${score === total ? styles.textGreen : ""}`} role="status">
          {t.score(score, total)}
        </h2>
        <p>
          {score === total
            ? t.scoreAll
            : score > 0
              ? t.scoreSome
              : t.scoreNone}
        </p>
        {score < total && (
          <ul className={styles.missed}>
            {quiz.questions.map((q, i) =>
              quiz.picks[i] === q.correct_index ? null : (
                <li key={q.question}>
                  <p className={styles.label}><MathText text={q.question} /></p>
                  <p>{q.options[q.correct_index]}</p>
                </li>
              ),
            )}
          </ul>
        )}
        {errorLine}
        <div className={styles.actions}>
          <button type="button" className={styles.btnPrimary} onClick={startQuiz} disabled={quizLoading}>
            {quizLoading ? t.writingQuiz : t.newQuestions}
          </button>
          <button type="button" className={styles.btnGhost} onClick={reviewBoard}>
            {t.seeDrawing}
          </button>
        </div>
        <div className={styles.again}>
          {classLevel < 12 && (
            <button type="button" className={styles.btnText} onClick={() => startLesson(Math.min(12, classLevel + 3))}>
              {t.deeper}
            </button>
          )}
          <button type="button" className={styles.btnText} onClick={() => resetLesson(false)}>
            {t.another}
          </button>
        </div>
      </>
    );
  }

  // A worked sum or a plotted graph is exact, so only a drawing can be drawn another way.
  const drawn = !course || course.outline.parts[course.at]?.visual === "drawing" || (course.at === 0 && verdict === "misconception");
  const other = twice && (drawing === twice.second ? twice.first : drawing === twice.first ? twice.second : null);
  const redrawLine = theme || !drawing || !drawn ? null : other && twice ? (
    <button
      type="button"
      className={styles.btnText}
      onClick={() => {
        setTwice({ ...twice, points });
        putBoard(other, shownRef.current ? [] : twice.points);
      }}
    >
      {other === twice.first ? t.firstDrawing : t.newDrawing}
    </button>
  ) : (
    <button type="button" className={styles.btnText} onClick={() => void drawAgain()}>
      {t.redraw}
    </button>
  );

  if (canAsk && askOpen) {
    panel = (
      <form className={styles.form} onSubmit={submitDoubt}>
        <label className={styles.panelTitle} htmlFor="doubt-input">
          {t.askTeacher}
        </label>
        {(doubts.length > 0 || asking) && (
          <ol className={styles.thread} aria-live="polite">
            {doubts.map((d, i) => (
              <li key={i} className={styles.turn} ref={i === doubts.length - 1 ? threadEndRef : undefined}>
                <p className={styles.said}><MathText text={d.q} /></p>
                <p className={styles.reply}>
                  <Handwriting text={d.a} now={i === doubts.length - 1 ? wordNow : null} />
                </p>
              </li>
            ))}
            {asking && <li className={styles.hint}>{t.thinking}</li>}
          </ol>
        )}
        <div className={styles.quick}>
          {t.quick.map((q) => (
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
          placeholder={doubts.length ? t.askMore : t.notClear}
          autoFocus={!handsOn}
        />
        {errorLine}
        {consentLine}
        <div className={styles.actions}>
          <button key="ask" type="submit" className={styles.btnPrimary} disabled={asking}>
            {asking ? t.thinkingShort : t.ask}
          </button>
          <MicButton
            lang={talk}
            consent={consent}
            onRequireConsent={requireConsent}
            keyterms={keyterms}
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
          {phase === "board" ? t.backToDrawing : t.close}
        </button>
        {handsOn && handsToggle}
      </form>
    );
  } else if (phase === "board") {
    panel = (
      <>
        {panel}
        {!theme && partsList}
        <div className={styles.actions}>
          <button type="button" className={styles.btnGhost} onClick={() => setAskOpen(true)}>
            <Icon name="hand" />
            {t.askStep}
          </button>
        </div>
        {handsToggle}
        {consentWarn && consentLine}
        {errorLine}
        {redrawLine}
        {course && !theme && course.at === 0 && !course.marks[0] && (
          <button type="button" className={styles.btnText} onClick={inOneDrawing}>
            {t.oneDrawing}
          </button>
        )}
      </>
    );
  }

  // ---------- the teacher ----------

  let mood: TeacherMood = "idle";
  if (phase === "planning" || phase === "judging" || phase === "drawing" || asking || marking || quizLoading) mood = "thinking";
  else if (listening || handsState === "hearing") mood = "listening";
  else if (audioState === "playing") mood = "talking";
  else if (phase === "done" && outcome === "correct") mood = "happy";
  else if (phase === "quiz" && quiz && !quizNow) {
    const right = quiz.picks.filter((pick, i) => pick === quiz.questions[i].correct_index).length;
    if (right * 2 > quiz.questions.length) mood = "happy";
  }

  const canSpeak = voiceOn && !listening && ((phase === "board" && !askOpen) || spokenLine !== "");
  const voiceNote = phase === "start"
    ? ""
    : !canSpeak
    ? ""
    : audioState === "loading" && mood !== "happy"
      ? t.gettingReady
      : audioState === "blocked"
        ? t.tapToHear
        : audioState === "fallback"
          ? t.voiceDown
          : audioState === "ended"
            ? t.tapAgain
            : "";

  // Each new name rubs the board clean first.
  const boardName =
    phase === "start" || phase === "planning" || phase === "drawFailed"
      ? phase
      : phase === "judging" || phase === "drawing"
        ? "writing"
        : phase === "collect" || phase === "notice"
          ? `asks-${probeCount}`
          : phase === "exam" || phase === "sketch"
            ? phase
            : theme
              ? `drawing-${theme}`
              : course
                ? `part-${course.at}`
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
          onChange={phase === "start" ? changeStudent : undefined}
        />
        <WipeBoard name={boardName}>{surface}</WipeBoard>
      </div>
      <div className={tray ? styles.tray : `${styles.tray} ${styles.trayEmpty}`}><TrayPens />{tray}</div>
    </>
  );

  return (
    <div
      className={styles.page}
      data-busy={["planning", "judging", "drawing"].includes(phase) || marking || asking || quizLoading || docReading || undefined}
      onClickCapture={(e) => {
        const hit = (e.target as Element).closest("button, input[type=radio]");
        if (hit && !hit.hasAttribute("data-own-sound")) playSound("tap");
      }}
    >
      <Classroom lang={lang} />
      <Belongings />
      <ClickInk />
      <header className={styles.topbar}>
        <h1 className={styles.brand}>
          <svg className={styles.logo} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <rect x="2" y="4" width="44" height="33" rx="6" fill="#fff" stroke="#7f8f99" strokeWidth="3" />
            <path d="M10 25C14 13 19 13 21 20S27 29 31 20 36 14 39 16" fill="none" stroke="var(--blue)" strokeWidth="4" strokeLinecap="round" />
            <rect x="7" y="38" width="34" height="6" rx="2.5" fill="#7f8f99" />
            <rect x="27" y="36.5" width="9" height="4" rx="1.5" fill="var(--red)" />
          </svg>
          <span>{t.app}</span>
        </h1>
        {phase === "start" ? (
          <fieldset className={styles.langs}>
            <legend className={styles.srOnly}>{t.teachIn}</legend>
            {LANGS.map((l) => (
              <label key={l.code} className={styles.lang}>
                <input type="radio" name="lang" value={l.code} checked={lang === l.code} onChange={() => changeStudent({ lang: l.code })} />
                <span lang={l.code}>{l.label}</span>
              </label>
            ))}
          </fieldset>
        ) : (
          <ol className={styles.stages} aria-label={t.progress}>
            {t.stages.map((label, i) => (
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
          <SchoolBell label={t.ringBell} />
          <WallClock />
          <SoundMenu t={t} prefs={prefs} onChange={changePrefs} view={view} onView={changeView} />
          {phase !== "start" && (
            <button type="button" className={styles.btnGhost} onClick={() => resetLesson(false)}>
              <Icon name="plus" />
              {t.newLesson}
            </button>
          )}
        </div>
      </header>

      <main className={phase === "start" ? `${styles.main} ${styles.mainStart}` : styles.main}>
        <section ref={boardRef} className={styles.boardArea} aria-label={t.whiteboard}>
          {/* One form throughout, so the board itself is never replaced and can be rubbed clean. */}
          <form onSubmit={(e) => (phase === "start" ? handleStart(e) : e.preventDefault())}>{board}</form>
        </section>
          <section ref={panelRef} className={styles.panel} aria-label={t.yourSide} tabIndex={-1}>
            {phase === "start" ? <StartWall lang={lang} /> : null}
            {phase !== "start" && panel ? <div className={styles.notebook}>{panel}</div> : panel}
            <div className={mood === "happy" || (phase === "done" && outcome === "correct") ? `${styles.teacherSpot} ${styles.teacherCheer}` : styles.teacherSpot}>
              {phase === "start" ? (
                <p className={`${styles.bubble} ${styles.greeting}`} aria-live="polite">
                  <strong>{t.greet}</strong>
                  <span>
                    {t.classWord} {classLevel}: {t.classNote[bandForClass(classLevel).id]}
                  </span>
                </p>
              ) : (
                <p className={voiceNote ? styles.bubble : `${styles.bubble} ${styles.bubbleOff}`} role="status">
                  {voiceNote}
                </p>
              )}
              <button
                type="button"
                className={styles.teacherButton}
                onClick={handleReplay}
                disabled={!canSpeak}
                aria-label={t.hearAgain}
              >
                <Teacher mood={mood} subject={sheetSubject} classLevel={classLevel} />
              </button>
            </div>
          </section>
      </main>

      {phase === "done" && course && partLeft === null && (
        <div ref={offstageRef} className={styles.offstage} aria-hidden="true" inert>
          {course.boards.map((b, i) => (
            <div key={i}>{b && <Board drawing={b.drawing} step={b.drawing.kind === "svg" ? b.drawing.steps.length : b.drawing.captions.length} lang={talk} plain />}</div>
          ))}
        </div>
      )}

      {notesOpen && plan && drawing && (
        <NotesSheet make={makeNotes} className={{ main: styles.btnPrimary, other: styles.btnGhost, text: styles.btnText }} onClose={() => setNotesOpen(false)} />
      )}

      {phase === "done" && plan && drawing && (
        <div className={styles.notes} lang={lang}>
          <h2>{t.teacherSaid}</h2>
          {(course && partLeft === null ? course.boards.map((b) => b?.drawing ?? null) : [drawing]).map((d, at) => (
            <div key={at}>
              {course && <h3>{course.outline.parts[at].title}</h3>}
              <ol>
                {Array.from({ length: d ? (d.kind === "svg" ? d.steps.length : d.captions.length) : 0 }, (_, i) => (
                  <li key={i}>{stepCaptionAt(d, i + 1)}</li>
                ))}
              </ol>
            </div>
          ))}
          <h2>{t.remember}</h2>
          <p><MathText text={recap ?? plan.check.why} /></p>
        </div>
      )}

      <footer className={styles.band}>
        <DeskThings />
        <div className={styles.plate}>
        <p id="products-label">{t.products}</p>
        <ul className={styles.products} aria-labelledby="products-label">
          {PRODUCTS.map((p) => (
            <li key={p.key} className={lit[p.key] ? styles.productOn : undefined}>
              {lit[p.key] && <CheckIcon />}
              {p.label}
              {lit[p.key] && <span className={styles.srOnly}> {t.used}</span>}
            </li>
          ))}
        </ul>
        <Link href="/how-it-works" className={styles.about}>{t.about}</Link>
        </div>
      </footer>
    </div>
  );
}
