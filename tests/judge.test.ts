import { describe, expect, it } from "vitest";
import { buildPrismBody, decideVerdict, THRESHOLDS } from "@/lib/judge";
import { testPlan } from "./fixtures";

const ids = ["soil_food", "sun_heat"];

function response(
  verdictProbs: Record<string, number>,
  misChoice = "none",
  misProbs: Record<string, number> = {},
) {
  return {
    answers: {
      verdict: { choice: "x", probabilities: verdictProbs, confidence: 0.9 },
      misconception: { choice: misChoice, probabilities: misProbs },
    },
  };
}

describe("decideVerdict", () => {
  it("uses the thresholds from the plan", () => {
    expect(THRESHOLDS).toEqual({ correct: 0.7, misconception: 0.5, misconceptionId: 0.4, partial: 0.55 });
  });

  it("returns correct at 0.70 and above", () => {
    const j = decideVerdict(response({ correct: 0.7, partial: 0.2, misconception: 0.1 }), ids);
    expect(j.verdict).toBe("correct");
    expect(j.misconceptionId).toBeNull();
    expect(j.confidence).toBeCloseTo(0.7);
  });

  it("returns misconception only when the wrong idea is also confident", () => {
    const j = decideVerdict(
      response({ correct: 0.1, misconception: 0.8, partial: 0.1 }, "soil_food", { soil_food: 0.4, sun_heat: 0.1, none: 0.5 }),
      ids,
    );
    expect(j.verdict).toBe("misconception");
    expect(j.misconceptionId).toBe("soil_food");
  });

  it("stays unclear when the wrong idea id is below 0.40", () => {
    const j = decideVerdict(
      response({ correct: 0.05, misconception: 0.85, partial: 0.1 }, "soil_food", { soil_food: 0.39, soil_heat: 0.1 }),
      ids,
    );
    expect(j.verdict).toBe("unclear");
    expect(j.misconceptionId).toBeNull();
  });

  it("stays unclear for choice none, unknown ids, and empty choice", () => {
    const base = { correct: 0.05, misconception: 0.85, partial: 0.1 };
    expect(decideVerdict(response(base, "none", { none: 0.9 }), ids).verdict).toBe("unclear");
    expect(decideVerdict(response(base, "made_up", { made_up: 0.9 }), ids).verdict).toBe("unclear");
    expect(decideVerdict(response(base, "", { soil_food: 0.9 }), ids).verdict).toBe("unclear");
  });

  it("returns partial from 0.55 when misconception is low", () => {
    const j = decideVerdict(response({ correct: 0.2, partial: 0.55, misconception: 0.25 }), ids);
    expect(j.verdict).toBe("partial");
    expect(j.misconceptionId).toBeNull();
  });

  it("returns unclear on low confidence everywhere", () => {
    expect(decideVerdict(response({ correct: 0.4, partial: 0.3, misconception: 0.2, unclear: 0.1 }), ids).verdict).toBe("unclear");
  });

  it("returns unclear when probabilities are missing or broken", () => {
    expect(decideVerdict(null, ids).verdict).toBe("unclear");
    expect(decideVerdict({ answers: {} }, ids).verdict).toBe("unclear");
    expect(decideVerdict({ answers: { verdict: { choice: "correct" } } }, ids).verdict).toBe("unclear");
  });

  it("handles uppercase probability keys", () => {
    const j = decideVerdict(
      { answers: { verdict: { probabilities: { Correct: 0.9 } } } },
      ids,
    );
    expect(j.verdict).toBe("correct");
  });
});

describe("buildPrismBody", () => {
  const body = buildPrismBody(testPlan, 7, "hi-IN", "Plant ko soil se food milta hai.");

  it("sends the plan, the class, and the answer in state", () => {
    expect(body.model).toBe("sarvam-prism");
    expect(body.state.class).toBe(7);
    expect(body.state.topic).toBe(testPlan.topic);
    expect(body.state.student_answer).toBe("Plant ko soil se food milta hai.");
    expect(body.state.key_points).toEqual(testPlan.key_points);
    expect(body.state.misconceptions).toEqual({
      soil_food: "Thinks plants take ready-made food from the soil",
      sun_heat: "Thinks sunlight only keeps the plant warm",
    });
  });

  it("has two choice questions with every misconception and none", () => {
    expect(body.questions.verdict.type).toBe("choice");
    expect(Object.keys(body.questions.verdict.criteria).sort()).toEqual([
      "correct",
      "misconception",
      "partial",
      "unclear",
    ]);
    expect(body.questions.misconception.type).toBe("choice");
    expect(Object.keys(body.questions.misconception.criteria).sort()).toEqual([
      "none",
      "soil_food",
      "sun_heat",
    ]);
  });
});
