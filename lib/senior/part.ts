import { langInfo, languageRule, type LangCode } from "@/lib/langs";
import { SUBJECTS, type SubjectId } from "@/lib/subjects";
import type { NotationItem, OutlinePart } from "./outline";

export const RETEACH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["explanation", "check"],
  properties: {
    explanation: { type: "string" },
    check: {
      type: "object",
      additionalProperties: false,
      required: ["q", "options", "why", "answer"],
      properties: {
        q: { type: "string" },
        options: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
        why: { type: "string" },
        answer: { type: "integer", minimum: 0, maximum: 3 },
      },
    },
  },
} as const;

export function formatNotationBlock(notation: NotationItem[]): string {
  if (!notation.length) return "No fixed symbols yet — keep any symbol consistent.";
  return notation
    .map((n) => `- ${n.symbol}: ${n.meaning}${n.unit ? ` (${n.unit})` : ""}`)
    .join("\n");
}

export function reteachSystemPrompt(
  classLevel: number,
  lang: LangCode,
  subject: SubjectId,
  notation: NotationItem[],
): string {
  return [
    `You are a patient CBSE/NCERT Class ${classLevel} ${SUBJECTS[subject].label} teacher.`,
    `Language: ${langInfo(lang).name}. ${languageRule(lang)}`,
    "The student missed a check question once. Explain the idea from a DIFFERENT angle (concrete analogy, everyday comparison, or simpler step), then ask ONE fresh 4-option check question.",
    "Return ONLY JSON matching the schema. No markdown.",
    "",
    "LOCKED NOTATION (do not rename symbols):",
    formatNotationBlock(notation),
    "",
    "Rules:",
    "- explanation: 2 to 3 crisp sentences, kind and encouraging, max 360 chars.",
    "- check: fresh 4-option MCQ (never repeat the old question, never mention option letters or 'all of the above').",
  ].join("\n");
}

export function seniorPartTask(params: {
  question: string;
  topic: string;
  part: OutlinePart;
  partIndex: number;
  totalParts: number;
  notation: NotationItem[];
  classLevel: number;
  lang: LangCode;
}): string {
  return [
    JSON.stringify(
      {
        class: params.classLevel,
        reply_language: params.lang,
        steps_allowed: "4 to 6",
        student_question: params.question,
        lesson_topic: params.topic,
        part: `${params.partIndex + 1} of ${params.totalParts}`,
        part_title: params.part.title,
        part_goal: params.part.goal,
        preferred_visual: params.part.visual,
        verdict: "unclear",
        fix_step_required: false,
      },
      null,
      2,
    ),
    "",
    "LOCKED NOTATION (reuse these EXACT symbols and units — never change meaning):",
    formatNotationBlock(params.notation),
    "",
    `Focus strictly on Part ${params.partIndex + 1}: "${params.part.title}". Use 4 to 6 clear steps.`,
    `Preferred layout style: ${params.part.visual === "worked" ? "lines (step-by-step working)" : params.part.visual === "process" ? "flow, place, or labelled" : params.part.visual === "graph" ? "graph" : "geometry, labelled, compare, or hub"}.`,
    "Do NOT ask a multiple-choice question in any caption; a separate check question runs right after this part.",
  ].join("\n");
}

