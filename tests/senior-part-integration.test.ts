import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/senior/part/route";
import { resetRateLimits } from "@/lib/guard";
import { chatReply, mockFetch } from "./fixtures";

const origFlag = process.env.SENIOR_MODE;
const origKey = process.env.SARVAM_API_KEY;

beforeEach(() => {
  resetRateLimits();
  process.env.SENIOR_MODE = "1";
  process.env.SARVAM_API_KEY = "test-key";
});

afterEach(() => {
  if (origFlag === undefined) delete process.env.SENIOR_MODE;
  else process.env.SENIOR_MODE = origFlag;
  if (origKey === undefined) delete process.env.SARVAM_API_KEY;
  else process.env.SARVAM_API_KEY = origKey;
});

const sceneJson = (title: string) =>
  JSON.stringify({
    must_see: "Lines of working.",
    layout: "lines",
    title,
    items: [
      { id: "l1", label: "Integrate x * e^x", note: "Integration by parts", step: 1, color: "blue" },
      { id: "l2", label: "u = x, dv = e^x dx", note: "LIATE rule", step: 2, color: "blue" },
      { id: "l3", label: "du = dx, v = e^x", note: "Differentiate and integrate", step: 3, color: "blue" },
      { id: "l4", label: "(x - 1)e^x + C", note: "Final result", step: 4, color: "green" },
    ],
    links: [],
    steps: [
      { move: "question", caption: "We want to integrate x times e to the x." },
      { move: "plan", caption: "Pick u as x because differentiating makes it simpler." },
      { move: "work", caption: "Find du and v separately." },
      { move: "rule", caption: "Combine using uv minus integral of v du." },
    ],
  });

describe("Phase 3 & 4 integration on /api/senior/part", () => {
  it("hides the final answer after one retry when checks still disagree", async () => {
    const fn = mockFetch([]);
    // Scene draw
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(sceneJson("Integrate x e^x"))), { status: 200 }));
    // Worked attempt 1 (wrong sign!)
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              hasSolution: true,
              checkKind: "antiderivative",
              integrand: "x * exp(x)",
              candidateExpr: "(x + 1) * exp(x)",
              lines: [
                { stage: "Given", expr: "∫ x * e^x dx", why: "Problem statement." },
                { stage: "Result", expr: "(x + 1) * e^x + C", why: "Wrong sign." },
              ],
              finalExpr: "(x + 1) * exp(x)",
              finalValue: "",
              unit: "",
              similarProblem: "Integrate x * e^(2x).",
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    // Blind solve 1
    fn.mockImplementationOnce(async () =>
      new Response(JSON.stringify(chatReply(JSON.stringify({ finalValue: "", finalExpr: "(x - 1) * exp(x)", confidence: "high" }))), { status: 200 }),
    );
    // Retry attempt 2 (still wrong sign!)
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              hasSolution: true,
              checkKind: "antiderivative",
              integrand: "x * exp(x)",
              candidateExpr: "(x + 1) * exp(x)",
              lines: [
                { stage: "Given", expr: "∫ x * e^x dx", why: "Problem statement." },
                { stage: "Result", expr: "(x + 1) * e^x + C", why: "Still wrong sign." },
              ],
              finalExpr: "(x + 1) * exp(x)",
              finalValue: "",
              unit: "",
              similarProblem: "Integrate x * e^(2x).",
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    // Blind solve 2
    fn.mockImplementationOnce(async () =>
      new Response(JSON.stringify(chatReply(JSON.stringify({ finalValue: "", finalExpr: "(x - 1) * exp(x)", confidence: "high" }))), { status: 200 }),
    );

    const res = await POST(
      new Request("http://localhost/api/senior/part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "draw",
          classLevel: 12,
          lang: "en-IN",
          question: "Integrate x * e^x.",
          topic: "Integration by parts",
          subject: "maths",
          notation: [{ symbol: "u", meaning: "first function" }],
          part: {
            title: "Apply by parts",
            goal: "Compute the integral step by step.",
            visual: "worked",
            check: { q: "Check?", options: ["A", "B", "C", "D"], answer: 0, why: "Because." },
          },
          partIndex: 0,
          totalParts: 2,
        }),
      }),
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.worked.verified).toBe(false);
    expect(data.worked.resultHidden).toBe(true);
    expect(data.worked.warning).toContain("could not be verified");
  });

  it("returns exactGraph=true for valid GraphSpec and falls back to scene on parse failure", async () => {
    const fn = mockFetch([]);
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              canPlot: true,
              title: "Area between y = x² and y = x",
              curves: [
                { expr: "x^2", label: "y = x²", color: "blue" },
                { expr: "x", label: "y = x", color: "orange" },
              ],
              x: [-0.5, 1.5],
              xLabel: "x",
              yLabel: "y",
              shade: [0, 1],
              mark: [{ x: 1, label: "(1, 1)" }],
            }),
          ),
        ),
        { status: 200 },
      ),
    );

    const exactRes = await POST(
      new Request("http://localhost/api/senior/part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "draw",
          classLevel: 12,
          lang: "en-IN",
          question: "Find the area between y = x^2 and y = x.",
          topic: "Area between curves",
          subject: "maths",
          notation: [],
          part: {
            title: "Plot the region",
            goal: "Graph both curves and shade between 0 and 1.",
            visual: "graph",
            check: { q: "Check?", options: ["A", "B", "C", "D"], answer: 0, why: "Because." },
          },
          partIndex: 0,
          totalParts: 2,
        }),
      }),
    );
    expect(exactRes.status).toBe(200);
    const exactData = await exactRes.json();
    expect(exactData.exactGraph).toBe(true);
    expect(exactData.svg).toContain('class="exact"');
    expect(exactData.svg).toContain('fill-opacity="0.22"');

    // Now return an unsafe/unparseable GraphSpec -> must fall back cleanly to AI scene
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              canPlot: true,
              title: "Bad plot",
              curves: [{ expr: "import('fs')", label: "bad" }],
              x: [-2, 2],
              xLabel: "x",
              yLabel: "y",
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(sceneJson("Fallback diagram"))), { status: 200 }));

    const fbRes = await POST(
      new Request("http://localhost/api/senior/part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "draw",
          classLevel: 12,
          lang: "en-IN",
          question: "Sketch the graph.",
          topic: "Graphs",
          subject: "maths",
          notation: [],
          part: {
            title: "Plot curve",
            goal: "Show shape.",
            visual: "graph",
            check: { q: "Check?", options: ["A", "B", "C", "D"], answer: 0, why: "Because." },
          },
          partIndex: 0,
          totalParts: 2,
        }),
      }),
    );
    expect(fbRes.status).toBe(200);
    const fbData = await fbRes.json();
    expect(fbData.exactGraph).toBe(false);
    expect(fbData.svg).toContain("<svg");
  });
});

