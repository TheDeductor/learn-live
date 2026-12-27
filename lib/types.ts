import type { SubjectId } from "./subjects";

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
  common_misconceptions: Misconception[];
  check: CheckQuestion;
  confidence: "solid" | "rough";
};

export type Verdict = "correct" | "partial" | "misconception" | "unclear";

export type BoardStep = { step: number; caption: string; fix: boolean };

export type Drawing = { svg: string; /** The same steps arranged for a wide board. */ wide?: string; steps: BoardStep[] };
