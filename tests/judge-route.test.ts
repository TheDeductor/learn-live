import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/judge/route";
import { callBody, mockFetch, testPlan } from "./fixtures";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/judge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const base = {
  classLevel: 7,
  lang: "hi-IN",
  plan: testPlan,
  studentAnswer: "Plant ko soil se food milta hai.",
};

function prism(verdictProbs: Record<string, number>, misChoice = "none", misProbs: Record<string, number> = {}) {
  return {
    answers: {
      verdict: { choice: "x", probabilities: verdictProbs, confidence: 0.9 },
      misconception: { choice: misChoice, probabilities: misProbs },
    },
  };
}

describe("POST /api/judge", () => {
  it("sends one Prism call and returns the verdict", async () => {
    const fn = mockFetch([
      {
        body: prism({ correct: 0.1, partial: 0.1, misconception: 0.8 }, "soil_food", {
          soil_food: 0.8,
          sun_heat: 0.1,
          none: 0.1,
        }),
      },
    ]);
    const res = await post(base);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.verdict).toBe("misconception");
    expect(data.misconceptionId).toBe("soil_food");

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0]).toBe("https://api.sarvam.ai/v2/systemone");
    const body = callBody(fn, 0);
    expect(body.model).toBe("sarvam-prism");
    const state = body.state as Record<string, unknown>;
    expect(state.class).toBe(7);
    expect(state.student_answer).toBe("Plant ko soil se food milta hai.");
  });

  it("returns correct when the student has the right idea", async () => {
    mockFetch([{ body: prism({ correct: 0.85, partial: 0.1, misconception: 0.05 }) }]);
    const res = await post({ ...base, studentAnswer: "Plants make their own food using sunlight." });
    const data = await res.json();
    expect(data.verdict).toBe("correct");
    expect(data.misconceptionId).toBeNull();
  });

  it("returns unclear with degraded when Prism is down, after retries", async () => {
    const fn = mockFetch([
      { status: 503, body: {} },
      { status: 503, body: {} },
      { status: 503, body: {} },
    ]);
    const res = await post(base);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.verdict).toBe("unclear");
    expect(data.degraded).toBe(true);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("returns 500 for a missing key and 402 for no credits", async () => {
    process.env.SARVAM_API_KEY = "";
    let res = await post(base);
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe("MISSING_KEY");

    process.env.SARVAM_API_KEY = "test-key";
    mockFetch([{ status: 402, body: {} }]);
    res = await post(base);
    expect(res.status).toBe(402);
    expect((await res.json()).error.code).toBe("NO_CREDITS");
  });

  it("rejects bad input before any API call", async () => {
    const fn = mockFetch([]);
    const cases = [
      { ...base, classLevel: 0 },
      { ...base, lang: "de-DE" },
      { ...base, studentAnswer: "" },
      { ...base, studentAnswer: "x".repeat(2001) },
      { ...base, plan: { nope: true } },
      { ...base, plan: null },
    ];
    for (const c of cases) {
      const res = await post(c);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("BAD_INPUT");
    }
    expect(fn).not.toHaveBeenCalled();
  });
});
