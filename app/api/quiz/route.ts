import { normalizeClassLevel } from "@/lib/bands";
import { guardRequest } from "@/lib/guard";
import { isLangCode, LANG_CODES } from "@/lib/langs";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson, hedged } from "@/lib/model";
import { mixOptions, normalizePlan, normalizeQuiz, parseJsonObject } from "@/lib/plan";
import { QUIZ_SOLVE_PROMPT, quizSystemPrompt } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { QUIZ_SCHEMA, QUIZ_SOLVE_SCHEMA } from "@/lib/schemas";
import type { CheckQuestion } from "@/lib/types";

export const maxDuration = 60;

const QUIZ_LENGTH = 3;
const MIN_QUESTIONS = 2;

/** Keeps only the questions that a second, blind solve answers the same way. */
async function agreed(questions: CheckQuestion[], deadlineAt: number): Promise<CheckQuestion[]> {
  const blind = questions.map((q) => ({ question: q.question, options: q.options }));
  const payload = await hedged(() => chatJson(
    [
      { role: "system", content: QUIZ_SOLVE_PROMPT },
      { role: "user", content: JSON.stringify(blind) },
    ],
    "quiz_answers",
    QUIZ_SOLVE_SCHEMA,
    2500,
    14_000,
    "low",
    deadlineAt,
  ), 6_000);
  const answers = parseJsonObject(firstMessageContent(payload))?.answers;
  if (!Array.isArray(answers) || answers.length !== questions.length) return [];
  return questions.filter((q, i) => answers[i] === q.correct_index);
}

/** Practice questions for a finished lesson. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, "quiz", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badInput("Request body must be JSON.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return badInput("Request body must be a JSON object.");
    }
    const b = body as Record<string, unknown>;
    const classLevel = normalizeClassLevel(b.classLevel);
    if (classLevel === null) return badInput("classLevel must be a whole number from 1 to 12.");
    if (!isLangCode(b.lang)) return badInput(`lang must be one of ${LANG_CODES.join(", ")}.`);
    const lang = b.lang;
    const { plan, errors } = normalizePlan(b.plan);
    if (!plan) return badInput(`plan is not valid: ${errors.join("; ")}`);
    const asked = Array.isArray(b.asked)
      ? b.asked.filter((q): q is string => typeof q === "string").slice(-8).map((q) => q.slice(0, 400))
      : [];

    const deadlineAt = Date.now() + 54_000;
    /** One question that both agree on is better than no question. */
    let spare: CheckQuestion[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const late = (err: unknown) => {
        if (spare.length && err instanceof SarvamError) return null;
        throw err;
      };
      const payload = await hedged(() => chatJson(
        [
          { role: "system", content: inStyle(quizSystemPrompt(classLevel, lang, plan.subject), lang, styleFrom(b.style, lang)) },
          {
            role: "user",
            content: JSON.stringify({
              topic: plan.topic,
              key_points: plan.key_points,
              common_mistakes: plan.common_misconceptions.map((m) => m.desc),
              already_asked: [plan.check.question, ...asked],
            }),
          },
        ],
        "practice_quiz",
        QUIZ_SCHEMA,
        4500,
        20_000,
        // Fast draft. The blind solve below is the careful step.
        "none",
        deadlineAt,
      ), 7_000).catch(late);
      if (!payload) break;
      // Mixed before the blind solve, so a habit of picking one position cannot make both agree.
      const questions = normalizeQuiz(parseJsonObject(firstMessageContent(payload)), [plan.check.question, ...asked]).map((q) => mixOptions(q));
      if (questions.length < MIN_QUESTIONS) continue;
      const checked = (await agreed(questions, deadlineAt).catch(late)) ?? [];
      if (checked.length >= MIN_QUESTIONS) return Response.json({ questions: checked.slice(0, QUIZ_LENGTH) });
      if (checked.length > spare.length) spare = checked;
    }
    if (spare.length) return Response.json({ questions: spare });
    throw new SarvamError("UPSTREAM", "The teacher could not write good questions this time. Please try again.", {
      status: 502,
    });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
