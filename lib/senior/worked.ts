import { langInfo, languageRule, type LangCode } from "@/lib/langs";
import { studentDepth } from "@/lib/bands";
import { SUBJECTS, type SubjectId } from "@/lib/subjects";
import { answersAgree, checkAntiderivative, checkArithmeticEquation, safeCompile, safeEvalNumber } from "./mathcheck";

/** A sum or proof as it stands on the board: one line per step, each with its reason. */
export type Worked = {
  title: string;
  /** The exact problem, with all its numbers, so that a second solver can work it out alone. */
  problem: string;
  kind: "number" | "integral" | "function" | "proof";
  /** integral: what was integrated. */
  integrand: string;
  /** Plain maths, for the checks only. Empty for a proof. */
  answer: string;
  lines: { line: string; note: string; say: string }[];
};

const string = { type: "string" } as const;

export const WORKED_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["problem", "kind", "title", "lines", "answer"],
  properties: {
    problem: string,
    kind: { type: "string", enum: ["number", "integral", "function", "proof"] },
    integrand: string,
    title: string,
    lines: {
      type: "array",
      minItems: 4,
      maxItems: 6,
      items: { type: "object", additionalProperties: false, required: ["line", "note", "say"], properties: { line: string, note: string, say: string } },
    },
    answer: string,
  },
} as const;

export const SOLVE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["working", "answer"],
  properties: { working: string, answer: string },
} as const;

export const WORDS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "lines"],
  properties: { title: string, lines: WORKED_SCHEMA.properties.lines },
} as const;

const PLAIN = "plain ASCII maths with + - * / ^ ( ) sqrt() sin() cos() tan() exp() ln() log10() pi, such as 1/6, 1.6*10^-19 or (x-1)*exp(x). No words, no units, no equals sign, no + C";

export function workedPrompt(classLevel: number, lang: LangCode, subject: SubjectId | undefined): string {
  return [
    `You are a strict ${subject ? `${SUBJECTS[subject].label} ` : ""}teacher in India writing one worked solution on the whiteboard for Class ${classLevel}.`,
    `Student depth: ${studentDepth(classLevel)}`,
    `Language: ${langInfo(lang).name}. ${languageRule(lang)}`,
    "Return ONLY one JSON object that matches the schema.",
    "- problem: the exact problem you solve, complete with every number, unit and condition, so that someone who sees only this line can solve it. If the student's question is itself a problem, copy it. Otherwise choose one with simple numbers.",
    "- kind: number, when the answer is one number, or two or three numbers such as the roots of an equation. integral, for an indefinite integral. function, when the answer is an expression in x alone. proof, for anything else, such as a derivation with several letters.",
    "- integrand: only for kind integral, the function that is integrated, in the same form as answer.",
    `- answer: the final answer in ${PLAIN}. Work in the unit you name in the last line. Several numbers stand with a comma between them: 2, 3. Leave it empty for a proof.`,
    "- title: 2 to 5 words.",
    "- lines: 4 to 6 lines, as a teacher writes them. The first line writes what is given. Then the formula, the numbers put in, the working with no jump, and the answer with its unit as the last line. No line is a warning, a comment or a common mistake: say those in say.",
    "- line: only what is written on the board, at most 34 characters, mostly symbols. Plain text maths: x^2, e^x, 1/2, √x, ∫ x e^x dx. Everything under a root or below a division line stands in brackets: 2π√(L/g), 1/(2π√(LC)). No LaTeX. A long line is split into two lines.",
    "- note: why this line is allowed, at most 5 words and 34 characters.",
    "- say: the exact words the teacher speaks while writing the line: 1 or 2 short, kind sentences, 60 to 140 characters. Say what is done and why, never only read the line out.",
    "- Work the whole sum out carefully before you write. Every number in line, say and answer must agree.",
  ].join("\n");
}

export const SOLVE_PROMPT = [
  "You are an examiner. Solve the problem alone and carefully.",
  "Return ONLY one JSON object that matches the schema.",
  "- working: your short working.",
  `- answer: the final answer in ${PLAIN}. For a number, use the unit that the problem or answer_unit asks for. If the problem has several answers, write all of them with commas between them.`,
].join("\n");

export const wordsPrompt = (lang: LangCode) =>
  [
    `Write the words of this worked solution in ${langInfo(lang).name}. ${languageRule(lang)}`,
    "Return ONLY one JSON object with the same title and lines. Keep the same number of lines in the same order.",
    "Copy every number, symbol, unit and formula exactly. Change only words. A note stays at most 34 characters.",
  ].join("\n");

const numbers = (text: string) => (text.match(/\d+(?:\.\d+)?/g) ?? []).join(" ");

/** The same working with its words in another language. Null when any number on the board changed. */
export function withWords(w: Worked, raw: Record<string, unknown> | null): Worked | null {
  const { worked } = normalizeWorked({ ...w, title: raw?.title, lines: raw?.lines });
  return worked && worked.lines.length === w.lines.length && worked.lines.every((l, i) => numbers(l.line) === numbers(w.lines[i].line)) ? worked : null;
}

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** One to three answers, smallest first: "2, 3" for the roots of an equation. */
/** The numbers in an answer, in order. A complex root such as -2 + 3i gives two: its real and its imaginary part. */
function numbersIn(answer: string): number[] | null {
  const values = answer.replace(/(\d),(\d{3})(?!\d)/g, "$1$2").split(/[,;]|\b(?:or|and)\b/).flatMap((part) => {
    const one = part.replace(/^\s*[a-z]\w?\s*=/i, "").trim();
    return /±/.test(one) ? [one.replace("±", "+"), one.replace("±", "-")] : [one];
  });
  const complex = values.some((v) => /(?<![a-z])i(?![a-z])/i.test(v));
  const read = values.map((v): (number | null)[] => {
    if (!complex) return [safeEvalNumber(v)];
    const [real, both] = [safeEvalNumber(v, { i: 0 }), safeEvalNumber(v, { i: 1 })];
    return [real, real === null || both === null ? null : both - real];
  });
  if (read.length > 6 || read.some((v) => v.includes(null))) return null;
  return (read as number[][]).sort((a, b) => a[0] - b[0] || (a[1] ?? 0) - (b[1] ?? 0)).flat();
}

export function normalizeWorked(raw: Record<string, unknown> | null): { worked: Worked | null; errors: string[] } {
  if (!raw) return { worked: null, errors: ["Reply was not a JSON object."] };
  const problem = clean(raw.problem, 800);
  const kind = (["number", "integral", "function", "proof"] as const).find((k) => k === raw.kind) ?? "proof";
  const list = Array.isArray(raw.lines) ? raw.lines : [];
  const lines = list.flatMap((l: Record<string, unknown>) => {
    const line = clean(l?.line, 80);
    const say = clean(l?.say, 400);
    return line && say ? [{ line, note: clean(l.note, 40), say }] : [];
  });
  const worked: Worked = { title: clean(raw.title, 44), problem, kind, integrand: clean(raw.integrand, 200), answer: clean(raw.answer, 200), lines };
  const errors: string[] = [];
  if (!problem) errors.push("problem must be the exact problem");
  if (lines.length !== list.length || lines.length < 3 || lines.length > 6) errors.push("lines must have 4 to 6 entries, each with line and say");
  if (kind === "number" && !numbersIn(worked.answer)) errors.push(`answer "${worked.answer}" is not a number in plain maths`);
  if ((kind === "integral" || kind === "function") && !safeCompile(worked.answer, ["x"])) errors.push(`answer "${worked.answer}" is not plain maths in x`);
  if (kind === "integral" && !safeCompile(worked.integrand, ["x"])) errors.push("integrand is missing or not plain maths in x");
  return errors.length ? { worked: null, errors } : { worked, errors };
}

/** Slips that code can find alone: "10 - 4 = 7", or an integral that does not differentiate back. */
export function slipsIn(w: Worked): string[] {
  const slips = w.lines.flatMap(({ line }) => {
    const sides = line.split(/[=≈]/);
    return sides.slice(1).flatMap((side, i) => {
      // On the board e and E are often a charge or an energy, not 2.718.
      if ([sides[i], side].some((part) => /(?<![a-z])[a-z](?![a-z])/i.test(part))) return [];
      const { ok, lhs, rhs } = checkArithmeticEquation(`${sides[i]}=${side}`, 0.02);
      return lhs !== null && rhs !== null && !ok ? [`the line "${line}" is not true`] : [];
    });
  });
  if (w.kind === "integral" && !checkAntiderivative(w.integrand, w.answer).ok) slips.push("the derivative of the answer is not the integrand");
  return [...new Set(slips)];
}

/** The unit in the last line, for the second solver. It must never hold a part of the number, as in "1/6 square units". */
export const unitOf = (w: Worked) =>
  w.kind === "number" ? (w.lines[w.lines.length - 1].line.replace(/\s*[x×*]\s*10\s*\^?\s*[-−]?\d+/g, "").match(/[\d)]\s*([\p{L}°%][^=]*)$/u)?.[1] ?? "").trim() : "";

/** Null when the other answer cannot be compared, such as a whole sentence. That is no reason to doubt the working. */
export function sameAnswer(w: Worked, other: string): boolean | null {
  // Two right integrals can differ by a constant, so the second one is also tested by its derivative.
  if (w.kind === "integral") return checkAntiderivative(w.integrand, other).ok;
  if (w.kind !== "number") return answersAgree(w.answer, other);
  const [mine, theirs] = [numbersIn(w.answer), numbersIn(other)];
  if (!theirs || !mine) return null;
  if (mine.length !== theirs.length) {
    // A long list may leave out a value on the way. A missing root of an equation is a mistake.
    const [few, many] = mine.length < theirs.length ? [mine, theirs] : [theirs, mine];
    return many.length > 2 && few.every((v) => many.some((o) => answersAgree(String(v), String(o)))) ? null : false;
  }
  if (mine.every((v, i) => answersAgree(String(v), String(theirs[i])))) return true;
  // "0.0116 m = 1.16 cm": the second solver was told the last unit, and the answer may be kept in the first.
  const written = w.lines[w.lines.length - 1].line.split(/[=≈]/).flatMap((side) => {
    const found = /^\s*([-−]?\d+(?:\.\d+)?)\s*\p{L}/u.exec(side);
    return found ? [Number(found[1].replace("−", "-"))] : [];
  });
  const has = (v: number) => written.some((o) => answersAgree(String(v), String(o)));
  return mine.length === 1 && written.length > 1 && has(mine[0]) && has(theirs[0]);
}

/** The working as a scene for lib/layout.ts. Every line comes with its own spoken step. */
export const workedScene = (w: Worked): Record<string, unknown> => ({
  layout: "lines",
  title: w.title,
  items: w.lines.map((l, i) => ({
    id: `line_${i + 1}`,
    label: l.line,
    note: l.note,
    step: i + 1,
    color: i === w.lines.length - 1 ? "green" : "blue",
  })),
  links: [],
  steps: w.lines.map((l, i) => ({ caption: l.say, move: i === 0 ? "question" : i === w.lines.length - 1 ? "check" : "work" })),
});
