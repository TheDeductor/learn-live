import { describe, expect, it } from "vitest";
import { normalizePlan, normalizeQuiz, parseJsonObject } from "@/lib/plan";
import { testPlan } from "./fixtures";

describe("parseJsonObject", () => {
  it("reads plain JSON, fenced JSON, and JSON inside chatter", () => {
    expect(parseJsonObject('{"a":1}')).toEqual({ a: 1 });
    expect(parseJsonObject('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(parseJsonObject('Here you go:\n{"a":3}\nThanks')).toEqual({ a: 3 });
  });

  it("returns null for broken or non-object replies", () => {
    expect(parseJsonObject("not json")).toBeNull();
    expect(parseJsonObject("[1,2,3]")).toBeNull();
    expect(parseJsonObject("")).toBeNull();
    expect(parseJsonObject(null)).toBeNull();
    expect(parseJsonObject("```json\n{oops}\n```")).toBeNull();
  });
});

describe("normalizePlan", () => {
  it("takes every question that the quiz lets through as its check", () => {
    const long = { question: "q".repeat(400), why: "w".repeat(400), options: ["a", "b", "c"].map((o) => o.repeat(140)), correct_index: 1 };
    const [check] = normalizeQuiz({ questions: [long] });
    expect(check).toEqual(long);
    expect(normalizePlan({ ...testPlan, check }).plan?.check).toEqual(long);
  });

  it("accepts a valid plan", () => {
    const { plan, errors } = normalizePlan(testPlan);
    expect(errors).toEqual([]);
    expect(plan).toEqual(testPlan);
  });

  it("trims strings and keeps a rough plan for non-school topics", () => {
    const raw = { ...testPlan, topic: "  Cricket score  ", school_topic: false, confidence: "rough" };
    const { plan } = normalizePlan(raw);
    expect(plan?.topic).toBe("Cricket score");
    expect(plan?.school_topic).toBe(false);
    expect(plan?.confidence).toBe("rough");
  });

  it("rejects a non-object", () => {
    expect(normalizePlan(null).plan).toBeNull();
    expect(normalizePlan([]).plan).toBeNull();
  });

  it("rejects bad misconception ids: none, duplicates, bad format", () => {
    const mk = (list: unknown[]) => ({ ...testPlan, common_misconceptions: list });
    expect(normalizePlan(mk([{ id: "none", desc: "x" }, { id: "soil_food", desc: "y" }])).plan).toBeNull();
    expect(
      normalizePlan(
        mk([
          { id: "soil_food", desc: "x" },
          { id: "soil_food", desc: "y" },
        ]),
      ).plan,
    ).toBeNull();
    expect(normalizePlan(mk([{ id: "Soil Food", desc: "x" }, { id: "sun_heat", desc: "y" }])).plan).toBeNull();
  });

  it("rejects too few options and out of range correct_index", () => {
    const check = { ...testPlan.check, options: ["A", "B"], correct_index: 0 };
    expect(normalizePlan({ ...testPlan, check }).plan).toBeNull();
    const idx = { ...testPlan.check, correct_index: 3 };
    expect(normalizePlan({ ...testPlan, check: idx }).plan).toBeNull();
    const neg = { ...testPlan.check, correct_index: -1 };
    expect(normalizePlan({ ...testPlan, check: neg }).plan).toBeNull();
  });

  it("rejects empty strings, too few key points, and missing fields", () => {
    expect(normalizePlan({ ...testPlan, key_points: ["only one"] }).plan).toBeNull();
    expect(normalizePlan({ ...testPlan, topic: "   " }).plan).toBeNull();
    expect(normalizePlan({ ...testPlan, ask_first: "x".repeat(301) }).plan).toBeNull();
    expect(normalizePlan({ ...testPlan, school_topic: "yes" }).plan).toBeNull();
    expect(normalizePlan({ ...testPlan, confidence: "maybe" }).plan).toBeNull();
    expect(normalizePlan({ ...testPlan, check: { ...testPlan.check, why: "" } }).plan).toBeNull();
  });

  it("lists every error it finds", () => {
    const { errors } = normalizePlan({});
    expect(errors.length).toBeGreaterThanOrEqual(5);
  });
});
