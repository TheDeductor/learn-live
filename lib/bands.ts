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
  return bandForClass(classLevel).rule;
}
