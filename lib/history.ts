import { LANGS, type LangCode } from "./langs";
import type { Mix } from "./mix";
import type { BoardStep, LessonPlan, PhotoCredit, Spots } from "./types";

/** Lessons kept on this device, so a student can come back to a topic. Answers are never stored. */

const KEY = "whiteboard-teacher:lessons";
export const MAX_LESSONS = 6;

export type PastDrawing = { kind: "svg"; svg: string; wide?: string; steps: BoardStep[]; spots?: Spots; photo?: PhotoCredit } | { kind: "text"; captions: string[] };

export type PastLesson = {
  topic: string;
  classLevel: number;
  lang: LangCode;
  /** Set when the student mixed languages. */
  mix?: Mix;
  plan: LessonPlan;
  drawing: PastDrawing;
  recap: string | null;
  /** Last quiz result, once one was taken. */
  score: { right: number; total: number } | null;
};

const same = (a: PastLesson, b: PastLesson) =>
  a.plan.topic === b.plan.topic && a.classLevel === b.classLevel && a.lang === b.lang;

/** Newest first. A lesson taken again replaces its old entry but keeps the last score. */
export function addLesson(list: PastLesson[], lesson: PastLesson): PastLesson[] {
  const old = list.find((l) => same(l, lesson));
  const next = { ...lesson, score: lesson.score ?? old?.score ?? null, recap: lesson.recap ?? old?.recap ?? null };
  return [next, ...list.filter((l) => !same(l, lesson))].slice(0, MAX_LESSONS);
}

function isLesson(value: unknown): value is PastLesson {
  const l = value as Partial<PastLesson> | null;
  return Boolean(
    l &&
      typeof l === "object" &&
      typeof l.topic === "string" &&
      typeof l.classLevel === "number" &&
      l.classLevel >= 1 &&
      l.classLevel <= 12 &&
      LANGS.some((x) => x.code === l.lang) &&
      l.plan &&
      typeof l.plan.topic === "string" &&
      Array.isArray(l.plan.check?.options) &&
      l.drawing &&
      ((l.drawing.kind === "svg" && typeof l.drawing.svg === "string" && Array.isArray(l.drawing.steps)) ||
        (l.drawing.kind === "text" && Array.isArray(l.drawing.captions))),
  );
}

export function parseLessons(raw: string | null): PastLesson[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    return Array.isArray(list) ? list.filter(isLesson).slice(0, MAX_LESSONS) : [];
  } catch {
    return [];
  }
}

export function loadLessons(): PastLesson[] {
  try {
    return parseLessons(window.localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

export function saveLessons(list: PastLesson[]) {
  try {
    if (list.length) window.localStorage.setItem(KEY, JSON.stringify(list));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage is full or blocked: the lesson itself still works.
  }
}
