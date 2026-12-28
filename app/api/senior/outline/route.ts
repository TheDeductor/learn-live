import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { parseJsonObject } from "@/lib/plan";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { isSeniorModeEnabled, SENIOR_FIRST_CLASS } from "@/lib/senior/flag";
import { isDetailMode, normalizeOutline, OUTLINE_SCHEMA, outlineSystemPrompt } from "@/lib/senior/outline";
import { fitSubject, isSubject } from "@/lib/subjects";

export const maxDuration = 45;

/**
 * Decides whether a question of Classes 10 to 12 needs several drawings, and what each one teaches.
 * `outline` is null when one normal lesson is enough.
 */
export async function POST(req: Request) {
  if (!isSeniorModeEnabled()) return Response.json({ outline: null });
  const blocked = guardRequest(req, "senior_outline", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    if (classLevel < SENIOR_FIRST_CLASS) return badInput(`Lessons in parts start at Class ${SENIOR_FIRST_CLASS}.`);
    const input = typeof b.input === "string" ? b.input.trim() : "";
    if (input.length < 2 || input.length > 4000) return badInput("Topic must be 2 to 4000 characters.");

    const detail = isDetailMode(b.detail) ? b.detail : "normal";
    const chosen = isSubject(b.subject) ? fitSubject(b.subject, classLevel) : null;
    const system = inStyle(outlineSystemPrompt(classLevel, lang, chosen, detail), lang, styleFrom(b.style, lang));
    const deadlineAt = Date.now() + 38_000;
    let errors: string[] = [];
    /** The reply ran out of room while the model was still thinking. The next try writes at once. */
    // In an Indian script the thinking fills the whole reply, so there it writes at once from the start.
    let cut = lang !== "en-IN";

    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = await chatJson(
        [
          { role: "system", content: system },
          { role: "user", content: input },
          ...(errors.length ? [{ role: "user" as const, content: `Your previous reply was not accepted: ${errors.join("; ")}. Return the full corrected JSON only.` }] : []),
        ],
        "senior_outline",
        OUTLINE_SCHEMA,
        3500,
        18_000,
        cut ? "none" : "low",
        deadlineAt,
        attempt,
      ).catch((err: unknown) => {
        // Too slow with thinking: the second try writes at once.
        if (attempt === 0 && err instanceof SarvamError && err.code !== "MISSING_KEY" && err.code !== "NO_CREDITS") return null;
        throw err;
      });
      if (!payload) {
        cut = true;
        continue;
      }
      const raw = parseJsonObject(firstMessageContent(payload));
      cut ||= !raw;
      const made = normalizeOutline(raw, { question: input, classLevel, chosenSubject: chosen, detail });
      if (!made.errors.length) return Response.json({ outline: made.outline });
      ({ errors } = made);
      console.warn(`[senior] outline ${attempt + 1} failed: ${errors.join("; ")}`);
    }
    // One normal lesson is always a good answer.
    return Response.json({ outline: null });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
