export type BandId = "primary" | "middle" | "senior";

export type Band = {
  id: BandId;
  label: string;
  stepsMin: number;
  stepsMax: number;
  rule: string;
};

const BANDS: Band[] = [
  {
    id: "primary",
    label: "Class 1-5",
    stepsMin: 3,
    stepsMax: 4,
    rule:
      "Class 1-5: use 3 or 4 steps. Use very simple words, one idea per sentence. " +
      "Give one example from home, school or play. Put at most 5 text labels in each drawing step, " +
      "with big text. The check question has 3 options.",
  },
  {
    id: "middle",
    label: "Class 6-8",
    stepsMin: 4,
    stepsMax: 5,
    rule:
      "Class 6-8: use 4 or 5 steps. Use simple words and one everyday example. " +
      "Put at most 8 text labels in each drawing step. The check question has 3 or 4 options.",
  },
  {
    id: "senior",
    label: "Class 9-12",
    stepsMin: 5,
    stepsMax: 6,
    rule:
      "Class 9-12: use 5 or 6 steps. Use exact terms and one real or exam-style example. " +
      "Link to a formula or law when it helps. Put at most 8 text labels in each drawing step. " +
      "The check question has 4 options.",
  },
];

/** What a student of each class can follow. Index 0 is Class 1. */
const DEPTH: string[] = [
  "Can read very little. Sentences of at most 6 words. Only things they can see or touch. No science words at all. Numbers up to 20.",
  "Reads short sentences of at most 8 words. Only things they can see or touch. No science words. Numbers up to 100.",
  "Knows simple facts about plants, animals, food and water. Sentences of at most 9 words. At most one new word, explained at once.",
  "Can follow a simple cause and effect. Sentences of at most 10 words. At most one new word, explained at once. Simple fractions as parts of a thing.",
  "Can follow two causes together. At most two new subject words, each explained in plain words. Fractions and decimals are fine.",
  "Is starting real science and maths. Name the process and say in plain words what it means. No formulas.",
  "Knows basic process names. Say how one thing leads to the next. A word equation or simple formula is fine.",
  "Is ready for reasons, not only facts. Say why it happens. Simple formulas and symbols are fine.",
  "Uses exact terms and simple laws. Give the formula or word equation, and say what each part means.",
  "Is preparing for the Class 10 board exam. Use exact terms, a balanced equation or formula, and a point that exams often ask.",
  "Has chosen a subject stream. Go into the mechanism, not only the result. Use correct symbols, units and conditions.",
  "Is preparing for the Class 12 board and entrance exams. Give the full mechanism, conditions and limits, and a common exam trap.",
];

/** Whole number 1 to 12, or null. Accepts a numeric string. */
export function normalizeClassLevel(value: unknown): number | null {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 12) return null;
  return n;
}

export function bandForClass(classLevel: number): Band {
  if (classLevel <= 5) return BANDS[0];
  if (classLevel <= 8) return BANDS[1];
  return BANDS[2];
}

export function bandRule(classLevel: number): string {
  return `${bandForClass(classLevel).rule} This student: ${studentDepth(classLevel)}`;
}

/** What this student can follow, without the lesson format rules. */
export function studentDepth(classLevel: number): string {
  return DEPTH[classLevel - 1];
}

/** Narration speed. Younger children need more time. */
export function paceForClass(classLevel: number): number {
  if (classLevel <= 2) return 0.8;
  if (classLevel <= 5) return 0.88;
  return 0.95;
}
