import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { strayEnglish } from "@/lib/langs";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { normalizePlan, normalizePoints, parseJsonObject, type Part } from "@/lib/plan";
import { POINT_SOLVE_PROMPT, pointSystemPrompt } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent } from "@/lib/sarvam";
import { POINT_SCHEMA, QUIZ_SOLVE_SCHEMA } from "@/lib/schemas";

export const maxDuration = 45;

const MAX_ASKED = 2;

function readParts(value: unknown): Part[] {
  if (!Array.isArray(value)) return [];
  const parts = value.slice(0, 9).flatMap((p): Part[] =>
    p && typeof p.id === "string" && typeof p.label === "string" && p.id && p.label.trim()
      ? [{ id: p.id.slice(0, 25), label: p.label.trim().slice(0, 40) }]
      : [],
  );
  // A name that is on the board twice is one part, wherever the student rings it.
  return parts.filter((p, i) => parts.findIndex((q) => q.label === p.label) === i);
}

/** Questions the student answers by ringing a part of the drawing. An empty list means: go straight on. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, "point", { checkOrigin: true });
  if (blocked) return blocked;
  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    const { plan, errors } = normalizePlan(b.plan);
    if (!plan) return badInput(`plan is not valid: ${errors.join("; ")}`);
    const parts = readParts(b.parts);
    if (parts.length < 2) return badInput("parts must list at least 2 named parts.");
    const captions = Array.isArray(b.captions)
      ? b.captions.filter((c): c is string => typeof c === "string").slice(0, 7).map((c) => c.slice(0, 200))
      : [];

    const style = styleFrom(b.style, lang);
    const deadlineAt = Date.now() + 40_000;
    const numbered = Object.fromEntries(parts.map((p, i) => [i, p.label]));
    const payload = await chatJson(
      [
        { role: "system", content: inStyle(pointSystemPrompt(classLevel, lang, plan.subject, style), lang, style) },
        { role: "user", content: JSON.stringify({ topic: plan.topic, taught: captions, key_points: plan.key_points, parts_on_board: numbered }) },
      ],
      "point_questions",
      POINT_SCHEMA,
      1800,
      15_000,
      "none",
      deadlineAt,
    );
    const englishFine = style || plan.subject === "english" || plan.subject === "computer";
    const drafts = normalizePoints(parseJsonObject(firstMessageContent(payload)), parts).filter(
      (q) => (lang === "en-IN" || !/^\s*(show me|which part|point to)\b/i.test(q.question)) && (englishFine || !strayEnglish([q.question, q.why], lang).length),
    );
    if (!drafts.length) return Response.json({ questions: [] });

    // A second, blind answer: a question with two possible parts would be unfair to the student.
    const solved = await chatJson(
      [
        { role: "system", content: POINT_SOLVE_PROMPT },
        { role: "user", content: JSON.stringify({ parts: numbered, questions: drafts.map((q) => q.question) }) },
      ],
      "point_answers",
      QUIZ_SOLVE_SCHEMA,
      2000,
      14_000,
      "low",
      deadlineAt,
    );
    const answers = parseJsonObject(firstMessageContent(solved))?.answers;
    const questions =
      Array.isArray(answers) && answers.length === drafts.length
        ? drafts.filter((q, i) => parts[answers[i] as number]?.id === q.answer).slice(0, MAX_ASKED)
        : [];
    return Response.json({ questions });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
