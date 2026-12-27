import { describe, expect, it } from "vitest";
import questions from "./fixtures/senior-questions.json";
import { MAX_SCENE_TEXTS, WIDE_W } from "@/lib/ink";
import { checkAntiderivative } from "@/lib/senior/mathcheck";
import { renderGraphSpec } from "@/lib/senior/plot";
import { seniorSubjectDepthRules } from "@/lib/senior/subjects";
import { isShortDefinition, nudgeLevel } from "@/lib/senior/topics";
import { validateSvg } from "@/lib/svg";
import type { SubjectId } from "@/lib/subjects";

describe("Phase 5: offline checks across all 14 benchmark questions", () => {
  it("gives every benchmark question the expected rank when raw level starts at 1", () => {
    for (const q of questions) {
      if (q.expectedLevels.includes(1)) {
        expect(isShortDefinition(q.question)).toBe(true);
        expect(nudgeLevel(q.question, 1, q.classLevel, q.subject as SubjectId).level).toBe(1);
      } else {
        const res = nudgeLevel(q.question, 1, q.classLevel, q.subject as SubjectId);
        // Hard explain/derive/compare/calculate questions must be >= 2 when raw level is 1.
        expect(res.level, `Q${q.id}: ${q.question}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("checks Test #3 antiderivative and Test #4 shaded two-curve graph on both phone and desktop widths", () => {
    const q3 = questions.find((q) => q.id === 3)!;
    const exprCheck = q3.checkExpr!;
    expect(checkAntiderivative(exprCheck.integrand, exprCheck.candidate).ok).toBe(true);

    const q4 = questions.find((q) => q.id === 4)!;
    const spec = q4.graphSample!;
    const tall = renderGraphSpec({ ...spec, x: spec.x as [number, number], shade: spec.shade as [number, number] }, 320);
    const wide = renderGraphSpec({ ...spec, x: spec.x as [number, number], shade: spec.shade as [number, number] }, WIDE_W);
    expect(tall).not.toBeNull();
    expect(wide).not.toBeNull();
    expect(validateSvg(tall!.svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width: 320 }).ok).toBe(true);
    expect(validateSvg(wide!.svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width: WIDE_W }).ok).toBe(true);
  });

  it("provides tailored senior depth rules for every benchmark subject", () => {
    const subjects = new Set(questions.map((q) => q.subject as SubjectId));
    for (const s of subjects) {
      const rules = seniorSubjectDepthRules(s, []).join("\n");
      expect(rules).toContain("SENIOR DEPTH RULES");
      expect(rules).toContain("common exam mistake");
    }
  });
});

