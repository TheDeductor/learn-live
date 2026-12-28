import {
  apiErrorResponse,
  badInput,
  firstMessageContent,
  SarvamError,
  type ChatMessage,
} from "@/lib/sarvam";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson, hedged } from "@/lib/model";
import { guardRequest } from "@/lib/guard";
import { normalizeClassLevel } from "@/lib/bands";
import { fitSubject, isSubject } from "@/lib/subjects";
import { isLangCode, LANG_CODES, strayEnglish, type LangCode } from "@/lib/langs";
import { bestFigure, figureFits, figureSuits, mainParts } from "@/lib/figures";
import { drawingFromScene, englishLeft, keepsEnglish, strayInDrawing } from "@/lib/drawing";
import { readPhoto } from "@/lib/pinned";
import { DRAW_SCHEMA, photoSchema, PLAN_SCHEMA, SCENE_SCHEMA } from "@/lib/schemas";
import { mixOptions, normalizePlan, parseJsonObject } from "@/lib/plan";
import { clearerTask, drawSystemPrompt, drawUserContent, photoTask, planSystemPrompt, sceneSystemPrompt } from "@/lib/prompts";
import { partTask, readPartTask } from "@/lib/senior/part";
import { TTS_MAX_CHARS } from "@/lib/speech";
import { validateSvg } from "@/lib/svg";
import { isTheme } from "@/lib/themes";
import type { LessonPlan, Verdict } from "@/lib/types";

export const maxDuration = 60;

const VERDICTS: Verdict[] = ["correct", "partial", "misconception", "unclear"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function capCaptionForTts(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= TTS_MAX_CHARS) return clean;
  const slice = clean.slice(0, TTS_MAX_CHARS);
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace >= Math.floor(TTS_MAX_CHARS * 0.7) ? slice.slice(0, lastSpace) : slice).trim();
}

export async function POST(req: Request) {
  const blocked = guardRequest(req, "lesson", { checkOrigin: true });
  if (blocked) return blocked;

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

  const style = styleFrom(body.style, lang);
  const chosen = isSubject(body.subject) ? fitSubject(body.subject, classLevel) : null;
  const base: ChatMessage[] = [
    { role: "system", content: inStyle(planSystemPrompt(classLevel, lang, chosen), lang, style) },
    { role: "user", content: input },
  ];
  const errors: string[] = [];
  /** A good plan with some English left in it: used if the second try is no better. */
  let spare: LessonPlan | null = null;
  /** The reply ran out of room while the model was still thinking. The next try writes at once. */
  // In an Indian script the thinking fills the whole reply, so there it writes at once from the start.
  let cut = lang !== "en-IN";

  const deadlineAt = Date.now() + 56_000;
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

    let payload: Awaited<ReturnType<typeof chatJson>>;
    try {
      // Indian scripts take several times the tokens of English, so the limit is generous.
      // A plan that is slow to come is asked for once more, without the thinking, and the first one counts.
      let asked = 0;
      payload = await hedged(() => {
        const plain = cut || asked++ > 0;
        return chatJson(messages, "lesson_plan", PLAN_SCHEMA, 3500, plain ? 30_000 : 22_000, plain ? "none" : "low", deadlineAt, attempt);
      }, lang === "en-IN" ? 12_000 : 10_000);
    } catch (err) {
      if (spare) break;
      // Thinking about a hard topic in an Indian script can take too long. The second try writes at once.
      if (attempt === 0 && err instanceof SarvamError && err.code !== "MISSING_KEY" && err.code !== "NO_CREDITS") {
        cut ||= err.code === "TIMEOUT";
        continue;
      }
      throw err;
    }
    const raw = parseJsonObject(firstMessageContent(payload));
    cut ||= !raw;
    const { plan, errors: planErrors } = normalizePlan(raw);
    if (plan) {
      const subject = fitSubject(plan.subject, classLevel) ?? chosen ?? undefined;
      const ready: LessonPlan = { ...plan, subject, check: mixOptions(plan.check) };
      const stray = style || keepsEnglish(subject)
        ? []
        : strayEnglish([plan.topic, plan.ask_first, plan.start_from ?? "", ...plan.key_points, plan.check.question, plan.check.why, ...plan.check.options], lang);
      if (!stray.length || attempt > 0) return Response.json({ plan: ready });
      spare = ready;
      errors.push(englishLeft(stray, lang));
      console.error("[plan] some English left:", stray.join(", "));
      continue;
    }
    console.error("[plan] not accepted:", raw ? planErrors.join("; ") : "not JSON");
    errors.push(...(planErrors.length ? planErrors : ["Reply was not valid JSON."]));
  }

  if (spare) return Response.json({ plan: spare });
  throw new SarvamError("UPSTREAM", "The teacher could not plan this topic. Please try again.", {
    status: 502,
    detail: errors.join("; "),
  });
}

/** What the drawing said that the student found confusing. Null when this is a first drawing. */
function confusingSteps(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter((c): c is string => typeof c === "string").slice(0, 8).map((c) => c.trim().slice(0, 300)).filter(Boolean);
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

  const style = styleFrom(body.style, lang);
  const theme = isTheme(body.theme) ? body.theme : null;
  const photo = theme ? null : readPhoto(body.photo);
  const system = inStyle(drawSystemPrompt(classLevel, lang, plan.subject), lang, style);
  const part = theme ? null : readPartTask(body.part);
  const task = drawUserContent({ plan, classLevel, lang, verdict, misconceptionId, studentAnswer, theme }) + (part ? partTask(part) : "");

  // The title of a first part may say only "Forces on the block": the question says that it stands on a slope.
  const named = theme ? null : bestFigure(part ? part.part.title : plan.topic);
  const asked = theme || !part ? null : bestFigure(part.question);
  const figure = named ?? (part?.index === 0 ? asked : null);
  const figureHint = figure
    ? `\n\nThe figure ${figure} shows this topic best, so draw with it. Tell teach_through in the captions.`
    : asked ? `\n\nThe figure ${asked} shows the whole question. Use it here too when it has the things this part is about.` : "";

  const confusing = theme ? null : confusingSteps(body.confusing);
  const clearer = confusing ? clearerTask(confusing, mainParts(figure ?? asked)) : "";

  const errors: string[] = [];
  let previousSvg = "";
  let fallbackCaptions: string[] = [];

  const deadlineAt = Date.now() + 56_000;

  // First choice: the model describes a scene and lib/layout.ts places it.
  // If that fails, the model draws raw SVG below.
  if (process.env.DRAW_ENGINE !== "svg") {
    let spare: Response | null = null;
    try {
      const messages: ChatMessage[] = [
        { role: "system", content: inStyle(sceneSystemPrompt(classLevel, lang, plan.subject), lang, style) },
        { role: "user", content: (photo ? task + photoTask(photo) : task + figureHint) + clearer },
      ];
      // Slow is not the same as wrong: after a timeout there is no time for the slower way below.
      const schema = photo ? photoSchema(photo.parts.map((p) => p.label)) : SCENE_SCHEMA;
      // A scene with a mistake goes back once with the reason. Scenes are quick, and better than raw SVG.
      for (let attempt = 0; attempt < 2; attempt++) {
        const payload = await hedged(() => chatJson(messages, "board_scene", schema, 4000, 18_000, "none", deadlineAt), 9_000);
        const reply = firstMessageContent(payload);
        const scene = parseJsonObject(reply);
        const wrongFigure = !photo && !theme && scene && !(
          figureFits(scene.figure, `${plan.topic} ${plan.key_points.join(" ")} ${part ? `${part.question} ${part.part.title}` : ""}`) &&
          figureSuits(scene.figure, part ? part.part.title : plan.topic)
        );
        const result = wrongFigure
          ? { drawing: null, errors: [`the figure ${String(scene.figure)} shows another topic. Use another figure or another layout`] }
          : drawingFromScene(scene, classLevel, verdict === "misconception", plan.subject, photo, confusing !== null);
        const { drawing } = result;
        const sceneErrors: string[] = [...result.errors];
        if (drawing) {
          const done = Response.json({ ok: true, fallback: false, svg: drawing.svg, wide: drawing.wide, steps: drawing.steps, spots: drawing.spots, photo: drawing.photo });
          const stray = style || keepsEnglish(plan.subject) ? [] : strayInDrawing(drawing, lang);
          if (!stray.length || attempt > 0) return done;
          spare = done;
          sceneErrors.push(englishLeft(stray, lang));
        }
        console.warn(`[draw] scene ${attempt + 1} failed: ${sceneErrors.join("; ")}`);
        messages.push(
          { role: "assistant", content: typeof reply === "string" ? reply : "" },
          { role: "user", content: `That scene was not accepted: ${sceneErrors.join("; ")}. Return the full corrected JSON only.` },
        );
      }
      if (spare) return spare;
    } catch (err) {
      if (spare) return spare;
      if (!(err instanceof SarvamError) || (err.code !== "TIMEOUT" && err.code !== "UPSTREAM")) throw err;
      console.warn(`[draw] scene call failed: ${err.code}`);
      if (err.code === "TIMEOUT") return Response.json({ ok: false, fallback: true, captions: plan.key_points.slice(0, 6).map(capCaptionForTts) });
    }
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    const userContent =
      attempt === 0
        ? task + clearer
        : [
            task + clearer,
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
      14_000,
      "none",
      deadlineAt,
    );

    const raw = parseJsonObject(firstMessageContent(payload));
    if (!raw) {
      errors.push("Reply was not valid JSON.");
      continue;
    }

    if (Array.isArray(raw.captions)) {
      const caps = raw.captions
        .filter((c): c is string => typeof c === "string")
        .map(capCaptionForTts)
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
  const captions = fallbackCaptions.length ? fallbackCaptions : plan.key_points.slice(0, 6).map(capCaptionForTts);
  return Response.json({ ok: false, fallback: true, captions });
}
