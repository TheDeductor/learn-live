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
import { verifyWorkedSolution, type BlindNumericAnswer, type WorkedCandidate } from "@/lib/senior/mathcheck";
import { mixSeniorCheck, normalizeSeniorCheck, VISUAL_KINDS, type NotationItem, type OutlinePart, type VisualKind } from "@/lib/senior/outline";
import { GRAPH_SPEC_SCHEMA, graphSpecSystemPrompt, RETEACH_SCHEMA, reteachSystemPrompt, seniorPartTask } from "@/lib/senior/part";
import { isValidGraphSpec, renderGraphSpec } from "@/lib/senior/plot";
import {
  BLIND_SOLVE_NUMERICAL_PROMPT,
  BLIND_SOLVE_NUMERICAL_SCHEMA,
  seniorSubjectDepthRules,
  WORKED_SOLUTION_SCHEMA,
  workedSolutionPrompt,
} from "@/lib/senior/subjects";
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

function parseWorkedCandidate(raw: Record<string, unknown> | null): WorkedCandidate | null {
  if (!raw || raw.hasSolution !== true || !Array.isArray(raw.lines)) return null;
  const lines = raw.lines
    .filter((l): l is Record<string, unknown> => !!l && typeof l === "object")
    .map((l) => ({
      stage: typeof l.stage === "string" ? l.stage : "Working",
      expr: typeof l.expr === "string" ? l.expr.trim().slice(0, 220) : "",
      why: typeof l.why === "string" ? l.why.trim().slice(0, 220) : "",
    }))
    .filter((l) => l.expr.length > 0);
  if (!lines.length) return null;
  const ck = raw.checkKind;
  const checkKind = ck === "arithmetic" || ck === "antiderivative" || ck === "numeric" ? ck : "none";
  return {
    hasSolution: true,
    checkKind,
    integrand: typeof raw.integrand === "string" ? raw.integrand.trim() : "",
    candidateExpr: typeof raw.candidateExpr === "string" ? raw.candidateExpr.trim() : "",
    lines,
    finalExpr: typeof raw.finalExpr === "string" ? raw.finalExpr.trim() : "",
    finalValue: typeof raw.finalValue === "string" ? raw.finalValue.trim() : "",
    unit: typeof raw.unit === "string" ? raw.unit.trim() : "",
    similarProblem: typeof raw.similarProblem === "string" ? raw.similarProblem.trim().slice(0, 280) : "",
  };
}

/** Builds a code-verified full worked solution (1 retry on disagreement; hides final answer if still unverified). */
async function buildCheckedWorkedSolution(params: {
  question: string;
  part: OutlinePart;
  classLevel: number;
  subject: SubjectId;
  notation: NotationItem[];
  deadlineAt: number;
}) {
  if (params.part.visual !== "worked") return null;
  if (!["maths", "physics", "chemistry"].includes(params.subject)) return null;
  try {
    const prompt = workedSolutionPrompt(params.classLevel, params.subject, params.notation);
    const problemText = `${params.question}\nFocus part: ${params.part.title} — ${params.part.goal}`;
    let candidate: WorkedCandidate | null = null;
    let lastReason = "";

    for (let attempt = 0; attempt < 2; attempt++) {
      const payload = await chatJson(
        [
          { role: "system", content: prompt },
          {
            role: "user",
            content: attempt === 0
              ? problemText
              : `${problemText}\nPrevious attempt failed verification: ${lastReason}. Recompute carefully from scratch.`,
          },
        ],
        "senior_worked_solution",
        WORKED_SOLUTION_SCHEMA,
        2500,
        15_000,
        "low",
        params.deadlineAt,
      );
      const parsed = parseWorkedCandidate(parseJsonObject(firstMessageContent(payload)));
      if (!parsed) return null;
      candidate = parsed;

      let blind: BlindNumericAnswer | null = null;
      try {
        const blindPayload = await chatJson(
          [
            { role: "system", content: BLIND_SOLVE_NUMERICAL_PROMPT },
            { role: "user", content: problemText },
          ],
          "senior_blind_solve",
          BLIND_SOLVE_NUMERICAL_SCHEMA,
          1200,
          12_000,
          "low",
          params.deadlineAt,
        );
        const br = parseJsonObject(firstMessageContent(blindPayload));
        if (br) {
          blind = {
            finalValue: typeof br.finalValue === "string" ? br.finalValue.trim() : "",
            finalExpr: typeof br.finalExpr === "string" ? br.finalExpr.trim() : "",
            confidence: br.confidence === "high" || br.confidence === "medium" ? br.confidence : "low",
          };
        }
      } catch {
        blind = null;
      }

      const check = verifyWorkedSolution(parsed, blind);
      if (check.verified) {
        return {
          verified: true,
          lines: parsed.lines,
          similarProblem: parsed.similarProblem || undefined,
          resultHidden: false,
        };
      }
      lastReason = check.reason;
    }

    if (!candidate) return null;
    return {
      verified: false,
      lines: candidate.lines,
      similarProblem: candidate.similarProblem || undefined,
      warning: `This working could not be verified (${lastReason}). Final answer hidden.`,
      resultHidden: true,
    };
  } catch {
    return null;
  }
}

/** Attempts exact mathjs GraphSpec rendering first when visual === "graph"; returns null to fall back cleanly. */
async function tryExactGraph(params: {
  question: string;
  topic: string;
  part: OutlinePart;
  classLevel: number;
  subject: SubjectId;
  notation: NotationItem[];
  deadlineAt: number;
}): Promise<{ svg: string; wide?: string; steps: { step: number; caption: string; fix: boolean }[]; spots: Spots } | null> {
  if (params.part.visual !== "graph") return null;
  try {
    const payload = await chatJson(
      [
        { role: "system", content: graphSpecSystemPrompt(params.classLevel, params.subject, params.notation) },
        {
          role: "user",
          content: JSON.stringify({
            topic: params.topic,
            question: params.question,
            part_title: params.part.title,
            part_goal: params.part.goal,
          }),
        },
      ],
      "senior_graph_spec",
      GRAPH_SPEC_SCHEMA,
      1500,
      12_000,
      "none",
      params.deadlineAt,
    );
    const raw = parseJsonObject(firstMessageContent(payload));
    if (!raw || raw.canPlot !== true || !isValidGraphSpec(raw)) return null;
    const tall = renderGraphSpec(raw);
    if (!tall) return null;
    const tallCheck = validateSvg(tall.svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS });
    if (!tallCheck.ok) return null;
    const widePlot = renderGraphSpec(raw, WIDE_W);
    const wideCheck = widePlot ? validateSvg(widePlot.svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width: WIDE_W }) : null;
    return {
      svg: tallCheck.drawing.svg,
      wide: wideCheck?.ok ? wideCheck.drawing.svg : undefined,
      steps: tall.steps,
      spots: { tall: tall.spots, wide: widePlot?.spots ?? tall.spots },
    };
  } catch {
    return null;
  }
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

    // Phase 4: Exact mathjs plot first for graph parts; silently falls back to normal AI diagram if invalid.
    const exact = await tryExactGraph({
      question: question || topic,
      topic,
      part,
      classLevel,
      subject,
      notation,
      deadlineAt,
    });
    if (exact) {
      const worked = await buildCheckedWorkedSolution({
        question: question || topic,
        part,
        classLevel,
        subject,
        notation,
        deadlineAt,
      });
      return Response.json({
        ok: true,
        exactGraph: true,
        svg: exact.svg,
        wide: exact.wide,
        steps: exact.steps,
        spots: exact.spots,
        ...(worked && { worked }),
      });
    }

    // Phase 3: Inject senior depth rules + locked notation strictly inside Senior Mode.
    const baseSystem = [
      sceneSystemPrompt(classLevel, lang, subject),
      "",
      ...seniorSubjectDepthRules(subject, notation),
    ].join("\n");
    const system = inStyle(baseSystem, lang, style);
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
        const worked = await buildCheckedWorkedSolution({
          question: question || topic,
          part,
          classLevel,
          subject,
          notation,
          deadlineAt,
        });
        return Response.json({
          ok: true,
          exactGraph: false,
          svg: result.drawing.svg,
          wide: result.drawing.wide,
          steps: result.drawing.steps,
          spots: result.drawing.spots,
          ...(worked && { worked }),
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

