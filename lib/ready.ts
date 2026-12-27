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
  /** What a student who already understands would say. */
  rightIdea: string;
  /** For each wrong idea in the plan, the drawing that corrects it. */
  fixes: Record<string, { drawing: ReadyLesson["drawing"]; points: PointQuestion[] }>;
  recap: string;
  /** Spoken text to the file that says it. */
  clips: Record<string, string>;
};

export type ReadyNote = { id: string; lang: LangCode; classLevel: number; subject: SubjectId; art: NoteArt; topic: string };

export const READY: ReadyNote[] = [
  { id: "hi-photosynthesis", lang: "hi-IN", classLevel: 7, subject: "science", art: "leaf", topic: "प्रकाश संश्लेषण कैसे होता है?" },
  { id: "hi-rain", lang: "hi-IN", classLevel: 4, subject: "world", art: "rain", topic: "बारिश कैसे होती है?" },
  { id: "hi-fractions", lang: "hi-IN", classLevel: 5, subject: "maths", art: "fraction", topic: "1/2 + 1/4 कितना होता है?" },
  { id: "en-bulb", lang: "en-IN", classLevel: 7, subject: "science", art: "bulb", topic: "How does a bulb light up?" },
  { id: "en-slope", lang: "en-IN", classLevel: 10, subject: "maths", art: "slope", topic: "What does the slope of a line tell us?" },
  { id: "en-heart", lang: "en-IN", classLevel: 9, subject: "biology", art: "heart", topic: "Why does blood pass through the heart twice?" },
  { id: "en-fractions", lang: "en-IN", classLevel: 5, subject: "maths", art: "fraction", topic: "What is 1/2 + 1/4?" },
  { id: "te-rain", lang: "te-IN", classLevel: 4, subject: "world", art: "rain", topic: "వర్షం ఎలా పడుతుంది?" },
  { id: "te-fractions", lang: "te-IN", classLevel: 5, subject: "maths", art: "fraction", topic: "1/2 + 1/4 ఎంత?" },
  { id: "te-photosynthesis", lang: "te-IN", classLevel: 7, subject: "science", art: "leaf", topic: "కిరణజన్య సంయోగక్రియ ఎలా జరుగుతుంది?" },
  { id: "ta-photosynthesis", lang: "ta-IN", classLevel: 7, subject: "science", art: "leaf", topic: "ஒளிச்சேர்க்கை எப்படி நடக்கிறது?" },
  { id: "ta-fractions", lang: "ta-IN", classLevel: 5, subject: "maths", art: "fraction", topic: "1/2 + 1/4 எவ்வளவு?" },
  { id: "ta-rain", lang: "ta-IN", classLevel: 4, subject: "world", art: "rain", topic: "மழை எப்படி பெய்கிறது?" },
];

export const readyFor = (topic: string, lang: LangCode) => READY.find((r) => r.lang === lang && r.topic === topic.trim());

/** Young readers hear the choices too, when they fit in one clip. */
export function questionAloud(q: CheckQuestion | undefined, classLevel: number): string {
  if (!q) return "";
  const full = `${q.question} ${q.options.join(". ")}.`;
  return classLevel <= 5 && full.length <= 300 ? full : q.question;
}

export type Idea = { text: string; mistake: string | null };

/** Ideas a student can pick instead of writing: the common wrong ones, with the right one among them. */
export function ideasOf(l: Pick<ReadyLesson, "plan" | "rightIdea" | "fixes" | "topic">): Idea[] {
  const wrong: Idea[] = l.plan.common_misconceptions.filter((m) => l.fixes?.[m.id]).map((m) => ({ text: m.desc, mistake: m.id }));
  if (!wrong.length || !l.rightIdea) return [];
  // Not always in the same place, but the same for each lesson.
  wrong.splice(l.topic.length % (wrong.length + 1), 0, { text: l.rightIdea, mistake: null });
  return wrong;
}

/** What the teacher says about a mark on the board. */
export const missLine = (lang: LangCode, label: string) => STRINGS[lang].showMiss(label);
export const toldLine = (lang: LangCode, why: string) => `${STRINGS[lang].showTold} ${why}`;

/** Every line the teacher can say in a recorded lesson. */
export function linesToRecord(l: Omit<ReadyLesson, "clips">): string[] {
  const t = STRINGS[l.lang];
  const boards = [l, ...Object.values(l.fixes ?? {})];
  const lines = [
    l.plan.ask_first,
    ...boards.flatMap(({ drawing, points }) => [
      ...drawing.steps.map((s) => s.caption),
      ...points.flatMap((p) => [p.question, p.why, toldLine(l.lang, p.why)]),
      ...(points.length ? [...(drawing.spots?.tall ?? []).map((s: Spot) => missLine(l.lang, s.label)), t.showNothing, t.showMany] : []),
    ]),
    questionAloud(l.plan.check, l.classLevel),
    l.plan.check.why,
    t.tryAgainAloud,
    l.recap,
    ...l.quiz.flatMap((q) => [questionAloud(q, l.classLevel), q.why]),
    t.teachPrompt,
  ];
  return [...new Set(lines.map((line) => spokenText(line, l.lang)).filter(Boolean))];
}
