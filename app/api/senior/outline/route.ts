import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { parseJsonObject } from "@/lib/plan";
import { QUIZ_SOLVE_PROMPT } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { QUIZ_SOLVE_SCHEMA } from "@/lib/schemas";
import { isSeniorModeEnabled, SENIOR_FIRST_CLASS } from "@/lib/senior/flag";
import {
  CHECK_REPAIR_SCHEMA,
  checkRepairPrompt,
  isDetailMode,
  mixSeniorCheck,
  normalizeOutline,
  normalizeSeniorCheck,
  OUTLINE_SCHEMA,
  outlineSystemPrompt,
  type SeniorCheck,
} from "@/lib/senior/outline";
import { fitSubject, isSubject } from "@/lib/subjects";

export const maxDuration = 60;

/** Blind-solves each part check question without showing the marked answer. */
async function blindVerifyChecks(checks: SeniorCheck[], deadlineAt: number): Promise<boolean[]> {
  const blind = checks.map((c) => ({ question: c.q, options: c.options }));
  const payload = await chatJson(
    [
      { role: "system", content: QUIZ_SOLVE_PROMPT },
      { role: "user", content: JSON.stringify(blind) },
    ],
    "senior_check_solve",
    QUIZ_SOLVE_SCHEMA,
    2000,
    14_000,
    "low",
    deadlineAt,
  );
  const answers = parseJsonObject(firstMessageContent(payload))?.answers;
  if (!Array.isArray(answers) || answers.length !== checks.length) {
    return checks.map(() => false);
  }
  return checks.map((c, i) => answers[i] === c.answer);
}

/** Creates a level-sized Senior Mode outline (Classes 10–12) with locked notation and blind-verified check questions. */
export async function POST(req: Request) {
  if (!isSeniorModeEnabled()) {
    return Response.json(
      { error: { code: "DISABLED", message: "Senior mode is disabled." }, fallback: true },
      { status: 404 },
    );
  }

  const blocked = guardRequest(req, "senior_outline", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    if (classLevel < SENIOR_FIRST_CLASS) {
      return badInput(`Senior mode starts at Class ${SENIOR_FIRST_CLASS}.`);
    }

    const input = typeof b.input === "string" ? b.input.trim() : "";
    if (input.length < 2 || input.length > 4000) {
      return badInput("Topic must be 2 to 4000 characters.");
    }

    const detail = isDetailMode(b.detail) ? b.detail : "normal";
    const chosen = isSubject(b.subject) ? fitSubject(b.subject, classLevel) : null;
    const style = styleFrom(b.style, lang);
    const deadlineAt = Date.now() + 56_000;

    const system = inStyle(outlineSystemPrompt(classLevel, lang, chosen, detail), lang, style);
    const errors: string[] = [];
    let outline = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      const messages = errors.length
        ? [
            { role: "system" as const, content: system },
            { role: "user" as const, content: input },
            { role: "user" as const, content: `Previous outline rejected: ${errors.join("; ")}. Return the full corrected JSON only.` },
          ]
        : [
            { role: "system" as const, content: system },
            { role: "user" as const, content: input },
          ];
      const payload = await chatJson(messages, "senior_outline", OUTLINE_SCHEMA, 4000, 20_000, "low", deadlineAt);
      const parsed = normalizeOutline(parseJsonObject(firstMessageContent(payload)), {
        question: input,
        classLevel,
        chosenSubject: chosen,
        detail,
        mix: true,
        strictPartCount: attempt === 0,
      });
      if (parsed.outline) {
        outline = parsed.outline;
        break;
      }
      errors.push(...parsed.errors);
    }

    if (!outline) {
      throw new SarvamError("UPSTREAM", "Could not plan a senior outline for this topic.", {
        status: 502,
        detail: errors.join("; "),
      });
    }

    // Verify all part check questions blind; repair failed ones once.
    const verified = await blindVerifyChecks(outline.parts.map((p) => p.check), deadlineAt);
    const failedIndices = verified.flatMap((ok, i) => (ok ? [] : [i]));

    if (failedIndices.length > 0) {
      const repairPayload = await chatJson(
        [
          { role: "system", content: inStyle(checkRepairPrompt(classLevel, lang), lang, style) },
          {
            role: "user",
            content: JSON.stringify({
              topic: outline.topic,
              notation: outline.notation,
              repair: failedIndices.map((index) => ({
                index,
                title: outline!.parts[index].title,
                goal: outline!.parts[index].goal,
                previous_question: outline!.parts[index].check.q,
              })),
            }),
          },
        ],
        "senior_check_repair",
        CHECK_REPAIR_SCHEMA,
        2500,
        16_000,
        "low",
        deadlineAt,
      );
      const rawChecks = parseJsonObject(firstMessageContent(repairPayload))?.checks;
      if (Array.isArray(rawChecks)) {
        for (const item of rawChecks) {
          if (!item || typeof item !== "object") continue;
          const idx = (item as Record<string, unknown>).index;
          if (typeof idx !== "number" || !failedIndices.includes(idx)) continue;
          const fixed = normalizeSeniorCheck(item);
          if (fixed) outline.parts[idx].check = mixSeniorCheck(fixed);
        }
      }
      const recheck = await blindVerifyChecks(failedIndices.map((i) => outline!.parts[i].check), deadlineAt);
      if (recheck.some((ok) => !ok)) {
        return Response.json(
          { ok: false, fallback: true, error: { code: "UNVERIFIED_CHECK", message: "Check questions could not be verified." } },
          { status: 502 },
        );
      }
    }

    return Response.json({ ok: true, outline });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
