import { isSubject } from "./subjects";
import type { PointQuestion } from "./point";
import type { ExamQuestion, ExamResult, CheckQuestion, LessonPlan, Misconception, Teachback } from "./types";

/** Pull one JSON object out of a model reply, with or without code fences. */
export function parseJsonObject(text: unknown): Record<string, unknown> | null {
  if (typeof text !== "string") return null;
  let s = text.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  if (fence) s = fence[1].trim();
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(s.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

const ID_RE = /^[a-z][a-z0-9_]{2,30}$/;

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/[-=]+>/g, "→");
  return text.length > 0 && text.length <= max ? text : null;
}

const PLACE_RE =
  /\b(?:options?|answers?|choices?)\s*\(?(?:[a-d]|[1-4])\b|\bof the above\b|\bof these\b|(?:विकल्प|ఆప్షన్|ఎంపిక|விருப்பம்|விடை)\s*\(?(?:[a-d1-4]|[१-४])|उपरोक्त|उपर्युक्त|పైవన్నీ|மேற்கண்ட/i;

/** A question from the quiz can become the check of a plan, so both have the same limits. */
const LONGEST = { question: 400, why: 400, option: 140 };

/** Models like some positions more than others. Mix the options so the place gives nothing away. */
export function mixOptions<T extends CheckQuestion>(q: T, random: () => number = Math.random): T {
  const order = q.options.map((_, i) => i);
  // "So option 2 is right" or "all of the above" would be false after a move.
  if (PLACE_RE.test([q.question, q.why, ...q.options].join(" "))) return q;
  for (let i = order.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [order[i], order[k]] = [order[k], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), correct_index: order.indexOf(q.correct_index) };
}

const sameText = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/** Questions from the model. A broken one, or one the student has had before, is dropped, not repaired. */
export function normalizeQuiz(raw: unknown, asked: string[] = []): CheckQuestion[] {
  const list = raw && typeof raw === "object" ? (raw as Record<string, unknown>).questions : null;
  if (!Array.isArray(list)) return [];
  const seen = new Set(asked.map(sameText));
  return list.flatMap((item): CheckQuestion[] => {
    if (!item || typeof item !== "object") return [];
    const q = item as Record<string, unknown>;
    const question = cleanString(q.question, LONGEST.question);
    const why = cleanString(q.why, LONGEST.why);
    const options = Array.isArray(q.options) ? q.options.map((o) => cleanString(o, LONGEST.option)) : [];
    const index = q.correct_index;
    if (!question || !why || seen.has(sameText(question))) return [];
    if (options.length < 3 || options.length > 4 || options.some((o) => !o)) return [];
    if (new Set(options).size !== options.length) return [];
    if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= options.length) return [];
    seen.add(sameText(question));
    return [{ question, why, options: options as string[], correct_index: index }];
  });
}

/** Runtime check of a plan from the model. Returns the clean plan or a list of errors. */
export function normalizePlan(raw: unknown): { plan: LessonPlan | null; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { plan: null, errors: ["Reply was not a JSON object."] };
  }
  const r = raw as Record<string, unknown>;

  const topic = cleanString(r.topic, 160);
  if (!topic) errors.push("topic must be 1 to 160 characters");

  const school_topic = typeof r.school_topic === "boolean" ? r.school_topic : null;
  if (school_topic === null) errors.push("school_topic must be true or false");

  const ask_first = cleanString(r.ask_first, 300);
  if (!ask_first) errors.push("ask_first must be 1 to 300 characters");

  // Older lessons have neither, and a lesson can do without them.
  const start_from = cleanString(r.start_from, 400);
  const start_answer = cleanString(r.start_answer, 300);

  const confidence = r.confidence === "solid" || r.confidence === "rough" ? r.confidence : null;
  if (!confidence) errors.push('confidence must be "solid" or "rough"');

  let key_points: string[] | null = null;
  if (!Array.isArray(r.key_points) || r.key_points.length < 2 || r.key_points.length > 5) {
    errors.push("key_points must be an array of 2 to 5 strings");
  } else {
    const points: string[] = [];
    r.key_points.forEach((item, i) => {
      const s = cleanString(item, 300);
      if (s) points.push(s);
      else errors.push(`key_points[${i}] must be 1 to 300 characters`);
    });
    if (points.length === r.key_points.length) key_points = points;
  }

  let misconceptions: Misconception[] | null = null;
  if (
    !Array.isArray(r.common_misconceptions) ||
    r.common_misconceptions.length < 2 ||
    r.common_misconceptions.length > 5
  ) {
    errors.push("common_misconceptions must be an array of 2 to 5 objects");
  } else {
    const list: Misconception[] = [];
    const seen = new Set<string>();
    r.common_misconceptions.forEach((item, i) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        errors.push(`common_misconceptions[${i}] must be an object with id and desc`);
        return;
      }
      const m = item as Record<string, unknown>;
      const id = typeof m.id === "string" ? m.id.trim() : "";
      const desc = cleanString(m.desc, 300);
      if (!ID_RE.test(id)) {
        errors.push(`common_misconceptions[${i}].id must be short snake_case like "soil_food"`);
      } else if (id === "none") {
        errors.push(`common_misconceptions[${i}].id must not be "none"`);
      } else if (seen.has(id)) {
        errors.push(`common_misconceptions[${i}].id "${id}" is repeated`);
      }
      if (!desc) errors.push(`common_misconceptions[${i}].desc must be 1 to 300 characters`);
      if (ID_RE.test(id) && id !== "none" && desc && !seen.has(id)) {
        seen.add(id);
        list.push({ id, desc });
      }
    });
    if (list.length === r.common_misconceptions.length) misconceptions = list;
  }

  let check: CheckQuestion | null = null;
  if (!r.check || typeof r.check !== "object" || Array.isArray(r.check)) {
    errors.push("check must be an object");
  } else {
    const c = r.check as Record<string, unknown>;
    const question = cleanString(c.question, LONGEST.question);
    if (!question) errors.push(`check.question must be 1 to ${LONGEST.question} characters`);
    const why = cleanString(c.why, LONGEST.why);
    if (!why) errors.push(`check.why must be 1 to ${LONGEST.why} characters`);
    let options: string[] | null = null;
    if (!Array.isArray(c.options) || c.options.length < 3 || c.options.length > 4) {
      errors.push("check.options must have 3 or 4 answers");
    } else {
      const opts: string[] = [];
      c.options.forEach((o, i) => {
        const s = cleanString(o, LONGEST.option);
        if (s) opts.push(s);
        else errors.push(`check.options[${i}] must be 1 to ${LONGEST.option} characters`);
      });
      if (opts.length === c.options.length) options = opts;
    }
    const idx = c.correct_index;
    const idxOk =
      typeof idx === "number" && Number.isInteger(idx) && idx >= 0 && Array.isArray(c.options) && idx < c.options.length;
    if (!idxOk) errors.push("check.correct_index must point at one option");
    if (question && why && options && idxOk) {
      check = { question, options, why, correct_index: idx as number };
    }
  }

  if (
    errors.length ||
    !topic ||
    school_topic === null ||
    !ask_first ||
    !confidence ||
    !key_points ||
    !misconceptions ||
    !check
  ) {
    return { plan: null, errors: errors.length ? errors : ["Invalid plan."] };
  }

  return {
    plan: { topic, school_topic, ...(isSubject(r.subject) && { subject: r.subject }), key_points, ask_first, ...(start_from && { start_from }), ...(start_answer && { start_answer }), common_misconceptions: misconceptions, check, confidence },
    errors: [],
  };
}

export type Part = { id: string; label: string };

/** "Show me on the board" questions from the model. One that names its own answer is dropped. */
export function normalizePoints(raw: unknown, parts: Part[]): PointQuestion[] {
  const list = raw && typeof raw === "object" ? (raw as Record<string, unknown>).questions : null;
  if (!Array.isArray(list)) return [];
  const used = new Set<string>();
  return list.flatMap((item): PointQuestion[] => {
    if (!item || typeof item !== "object") return [];
    const q = item as Record<string, unknown>;
    const question = cleanString(q.question, 240);
    const why = cleanString(q.why, 280);
    const part = typeof q.part === "number" ? parts[q.part] : undefined;
    if (!question || !why || !part || used.has(part.id)) return [];
    const asked = question.toLowerCase();
    // Short words such as "a" or "of" turn up anywhere, so only longer ones give the answer away.
    const names = [part.label, ...part.label.split(/\s+/).filter((w) => w.length > (/[a-z]/i.test(w) ? 3 : 2))];
    if (names.some((w) => asked.includes(w.toLowerCase()))) return [];
    used.add(part.id);
    return [{ question, why, answer: part.id }];
  });
}

/** What the student explained well and what was missing. A point counts only with the student's own words behind it. */
export function normalizeTeachback(raw: Record<string, unknown> | null, keyPoints: string[]): Teachback | null {
  const reply = cleanString(raw?.reply, 400);
  const points = raw?.points;
  if (!reply || !Array.isArray(points) || points.length !== keyPoints.length) return null;
  return {
    points: keyPoints.map((text, i) => {
      const p = (points[i] ?? {}) as Record<string, unknown>;
      return { text, covered: p.covered === true && cleanString(p.student_words, 1500) !== null };
    }),
    wrong_idea: cleanString(raw?.wrong_idea, 300) ?? "",
    reply,
  };
}

export const EXAM_MARKS = 3;

export function normalizeExamQuestion(raw: unknown): ExamQuestion | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const question = cleanString(r.question, 500);
  const model = cleanString(r.model, 1500);
  const points = Array.isArray(r.points) ? r.points.map((p) => cleanString(p, 300)) : [];
  if (!question || !model || points.length !== EXAM_MARKS || points.some((p) => !p)) return null;
  return new Set(points).size === EXAM_MARKS ? { question, points: points as string[], model } : null;
}

/** Marks for an answer. A mark counts only with the student's own words behind it. */
export function normalizeExamResult(raw: Record<string, unknown> | null, points: string[]): ExamResult | null {
  const marked = raw?.points;
  if (!Array.isArray(marked) || marked.length !== points.length) return null;
  return {
    points: points.map((text, i) => {
      const p = (marked[i] ?? {}) as Record<string, unknown>;
      const got = p.got === true && cleanString(p.student_words, 2500) !== null;
      return { text, got, note: got ? "" : (cleanString(p.note, 300) ?? "") };
    }),
    wrong_idea: cleanString(raw?.wrong_idea, 300) ?? "",
    tip: cleanString(raw?.tip, 300) ?? "",
  };
}
