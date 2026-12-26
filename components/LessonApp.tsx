"use client";

import { useCallback, useRef, useState, type FormEvent, type ReactNode } from "react";
import Board, { type BoardDrawing } from "./Board";
import { LANGS, type LangCode } from "@/lib/langs";
import type { LessonPlan, Verdict } from "@/lib/types";
import styles from "./LessonApp.module.css";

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

type JudgeResponse = { verdict: Verdict; misconceptionId: string | null; confidence: number };
type ChatResponse = { reply: string };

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

  const topicRef = useRef<HTMLTextAreaElement>(null);
  const runId = useRef(0);

  const light = useCallback((key: ProductKey) => {
    setLit((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  const resetLesson = useCallback((keepTopic = false) => {
    runId.current += 1;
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
    setLit({ ...EMPTY_LIT });
    if (!keepTopic) setTopic("");
    window.setTimeout(() => topicRef.current?.focus(), 0);
  }, []);

  const totalSteps = drawing ? (drawing.kind === "svg" ? drawing.steps.length : drawing.captions.length) : 0;
  const lastAnswer = answersSoFar[answersSoFar.length - 1] ?? "";

  async function handleStart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const text = topic.trim();
    if (text.length < 2) {
      setError("Type a topic or a doubt first.");
      topicRef.current?.focus();
      return;
    }
    const myRun = ++runId.current;
    setError(null);
    setPhase("planning");
    setLit({ ...EMPTY_LIT });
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
        input: text,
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
    setAnswersSoFar(allAnswers);
    setAnswer("");
    setPhase("judging");

    try {
      const judgement = await postJson<JudgeResponse>("/api/judge", {
        classLevel,
        lang,
        plan,
        studentAnswer: text,
      });
      if (runId.current !== myRun) return;
      light("prism");

      if (judgement.verdict === "unclear" && probeCount < 2) {
        try {
          const probe = await postJson<ChatResponse>("/api/chat", {
            classLevel,
            lang,
            plan,
            messages: [
              {
                role: "user",
                content: `The student answered: "${text}". Ask one short, kind question that helps the student say more about their idea. Do not teach yet. Do not name any mistake. One sentence.`,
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
    boardArea = (
      <div className={styles.boardWrap}>
        <Board drawing={drawing} step={step} />
        <div className={styles.boardControls}>
          {phase === "board" ? (
            <>
              <button type="button" className={styles.btnGhost} onClick={prevStep} disabled={step <= 1}>
                Back
              </button>
              <span className={styles.stepCount} aria-live="polite">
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
            ref={topicRef}
            className={styles.textarea}
            rows={2}
            maxLength={600}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Example: Why do plants need sunlight?"
          />
          <p className={styles.hint}>Type in any language. A guess or a half question is fine.</p>
          <div className={styles.actions}>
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
            className={styles.textarea}
            rows={4}
            maxLength={1500}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Write what you think, in your own words."
          />
          <p className={styles.hint}>Even a guess is fine.</p>
          <div className={styles.actions}>
            <button type="submit" className={styles.btnPrimary}>
              Send answer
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
          <p className={styles.why}>{plan.check.why}</p>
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
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Class</span>
            <select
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
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Language</span>
            <select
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
