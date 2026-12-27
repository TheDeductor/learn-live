import type { LessonPlan, Verdict } from "./types";
import { PRISM_MODEL } from "./sarvam";
import type { LangCode } from "./langs";

/** Probability thresholds from PLAN.md section 10. */
export const THRESHOLDS = {
  correct: 0.7,
  misconception: 0.5,
  misconceptionId: 0.4,
  partial: 0.55,
} as const;

export type Judgement = {
  verdict: Verdict;
  misconceptionId: string | null;
  confidence: number;
  probabilities: Record<string, number>;
};

type PrismAnswer = { choice?: unknown; confidence?: unknown; probabilities?: unknown };
type PrismResponse = { answers?: { verdict?: PrismAnswer; misconception?: PrismAnswer } };

/** Prism request body: one call returns the verdict and the wrong idea. */
export function buildPrismBody(
  plan: LessonPlan,
  classLevel: number,
  lang: LangCode,
  studentAnswer: string,
) {
  const misconceptionCriteria: Record<string, string> = {};
  for (const m of plan.common_misconceptions) misconceptionCriteria[m.id] = m.desc;
  misconceptionCriteria.none = "No wrong idea from the list. The answer is correct, partial, or unclear.";

  return {
    model: PRISM_MODEL,
    state: {
      class: classLevel,
      language: lang,
      topic: plan.topic,
      key_points: plan.key_points,
      misconceptions: Object.fromEntries(
        plan.common_misconceptions.map((m) => [m.id, m.desc]),
      ),
      question: plan.ask_first,
      ...(plan.start_answer && { right_answer: plan.start_answer }),
      student_answer: studentAnswer,
    },
    questions: {
      verdict: {
        type: "choice",
        instructions:
          "Judge the idea in the student's answer, not the grammar, spelling, or language. Use the class level. Pick exactly one.",
        criteria: {
          correct: plan.start_answer
            ? "Gives the right answer to the question, or shows the right idea with at least 2 key points, and has no wrong idea. For a sum, the right result alone is enough."
            : "Shows the right idea, includes at least 2 key points, and has no wrong idea",
          partial: "Partly right. Missing points only. No wrong idea.",
          misconception: "Contains a wrong idea from the misconception list",
          unclear: "Too short, off-topic, or cannot be judged",
        },
      },
      misconception: {
        type: "choice",
        instructions:
          "Which wrong idea from the list does the student show? Pick exactly one. Pick none if there is no wrong idea.",
        criteria: misconceptionCriteria,
      },
    },
  };
}

function toProbs(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, number> = {};
  for (const [key, n] of Object.entries(value as Record<string, unknown>)) {
    if (typeof n === "number" && Number.isFinite(n)) out[key.toLowerCase()] = n;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Turn Prism probabilities into one verdict. Low confidence becomes "unclear",
 * so the teacher asks a probe question and never invents a mistake.
 */
export function decideVerdict(response: unknown, validMisconceptionIds: string[]): Judgement {
  const answers = (response as PrismResponse | null)?.answers;
  const verdictAnswer = answers?.verdict;
  const misconceptionAnswer = answers?.misconception;

  const p = toProbs(verdictAnswer?.probabilities);
  if (!p) {
    return { verdict: "unclear", misconceptionId: null, confidence: 0, probabilities: {} };
  }

  const correct = p.correct ?? 0;
  if (correct >= THRESHOLDS.correct) {
    return { verdict: "correct", misconceptionId: null, confidence: correct, probabilities: p };
  }

  const wrongIdea = p.misconception ?? 0;
  if (wrongIdea >= THRESHOLDS.misconception) {
    const choice = typeof misconceptionAnswer?.choice === "string" ? misconceptionAnswer.choice : "";
    const choiceProbs = toProbs(misconceptionAnswer?.probabilities);
    const idProb = choiceProbs?.[choice.toLowerCase()] ?? 0;
    if (
      choice !== "" &&
      choice !== "none" &&
      validMisconceptionIds.includes(choice) &&
      idProb >= THRESHOLDS.misconceptionId
    ) {
      return {
        verdict: "misconception",
        misconceptionId: choice,
        confidence: wrongIdea,
        probabilities: p,
      };
    }
    return { verdict: "unclear", misconceptionId: null, confidence: wrongIdea, probabilities: p };
  }

  const partial = p.partial ?? 0;
  if (partial >= THRESHOLDS.partial) {
    return { verdict: "partial", misconceptionId: null, confidence: partial, probabilities: p };
  }

  return {
    verdict: "unclear",
    misconceptionId: null,
    confidence: p.unclear ?? 0,
    probabilities: p,
  };
}
