import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { normalizeExamQuestion, normalizeExamResult, normalizePlan, parseJsonObject } from "@/lib/plan";
import { examAskPrompt, examMarkPrompt } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { EXAM_ASK_SCHEMA, EXAM_MARK_SCHEMA } from "@/lib/schemas";

export const maxDuration = 45;

/** Board exams start here. */
const FIRST_CLASS = 9;

/** Exam practice: "ask" writes a 3-mark question on the lesson, "mark" marks the student's answer point by point. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, "exam", { checkOrigin: true });
  if (blocked) return blocked;
  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    if (classLevel < FIRST_CLASS) return badInput(`Exam practice starts at Class ${FIRST_CLASS}.`);
    const { plan, errors } = normalizePlan(b.plan);
    if (!plan) return badInput(`plan is not valid: ${errors.join("; ")}`);
    const style = styleFrom(b.style, lang);
    const deadlineAt = Date.now() + 42_000;

    if (b.mode === "ask") {
      const system = inStyle(examAskPrompt(classLevel, lang, plan.subject), lang, style);
      const lesson = JSON.stringify({ topic: plan.topic, key_points: plan.key_points, common_mistakes: plan.common_misconceptions.map((m) => m.desc) });
      for (let attempt = 0; attempt < 2; attempt++) {
        const payload = await chatJson(
          [{ role: "system", content: system }, { role: "user", content: lesson }],
          "exam_question", EXAM_ASK_SCHEMA, 2500, 20_000, "low", deadlineAt,
        );
        const asked = normalizeExamQuestion(parseJsonObject(firstMessageContent(payload)));
        if (asked) return Response.json(asked);
      }
      throw new SarvamError("UPSTREAM", "The teacher could not write a question this time. Please try again.", { status: 502 });
    }

    if (b.mode !== "mark") return badInput('mode must be "ask" or "mark".');
    const exam = normalizeExamQuestion(b.exam);
    if (!exam) return badInput("exam must hold a question, 3 points and a model answer.");
    const answer = typeof b.answer === "string" ? b.answer.trim() : "";
    if (answer.length < 1 || answer.length > 2500) return badInput("answer must be 1 to 2500 characters.");
    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = await chatJson(
        [
          { role: "system", content: inStyle(examMarkPrompt(classLevel, lang), lang, style) },
          { role: "user", content: JSON.stringify({ question: exam.question, marking_points: exam.points, student_answer: answer }) },
        ],
        "exam_marks", EXAM_MARK_SCHEMA, 2500, 20_000, "low", deadlineAt,
      );
      const result = normalizeExamResult(parseJsonObject(firstMessageContent(payload)), exam.points);
      if (result) return Response.json(result);
    }
    throw new SarvamError("UPSTREAM", "The teacher could not mark that this time. Please try again.", { status: 502 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
