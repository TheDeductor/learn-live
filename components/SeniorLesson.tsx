"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { LangCode } from "@/lib/langs";
import type { DetailMode } from "@/lib/senior/topics";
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
import type { SubjectId } from "@/lib/subjects";
import type { BoardStep, Spots } from "@/lib/types";
import { spokenLiveText } from "@/lib/voice";
import Board, { type BoardDrawing } from "./Board";
import styles from "./SeniorLesson.module.css";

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

  // Start outline on mount (never runs unless Senior Mode is active).
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchOutline("normal");
    });
    return () => {
      cancelled = true;
    };
  }, [fetchOutline]);

  // Persist progress for safe refresh recovery.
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

  // Load current part drawing and prefetch NEXT part drawing ONLY (never prefetch TTS for future parts).
  const outline = session?.outline ?? null;
  const partIndex = session?.partIndex ?? 0;
  const checkPhase = session?.checkPhase ?? "studying";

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
      // Prefetch ONLY the next part's visual drawing (no audio/TTS).
      if (partIndex + 1 < outline.parts.length && !partCacheRef.current.has(partIndex + 1)) {
        void fetchPartDraw(outline, partIndex + 1).catch(() => null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [outline, partIndex, checkPhase, fetchPartDraw, triggerFallback]);

  // Narration strictly for the active line of the active part only (protects daily voice cap).
  const playCurrentLine = useCallback(
    async (text: string) => {
      if (!voiceOn) return;
      const clean = spokenLiveText(text, lang);
      if (!clean) return;
      audioRef.current?.pause();
      try {
        const res = await fetch("/api/speech/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: clean, lang, pace: 0.95 }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { audioBase64?: string; mime?: string };
        if (!data.audioBase64) return;
        const audio = new Audio(`data:${data.mime ?? "audio/wav"};base64,${data.audioBase64}`);
        audioRef.current = audio;
        await audio.play().catch(() => null);
      } catch {
        // Silent fallback to reading captions.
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
        setStatusMsg("Not quite — let us look at it a different way.");
        void playCurrentLine(reteach.explanation);
      } else {
        setStatusMsg("Added to your Revise list so we can keep moving.");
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
      setStatusMsg("Type A, B, C, D (or 1-4) or click an option.");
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
      setStatusMsg("Please tick the voice recording consent box first.");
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
            setStatusMsg("Could not hear that clearly. Try clicking or typing.");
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
          else setStatusMsg(`Heard "${text}". Pick an option or say A, B, C, or D.`);
        } catch {
          setStatusMsg("Voice recognition failed. Try clicking an option.");
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setStatusMsg("Microphone unavailable. You can type or click an option.");
    }
  };

  if (loadingOutline || !session) {
    return (
      <section className={styles.wrap} aria-live="polite">
        <div className={styles.card}>
          <h2>Planning your Class {classLevel} lesson...</h2>
          <p className={styles.reason}>Sizing the question into short, checked parts with consistent notation.</p>
          <div className={styles.controls}>
            <button type="button" className={styles.btnGhost} onClick={triggerFallback}>
              Use standard lesson
            </button>
          </div>
        </div>
      </section>
    );
  }

  const part = currentPart(session);
  const activeCheck = session.checkPhase === "rechecking" && session.reteach ? session.reteach.check : part.check;

  return (
    <section className={styles.wrap} aria-label="Senior mode lesson">
      <div className={styles.topBar}>
        <div className={styles.meta}>
          <div className={styles.levelRow}>
            <span className={styles.badge}>Level {session.outline.level}</span>
            <strong>{session.outline.topic}</strong>
          </div>
          <p className={styles.reason}>{session.outline.reason}</p>
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.btnGhost}
            disabled={session.outline.level === 1}
            onClick={() => void fetchOutline("shorter")}
          >
            Shorter
          </button>
          <button
            type="button"
            className={styles.btnGhost}
            disabled={session.outline.level === 3 && session.outline.parts.length >= 4}
            onClick={() => void fetchOutline("more")}
          >
            More detail
          </button>
          <button type="button" className={styles.btnGhost} onClick={onExit}>
            New question
          </button>
        </div>
      </div>

      <div className={styles.progress} role="navigation" aria-label="Lesson parts">
        {session.outline.parts.map((p, i) => {
          const st = session.statuses[i];
          const cls =
            i === session.partIndex && session.checkPhase !== "finished"
              ? `${styles.partPill} ${styles.pillActive}`
              : st === "done"
                ? `${styles.partPill} ${styles.pillDone}`
                : st === "revise"
                  ? `${styles.partPill} ${styles.pillRevise}`
                  : styles.partPill;
          return (
            <button
              key={p.title + i}
              type="button"
              className={cls}
              disabled={st === "pending" && i !== session.partIndex}
              onClick={() => setSession(jumpToVisitedPart(session, i))}
            >
              Part {i + 1}: {p.title}
            </button>
          );
        })}
      </div>

      {session.outline.notation.length > 0 && (
        <div className={styles.notation} aria-label="Locked notation">
          <strong>Symbols:</strong>
          {session.outline.notation.map((n) => (
            <span key={n.symbol} className={styles.chip}>
              {n.symbol} = {n.meaning}
              {n.unit ? ` (${n.unit})` : ""}
            </span>
          ))}
        </div>
      )}

      {session.checkPhase === "finished" ? (
        <div className={styles.card}>
          <h2>Lesson complete</h2>
          <p className={styles.reason}>
            Completed {session.outline.parts.length} {session.outline.parts.length === 1 ? "part" : "parts"} for &ldquo;{session.outline.topic}&rdquo;.
          </p>
          {session.revise.length > 0 ? (
            <div className={styles.noticeWarn}>
              <strong>Revise:</strong>
              <ul className={styles.reviseList}>
                {session.revise.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className={styles.noticeOk}>All parts checked cleanly — nothing flagged to revise.</div>
          )}
          <div className={styles.controls}>
            <button type="button" className={styles.btnPrimary} onClick={onFallback}>
              Open full practice &amp; exam mode
            </button>
            <button type="button" className={styles.btnGhost} onClick={onExit}>
              Ask another question
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.grid}>
          <div className={styles.card}>
            <div className={styles.levelRow}>
              <span className={styles.badge}>
                Part {session.partIndex + 1} of {session.outline.parts.length}
              </span>
              <h3>{part.title}</h3>
              {exactGraph && <span className={styles.chip}>Exact math plot</span>}
            </div>
            <p className={styles.reason}>{part.goal}</p>

            {loadingPart || !drawing ? (
              <p className={styles.reason}>Drawing Part {session.partIndex + 1}...</p>
            ) : (
              <>
                <Board drawing={drawing} step={step} lang={lang} />
                <div className={styles.stepNav}>
                  <button
                    type="button"
                    className={styles.btnGhost}
                    disabled={step <= 1}
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
                  >
                    Back
                  </button>
                  <span>
                    Step {step} of {totalSteps}
                  </span>
                  <div className={styles.controls}>
                    <button
                      type="button"
                      className={styles.btnGhost}
                      disabled={!voiceOn || !activeStepCaption}
                      onClick={() => void playCurrentLine(activeStepCaption)}
                    >
                      Hear step
                    </button>
                    {step < totalSteps ? (
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={() => setStep((s) => Math.min(totalSteps, s + 1))}
                      >
                        Next step
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={() => {
                          setSession(openPartCheck(session));
                          void playCurrentLine(part.check.q);
                        }}
                      >
                        Check this part
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}

            {worked && worked.lines.length > 0 && (
              <div>
                <h3>Worked solution</h3>
                {!worked.verified && (
                  <p className={styles.noticeWarn}>
                    {worked.warning ?? "This working could not be verified. Final answer hidden."}
                  </p>
                )}
                <ol className={styles.workedList}>
                  {worked.lines.slice(0, workedReveal).map((line, i) => (
                    <li key={line.stage + i} className={styles.workedLine}>
                      <span className={styles.workedTag}>{line.stage}</span>
                      <strong>{worked.resultHidden && i === worked.lines.length - 1 ? "[Hidden until verified]" : line.expr}</strong>
                      <div className={styles.reason}>{line.why}</div>
                    </li>
                  ))}
                </ol>
                {workedReveal < worked.lines.length && (
                  <button
                    type="button"
                    className={styles.btnGhost}
                    onClick={() => setWorkedReveal((r) => Math.min(worked.lines.length, r + 1))}
                  >
                    Show next line
                  </button>
                )}
                {workedReveal >= worked.lines.length && worked.similarProblem && (
                  <p className={styles.reason}>
                    <strong>Try a similar one:</strong> {worked.similarProblem}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className={styles.card}>
            {statusMsg && (
              <div className={session.lastFeedback?.ok ? styles.noticeOk : styles.noticeWarn} role="status">
                {statusMsg}
              </div>
            )}

            {session.checkPhase === "studying" && (
              <>
                <h3>When ready, check your understanding</h3>
                <p className={styles.reason}>Step through the board, then answer one quick question before moving on.</p>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => {
                    setSession(openPartCheck(session));
                    void playCurrentLine(part.check.q);
                  }}
                >
                  Open check question
                </button>
                <button type="button" className={styles.btnGhost} onClick={triggerFallback}>
                  Switch to standard lesson
                </button>
              </>
            )}

            {session.checkPhase === "reteaching" && session.reteach && (
              <>
                <h3>Let us try another way</h3>
                <p>{session.reteach.explanation}</p>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => {
                    const next = startRecheck(session);
                    setSession(next);
                    void playCurrentLine(session.reteach!.check.q);
                  }}
                >
                  Try one new question
                </button>
              </>
            )}

            {(session.checkPhase === "checking" || session.checkPhase === "rechecking") && (
              <>
                <h3>{session.checkPhase === "rechecking" ? "Second check" : "Quick check"}</h3>
                <p>{activeCheck.q}</p>
                <div className={styles.options}>
                  {activeCheck.options.map((opt, idx) => (
                    <button
                      key={opt + idx}
                      type="button"
                      className={styles.optionBtn}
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
                    placeholder="Type A, B, C, D or your answer"
                    value={typedAnswer}
                    onChange={(e) => setTypedAnswer(e.target.value)}
                    aria-label="Typed check answer"
                  />
                  <button type="submit" className={styles.btnPrimary} disabled={loadingReteach}>
                    Check
                  </button>
                  <button
                    type="button"
                    className={styles.btnGhost}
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
          </div>
        </div>
      )}
    </section>
  );
}

