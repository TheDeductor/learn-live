import { apiErrorResponse, badInput, SarvamError, sarvamJson } from "@/lib/sarvam";
import { guardRequest } from "@/lib/guard";
import { normalizeClassLevel } from "@/lib/bands";
import { isLangCode, LANG_CODES, type LangCode } from "@/lib/langs";
import { normalizePlan } from "@/lib/plan";
import { hedged } from "@/lib/model";
import { buildPrismBody, decideVerdict, type Judgement } from "@/lib/judge";

export const maxDuration = 60;

export async function POST(req: Request) {
  const blocked = guardRequest(req, "judge", { checkOrigin: true });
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
    const lang: LangCode = b.lang;

    const studentAnswer = typeof b.studentAnswer === "string" ? b.studentAnswer.trim() : "";
    if (studentAnswer.length < 1 || studentAnswer.length > 2000) {
      return badInput("studentAnswer must be 1 to 2000 characters.");
    }

    const { plan, errors } = normalizePlan(b.plan);
    if (!plan) return badInput(`plan is missing or invalid: ${errors.join("; ")}`);
    const validIds = plan.common_misconceptions.map((m) => m.id);

    let judgement: Judgement;
    try {
      const deadlineAt = Date.now() + 40_000;
      const response = await hedged(() => sarvamJson<unknown>("/v2/systemone", {
        json: buildPrismBody(plan, classLevel, lang, studentAnswer),
        timeoutMs: 15_000,
        retries: 2,
        deadlineAt,
      }), 4_000);
      judgement = decideVerdict(response, validIds);
    } catch (err) {
      if (err instanceof SarvamError && (err.code === "MISSING_KEY" || err.code === "NO_CREDITS")) {
        throw err;
      }
      console.error("[judge] Prism failed, asking a probe instead:", err instanceof Error ? err.message : err);
      return Response.json({
        verdict: "unclear",
        misconceptionId: null,
        confidence: 0,
        probabilities: {},
        degraded: true,
      });
    }

    return Response.json(judgement);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
