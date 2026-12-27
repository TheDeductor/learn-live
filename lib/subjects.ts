/** School subjects. A subject changes the ideas on the start screen, the board's ruling and how the lesson is taught. */

export const SUBJECT_IDS = [
  "maths", "world", "science", "physics", "chemistry", "biology", "social", "economics", "computer", "english",
] as const;
export type SubjectId = (typeof SUBJECT_IDS)[number];

type Subject = {
  label: string;
  /** Faint ruling printed on the board, like the notebook used for the subject. */
  sheet: "dots" | "squares" | "lines";
  /** Added to the prompts. */
  rule: string;
};

export const SUBJECTS: Record<SubjectId, Subject> = {
  maths: {
    label: "Maths",
    sheet: "squares",
    rule:
      "Teach through one small worked example with real numbers, one line of working per step, and say why each line is allowed. " +
      "Check every calculation twice. Show the quantity itself: bars for fractions, geometry for shapes and areas, a number line, groups to count, a graph for functions, and lines for working out. Never put sums in boxes joined by arrows.",
  },
  world: {
    label: "World Around Us",
    sheet: "dots",
    rule: "Start from what the child sees at home, in the garden or on the way to school. Name real things and show real pictures.",
  },
  science: {
    label: "Science",
    sheet: "dots",
    rule: "Say what we can observe first, then the cause. Use correct units and formulas.",
  },
  physics: {
    label: "Physics",
    sheet: "squares",
    rule:
      "Name the quantities with symbols and SI units, state the law, then use it once with simple numbers. " +
      "Show directions of forces, rays or current correctly. Use geometry with arrows for forces, rays and motion, and a graph when one quantity depends on another.",
  },
  chemistry: {
    label: "Chemistry",
    sheet: "dots",
    rule: "Link what we see to what the particles do. Balance every equation and check the atoms on both sides. Give correct formulas and charges.",
  },
  biology: {
    label: "Biology",
    sheet: "dots",
    rule: "Link each part to its job. Prefer a labelled figure, and show a process on the figure or in the place where it happens. Use the textbook name of every part.",
  },
  social: {
    label: "Social Science",
    sheet: "lines",
    rule:
      "Give causes and effects in time order, with the place and year only when you are sure of them. Stay neutral and factual on politics, " +
      "religion and communities. Prefer Indian examples from the school syllabus. Never invent a quote, date or number. Prefer a timeline for history, a real place for geography and a tree for government.",
  },
  economics: {
    label: "Economics",
    sheet: "squares",
    rule: "Use one simple market or household example in rupees. Label both axes of any graph and say what moves and what stays the same.",
  },
  computer: {
    label: "Computer Science",
    sheet: "squares",
    rule: "Trace one tiny example with real values, step by step. Prefer lines or a table for tracing code and numbers, and a flow only for a real sequence between machines.",
  },
  english: {
    label: "English",
    sheet: "lines",
    rule:
      "Teach the English language point. Keep every English example word and sentence in English and explain it in the reply language. " +
      "Use two or three short example sentences, contrast right use with a common slip, and prefer lines for sentences that change, a table for forms and a tree for the parts of a sentence.",
  },
};

export function isSubject(value: unknown): value is SubjectId {
  return (SUBJECT_IDS as readonly unknown[]).includes(value);
}

/** The subjects on the timetable of each class. */
export function subjectsForClass(classLevel: number): SubjectId[] {
  if (classLevel <= 5) return ["maths", "world", "english"];
  if (classLevel <= 8) return ["maths", "science", "social", "english"];
  if (classLevel <= 10) return ["maths", "science", "social", "computer", "english"];
  return ["maths", "physics", "chemistry", "biology", "economics", "computer", "social", "english"];
}

const PARTS: Partial<Record<SubjectId, SubjectId[]>> = {
  science: ["physics", "chemistry", "biology", "world"],
  social: ["economics"],
  world: ["science", "physics", "chemistry", "biology", "social"],
};

/** Science in Class 9 covers physics, chemistry and biology. */
const covers = (subject: SubjectId, part: SubjectId): boolean =>
  subject === part || Boolean(PARTS[subject]?.includes(part));

/** The same subject under the name this class uses, or null when the class does not have it. */
export function fitSubject(subject: SubjectId | null | undefined, classLevel: number): SubjectId | null {
  if (!subject) return null;
  const list = subjectsForClass(classLevel);
  return list.includes(subject) ? subject : (list.find((s) => covers(s, subject)) ?? null);
}

export function subjectRule(subject: SubjectId | null | undefined): string[] {
  return subject ? [`Subject: ${SUBJECTS[subject].label}. ${SUBJECTS[subject].rule}`] : [];
}
