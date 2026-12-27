import type { Spot } from "./point";
import type { Move, SubjectId } from "./subjects";

export type Misconception = { id: string; desc: string };

export type CheckQuestion = {
  question: string;
  options: string[];
  correct_index: number;
  why: string;
};

export type LessonPlan = {
  topic: string;
  school_topic: boolean;
  /** Missing in lessons saved before subjects existed. */
  subject?: SubjectId;
  key_points: string[];
  ask_first: string;
  /** The problem, experiment, story or sentences the lesson is taught through. Missing in older lessons. */
  start_from?: string;
  /** The right answer to ask_first. */
  start_answer?: string;
  common_misconceptions: Misconception[];
  check: CheckQuestion;
  confidence: "solid" | "rough";
};

export type Verdict = "correct" | "partial" | "misconception" | "unclear";

export type BoardStep = { step: number; caption: string; fix: boolean; /** What the teacher does here: puts a question, works it out, checks. */ move?: Move };

export type Drawing = { svg: string; /** The same steps arranged for a wide board. */ wide?: string; steps: BoardStep[]; /** Where each named thing is, on each arrangement. */ spots?: Spots; photo?: PhotoCredit };
/** Who took the photo on the board, and on what terms it may be shown. */
export type PhotoCredit = { credit: string; licence: string; page: string };
export type Spots = { tall: Spot[]; wide: Spot[] };

/** The first words of a lesson, shown while the full plan is still being written. */
export type Opener = { topic: string; school_topic: boolean; ask_first: string; start_from?: string; start_answer?: string; subject?: SubjectId; /** A small drawing, or null. */ picture: string | null };

/** A 3-mark question, with what each mark is for. */
export type ExamQuestion = { question: string; points: string[]; model: string };
export type ExamResult = { points: { text: string; got: boolean; note: string }[]; wrong_idea: string; tip: string };

export type Teachback = { points: { text: string; covered: boolean }[]; wrong_idea: string; reply: string };
