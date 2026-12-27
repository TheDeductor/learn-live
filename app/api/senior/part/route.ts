import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import { layoutScene, MAX_SCENE_TEXTS, WIDE_W } from "@/lib/layout";
import { inStyle, styleFrom } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { parseJsonObject } from "@/lib/plan";
import { QUIZ_SOLVE_PROMPT, sceneSystemPrompt } from "@/lib/prompts";
import { apiErrorResponse, badInput, firstMessageContent, SarvamError } from "@/lib/sarvam";
import { normalizeScene } from "@/lib/scene";
import { QUIZ_SOLVE_SCHEMA, SCENE_SCHEMA } from "@/lib/schemas";
import { isSeniorModeEnabled, SENIOR_FIRST_CLASS } from "@/lib/senior/flag";
import { mixSeniorCheck, normalizeSeniorCheck, VISUAL_KINDS, type NotationItem, type OutlinePart, type VisualKind } from "@/lib/senior/outline";
import { RETEACH_SCHEMA, reteachSystemPrompt, seniorPartTask } from "@/lib/senior/part";
import { fitSubject, isSubject, moveFor, type SubjectId } from "@/lib/subjects";
import { validateSvg } from "@/lib/svg";
import type { Drawing, Spots } from "@/lib/types";

export const maxDuration = 60;

function readNotation(raw: unknown): NotationItem[] {
  if (!Array.isArray(raw)) return [];
  const out: NotationItem[] = [];
  for (const item of raw.slice(0, 10)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.symbol === "string" && typeof r.meaning === "string" && r.symbol.trim() && r.meaning.trim()) {
      out.push({
        symbol: r.symbol.trim().slice(0, 24),
        meaning: r.meaning.trim().slice(0, 100),
        ...(typeof r.unit === "string" && r.unit.trim() && { unit: r.unit.trim().slice(0, 32) }),
      });
    }
  }
  return out;
}

function readPart(raw: unknown): OutlinePart | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === "string" ? r.title.trim().slice(0, 80) : "";
  const goal = typeof r.goal === "string" ? r.goal.trim().slice(0, 220) : "";
  const visual = VISUAL_KINDS.includes(r.visual as VisualKind) ? (r.visual as VisualKind) : "diagram";
  const check = normalizeSeniorCheck(r.check);
  if (!title || !goal || !check) return null;
  return { title, goal, visual, check };
}

function drawingFromScene(raw: Record<string, unknown> | null, subject: SubjectId): { drawing: Drawing; errors: [] } | { drawing: null; errors: string[] } {
  const { scene, errors } = normalizeScene(raw, { fixExpected: false, stepsMin: 4, stepsMax: 6 });
  if (!scene) return { drawing: null, errors };
  const spots: Spots = { tall: [], wide: [] };
  const check = validateSvg(layoutScene(scene, undefined, spots.tall), { fixExpected: false, maxTexts: MAX_SCENE_TEXTS });
  if (!check.ok) return { drawing: null, errors: check.errors };
  const wide = validateSvg(layoutScene(scene, WIDE_W, spots.wide), { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width: WIDE_W });
  const steps = check.drawing.steps.map((s, i) => {
    const move = moveFor(subject, scene.steps[i]?.move, i === 0);
    return { ...s, ...(move && { move }) };
  });
  return {
    drawing: { ...check.drawing, steps, wide: wide.ok ? wide.drawing.svg : undefined, spots },
    errors: [],
  };
}

/**
 * Senior Mode part endpoint (Classes 10–12, behind SENIOR_MODE=1).
 * - mode="draw": draws ONE part using the locked notation list.
 * - mode="reteach": returns ONE alternate explanation + ONE blind-verified check question.
 */
export async function POST(req: Request) {
  if (!isSeniorModeEnabled()) {
    return Response.json(
      { error: { code: "DISABLED", message: "Senior mode is disabled." }, fallback: true },
      { status: 404 },
    );
  }

  const blocked = guardRequest(req, "senior_part", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    if (classLevel < SENIOR_FIRST_CLASS) {
      return badInput(`Senior mode starts at Class ${SENIOR_FIRST_CLASS}.`);
    }

    const question = typeof b.question === "string" ? b.question.trim().slice(0, 2000) : "";
    const topic = typeof b.topic === "string" ? b.topic.trim().slice(0, 160) : "";
    const subject: SubjectId = (isSubject(b.subject) ? fitSubject(b.subject, classLevel) : null) ?? "physics";
    const notation = readNotation(b.notation);
    const part = readPart(b.part);
    if (!topic || !part) return badInput("topic and valid part are required.");

    const style = styleFrom(b.style, lang);
    const deadlineAt = Date.now() + 56_000;

    if (b.mode === "reteach") {
      const wrongAnswer = typeof b.wrongAnswer === "string" ? b.wrongAnswer.trim().slice(0, 300) : "an incorrect option";
      const system = inStyle(reteachSystemPrompt(classLevel, lang, subject, notation), lang, style);
      for (let attempt = 0; attempt < 2; attempt++) {
        const payload = await chatJson(
          [
            { role: "system", content: system },
            {
              role: "user",
              content: JSON.stringify({
                topic,
                part_title: part.title,
                part_goal: part.goal,
                missed_question: part.check.q,
                student_picked: wrongAnswer,
              }),
            },
          ],
          "senior_reteach",
          RETEACH_SCHEMA,
          2500,
          18_000,
          "low",
          deadlineAt,
        );
        const raw = parseJsonObject(firstMessageContent(payload));
        const explanation = typeof raw?.explanation === "string" ? raw.explanation.replace(/\s+/g, " ").trim().slice(0, 400) : "";
        const parsedCheck = normalizeSeniorCheck(raw?.check);
        if (!explanation || !parsedCheck) continue;
        const mixed = mixSeniorCheck(parsedCheck);
        const verifyPayload = await chatJson(
          [
            { role: "system", content: QUIZ_SOLVE_PROMPT },
            { role: "user", content: JSON.stringify([{ question: mixed.q, options: mixed.options }]) },
          ],
          "senior_reteach_solve",
          QUIZ_SOLVE_SCHEMA,
          1000,
          12_000,
          "low",
          deadlineAt,
        );
        const answers = parseJsonObject(firstMessageContent(verifyPayload))?.answers;
        if (Array.isArray(answers) && answers[0] === mixed.answer) {
          return Response.json({ ok: true, reteach: { explanation, check: mixed } });
        }
      }
      return Response.json({ ok: false, fallback: true }, { status: 502 });
    }

    if (b.mode !== "draw") return badInput('mode must be "draw" or "reteach".');

    const partIndex = typeof b.partIndex === "number" && Number.isInteger(b.partIndex) && b.partIndex >= 0 ? b.partIndex : 0;
    const totalParts = typeof b.totalParts === "number" && Number.isInteger(b.totalParts) && b.totalParts >= 1 ? b.totalParts : 1;
    const system = inStyle(sceneSystemPrompt(classLevel, lang, subject), lang, style);
    const task = seniorPartTask({ question: question || topic, topic, part, partIndex, totalParts, notation, classLevel, lang });

    const messages = [
      { role: "system" as const, content: system },
      { role: "user" as const, content: task },
    ];
    const errs: string[] = [];
    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = await chatJson(messages, "senior_part_scene", SCENE_SCHEMA, 4000, 18_000, "none", deadlineAt);
      const reply = firstMessageContent(payload);
      const result = drawingFromScene(parseJsonObject(reply), subject);
      if (result.drawing) {
        return Response.json({
          ok: true,
          svg: result.drawing.svg,
          wide: result.drawing.wide,
          steps: result.drawing.steps,
          spots: result.drawing.spots,
        });
      }
      errs.push(...result.errors);
      messages.push(
        { role: "user" as const, content: `That scene was not accepted: ${result.errors.join("; ")}. Return the full corrected JSON only.` },
      );
    }

    throw new SarvamError("UPSTREAM", "Could not draw this part.", { status: 502, detail: errs.join("; ") });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

