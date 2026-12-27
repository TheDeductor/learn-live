import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { strayEnglish } from "@/lib/langs";
import { pictureSvg } from "@/lib/layout";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson, hedged } from "@/lib/model";
import { iconFor } from "@/lib/pictures";
import { parseJsonObject } from "@/lib/plan";
import { openerSystemPrompt } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { OPENER_SCHEMA } from "@/lib/schemas";
import { fitSubject, isSubject } from "@/lib/subjects";
import type { Opener } from "@/lib/types";

export const maxDuration = 20;

const line = (v: unknown, max: number) => (typeof v === "string" && v.trim().length <= max ? v.trim() : "");

/** The teacher's first question, asked while the full plan is still being written. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, "opener", { checkOrigin: true });
  if (blocked) return blocked;
  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    const input = typeof b.input === "string" ? b.input.trim() : "";
    if (input.length < 2 || input.length > 4000) return badInput("Topic must be 2 to 4000 characters.");
    const style = styleFrom(b.style, lang);
    const subject = isSubject(b.subject) ? fitSubject(b.subject, classLevel) : null;
    const deadlineAt = Date.now() + 9_500;

    const payload = await hedged(() => chatJson(
      [
        { role: "system", content: inStyle(openerSystemPrompt(classLevel, lang, subject), lang, style) },
        { role: "user", content: input },
      ],
      "lesson_opener",
      OPENER_SCHEMA,
      900,
      9_000,
      "none",
      deadlineAt,
    ), 3_500);
    const raw = parseJsonObject(firstMessageContent(payload));
    const topic = line(raw?.topic, 160);
    const ask_first = line(raw?.ask_first, 300);
    const found = isSubject(raw?.subject) ? (fitSubject(raw.subject, classLevel) ?? subject) : subject;
    const start_from = line(raw?.start_from, 400);
    const start_answer = line(raw?.start_answer, 300);
    const englishFine = style || found === "english" || found === "computer";
    if (!raw || !topic || !ask_first || (!englishFine && strayEnglish([topic, ask_first, start_from], lang).length)) {
      // The full plan is on its way and brings its own question.
      throw new SarvamError("UPSTREAM", "No opening question this time.", { status: 502 });
    }
    const names = Array.isArray(raw.picture) ? raw.picture : [];
    const sketch = names.reduce<ReturnType<typeof iconFor>>((found, name) => found ?? iconFor(name), null);
    const opener: Opener = { topic, ask_first, ...(start_from && { start_from }), ...(start_answer && { start_answer }), ...(found && { subject: found }), school_topic: raw.school_topic !== false, picture: sketch && pictureSvg(sketch) };
    return Response.json(opener);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
