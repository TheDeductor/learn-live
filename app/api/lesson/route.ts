import {
  apiErrorResponse,
  badInput,
  DEEPSEEK_MODEL,
  firstMessageContent,
  SarvamError,
  sarvamJson,
  type ChatCompletion,
  type ChatMessage,
  type SarvamJsonOptions,
} from "@/lib/sarvam";
import { normalizeClassLevel } from "@/lib/bands";
import { isLangCode, LANG_CODES, type LangCode } from "@/lib/langs";
import { DRAW_SCHEMA, PLAN_SCHEMA } from "@/lib/schemas";
import { normalizePlan, parseJsonObject } from "@/lib/plan";
import { drawSystemPrompt, drawUserContent, planSystemPrompt } from "@/lib/prompts";
import { validateSvg } from "@/lib/svg";
import type { Verdict } from "@/lib/types";

export const maxDuration = 60;

const VERDICTS: Verdict[] = ["correct", "partial", "misconception", "unclear"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

type Effort = "none" | "low";

function chatJson(
  messages: ChatMessage[],
  schemaName: string,
  schema: object,
  maxTokens: number,
  timeoutMs: number,
  effort: Effort,
) {
  const options: SarvamJsonOptions = {
    json: {
      model: DEEPSEEK_MODEL,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: { name: schemaName, schema },
      },
      max_tokens: maxTokens,
      // "none" turns thinking off. DeepSeek spends the whole token budget on
      // thinking and returns empty content when the effort is higher.
      reasoning_effort: effort,
    },
    timeoutMs,
  };
  return sarvamJson<ChatCompletion>("/v2/chat/completions", options);
}

export async function POST(req: Request) {
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badInput("Request body must be JSON.");
    }
    if (!isRecord(body)) return badInput("Request body must be a JSON object.");

    const classLevel = normalizeClassLevel(body.classLevel);
    if (classLevel === null) return badInput("classLevel must be a whole number from 1 to 12.");
    if (!isLangCode(body.lang)) return badInput(`lang must be one of ${LANG_CODES.join(", ")}.`);
    const lang: LangCode = body.lang;

    if (body.mode === "plan") return await handlePlan(body, classLevel, lang);
    if (body.mode === "draw") return await handleDraw(body, classLevel, lang);
    return badInput('mode must be "plan" or "draw".');
  } catch (err) {
    return apiErrorResponse(err);
  }
}

async function handlePlan(
  body: Record<string, unknown>,
  classLevel: number,
  lang: LangCode,
): Promise<Response> {
  const input = typeof body.input === "string" ? body.input.trim() : "";
  if (input.length < 2 || input.length > 4000) {
    return badInput("Topic must be 2 to 4000 characters.");
  }

  const base: ChatMessage[] = [
    { role: "system", content: planSystemPrompt(classLevel, lang) },
    { role: "user", content: input },
  ];
  const errors: string[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const messages: ChatMessage[] = errors.length
      ? [
          ...base,
          {
            role: "user",
            content: `Your previous reply was not accepted: ${errors.join("; ")}. Return the full corrected JSON only.`,
          },
        ]
      : base;

    const payload = await chatJson(messages, "lesson_plan", PLAN_SCHEMA, 1500, 45_000, "low");
    const raw = parseJsonObject(firstMessageContent(payload));
    const { plan, errors: planErrors } = normalizePlan(raw);
    if (plan) return Response.json({ plan });
    errors.push(...(planErrors.length ? planErrors : ["Reply was not valid JSON."]));
  }

  throw new SarvamError("UPSTREAM", "The teacher could not plan this topic. Please try again.", {
    status: 502,
    detail: errors.join("; "),
  });
}

async function handleDraw(
  body: Record<string, unknown>,
  classLevel: number,
  lang: LangCode,
): Promise<Response> {
  const { plan, errors: planErrors } = normalizePlan(body.plan);
  if (!plan) return badInput(`plan is missing or invalid: ${planErrors.join("; ")}`);

  if (typeof body.verdict !== "string" || !VERDICTS.includes(body.verdict as Verdict)) {
    return badInput("verdict must be correct, partial, misconception, or unclear.");
  }
  const verdict = body.verdict as Verdict;

  const studentAnswer = typeof body.studentAnswer === "string" ? body.studentAnswer.trim() : "";
  if (studentAnswer.length < 1 || studentAnswer.length > 2000) {
    return badInput("studentAnswer must be 1 to 2000 characters.");
  }

  let misconceptionId: string | null = null;
  if (verdict === "misconception") {
    const id = typeof body.misconceptionId === "string" ? body.misconceptionId : "";
    if (!plan.common_misconceptions.some((m) => m.id === id)) {
      return badInput("misconceptionId must match a misconception in the plan.");
    }
    misconceptionId = id;
  }

  const system = drawSystemPrompt(classLevel, lang);
  const task = drawUserContent({ plan, classLevel, lang, verdict, misconceptionId, studentAnswer });

  const errors: string[] = [];
  let previousSvg = "";
  let fallbackCaptions: string[] = [];

  for (let attempt = 0; attempt < 2; attempt++) {
    const userContent =
      attempt === 0
        ? task
        : [
            task,
            previousSvg ? `YOUR PREVIOUS SVG:\n${previousSvg.slice(0, 14000)}` : "",
            `YOUR PREVIOUS SVG FAILED: ${errors.join("; ")}. Return the full corrected JSON.`,
          ]
            .filter(Boolean)
            .join("\n\n");

    const payload = await chatJson(
      [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
      "board_drawing",
      DRAW_SCHEMA,
      6000,
      25_000,
      "none",
    );

    const raw = parseJsonObject(firstMessageContent(payload));
    if (!raw) {
      errors.push("Reply was not valid JSON.");
      continue;
    }

    if (Array.isArray(raw.captions)) {
      const caps = raw.captions
        .filter((c): c is string => typeof c === "string")
        .map((c) => c.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .slice(0, 7);
      if (caps.length) fallbackCaptions = caps;
    }

    if (typeof raw.svg !== "string") {
      errors.push("reply.svg must be a string with one <svg>");
      continue;
    }
    previousSvg = raw.svg;

    const check = validateSvg(raw.svg, { fixExpected: verdict === "misconception" });
    if (check.ok) {
      return Response.json({
        ok: true,
        fallback: false,
        svg: check.drawing.svg,
        steps: check.drawing.steps,
      });
    }
    console.warn(`[draw] attempt ${attempt + 1} failed: ${check.errors.join("; ")}`);
    errors.push(...check.errors);
  }

  if (errors.length) console.error(`[draw] fallback: ${errors.join("; ")}`);
  const captions = fallbackCaptions.length ? fallbackCaptions : plan.key_points.slice(0, 6);
  return Response.json({ ok: false, fallback: true, captions });
}
