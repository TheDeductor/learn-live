import { bandRule, studentDepth } from "@/lib/bands";
import { langInfo, languageRule, type LangCode } from "@/lib/langs";
import { mixOptions } from "@/lib/plan";
import { fitSubject, isSubject, SUBJECT_IDS, SUBJECTS, subjectsForClass, type SubjectId } from "@/lib/subjects";
import { nudgeLevel, type DetailMode, type SeniorLevel } from "./topics";

export const VISUAL_KINDS = ["diagram", "graph", "worked", "process"] as const;
export type VisualKind = (typeof VISUAL_KINDS)[number];

export type NotationItem = {
  symbol: string;
  meaning: string;
  unit?: string;
};

export type SeniorCheck = {
  q: string;
  options: string[];
  answer: number;
  why: string;
};

export type OutlinePart = {
  title: string;
  goal: string;
  visual: VisualKind;
  check: SeniorCheck;
};

export type SeniorOutline = {
  level: SeniorLevel;
  reason: string;
  topic: string;
  subject: SubjectId;
  notation: NotationItem[];
  parts: OutlinePart[];
  detail: DetailMode;
};

export function partBoundsForLevel(level: SeniorLevel): [number, number] {
  if (level === 1) return [1, 1];
  if (level === 2) return [2, 2];
  return [3, 4];
}

export const OUTLINE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["level", "reason", "topic", "subject", "notation", "parts"],
  properties: {
    level: { type: "integer", minimum: 1, maximum: 3 },
    reason: { type: "string" },
    topic: { type: "string" },
    subject: { type: "string", enum: SUBJECT_IDS },
    notation: {
      type: "array",
      minItems: 0,
      maxItems: 10,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["symbol", "meaning"],
        properties: {
          symbol: { type: "string" },
          meaning: { type: "string" },
          unit: { type: "string" },
        },
      },
    },
    parts: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "goal", "visual", "check"],
        properties: {
          title: { type: "string" },
          goal: { type: "string" },
          visual: { type: "string", enum: [...VISUAL_KINDS] },
          check: {
            type: "object",
            additionalProperties: false,
            required: ["q", "options", "why", "answer"],
            properties: {
              q: { type: "string" },
              options: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
              why: { type: "string" },
              answer: { type: "integer", minimum: 0, maximum: 3 },
            },
          },
        },
      },
    },
  },
} as const;

export const CHECK_REPAIR_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["checks"],
  properties: {
    checks: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["index", "q", "options", "why", "answer"],
        properties: {
          index: { type: "integer", minimum: 0, maximum: 3 },
          q: { type: "string" },
          options: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
          why: { type: "string" },
          answer: { type: "integer", minimum: 0, maximum: 3 },
        },
      },
    },
  },
} as const;

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").replace(/[-=]+>/g, "→").trim();
  return s.length > 0 && s.length <= max ? s : null;
};

export function mixSeniorCheck(check: SeniorCheck, random?: () => number): SeniorCheck {
  const mixed = mixOptions(
    { question: check.q, options: check.options, correct_index: check.answer, why: check.why },
    random,
  );
  return { q: mixed.question, options: mixed.options, answer: mixed.correct_index, why: mixed.why };
}

export function normalizeSeniorCheck(raw: unknown): SeniorCheck | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  const q = clean(c.q, 320);
  const why = clean(c.why, 320);
  const options = Array.isArray(c.options) ? c.options.map((o) => clean(o, 140)) : [];
  const answer = c.answer;
  if (!q || !why) return null;
  if (options.length < 3 || options.length > 4 || options.some((o) => !o)) return null;
  if (new Set(options).size !== options.length) return null;
  if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= options.length) return null;
  return { q, options: options as string[], answer, why };
}

export function isDetailMode(v: unknown): v is DetailMode {
  return v === "shorter" || v === "normal" || v === "more";
}

export function normalizeOutline(
  raw: unknown,
  opts: {
    question: string;
    classLevel: number;
    chosenSubject?: SubjectId | null;
    detail?: DetailMode;
    mix?: boolean;
    strictPartCount?: boolean;
  },
): { outline: SeniorOutline | null; errors: string[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { outline: null, errors: ["Reply was not a JSON object."] };
  }
  const r = raw as Record<string, unknown>;
  const errors: string[] = [];

  const topic = clean(r.topic, 160);
  if (!topic) errors.push("topic must be 1 to 160 characters");

  const rawReason = clean(r.reason, 220);
  if (!rawReason) errors.push("reason must be 1 to 220 characters");

  const rawLevel = r.level === 1 || r.level === 2 || r.level === 3 ? r.level : null;
  if (rawLevel === null) errors.push("level must be 1, 2, or 3");

  const subject: SubjectId =
    (isSubject(r.subject) ? fitSubject(r.subject, opts.classLevel) : null) ??
    opts.chosenSubject ??
    subjectsForClass(opts.classLevel)[0] ??
    "science";

  const notation: NotationItem[] = [];
  if (Array.isArray(r.notation)) {
    const seen = new Set<string>();
    for (const item of r.notation.slice(0, 10)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const rec = item as Record<string, unknown>;
      const symbol = clean(rec.symbol, 24);
      const meaning = clean(rec.meaning, 100);
      const unit = clean(rec.unit, 32);
      if (!symbol || !meaning || seen.has(symbol)) continue;
      seen.add(symbol);
      notation.push({ symbol, meaning, ...(unit && { unit }) });
    }
  }

  const parts: OutlinePart[] = [];
  if (!Array.isArray(r.parts) || r.parts.length < 1 || r.parts.length > 4) {
    errors.push("parts must have 1 to 4 entries");
  } else {
    r.parts.forEach((entry, i) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        errors.push(`parts[${i}] must be an object`);
        return;
      }
      const p = entry as Record<string, unknown>;
      const title = clean(p.title, 80);
      const goal = clean(p.goal, 220);
      const visual = VISUAL_KINDS.includes(p.visual as VisualKind) ? (p.visual as VisualKind) : null;
      const check = normalizeSeniorCheck(p.check);
      if (!title) errors.push(`parts[${i}].title must be 1 to 80 characters`);
      if (!goal) errors.push(`parts[${i}].goal must be 1 to 220 characters`);
      if (!visual) errors.push(`parts[${i}].visual must be diagram, graph, worked, or process`);
      if (!check) errors.push(`parts[${i}].check is invalid`);
      if (title && goal && visual && check) {
        parts.push({ title, goal, visual, check: opts.mix ? mixSeniorCheck(check) : check });
      }
    });
  }

  if (errors.length || !topic || !rawReason || rawLevel === null || !parts.length) {
    return { outline: null, errors: errors.length ? errors : ["Invalid outline."] };
  }

  const detail = opts.detail ?? "normal";
  const nudged = nudgeLevel(opts.question, rawLevel, opts.classLevel, subject, detail);
  const [minParts, maxParts] = partBoundsForLevel(nudged.level);
  const trimmedParts = parts.slice(0, maxParts);
  const effectiveLevel: SeniorLevel =
    trimmedParts.length === 1 ? 1 : trimmedParts.length === 2 ? 2 : 3;

  if (
    opts.strictPartCount !== false &&
    detail === "normal" &&
    trimmedParts.length < minParts
  ) {
    return { outline: null, errors: [`level ${nudged.level} needs at least ${minParts} parts (${nudged.nudgedReason ?? rawReason})`] };
  }

  return {
    outline: {
      level: effectiveLevel,
      reason: nudged.nudgedReason ?? rawReason,
      topic,
      subject,
      notation,
      parts: trimmedParts,
      detail,
    },
    errors: [],
  };
}

export function outlineSystemPrompt(
  classLevel: number,
  lang: LangCode,
  subject: SubjectId | null,
  detail: DetailMode,
): string {
  const detailLine =
    detail === "shorter"
      ? "The student asked for a SHORTER lesson. Prefer 1 part (or at most 2 if multi-step)."
      : detail === "more"
        ? "The student asked for MORE DETAIL. Break the topic into 2 to 4 clear parts with derivations or mechanisms."
        : "Size the lesson to the SPECIFIC question, not the whole chapter.";
  return [
    `You are a senior CBSE/NCERT teacher in India planning a structured whiteboard lesson for Class ${classLevel}.`,
    `Student depth: ${studentDepth(classLevel)} (${bandRule(classLevel)})`,
    `Language: ${langInfo(lang).name}. ${languageRule(lang)}`,
    ...(subject ? [`Subject hint: ${SUBJECTS[subject].label}.`] : []),
    `Available subjects for Class ${classLevel}: ${subjectsForClass(classLevel).join(", ")}.`,
    "Return ONLY one JSON object matching the schema. No markdown.",
    "",
    "HOW TO RANK THE QUESTION (level 1, 2, or 3):",
    "- Level 1 (1 part): one idea or quick definition (e.g. \"What is torque?\", \"What is a mole?\").",
    "- Level 2 (2 parts): two linked ideas, one comparison, one short derivation, or one worked numerical.",
    "- Level 3 (3 or 4 parts): several dependencies, long derivation, multi-stage process, or proof + application.",
    `- ${detailLine}`,
    "- reason: one short sentence explaining why this question got that level.",
    "",
    "NOTATION LOCK:",
    "- notation: list every key symbol used in the lesson with its meaning and SI unit (if applicable), e.g. {symbol: \"v\", meaning: \"speed\", unit: \"m/s\"}. Every part must reuse these exact symbols.",
    "",
    "PARTS (1 to 4):",
    "- title: short 2 to 5 word heading.",
    "- goal: one clear sentence saying what this part teaches (4 to 6 board steps will draw it).",
    "- visual: pick the best visual kind:",
    "  * \"graph\" when plotting curves, functions, area between curves, or laws with axes",
    "  * \"worked\" when solving a sum, integral, numerical, or line-by-line proof",
    "  * \"process\" when teaching an ordered biological or chemical pathway",
    "  * \"diagram\" for geometry, rays, forces, circuits, molecules, or comparisons",
    "- check: one quick 4-option MCQ testing THIS part's idea on a fresh case. answer is 0..3. why is one crisp sentence. Never mention option letters or 'all of the above'.",
    "- Use clean ASCII math notation (x^2, e^x, 1/x, a - b, √x) so the TTS and plotter read it cleanly.",
  ].join("\n");
}

export function checkRepairPrompt(classLevel: number, lang: LangCode): string {
  return [
    `You are a strict CBSE/NCERT Class ${classLevel} teacher fixing multiple-choice check questions that were ambiguous or had wrong answers.`,
    `Language: ${langInfo(lang).name}. ${languageRule(lang)}`,
    "Return ONLY one JSON object matching the schema.",
    "For each listed part index, write a fresh, unambiguous 4-option MCQ with exactly one right option (answer 0..3) and a one-sentence why. Never mention option letters or 'all of the above'.",
  ].join("\n");
}
