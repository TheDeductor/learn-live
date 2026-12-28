import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/lesson/route";
import { callBody, chatReply, makeSvg, mockFetch, testPlan } from "./fixtures";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/lesson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const planBody = { mode: "plan", classLevel: 7, lang: "en-IN", input: "Why do plants need sunlight?" };

const drawBase = {
  mode: "draw",
  classLevel: 7,
  lang: "en-IN",
  plan: testPlan,
  studentAnswer: "Plant ko soil se food milta hai.",
};

const goodDraw = JSON.stringify({
  svg: makeSvg({ fix: true }),
  captions: ["Step 1: plants make food.", "Step 2: fix it.", "Step 3: plants give oxygen."],
});

describe("a drawing the student found confusing", () => {
  const draw = async (extra: object) => {
    const fn = mockFetch([{ body: chatReply(goodDraw) }, { body: chatReply(goodDraw) }, { body: chatReply(goodDraw) }]);
    await post({ ...drawBase, verdict: "unclear", misconceptionId: null, ...extra });
    return JSON.stringify(callBody(fn, 0).messages);
  };

  it("asks for a simpler drawing and says what the last one said", async () => {
    const sent = await draw({ confusing: ["Look at the leaf.", 7, "x".repeat(900)] });
    expect(sent).toContain("found the last drawing of this confusing");
    expect(sent).toContain("Look at the leaf.");
    expect(sent).not.toContain("x".repeat(301));
  });

  it("says nothing of it for a first drawing", async () => {
    expect(await draw({})).not.toContain("confusing. Draw the same idea");
    expect(await draw({ confusing: "yes" })).not.toContain("confusing. Draw the same idea");
  });
});

describe("POST /api/lesson mode=plan", () => {
  it("returns a valid plan and calls DeepSeek with the model, schema and band", async () => {
    const fn = mockFetch([{ body: chatReply(JSON.stringify(testPlan)) }]);
    const res = await post(planBody);
    expect(res.status).toBe(200);
    const data = await res.json();
    const { check, ...rest } = data.plan;
    const { check: expected, ...expectedRest } = testPlan;
    expect(rest).toEqual(expectedRest);
    // The options come back mixed, with the index still on the right one.
    expect([...check.options].sort()).toEqual([...expected.options].sort());
    expect(check.options[check.correct_index]).toBe(expected.options[expected.correct_index]);

    expect(fn).toHaveBeenCalledTimes(1);
    const url = fn.mock.calls[0][0];
    const headers = fn.mock.calls[0][1]?.headers as Record<string, string>;
    expect(url).toBe("https://api.sarvam.ai/v2/chat/completions");
    expect(headers["api-subscription-key"]).toBe("test-key");

    const body = callBody(fn, 0);
    expect(body.model).toBe("deepseekv4.1-flash-1214");
    expect(body.max_tokens).toBe(3500);
    const rf = body.response_format as { type: string; json_schema: { name: string } };
    expect(rf.type).toBe("json_schema");
    expect(rf.json_schema.name).toBe("lesson_plan");

    const messages = body.messages as { role: string; content: string }[];
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("Class 7");
    expect(messages[0].content).toContain("Class 6-8");
    expect(messages[0].content).toContain("English");
    expect(messages[1]).toEqual({ role: "user", content: "Why do plants need sunlight?" });
  });

  it("sends a Class 4 plan prompt with the primary band", async () => {
    mockFetch([{ body: chatReply(JSON.stringify(testPlan)) }]);
    const res = await post({ ...planBody, classLevel: 4, lang: "en-IN" });
    expect(res.status).toBe(200);
    const fn = globalThis.fetch as unknown as ReturnType<typeof mockFetch>;
    const messages = callBody(fn, 0).messages as { content: string }[];
    expect(messages[0].content).toContain("Class 4");
    expect(messages[0].content).toContain("Class 1-5");
    expect(messages[0].content).toContain("simple English");
  });

  it("repairs a broken model reply once", async () => {
    const fn = mockFetch([
      { body: chatReply("sorry, here is nothing useful") },
      { body: chatReply(JSON.stringify(testPlan)) },
    ]);
    const res = await post(planBody);
    expect(res.status).toBe(200);
    expect(fn).toHaveBeenCalledTimes(2);
    const second = callBody(fn, 1).messages as { role: string; content: string }[];
    expect(second[second.length - 1].content).toContain("previous reply was not accepted");
  });

  it("retries once on an invalid plan shape and explains the errors", async () => {
    const badPlan = { ...testPlan, check: { ...testPlan.check, options: ["A", "B"] } };
    const fn = mockFetch([
      { body: chatReply(JSON.stringify(badPlan)) },
      { body: chatReply(JSON.stringify(testPlan)) },
    ]);
    const res = await post(planBody);
    expect(res.status).toBe(200);
    const second = callBody(fn, 1).messages as { content: string }[];
    expect(second[second.length - 1].content).toContain("check.options");
  });

  it("fails with 502 after two bad replies", async () => {
    mockFetch([{ body: chatReply("nope") }, { body: chatReply("still nope") }]);
    const res = await post(planBody);
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data.error.code).toBe("UPSTREAM");
  });

  it("retries on 429 and then succeeds", async () => {
    const fn = mockFetch([
      { status: 429, body: { error: "slow down" } },
      { body: chatReply(JSON.stringify(testPlan)) },
    ]);
    const res = await post(planBody);
    expect(res.status).toBe(200);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("reports no credits on 402 without a retry", async () => {
    const fn = mockFetch([{ status: 402, body: { error: "no credits" } }]);
    const res = await post(planBody);
    expect(res.status).toBe(402);
    const data = await res.json();
    expect(data.error.code).toBe("NO_CREDITS");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("reports a missing key as 500", async () => {
    process.env.SARVAM_API_KEY = "";
    const res = await post(planBody);
    expect(res.status).toBe(500);
    const data = await res.json();
    expect(data.error.code).toBe("MISSING_KEY");
  });

  it("rejects bad input before any API call", async () => {
    const fn = mockFetch([{ body: chatReply(JSON.stringify(testPlan)) }]);
    const cases = [
      { ...planBody, classLevel: 0 },
      { ...planBody, classLevel: 13 },
      { ...planBody, classLevel: 4.5 },
      { ...planBody, lang: "fr-FR" },
      { ...planBody, input: " " },
      { ...planBody, input: "x".repeat(4001) },
      { ...planBody, mode: "other" },
    ];
    for (const c of cases) {
      const res = await post(c);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("BAD_INPUT");
    }
    expect(fn).not.toHaveBeenCalled();
  });

  it("rejects a non-JSON body", async () => {
    const res = await POST(new Request("http://localhost/api/lesson", { method: "POST", body: "hello" }));
    expect(res.status).toBe(400);
  });
});

describe("POST /api/lesson mode=draw with a scene", () => {
  const scene = {
    layout: "flow",
    title: "Plant food",
    items: [
      { id: "sun", label: "Sunlight", step: 1, color: "orange" },
      { id: "leaf", label: "Leaf", step: 2, color: "green" },
      { id: "food", label: "Food", step: 3, color: "green" },
    ],
    links: [{ from: "sun", to: "leaf", step: 2, color: "orange", marker: "thick" }],
    steps: [{ caption: "One." }, { caption: "Two." }, { caption: "Three." }, { caption: "Four." }],
  };

  it("lays out the scene from one model call", async () => {
    const fn = mockFetch([{ body: chatReply(JSON.stringify(scene)) }]);
    const data = await (await post({ ...drawBase, verdict: "partial", misconceptionId: null })).json();
    expect(data).toMatchObject({ ok: true, fallback: false });
    expect(data.steps).toHaveLength(4);
    expect(data.svg).toContain("Sunlight");
    expect(fn).toHaveBeenCalledTimes(1);
    const rf = callBody(fn, 0).response_format as { json_schema: { name: string } };
    expect(rf.json_schema.name).toBe("board_scene");
  });

  it("sends a scene back once when English is left in a Hindi lesson, and still draws it", async () => {
    const fn = mockFetch([{ body: chatReply(JSON.stringify(scene)) }, { body: chatReply(JSON.stringify(scene)) }]);
    const data = await (await post({ ...drawBase, lang: "hi-IN", verdict: "partial", misconceptionId: null })).json();
    expect(data).toMatchObject({ ok: true, fallback: false });
    expect(fn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(callBody(fn, 1).messages)).toContain("Devanagari");
  });

  it("sends a faulty scene back once with the reason", async () => {
    const fn = mockFetch([
      { body: chatReply(JSON.stringify({ ...scene, layout: "spiral" })) },
      { body: chatReply(JSON.stringify(scene)) },
    ]);
    const data = await (await post({ ...drawBase, verdict: "partial", misconceptionId: null })).json();
    expect(data.ok).toBe(true);
    expect(data.wide).toBeTruthy();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("falls back to a raw SVG drawing when the scene is not usable twice", async () => {
    const fn = mockFetch([
      { body: chatReply(JSON.stringify({ ...scene, layout: "spiral" })) },
      { body: chatReply(JSON.stringify({ ...scene, layout: "spiral" })) },
      { body: chatReply(JSON.stringify({ svg: makeSvg(), captions: ["a", "b", "c"] })) },
    ]);
    const data = await (await post({ ...drawBase, verdict: "partial", misconceptionId: null })).json();
    expect(data.ok).toBe(true);
    expect(fn).toHaveBeenCalledTimes(3);
  });
});

describe("POST /api/lesson mode=draw with raw SVG", () => {
  beforeEach(() => {
    process.env.DRAW_ENGINE = "svg";
  });
  afterEach(() => {
    delete process.env.DRAW_ENGINE;
  });

  it("returns a validated drawing and asks for the fix step", async () => {
    const fn = mockFetch([{ body: chatReply(goodDraw) }]);
    const res = await post({ ...drawBase, verdict: "misconception", misconceptionId: "soil_food" });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.fallback).toBe(false);
    expect(data.steps).toHaveLength(3);
    expect(data.steps[1]).toMatchObject({ step: 2, fix: true });
    expect(data.svg).toContain("data-step");

    const body = callBody(fn, 0);
    expect(body.model).toBe("deepseekv4.1-flash-1214");
    expect(body.max_tokens).toBe(6000);
    const rf = body.response_format as { json_schema: { name: string } };
    expect(rf.json_schema.name).toBe("board_drawing");

    const messages = body.messages as { role: string; content: string }[];
    expect(messages[0].content).toContain("Class 6-8");
    expect(messages[1].content).toContain('"fix_step_required": true');
    expect(messages[1].content).toContain("Thinks plants take ready-made food from the soil");
    expect(messages[1].content).toContain("Plant ko soil se food milta hai.");
    expect(messages[1].content.indexOf("misconception_to_fix")).toBeLessThan(
      messages[1].content.indexOf("student_answer"),
    );
  });

  it("asks for no fix step when the answer is correct", async () => {
    const fn = mockFetch([
      {
        body: chatReply(
          JSON.stringify({
            svg: makeSvg({ fix: false }),
            captions: ["One.", "Two.", "Three."],
          }),
        ),
      },
    ]);
    const res = await post({ ...drawBase, verdict: "correct", misconceptionId: null });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    const messages = callBody(fn, 0).messages as { content: string }[];
    expect(messages[1].content).toContain('"fix_step_required": false');
    expect(messages[1].content).toContain('"misconception_to_fix": null');
  });

  it("ignores an extra misconceptionId when the verdict is not misconception", async () => {
    mockFetch([{ body: chatReply(JSON.stringify({ svg: makeSvg(), captions: ["a", "b", "c"] })) }]);
    const res = await post({ ...drawBase, verdict: "partial", misconceptionId: "soil_food" });
    expect(res.status).toBe(200);
  });

  it("repairs an SVG without a fix step once, then succeeds", async () => {
    const fn = mockFetch([
      { body: chatReply(JSON.stringify({ svg: makeSvg({ fix: false }), captions: ["a", "b", "c"] })) },
      { body: chatReply(goodDraw) },
    ]);
    const res = await post({ ...drawBase, verdict: "misconception", misconceptionId: "soil_food" });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(fn).toHaveBeenCalledTimes(2);
    const second = callBody(fn, 1).messages as { role: string; content: string }[];
    expect(second[1].content).toContain("YOUR PREVIOUS SVG FAILED");
    expect(second[1].content).toContain("data-fix");
  });

  it("falls back to captions after two bad SVGs", async () => {
    const fn = mockFetch([
      {
        body: chatReply(
          JSON.stringify({ svg: makeSvg({ fix: false }), captions: ["One.", "Two.", "Three."] }),
        ),
      },
      { body: chatReply(JSON.stringify({ svg: "<svg>bad</svg>", captions: null })) },
    ]);
    const res = await post({ ...drawBase, verdict: "misconception", misconceptionId: "soil_food" });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ ok: false, fallback: true, captions: ["One.", "Two.", "Three."] });
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("falls back to key points when no captions were ever valid", async () => {
    mockFetch([
      { body: chatReply("not json") },
      { body: chatReply("still not json") },
    ]);
    const res = await post({ ...drawBase, verdict: "partial", misconceptionId: null });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.fallback).toBe(true);
    expect(data.captions).toEqual(testPlan.key_points.slice(0, 6));
  });

  it("caps oversized fallback captions at 450 characters for TTS compatibility", async () => {
    const longCaption = "word ".repeat(110).trim();
    mockFetch([
      { body: chatReply(JSON.stringify({ svg: "<svg>bad</svg>", captions: [longCaption] })) },
      { body: chatReply(JSON.stringify({ svg: "<svg>bad</svg>", captions: [longCaption] })) },
    ]);
    const res = await post({ ...drawBase, verdict: "partial", misconceptionId: null });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.fallback).toBe(true);
    expect(data.captions[0].length).toBeLessThanOrEqual(450);
  });

  it("rejects a missing or invalid plan, verdict, answer, or misconception id", async () => {
    const fn = mockFetch([{ body: chatReply(goodDraw) }]);
    const cases = [
      { ...drawBase, plan: null, verdict: "partial" },
      { ...drawBase, verdict: "great" },
      { ...drawBase, verdict: "partial", studentAnswer: "  " },
      { ...drawBase, verdict: "misconception", misconceptionId: "unknown_id" },
      { ...drawBase, verdict: "misconception", misconceptionId: null },
      { ...drawBase, classLevel: 99, verdict: "partial" },
    ];
    for (const c of cases) {
      const res = await post(c);
      expect(res.status).toBe(400);
    }
    expect(fn).not.toHaveBeenCalled();
  });

  it("returns 502 when DeepSeek keeps failing", async () => {
    const fn = mockFetch([{ status: 503, body: {} }, { status: 503, body: {} }]);
    const res = await post({ ...drawBase, verdict: "correct" });
    expect(res.status).toBe(502);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
