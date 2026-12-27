import type { SubjectId } from "@/lib/subjects";
import { formatNotationBlock } from "./part";
import type { NotationItem } from "./outline";

/**
 * Senior-mode teaching depth rules (Classes 10-12 ONLY).
 * Never imported by Classes 1-9 prompts.
 */
const SUBJECT_REQUIREMENTS: Partial<Record<SubjectId, string>> = {
  physics:
    "Physics must include: (1) a clear diagram of the system/directions, (2) derivation with assumptions stated explicitly, (3) SI units on every quantity and answer, and (4) one short worked numerical.",
  chemistry:
    "Chemistry must include: (1) a balanced chemical equation (verify atom counts on both sides), (2) reaction conditions (temp, catalyst, solvent, pressure), and (3) why electrons/charges move.",
  maths:
    "Maths must include: (1) why this method is chosen over alternatives, (2) every algebraic/calculus line of working without skipping steps, and (3) a final check (substitution, differentiation, or boundary test).",
  biology:
    "Biology must include: (1) the ordered sequence of steps, (2) exact NCERT/CBSE textbook terms, and (3) the exact cellular/organ location where each step happens.",
};

export const SENIOR_DEPTH_ORDER =
  "Teach each part in this exact order across its 4 to 6 steps: " +
  "(1) The core idea, (2) Why it is true, (3) Notation (exact symbols/units), (4) Worked example, (5) One common exam mistake.";

export function seniorSubjectDepthRules(subject: SubjectId, notation: NotationItem[]): string[] {
  const must = SUBJECT_REQUIREMENTS[subject] ?? "State exact definitions, conditions, and one concrete worked example.";
  return [
    "SENIOR DEPTH RULES (Classes 10-12):",
    `- ${SENIOR_DEPTH_ORDER}`,
    `- ${must}`,
    "- LOCKED NOTATION (use these exact symbols everywhere; never redefine mid-lesson):",
    formatNotationBlock(notation),
  ];
}

export const WORKED_SOLUTION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["hasSolution", "lines", "finalExpr", "finalValue", "unit", "similarProblem"],
  properties: {
    hasSolution: { type: "boolean" },
    checkKind: { type: "string", enum: ["arithmetic", "antiderivative", "numeric", "none"] },
    integrand: { type: "string" },
    candidateExpr: { type: "string" },
    lines: {
      type: "array",
      maxItems: 7,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["stage", "expr", "why"],
        properties: {
          stage: { type: "string", enum: ["Given", "To find", "Formula", "Substitution", "Working", "Result"] },
          expr: { type: "string" },
          why: { type: "string" },
        },
      },
    },
    finalExpr: { type: "string" },
    finalValue: { type: "string" },
    unit: { type: "string" },
    similarProblem: { type: "string" },
  },
} as const;

export const BLIND_SOLVE_NUMERICAL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["finalValue", "finalExpr", "confidence"],
  properties: {
    finalValue: { type: "string" },
    finalExpr: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
} as const;

export function workedSolutionPrompt(classLevel: number, subject: SubjectId, notation: NotationItem[]): string {
  return [
    `You are a strict Class ${classLevel} CBSE/NCERT ${subject} teacher writing ONE checked full worked solution.`,
    "Return ONLY JSON matching the schema.",
    "Structure lines in exact order: Given -> To find -> Formula -> Substitution -> (optional Working) -> Result.",
    "For ASCII math checkability:",
    "- Write pure math expressions using +, -, *, /, ^, sqrt(), sin(), cos(), exp(), log() in finalExpr/finalValue/integrand/candidateExpr.",
    "- If the problem is an indefinite integral (e.g. integrate x*e^x), set checkKind='antiderivative', integrand='x * exp(x)', candidateExpr='(x - 1) * exp(x)' (without '+ C').",
    "- If the problem computes a numeric answer (e.g. Nernst equation, Bayes probability, area between curves), set checkKind='numeric' and put the plain number (or fraction like 1/6) in finalValue, plus the unit string in unit.",
    "- If there is no calculation/derivation at all, set hasSolution=false and lines=[].",
    "- Include one similarProblem with fresh numbers for the student to try.",
    "LOCKED NOTATION:",
    formatNotationBlock(notation),
  ].join("\n");
}

export const BLIND_SOLVE_NUMERICAL_PROMPT = [
  "You are an independent examiner solving this Class 10-12 problem from scratch.",
  "Do not guess. Return ONLY JSON matching the schema.",
  "- Put the exact numerical value (or clean fraction like 1/6) in finalValue (empty string if purely symbolic).",
  "- Put the symbolic answer (without '+ C' for indefinite integrals) in finalExpr.",
].join("\n");

