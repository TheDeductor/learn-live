import { readLessonBody } from "@/lib/body";
import { drawingFromScene, englishLeft, strayInDrawing } from "@/lib/drawing";
import { guardRequest } from "@/lib/guard";
import { MAX_SCENE_TEXTS, WIDE_W } from "@/lib/layout";
import type { LangCode } from "@/lib/langs";
import { inStyle, styleFrom, type MixStyle } from "@/lib/mix";
import { chatJson } from "@/lib/model";
import { parseJsonObject } from "@/lib/plan";
import { apiErrorResponse, badInput, firstMessageContent, type ChatMessage } from "@/lib/sarvam";
import { isSeniorModeEnabled, SENIOR_FIRST_CLASS } from "@/lib/senior/flag";
import { partTask, readPartTask, type PartTask } from "@/lib/senior/part";
import { GRAPH_SCHEMA, graphPrompt, isValidGraphSpec, renderGraphSpec } from "@/lib/senior/plot";
import { normalizeWorked, sameAnswer, slipsIn, SOLVE_PROMPT, SOLVE_SCHEMA, unitOf, withWords, WORDS_SCHEMA, wordsPrompt, WORKED_SCHEMA, workedPrompt, workedScene, type Worked } from "@/lib/senior/worked";
import { fitSubject, isSubject, type SubjectId } from "@/lib/subjects";
import { validateSvg } from "@/lib/svg";
import type { Drawing } from "@/lib/types";

export const maxDuration = 60;

type Job = { task: PartTask; classLevel: number; lang: LangCode; style: MixStyle | null; subject: SubjectId | undefined; deadlineAt: number };

const about = ({ task }: Job) => `${partTask(task)}\nkey_points:\n${task.part.points.map((p) => `- ${p}`).join("\n")}`;
const again = (why: string[]) => ({ role: "user" as const, content: `That was not accepted: ${why.join("; ")}. Return the full corrected JSON only.` });

async function inOwnWords(worked: Worked, job: Job): Promise<Drawing | null> {
  const { title, lines } = worked;
  const raw = await chatJson(
    [
      { role: "system", content: wordsPrompt(job.lang) },
      { role: "user", content: JSON.stringify({ title, lines }) },
    ],
    "senior_words", WORDS_SCHEMA, 3000, 12_000, "none", job.deadlineAt,
  ).then((p) => parseJsonObject(firstMessageContent(p)), () => null);
  const again = withWords(worked, raw);
  const made = again && drawingFromScene(workedScene(again), job.classLevel, false, job.subject);
  return made?.drawing && !strayInDrawing(made.drawing, job.lang).length ? made.drawing : null;
}

/** The model picks the functions, and code works out every point of the curve. */
async function drawGraph(job: Job): Promise<Drawing | null> {
  const messages: ChatMessage[] = [
    { role: "system", content: inStyle(graphPrompt(job.classLevel, job.lang), job.lang, job.style) },
    { role: "user", content: about(job) },
  ];
  let spare: Drawing | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const payload = await chatJson(messages, "senior_graph", GRAPH_SCHEMA, 3000, 15_000, "low", job.deadlineAt);
    const reply = firstMessageContent(payload);
    const raw = parseJsonObject(reply);
    if (raw?.canPlot === false) return null;
    const why: string[] = [];
    const tall = isValidGraphSpec(raw) ? renderGraphSpec(raw) : null;
    if (!tall || !isValidGraphSpec(raw)) why.push("curves need expr in x with plain ASCII maths, a label and say; x must be [from, to]; axesSay and readSay are needed");
    else {
      const checked = validateSvg(tall.svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS });
      if (!checked.ok) why.push(...checked.errors);
      else {
        const plot = renderGraphSpec(raw, WIDE_W);
        const wide = plot && validateSvg(plot.svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width: WIDE_W });
        const drawing: Drawing = { ...checked.drawing, wide: wide?.ok ? wide.drawing.svg : undefined, spots: { tall: tall.spots, wide: plot?.spots ?? [] } };
        const stray = job.style ? [] : strayInDrawing(drawing, job.lang);
        if (!stray.length) return drawing;
        spare = drawing;
        why.push(englishLeft(stray, job.lang));
      }
    }
    console.warn(`[senior] graph ${attempt + 1} failed: ${why.join("; ")}`);
    messages.push({ role: "assistant", content: typeof reply === "string" ? reply : "" }, again(why));
  }
  return spare;
}

/**
 * Working, line by line. Code checks its arithmetic, and a second solver, who sees only the problem, must get the same answer.
 * `checked` is false when they never agreed, and null for a proof, which has no single answer to compare.
 */
async function drawWorked(job: Job): Promise<{ drawing: Drawing; checked: boolean | null } | null> {
  const messages: ChatMessage[] = [
    { role: "system", content: inStyle(workedPrompt(job.classLevel, job.lang, job.subject), job.lang, job.style) },
    { role: "user", content: about(job) },
  ];
  let spare: { drawing: Drawing; checked: boolean | null } | null = null;
  /** The reply ran out of room while the model was still thinking. The next try writes at once. */
  let cut = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    let reply: unknown;
    try {
      reply = firstMessageContent(await chatJson(messages, "senior_worked", WORKED_SCHEMA, 4500, 24_000, cut ? "none" : "low", job.deadlineAt));
    } catch (err) {
      if (spare) return spare;
      throw err;
    }
    const raw = parseJsonObject(reply);
    cut = !raw;
    const { worked, errors } = normalizeWorked(raw);
    const why = [...errors];
    if (worked) {
      const made = drawingFromScene(workedScene(worked), job.classLevel, false, job.subject);
      if (!made.drawing) why.push(...made.errors);
      else {
        const slips = slipsIn(worked);
        const stray = job.style ? [] : strayInDrawing(made.drawing, job.lang);
        let agreed: boolean | null = null;
        if (!slips.length && worked.kind !== "proof") {
          const unit = unitOf(worked);
          const solved = await chatJson(
            [
              { role: "system", content: SOLVE_PROMPT },
              { role: "user", content: JSON.stringify({ problem: worked.problem, ...(unit && { answer_unit: unit }) }) },
            ],
            "senior_solve", SOLVE_SCHEMA, 3000, 18_000, "none", job.deadlineAt,
          ).then((p) => parseJsonObject(firstMessageContent(p))?.answer, () => null);
          agreed = typeof solved === "string" && solved.trim() ? sameAnswer(worked, solved) : false;
          if (!agreed) why.push(`another teacher solved the same problem and got ${typeof solved === "string" && solved ? solved.slice(0, 80) : "a different answer"}. Solve it again from the start and keep the same problem`);
        }
        why.push(...slips);
        const result = { drawing: made.drawing, checked: slips.length ? false : agreed };
        if (!why.length) {
          // The maths is right, so only the words are written again.
          const reworded = stray.length ? await inOwnWords(worked, job) : null;
          if (reworded) return { ...result, drawing: reworded };
          if (!stray.length) return result;
        }
        if (stray.length) why.push(englishLeft(stray, job.lang));
        // A working that was agreed on, with a stray English word, is better than one that was not.
        if (!spare || spare.checked === false) spare = result;
      }
    }
    console.warn(`[senior] working ${attempt + 1} failed: ${why.join("; ")}`);
    messages.push({ role: "assistant", content: typeof reply === "string" ? reply : "" }, again(why));
  }
  return spare;
}

/**
 * Draws a part that needs exact maths: a graph or a worked solution. All other parts use /api/lesson.
 * `drawing` is null when this part is better drawn the usual way.
 */
export async function POST(req: Request) {
  if (!isSeniorModeEnabled()) return Response.json({ drawing: null });
  const blocked = guardRequest(req, "senior_part", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    const read = await readLessonBody(req);
    if (read instanceof Response) return read;
    const { b, classLevel, lang } = read;
    if (classLevel < SENIOR_FIRST_CLASS) return badInput(`Lessons in parts start at Class ${SENIOR_FIRST_CLASS}.`);
    const task = readPartTask(b.part);
    if (!task) return badInput("part is missing or not valid.");
    const subject = (isSubject(b.subject) ? fitSubject(b.subject, classLevel) : null) ?? undefined;
    const job: Job = { task, classLevel, lang, style: styleFrom(b.style, lang), subject, deadlineAt: Date.now() + 56_000 };

    if (task.part.visual === "graph") return Response.json({ drawing: await drawGraph(job), checked: null });
    if (task.part.visual === "worked") return Response.json((await drawWorked(job)) ?? { drawing: null });
    return badInput('Only parts with visual "graph" or "worked" are drawn here.');
  } catch (err) {
    return apiErrorResponse(err);
  }
}
