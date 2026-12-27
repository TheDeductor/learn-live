import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { normalizePlan, normalizeTeachback, parseJsonObject } from "@/lib/plan";
import { teachbackSystemPrompt } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { TEACHBACK_SCHEMA } from "@/lib/schemas";

export const maxDuration = 45;

/** "Now you teach me": listens to the student's explanation and checks it against the key points. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, "teachback", { checkOrigin: true });
  if (blocked) return blocked;
  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    const { plan, errors } = normalizePlan(b.plan);
    if (!plan) return badInput(`plan is not valid: ${errors.join("; ")}`);
    const said = typeof b.explanation === "string" ? b.explanation.trim() : "";
    if (said.length < 1 || said.length > 2000) return badInput("explanation must be 1 to 2000 characters.");

    const deadlineAt = Date.now() + 42_000;
    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = await chatJson(
        [
          { role: "system", content: inStyle(teachbackSystemPrompt(classLevel, lang), lang, styleFrom(b.style, lang)) },
          {
            role: "user",
            content: JSON.stringify({
              topic: plan.topic,
              key_points: plan.key_points,
              common_mistakes: plan.common_misconceptions.map((m) => m.desc),
              student_explanation: said,
            }),
          },
        ],
        "teachback",
        TEACHBACK_SCHEMA,
        3000,
        20_000,
        "low",
        deadlineAt,
      );
      const result = normalizeTeachback(parseJsonObject(firstMessageContent(payload)), plan.key_points);
      if (result) return Response.json(result);
    }
    throw new SarvamError("UPSTREAM", "The teacher could not check that this time. Please try again.", { status: 502 });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
