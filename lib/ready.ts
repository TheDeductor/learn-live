import type { NoteArt } from "@/components/StickyNote";
import type { PastDrawing } from "./history";
import type { LangCode } from "./langs";
import type { PointQuestion, Spot } from "./point";
import { STRINGS } from "./strings";
import type { SubjectId } from "./subjects";
import type { CheckQuestion, LessonPlan } from "./types";
import { spokenText } from "./voice";

/**
 * Lessons recorded in advance, with their voice clips (see scripts/record-lessons.mts).
 * They work when the AI services are slow or cannot be reached.
 */
export type ReadyLesson = {
  topic: string;
  classLevel: number;
  lang: LangCode;
  picture: string | null;
  plan: LessonPlan;
  drawing: Extract<PastDrawing, { kind: "svg" }>;
  points: PointQuestion[];
  quiz: CheckQuestion[];
  recap: string;
  /** Spoken text to the file that says it. */
  clips: Record<string, string>;
};

export type ReadyNote = { id: string; lang: LangCode; classLevel: number; subject: SubjectId; art: NoteArt; topic: string };

export const READY: ReadyNote[] = [
  { id: "hi-photosynthesis", lang: "hi-IN", classLevel: 7, subject: "science", art: "leaf", topic: "प्रकाश संश्लेषण कैसे होता है?" },
  { id: "hi-rain", lang: "hi-IN", classLevel: 4, subject: "world", art: "rain", topic: "बारिश कैसे होती है?" },
  { id: "en-bulb", lang: "en-IN", classLevel: 7, subject: "science", art: "bulb", topic: "How does a bulb light up?" },
  { id: "en-heart", lang: "en-IN", classLevel: 9, subject: "biology", art: "heart", topic: "Why does blood pass through the heart twice?" },
  { id: "te-rain", lang: "te-IN", classLevel: 4, subject: "world", art: "rain", topic: "వర్షం ఎలా పడుతుంది?" },
  { id: "ta-photosynthesis", lang: "ta-IN", classLevel: 7, subject: "science", art: "leaf", topic: "ஒளிச்சேர்க்கை எப்படி நடக்கிறது?" },
];

export const readyFor = (topic: string, lang: LangCode) => READY.find((r) => r.lang === lang && r.topic === topic.trim());

/** Young readers hear the choices too, when they fit in one clip. */
export function questionAloud(q: CheckQuestion | undefined, classLevel: number): string {
  if (!q) return "";
  const full = `${q.question} ${q.options.join(". ")}.`;
  return classLevel <= 5 && full.length <= 300 ? full : q.question;
}

/** What the teacher says about a mark on the board. */
export const missLine = (lang: LangCode, label: string) => STRINGS[lang].showMiss(label);
export const toldLine = (lang: LangCode, why: string) => `${STRINGS[lang].showTold} ${why}`;

/** Every line the teacher can say in a recorded lesson. */
export function linesToRecord(l: Omit<ReadyLesson, "clips">): string[] {
  const t = STRINGS[l.lang];
  const spots: Spot[] = l.drawing.spots?.tall ?? [];
  const lines = [
    l.plan.ask_first,
    ...l.drawing.steps.map((s) => s.caption),
    ...l.points.flatMap((p) => [p.question, p.why, toldLine(l.lang, p.why)]),
    ...(l.points.length ? [...spots.map((s) => missLine(l.lang, s.label)), t.showNothing, t.showMany] : []),
    questionAloud(l.plan.check, l.classLevel),
    l.plan.check.why,
    t.tryAgainAloud,
    l.recap,
    ...l.quiz.flatMap((q) => [questionAloud(q, l.classLevel), q.why]),
    t.teachPrompt,
  ];
  return [...new Set(lines.map(spokenText).filter(Boolean))];
}
