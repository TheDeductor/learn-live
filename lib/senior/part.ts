import { SAME_FACTS } from "@/lib/subjects";
import { MAX_PARTS, readNotation, readOutlinePart, type NotationItem, type OutlinePart } from "./outline";

/** Where a drawing stands in a lesson of several parts. */
export type PartTask = {
  question: string;
  part: OutlinePart;
  index: number;
  /** The titles of all parts, in order. */
  titles: string[];
  notation: NotationItem[];
};

export function readPartTask(raw: unknown): PartTask | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const part = readOutlinePart(r.part);
  const titles = Array.isArray(r.titles) ? r.titles.filter((t): t is string => typeof t === "string").slice(0, MAX_PARTS).map((t) => t.slice(0, 80)) : [];
  const { index, question } = r;
  if (!part || typeof question !== "string" || !question.trim()) return null;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= titles.length) return null;
  return { question: question.trim().slice(0, 2000), part, index, titles, notation: readNotation(r.notation) };
}

export const notationLines = (notation: NotationItem[]) =>
  notation.length
    ? ["Use exactly these symbols, with these meanings:", ...notation.map((n) => `- ${n.symbol}: ${n.meaning}${n.unit ? ` (${n.unit})` : ""}`)]
    : [];

/** Added to the usual drawing task. */
export function partTask({ question, part, index, titles, notation }: PartTask): string {
  const others = titles.filter((_, i) => i !== index);
  return [
    "",
    `This lesson answers the question: ${question}`,
    `It has ${titles.length} parts, each with its own drawing: ${titles.join(" | ")}.`,
    `Draw ONLY part ${index + 1}, "${part.title}". Teach its key_points and nothing more.`,
    `The other parts (${others.join(", ")}) have their own drawings, so never teach or sum them up here.`,
    ...(index > 0
      ? ["The student has just seen the part before it. Start at once with this part's own idea: no greeting, and do not explain the earlier ideas again."]
      : []),
    SAME_FACTS,
    ...notationLines(notation),
  ].join("\n");
}
