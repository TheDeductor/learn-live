import { bandRule, studentDepth } from "@/lib/bands";
import { langInfo, languageRule, type LangCode } from "@/lib/langs";
import { fitSubject, isSubject, SAME_FACTS, SUBJECT_IDS, SUBJECTS, subjectsForClass, type SubjectId } from "@/lib/subjects";
import { nudgeLevel, type DetailMode, type SeniorLevel } from "./topics";

/** drawing: the usual board. graph: an exact plot. worked: a sum or proof, line by line. */
export const VISUAL_KINDS = ["drawing", "graph", "worked"] as const;
export type VisualKind = (typeof VISUAL_KINDS)[number];

export type NotationItem = { symbol: string; meaning: string; unit?: string };

export type OutlinePart = {
  title: string;
  /** What this part teaches: 2 or 3 facts. */
  points: string[];
  visual: VisualKind;
};

/** How a hard question is split up. Always 2 to 4 parts: a question with one idea gets a normal lesson. */
export type SeniorOutline = {
  subject?: SubjectId;
  notation: NotationItem[];
  parts: OutlinePart[];
};

export const MAX_PARTS = 4;

export const OUTLINE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["level", "subject", "notation", "parts"],
  properties: {
    level: { type: "integer", minimum: 1, maximum: 3 },
    subject: { type: "string", enum: SUBJECT_IDS },
    notation: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["symbol", "meaning"],
        properties: { symbol: { type: "string" }, meaning: { type: "string" }, unit: { type: "string" } },
      },
    },
    parts: {
      type: "array",
      minItems: 1,
      maxItems: MAX_PARTS,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "points", "visual"],
        properties: {
          title: { type: "string" },
          points: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 3 },
          visual: { type: "string", enum: [...VISUAL_KINDS] },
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

export const isDetailMode = (v: unknown): v is DetailMode => v === "normal" || v === "more";

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function readNotation(raw: unknown): NotationItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.slice(0, 8).flatMap((item): NotationItem[] => {
    if (!isRecord(item)) return [];
    const symbol = clean(item.symbol, 24);
    const meaning = clean(item.meaning, 100);
    const unit = clean(item.unit, 32);
    if (!symbol || !meaning || seen.has(symbol)) return [];
    seen.add(symbol);
    // Models write "none" or "-" for a number without a unit.
    return [{ symbol, meaning, ...(unit && !/^(?:none|no unit|unitless|-|–|1|n\/?a)$/i.test(unit) && { unit }) }];
  });
}

export function readOutlinePart(raw: unknown): OutlinePart | null {
  if (!isRecord(raw)) return null;
  const title = clean(raw.title, 80);
  const points = Array.isArray(raw.points) ? raw.points.map((p) => clean(p, 300)).filter((p): p is string => p !== null).slice(0, 3) : [];
  const visual = VISUAL_KINDS.find((k) => k === raw.visual) ?? "drawing";
  return title && points.length >= 2 ? { title, points, visual } : null;
}

/** `outline` is null with no errors when the question has only one idea in it. */
export function normalizeOutline(
  raw: unknown,
  opts: { question: string; classLevel: number; chosenSubject?: SubjectId | null; detail?: DetailMode },
): { outline: SeniorOutline | null; errors: string[] } {
  if (!isRecord(raw)) return { outline: null, errors: ["Reply was not a JSON object."] };
  const level = raw.level === 1 || raw.level === 2 || raw.level === 3 ? (raw.level as SeniorLevel) : null;
  if (level === null) return { outline: null, errors: ["level must be 1, 2, or 3"] };

  const subject = (isSubject(raw.subject) ? fitSubject(raw.subject, opts.classLevel) : null) ?? opts.chosenSubject ?? undefined;
  const wanted = nudgeLevel(opts.question, level, subject, opts.detail);
  if (wanted === 1) return { outline: null, errors: [] };

  const list = Array.isArray(raw.parts) ? raw.parts : [];
  const parts = list.map(readOutlinePart);
  const bad = parts.findIndex((p) => !p);
  if (bad >= 0) return { outline: null, errors: [`parts[${bad}] needs a title of 1 to 80 characters and 2 or 3 points of 1 to 300 characters`] };
  if (parts.length < 2) return { outline: null, errors: ["this question needs at least 2 parts"] };

  return { outline: { ...(subject && { subject }), notation: readNotation(raw.notation), parts: (parts as OutlinePart[]).slice(0, wanted === 2 ? 2 : MAX_PARTS) }, errors: [] };
}

/** What a complete senior lesson has, over all its parts together. */
const MUST_HAVE: Partial<Record<SubjectId, string>> = {
  physics: "a drawing of the situation with its directions, the law or derivation with its conditions, and one short numerical with SI units",
  chemistry: "the balanced equation, the conditions (temperature, catalyst, solvent), and why the electrons or charges move",
  maths: "what the method means in a picture, why this method fits, and the full working with a check of the answer",
  biology: "the steps in their true order, the exact NCERT terms, and where in the cell or organ each one happens",
};

export function outlineSystemPrompt(classLevel: number, lang: LangCode, subject: SubjectId | null, detail: DetailMode): string {
  return [
    `You are a senior CBSE/NCERT teacher in India. You decide how to split one Class ${classLevel} question into short whiteboard drawings.`,
    `Student depth: ${studentDepth(classLevel)} (${bandRule(classLevel)})`,
    `Language: ${langInfo(lang).name}. ${languageRule(lang)}`,
    ...(subject ? [`The student opened the ${SUBJECTS[subject].label} board.`] : []),
    `Subjects of Class ${classLevel}: ${subjectsForClass(classLevel).join(", ")}.`,
    "Return ONLY one JSON object that matches the schema.",
    "",
    "LEVEL",
    '- 1: one idea or a definition, such as "What is torque?" or "What is a mole?". Give one part.',
    "- 2: two linked ideas, a comparison, a short derivation, or an idea with one numerical. Give 2 parts.",
    "- 3: a long derivation, a process with several stages, or an idea with a proof and a use. Give 3 parts, or 4 when really needed.",
    "- Judge the question itself, not how hard its chapter is.",
    ...(detail === "more" ? ["- The student has seen a short lesson on this and asks for more detail, so the level is 2 or 3."] : []),
    "",
    "PARTS",
    "- Each part is one drawing with 5 or 6 spoken steps. It teaches ONE idea that stands on the part before it. No idea is taught twice. An introduction, a summary, a check of the answer or a common mistake is never a part of its own.",
    "- title: 2 to 5 words that name the idea.",
    "- points: the 2 or 3 exact facts this part teaches, one sentence each, with their formulas.",
    "- visual: worked, when the part solves a numerical or an equation, integrates, or proves something line by line. graph, when the part shows the shape, the meeting points, the highest point or the area of exact functions of one variable, such as y = x^2 and y = x, or sin(x). A question that names such curves has one graph part. drawing, for everything else, also for a sketch graph without a formula.",
    "- If the question is a problem to solve, one part with visual worked solves that very problem with its own numbers. If it asks for an example problem, choose simple numbers and write them in the points.",
    "- At most one part is worked, unless the question holds two problems.",
    `- Together the parts give ${subject && MUST_HAVE[subject] ? MUST_HAVE[subject] : `what a full answer needs. ${Object.entries(MUST_HAVE).map(([s, what]) => `${s}: ${what}.`).join(" ")}`}`,
    SAME_FACTS,
    "",
    "NOTATION",
    "- notation: the symbols the parts use, at most 8, each with its meaning and its SI unit. Leave unit out for a pure number. Leave the list empty when there are none.",
    "- Plain text maths: x^2, e^x, 1/x, √x, H2O. No LaTeX.",
  ].join("\n");
}
