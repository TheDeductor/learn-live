import type { CheckQuestion, LessonPlan } from "@/lib/types";
import type { PastDrawing } from "@/lib/history";
import type { SeniorOutline } from "./outline";
import type { PartTask } from "./part";

/** One board of the lesson. `checked`: a second solver got the same answer, or did not. */
export type PartBoard = { drawing: PastDrawing; checked: boolean | null };

/** A hard question taught in several drawings, one after another. */
export type Course = {
  question: string;
  outline: SeniorOutline;
  /** The plan of the whole lesson. The quiz and the exam question after the last part use it. */
  whole: LessonPlan;
  /** The part on the board. */
  at: number;
  boards: (PartBoard | null)[];
  /** The first question of each part, and spare ones for a second try. */
  checks: (CheckQuestion[] | null)[];
  /** right at the first try, or worth another look. */
  marks: ("right" | "again" | null)[];
};

export function newCourse(question: string, outline: SeniorOutline, whole: LessonPlan): Course {
  const empty = <T,>(): (T | null)[] => outline.parts.map(() => null);
  return { question, outline, whole, at: 0, boards: empty(), checks: empty(), marks: empty() };
}

/** The plan of one part, so that drawing, doubts and questions all work as in a normal lesson. */
export function planOfPart(c: Course, at = c.at, question = 0): LessonPlan {
  const part = c.outline.parts[at];
  const { start_from, start_answer, ...rest } = c.whole;
  return {
    ...rest,
    // The student tried the opening example just before the first drawing.
    ...(at === 0 && { ...(start_from && { start_from }), ...(start_answer && { start_answer }) }),
    ...(c.outline.subject && { subject: c.outline.subject }),
    topic: part.title,
    key_points: part.points,
    check: c.checks[at]?.[question] ?? c.whole.check,
  };
}

export const taskOfPart = (c: Course, at: number): PartTask => ({
  question: c.question,
  part: c.outline.parts[at],
  index: at,
  titles: c.outline.parts.map((p) => p.title),
  notation: c.outline.notation,
});

const put = <T,>(list: T[], at: number, value: T) => list.map((old, i) => (i === at ? value : old));

export const withBoard = (c: Course, at: number, board: PartBoard): Course => ({ ...c, boards: put(c.boards, at, board) });
export const withChecks = (c: Course, at: number, checks: CheckQuestion[]): Course => ({ ...c, checks: put(c.checks, at, checks) });

/** The first answer to a part decides its mark. A later try does not wipe out that it was hard. */
export const withMark = (c: Course, right: boolean): Course =>
  c.marks[c.at] ? c : { ...c, marks: put(c.marks, c.at, right ? "right" : "again") };

/** The next part with no answer yet, or null when the lesson is complete. */
export function nextPart(c: Course): number | null {
  const later = c.marks.findIndex((m, i) => i > c.at && !m);
  const at = later >= 0 ? later : c.marks.findIndex((m) => !m);
  return at >= 0 ? at : null;
}

/** A part can be opened once it, or the part before it, has been answered. So a student who goes back can go on again. */
export const canOpen = (c: Course, at: number) => at === c.at || c.marks[at] !== null || (at > 0 && c.marks[at - 1] !== null);
