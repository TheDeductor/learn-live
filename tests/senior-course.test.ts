import { describe, expect, it } from "vitest";
import { parseLessons } from "@/lib/history";
import { normalizePlan } from "@/lib/plan";
import { canOpen, newCourse, nextPart, planOfPart, withChecks, withMark } from "@/lib/senior/course";
import type { SeniorOutline } from "@/lib/senior/outline";
import type { CheckQuestion, LessonPlan } from "@/lib/types";

const ask = (question: string): CheckQuestion => ({ question, options: ["a", "b", "c"], correct_index: 0, why: "because" });
const whole: LessonPlan = {
  topic: "Lenz's law", school_topic: true, ask_first: "What happens?", start_from: "A magnet falls.", key_points: ["one", "two"], confidence: "solid",
  common_misconceptions: [{ id: "same_way", desc: "It helps" }, { id: "no_way", desc: "Nothing" }], check: ask("whole?"),
};
const outline: SeniorOutline = {
  subject: "physics", notation: [], parts: ["Flux", "Direction", "Energy"].map((title) => ({ title, points: ["first fact", "second fact"], visual: "drawing" as const })),
};
const course = newCourse("Explain Lenz's law", outline, whole);

describe("a lesson in parts", () => {
  it("gives each part a plan the usual routes accept", () => {
    const one = planOfPart(course, 0);
    expect(normalizePlan(one).plan?.topic).toBe("Flux");
    expect(one.start_from).toBe("A magnet falls.");
    expect(planOfPart(course, 1).start_from).toBeUndefined();
  });

  it("uses the part's own questions, one after another", () => {
    const c = withChecks(course, 1, [ask("first?"), ask("second?")]);
    expect(planOfPart(c, 1).check.question).toBe("first?");
    expect(planOfPart(c, 1, 1).check.question).toBe("second?");
    expect(planOfPart(c, 1, 2).check.question).toBe("whole?");
  });

  it("remembers that a part was hard", () => {
    const c = withMark(withMark(course, false), true);
    expect(c.marks).toEqual(["again", null, null]);
  });

  it("goes through every part once, also after looking back", () => {
    let c = withMark(course, true);
    expect(nextPart(c)).toBe(1);
    c = withMark({ ...c, at: 1 }, true);
    expect(nextPart({ ...c, at: 0 })).toBe(2);
    c = withMark({ ...c, at: 2 }, false);
    expect(nextPart(c)).toBeNull();
    expect(canOpen(course, 2)).toBe(false);
    expect(canOpen(c, 0)).toBe(true);
  });

  it("is kept with past lessons, and a damaged one still opens", () => {
    const lesson = { topic: "x", classLevel: 12, lang: "en-IN", plan: whole, drawing: { kind: "text", captions: ["a"] }, recap: null, score: null };
    expect(parseLessons(JSON.stringify([{ ...lesson, course }]))[0].course?.marks).toHaveLength(3);
    const [broken] = parseLessons(JSON.stringify([{ ...lesson, course: { ...course, boards: [] } }]));
    expect(broken.course).toBeUndefined();
    expect(broken.topic).toBe("x");
  });
});
