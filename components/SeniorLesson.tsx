"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { LangCode } from "@/lib/langs";
import type { SeniorOutline } from "@/lib/senior/outline";
import {
  createSeniorSession,
  currentPart,
  jumpToVisitedPart,
  matchSpokenOption,
  openPartCheck,
  startRecheck,
  submitPartCheck,
  type ReteachPayload,
  type SeniorSessionState,
} from "@/lib/senior/progress";
import type { DetailMode } from "@/lib/senior/topics";
import { SUBJECTS, type SubjectId } from "@/lib/subjects";
import type { BoardStep, Spots } from "@/lib/types";
import { spokenLiveText } from "@/lib/voice";
import Board, { type BoardDrawing } from "./Board";
import BoardHead from "./BoardHead";
import appStyles from "./LessonApp.module.css";
import styles from "./SeniorLesson.module.css";
import Teacher, { type TeacherMood } from "./Teacher";
import WipeBoard from "./WipeBoard";

const SENIOR_STORAGE_KEY = "learn-live-senior-v1";

export type WorkedLine = {
  stage: string;
  expr: string;
  why: string;
};

export type WorkedSolutionData = {
  verified: boolean;
  lines: WorkedLine[];
  similarProblem?: string;
  warning?: string;
  resultHidden?: boolean;
};

type PartDrawResponse =
  | {
      ok: true;
      svg: string;
      wide?: string;
      steps: BoardStep[];
      spots?: Spots;
      exactGraph?: boolean;
      worked?: WorkedSolutionData;
    }
  | { ok: false; fallback?: boolean };

type Props = {
  question: string;
  classLevel: number;
  lang: LangCode;
  subject: SubjectId | null;
  style?: string;
  voiceOn: boolean;
  consent: boolean;
  trayPens?: ReactNode;
  onConsentChange: (checked: boolean) => void;
  onFallback: () => void;
  onExit: () => void;
};

export default function SeniorLesson({
  question,
  classLevel,
  lang,
  subject,
  style,
  voiceOn,
  consent,
  trayPens,
  onConsentChange,
  onFallback,
  onExit,
}: Props) {
  const [session, setSession] = useState<SeniorSessionState | null>(null);
  const [loadingOutline, setLoadingOutline] = useState(true);
  const [loadingPart, setLoadingPart] = useState(false);
  const [loadingReteach, setLoadingReteach] = useState(false);
  const [drawing, setDrawing] = useState<BoardDrawing | null>(null);
  const [worked, setWorked] = useState<WorkedSolutionData | null>(null);
  const [exactGraph, setExactGraph] = useState(false);
  const [step, setStep] = useState(1);
  const [workedReveal, setWorkedReveal] = useState(1);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const partCacheRef = useRef<Map<number, { drawing: BoardDrawing; worked: WorkedSolutionData | null; exactGraph: boolean }>>(new Map());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const fallbackCalledRef = useRef(false);

  const triggerFallback = useCallback(() => {
    if (fallbackCalledRef.current) return;
    fallbackCalledRef.current = true;
    try {
      window.sessionStorage.removeItem(SENIOR_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    onFallback();
  }, [onFallback]);

  const fetchOutline = useCallback(
    async (detail: DetailMode) => {
      setLoadingOutline(true);
      setStatusMsg(null);
      partCacheRef.current.clear();
      try {
        const res = await fetch("/api/senior/outline", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            classLevel,
            lang,
            subject: subject ?? undefined,
            style,
            input: question,
            detail,
          }),
        });
        if (!res.ok) {
          triggerFallback();
          return;
        }
        const data = (await res.json()) as { ok?: boolean; outline?: SeniorOutline; fallback?: boolean };
        if (!data.ok || !data.outline) {
          triggerFallback();
          return;
        }
        const next = createSeniorSession(data.outline, question);
        setSession(next);
        setStep(1);
        setWorkedReveal(1);
        try {
          window.sessionStorage.setItem(SENIOR_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      } catch {
        triggerFallback();
      } finally {
        setLoadingOutline(false);
      }
    },
    [classLevel, lang, subject, style, question, triggerFallback],
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchOutline("normal");
    });
    return () => {
      cancelled = true;
    };
  }, [fetchOutline]);

  useEffect(() => {
    if (!session) return;
    try {
      window.sessionStorage.setItem(SENIOR_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // ignore storage errors
    }
  }, [session]);

  const fetchPartDraw = useCallback(
    async (outline: SeniorOutline, index: number) => {
      const hit = partCacheRef.current.get(index);
      if (hit) return hit;
      const part = outline.parts[index];
      if (!part) return null;
      const res = await fetch("/api/senior/part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "draw",
          classLevel,
          lang,
          style,
          question,
          topic: outline.topic,
          subject: outline.subject,
          notation: outline.notation,
          part,
          partIndex: index,
          totalParts: outline.parts.length,
        }),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as PartDrawResponse;
      if (!data.ok) return null;
      const entry = {
        drawing: {
          kind: "svg" as const,
          svg: data.svg,
          wide: data.wide,
          steps: data.steps,
          spots: data.spots,
        },
        worked: data.worked ?? null,
        exactGraph: Boolean(data.exactGraph),
      };
      partCacheRef.current.set(index, entry);
      return entry;
    },
    [classLevel, lang, style, question],
  );

  const outline = session?.outline ?? null;
  const partIndex = session?.partIndex ?? 0;
  const checkPhase = session?.checkPhase ?? "studying";

  // Load current part drawing and prefetch NEXT part's drawing only (no TTS prefetch).
  useEffect(() => {
    if (!outline || checkPhase === "finished") return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      if (cancelled) return;
      const cached = partCacheRef.current.get(partIndex);
      if (cached) {
        setDrawing(cached.drawing);
        setWorked(cached.worked);
        setExactGraph(cached.exactGraph);
        setStep(1);
        setWorkedReveal(1);
        setLoadingPart(false);
      } else {
        setLoadingPart(true);
        try {
          const loaded = await fetchPartDraw(outline, partIndex);
          if (cancelled) return;
          if (!loaded) {
            triggerFallback();
            return;
          }
          setDrawing(loaded.drawing);
          setWorked(loaded.worked);
          setExactGraph(loaded.exactGraph);
          setStep(1);
          setWorkedReveal(1);
        } catch {
          if (!cancelled) triggerFallback();
          return;
        } finally {
          if (!cancelled) setLoadingPart(false);
        }
      }
      if (partIndex + 1 < outline.parts.length && !partCacheRef.current.has(partIndex + 1)) {
        void fetchPartDraw(outline, partIndex + 1).catch(() => null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [outline, partIndex, checkPhase, fetchPartDraw, triggerFallback]);

  // Narration strictly for the active line of the active part only.
  const playCurrentLine = useCallback(
    async (text: string) => {
      if (!voiceOn) return;
      const clean = spokenLiveText(text, lang);
      if (!clean) return;
      audioRef.current?.pause();
      try {
        setSpeaking(true);
        const res = await fetch("/api/speech/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: clean, lang, pace: 0.95 }),
        });
        if (!res.ok) {
          setSpeaking(false);
          return;
        }
        const data = (await res.json()) as { audioBase64?: string; mime?: string };
        if (!data.audioBase64) {
          setSpeaking(false);
          return;
        }
        const audio = new Audio(`data:${data.mime ?? "audio/wav"};base64,${data.audioBase64}`);
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        audioRef.current = audio;
        await audio.play().catch(() => setSpeaking(false));
      } catch {
        setSpeaking(false);
      }
    },
    [lang, voiceOn],
  );

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      recorderRef.current?.stop();
    };
  }, []);

  const totalSteps = drawing?.kind === "svg" ? drawing.steps.length : 0;
  const activeStepCaption =
    drawing?.kind === "svg" ? drawing.steps[Math.min(Math.max(step, 1), Math.max(totalSteps, 1)) - 1]?.caption ?? "" : "";

  const handleAnswerIndex = async (idx: number) => {
    if (!session) return;
    const part = currentPart(session);
    const activeCheck = session.checkPhase === "rechecking" && session.reteach ? session.reteach.check : part.check;
    if (idx < 0 || idx >= activeCheck.options.length) return;

    const isRight = idx === activeCheck.answer;
    if (!isRight && session.checkPhase === "checking" && session.wrongAttempts === 0) {
      setLoadingReteach(true);
      let reteach: ReteachPayload | null = null;
      try {
        const res = await fetch("/api/senior/part", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "reteach",
            classLevel,
            lang,
            style,
            topic: session.outline.topic,
            subject: session.outline.subject,
            notation: session.outline.notation,
            part,
            wrongAnswer: activeCheck.options[idx],
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; reteach?: ReteachPayload };
          if (data.ok && data.reteach) reteach = data.reteach;
        }
      } catch {
        reteach = null;
      } finally {
        setLoadingReteach(false);
      }
      const next = submitPartCheck(session, idx, reteach);
      setSession(next.state);
      setTypedAnswer("");
      if (next.outcome === "needs_reteach" && reteach) {
        setStatusMsg("Not quite — let us try a different angle.");
        void playCurrentLine(reteach.explanation);
      } else {
        setStatusMsg("Flagged to Revise so we can keep moving.");
      }
      return;
    }

    const next = submitPartCheck(session, idx);
    setSession(next.state);
    setTypedAnswer("");
    if (next.outcome === "correct") {
      setStatusMsg(`Right! ${activeCheck.why}`);
      void playCurrentLine(activeCheck.why);
    } else {
      setStatusMsg("Added to Revise — moving to the next part.");
    }
  };

  const handleTypedSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!session) return;
    const part = currentPart(session);
    const activeCheck = session.checkPhase === "rechecking" && session.reteach ? session.reteach.check : part.check;
    const matched = matchSpokenOption(typedAnswer, activeCheck.options);
    if (matched === null) {
      setStatusMsg("Type A, B, C, D (or 1–4) or tap an option.");
      return;
    }
    void handleAnswerIndex(matched);
  };

  const toggleVoiceAnswer = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!consent) {
      setStatusMsg("Tick the voice recording box first.");
      return;
    }
    if (!session) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        const form = new FormData();
        form.append("audio", blob, "clip.webm");
        form.append("lang", lang);
        try {
          const sttRes = await fetch("/api/speech/stt", { method: "POST", body: form });
          if (!sttRes.ok) {
            setStatusMsg("Could not hear that clearly. Try typing or tapping an option.");
            return;
          }
          const stt = (await sttRes.json()) as { transcript?: string };
          const text = (stt.transcript ?? "").trim();
          if (!text) return;
          setTypedAnswer(text);
          const part = currentPart(session);
          const activeCheck = session.checkPhase === "rechecking" && session.reteach ? session.reteach.check : part.check;
          const idx = matchSpokenOption(text, activeCheck.options);
          if (idx !== null) void handleAnswerIndex(idx);
          else setStatusMsg(`Heard "${text}". Say A, B, C, or D — or tap an option.`);
        } catch {
          setStatusMsg("Voice recognition failed. Try tapping an option.");
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setStatusMsg("Microphone unavailable. Type or tap an option instead.");
    }
  };

  const sheetSubject = session?.outline.subject ?? subject;
  const part = session ? currentPart(session) : null;
  const activeCheck =
    session && part ? (session.checkPhase === "rechecking" && session.reteach ? session.reteach.check : part.check) : null;

  let mood: TeacherMood = "idle";
  if (loadingOutline || loadingPart || loadingReteach) mood = "thinking";
  else if (speaking) mood = "talking";
  else if (session?.checkPhase === "finished" || session?.lastFeedback?.ok) mood = "happy";
  else if (recording) mood = "listening";

  const teacherBubble = loadingOutline
    ? "Sizing your question into short parts..."
    : loadingPart
      ? `Drawing Part ${(session?.partIndex ?? 0) + 1} on the board...`
      : loadingReteach
        ? "Finding a simpler angle..."
        : recording
          ? "Listening..."
          : statusMsg ?? "";

  const boardName = loadingOutline
    ? "senior-plan"
    : !session
      ? "senior-empty"
      : session.checkPhase === "finished"
        ? "senior-done"
        : loadingPart
          ? `senior-draw-${session.partIndex}`
          : `senior-part-${session.partIndex}`;

  return (
    <main className={appStyles.main}>
      <section className={appStyles.boardArea} aria-label="Whiteboard">
        <div className={appStyles.board} data-sheet={sheetSubject ? SUBJECTS[sheetSubject].sheet : "squares"}>
          <BoardHead classLevel={classLevel} lang={lang} subject={sheetSubject} />

          {session && (
            <>
              <div className={styles.boardTop}>
                <div className={styles.titleGroup}>
                  <span className={styles.levelTag}>Level {session.outline.level}</span>
                  <h2 className={styles.topicTitle}>{session.outline.topic}</h2>
                  {exactGraph && <span className={styles.exactBadge}>Exact plot</span>}
                </div>
                <div className={styles.topControls}>
                  <button
                    type="button"
                    className={styles.miniBtn}
                    disabled={session.outline.level === 1}
                    onClick={() => void fetchOutline("shorter")}
                  >
                    Shorter
                  </button>
                  <button
                    type="button"
                    className={styles.miniBtn}
                    disabled={session.outline.level === 3 && session.outline.parts.length >= 4}
                    onClick={() => void fetchOutline("more")}
                  >
                    More detail
                  </button>
                  <button type="button" className={styles.miniBtn} onClick={onExit}>
                    New question
                  </button>
                </div>
              </div>

              <div className={styles.partTabs} role="navigation" aria-label="Lesson parts">
                {session.outline.parts.map((p, i) => {
                  const st = session.statuses[i];
                  const cls =
                    i === session.partIndex && session.checkPhase !== "finished"
                      ? `${styles.partTab} ${styles.tabActive}`
                      : st === "done"
                        ? `${styles.partTab} ${styles.tabDone}`
                        : st === "revise"
                          ? `${styles.partTab} ${styles.tabRevise}`
                          : styles.partTab;
                  return (
                    <button
                      key={p.title + i}
                      type="button"
                      className={cls}
                      disabled={st === "pending" && i !== session.partIndex}
                      onClick={() => setSession(jumpToVisitedPart(session, i))}
                    >
                      {i + 1}. {p.title}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <WipeBoard name={boardName}>
            <div className={styles.boardStage}>
              {loadingOutline || !session ? (
                <div className={styles.loadingBoard} aria-live="polite">
                  <h2 className={styles.loadingTitle}>Planning your Class {classLevel} lesson...</h2>
                  <p className={styles.loadingSub}>
                    Breaking &ldquo;{question}&rdquo; into bite-sized whiteboard parts with checked questions and consistent symbols.
                  </p>
                  <button type="button" className={appStyles.btnGhost} onClick={triggerFallback}>
                    Use standard lesson
                  </button>
                </div>
              ) : session.checkPhase === "finished" ? (
                <div className={styles.recapBoard}>
                  <h2 className={styles.recapTitle}>All {session.outline.parts.length} parts complete!</h2>
                  <p className={styles.reasonText}>
                    Great work on &ldquo;{session.outline.topic}&rdquo;.
                  </p>
                  {session.revise.length > 0 ? (
                    <div className={styles.noticeWarn}>
                      <strong>Revise before your exam:</strong>
                      <ul className={styles.reviseList}>
                        {session.revise.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className={styles.noticeOk}>Every part check passed on the first or second try.</div>
                  )}
                </div>
              ) : loadingPart || !drawing ? (
                <div className={styles.loadingBoard} aria-live="polite">
                  <h2 className={styles.loadingTitle}>Drawing Part {session.partIndex + 1}...</h2>
                  <p className={styles.loadingSub}>{part?.goal}</p>
                </div>
              ) : (
                <Board drawing={drawing} step={step} lang={lang} />
              )}
            </div>
          </WipeBoard>
        </div>

        <div className={session && !loadingOutline ? appStyles.tray : `${appStyles.tray} ${appStyles.trayEmpty}`}>
          {trayPens}
          {session && session.checkPhase !== "finished" && drawing && !loadingPart && (
            <div className={styles.trayRow}>
              <div className={styles.trayGroup}>
                <button
                  type="button"
                  className={appStyles.btnGhost}
                  disabled={step <= 1}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                >
                  Back
                </button>
                <span className={styles.stepLabel}>
                  Step {step} of {totalSteps}
                </span>
              </div>
              <div className={styles.trayGroup}>
                <button
                  type="button"
                  className={appStyles.btnGhost}
                  disabled={!voiceOn || !activeStepCaption}
                  onClick={() => void playCurrentLine(activeStepCaption)}
                >
                  Hear step
                </button>
                {step < totalSteps ? (
                  <button
                    type="button"
                    className={appStyles.btnPrimary}
                    onClick={() => setStep((s) => Math.min(totalSteps, s + 1))}
                  >
                    Next →
                  </button>
                ) : (
                  <button
                    type="button"
                    className={appStyles.btnPrimary}
                    onClick={() => {
                      setSession(openPartCheck(session));
                      void playCurrentLine(part!.check.q);
                    }}
                  >
                    Check part →
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className={appStyles.panel} aria-label="Your side">
        {session && (
          <div className={appStyles.notebook}>
            <div className={styles.noteSection}>
              {session.checkPhase === "finished" ? (
                <>
                  <h3 className={appStyles.panelTitle}>What next?</h3>
                  <p className={styles.reasonText}>Jump into full practice quiz and 3-mark exam mode, or ask another doubt.</p>
                  <div className={styles.noteActions}>
                    <button type="button" className={appStyles.btnPrimary} onClick={onFallback}>
                      Practice &amp; exam mode
                    </button>
                    <button type="button" className={appStyles.btnGhost} onClick={onExit}>
                      New question
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className={styles.reasonText}>{session.outline.reason}</p>

                  {session.outline.notation.length > 0 && (
                    <details className={styles.symbolsBox}>
                      <summary>Symbols used ({session.outline.notation.length})</summary>
                      <div className={styles.symbolList}>
                        {session.outline.notation.map((n) => (
                          <span key={n.symbol} className={styles.symbolChip}>
                            <strong>{n.symbol}</strong> = {n.meaning}
                            {n.unit ? ` (${n.unit})` : ""}
                          </span>
                        ))}
                      </div>
                    </details>
                  )}

                  {session.checkPhase === "studying" && part && (
                    <>
                      <h3 className={appStyles.panelTitle}>
                        Part {session.partIndex + 1}: {part.title}
                      </h3>
                      <p className={styles.reasonText}>{part.goal}</p>
                      <div className={styles.noteActions}>
                        <button
                          type="button"
                          className={appStyles.btnPrimary}
                          onClick={() => {
                            setSession(openPartCheck(session));
                            void playCurrentLine(part.check.q);
                          }}
                        >
                          Check question
                        </button>
                        <button type="button" className={appStyles.btnText} onClick={triggerFallback}>
                          Switch to standard lesson
                        </button>
                      </div>
                    </>
                  )}

                  {session.checkPhase === "reteaching" && session.reteach && (
                    <>
                      <h3 className={appStyles.panelTitle}>Let us look another way</h3>
                      <p className={styles.reasonText}>{session.reteach.explanation}</p>
                      <button
                        type="button"
                        className={appStyles.btnPrimary}
                        onClick={() => {
                          setSession(startRecheck(session));
                          void playCurrentLine(session.reteach!.check.q);
                        }}
                      >
                        Try one new question
                      </button>
                    </>
                  )}

                  {(session.checkPhase === "checking" || session.checkPhase === "rechecking") && activeCheck && (
                    <>
                      <h3 className={appStyles.panelTitle}>
                        {session.checkPhase === "rechecking" ? "Second check" : "Quick check"}
                      </h3>
                      <p>{activeCheck.q}</p>
                      <div className={styles.options}>
                        {activeCheck.options.map((opt, idx) => (
                          <button
                            key={opt + idx}
                            type="button"
                            className={appStyles.quickItem}
                            disabled={loadingReteach}
                            onClick={() => void handleAnswerIndex(idx)}
                          >
                            <strong>{String.fromCharCode(65 + idx)}.</strong> {opt}
                          </button>
                        ))}
                      </div>
                      <form className={styles.answerForm} onSubmit={handleTypedSubmit}>
                        <input
                          type="text"
                          className={styles.answerInput}
                          placeholder="Type A, B, C, D or answer"
                          value={typedAnswer}
                          onChange={(e) => setTypedAnswer(e.target.value)}
                          aria-label="Typed check answer"
                        />
                        <button type="submit" className={appStyles.btnGhost} disabled={loadingReteach}>
                          Check
                        </button>
                        <button
                          type="button"
                          className={appStyles.btnGhost}
                          disabled={loadingReteach}
                          onClick={() => void toggleVoiceAnswer()}
                        >
                          {recording ? "Stop" : "Speak"}
                        </button>
                      </form>
                      <label className={styles.consentRow}>
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => onConsentChange(e.target.checked)}
                        />
                        Parent/guardian agrees to voice recording (under 18)
                      </label>
                    </>
                  )}

                  {worked && worked.lines.length > 0 && (
                    <div className={styles.workedBox}>
                      <strong>Worked solution</strong>
                      {!worked.verified && (
                        <div className={styles.noticeWarn}>
                          {worked.warning ?? "Working could not be verified. Final answer hidden."}
                        </div>
                      )}
                      <ol className={styles.workedList}>
                        {worked.lines.slice(0, workedReveal).map((line, i) => (
                          <li key={line.stage + i} className={styles.workedLine}>
                            <span className={styles.workedTag}>{line.stage}</span>
                            <strong>{worked.resultHidden && i === worked.lines.length - 1 ? "[Hidden until verified]" : line.expr}</strong>
                            <div className={styles.reasonText}>{line.why}</div>
                          </li>
                        ))}
                      </ol>
                      {workedReveal < worked.lines.length ? (
                        <button
                          type="button"
                          className={appStyles.btnText}
                          onClick={() => setWorkedReveal((r) => Math.min(worked.lines.length, r + 1))}
                        >
                          Show next line →
                        </button>
                      ) : worked.similarProblem ? (
                        <p className={styles.reasonText}>
                          <strong>Try a similar one:</strong> {worked.similarProblem}
                        </p>
                      ) : null}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        <div className={mood === "happy" ? `${appStyles.teacherSpot} ${appStyles.teacherCheer}` : appStyles.teacherSpot}>
          <p className={teacherBubble ? appStyles.bubble : `${appStyles.bubble} ${appStyles.bubbleOff}`} role="status">
            {teacherBubble}
          </p>
          <button
            type="button"
            className={appStyles.teacherButton}
            onClick={() => void playCurrentLine(activeStepCaption || part?.goal || "")}
            disabled={!voiceOn || (!activeStepCaption && !part?.goal)}
            aria-label="Hear again"
          >
            <Teacher mood={mood} subject={sheetSubject} classLevel={classLevel} />
          </button>
        </div>
      </section>
    </main>
  );
}
