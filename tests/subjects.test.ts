import { describe, expect, it } from "vitest";
import { EXAMPLES, examplesFor, EXAMPLES_SHOWN } from "@/lib/examples";
import { normalizePlan } from "@/lib/plan";
import { planSystemPrompt, sceneSystemPrompt } from "@/lib/prompts";
import { fitSubject, SUBJECT_IDS, SUBJECTS, subjectsForClass } from "@/lib/subjects";
import { testPlan } from "./fixtures";

const CLASSES = Array.from({ length: 12 }, (_, i) => i + 1);

describe("subjects", () => {
  it("offers a full set of ideas for every subject of every class", () => {
    for (const c of CLASSES) for (const s of subjectsForClass(c)) expect(examplesFor(c, s).length, `${c} ${s}`).toBeGreaterThanOrEqual(EXAMPLES_SHOWN);
  });

  it("mixes subjects when none is picked, without losing or repeating an idea", () => {
    for (const c of CLASSES) {
      const mixed = examplesFor(c, null);
      expect(new Set(mixed.slice(0, 3).map((e) => e.subject)).size).toBe(3);
      expect(new Set(mixed).size).toBe(mixed.length);
    }
    expect(examplesFor(12, null)).toHaveLength(EXAMPLES.senior.length);
  });

  it("has every idea in all four languages", () => {
    for (const e of Object.values(EXAMPLES).flat()) for (const text of Object.values(e.text)) expect(text.length).toBeGreaterThan(5);
  });

  it("renames a subject when the class changes", () => {
    expect(fitSubject("physics", 9)).toBe("science");
    expect(fitSubject("economics", 10)).toBe("social");
    expect(fitSubject("science", 4)).toBe("world");
    expect(fitSubject("maths", 12)).toBe("maths");
    expect(fitSubject("computer", 3)).toBeNull();
    expect(fitSubject(null, 7)).toBeNull();
  });

  it("keeps a known subject in the plan and drops an unknown one", () => {
    expect(normalizePlan({ ...testPlan, subject: "biology" }).plan?.subject).toBe("biology");
    expect(normalizePlan({ ...testPlan, subject: "magic" }).plan).not.toHaveProperty("subject");
  });

  it("tells the teacher how to teach the subject", () => {
    for (const id of SUBJECT_IDS) expect(sceneSystemPrompt(11, "en-IN", id)).toContain(SUBJECTS[id].rule);
    expect(planSystemPrompt(7, "en-IN", "maths")).toContain("opened the Maths board");
    expect(planSystemPrompt(7, "en-IN")).not.toContain("opened the");
  });
});
