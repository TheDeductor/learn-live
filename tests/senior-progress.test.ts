import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/senior/part/route";
import { resetRateLimits } from "@/lib/guard";
import type { SeniorOutline } from "@/lib/senior/outline";
import {
  createSeniorSession,
  jumpToVisitedPart,
  matchSpokenOption,
  openPartCheck,
  startRecheck,
  submitPartCheck,
} from "@/lib/senior/progress";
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

const outline3: SeniorOutline = {
  level: 3,
  reason: "Three linked steps.",
  topic: "Ring vs Disc rolling",
  subject: "physics",
  notation: [{ symbol: "I", meaning: "moment of inertia", unit: "kg·m^2" }],
  detail: "normal",
  parts: [
    {
      title: "Mass distribution",
      goal: "Compare where mass sits.",
      visual: "diagram",
      check: { q: "Which has higher I?", options: ["Ring", "Disc", "Equal", "Zero"], answer: 0, why: "Ring mass is farther from axis." },
    },
    {
      title: "Energy split",
      goal: "Split mgh into linear and rotational KE.",
      visual: "worked",
      check: { q: "More rotational KE means?", options: ["Faster v", "Slower v", "Same v", "No v"], answer: 1, why: "Less energy remains for translation." },
    },
    {
      title: "Acceleration result",
      goal: "Compare final acceleration values.",
      visual: "worked",
      check: { q: "Which reaches bottom first?", options: ["Ring", "Disc", "Tie", "Neither"], answer: 1, why: "Disc has larger acceleration." },
    },
  ],
};

describe("Phase 2: part-by-part progress state machine", () => {
  it("completes a 3-part lesson, handling 1 wrong -> reteach -> 2nd wrong -> Revise without looping", () => {
    let s = createSeniorSession(outline3, "Why does a ring roll down more slowly than a disc?");
    expect(s.partIndex).toBe(0);

    // Part 1: right answer -> Part 2
    s = openPartCheck(s);
    const r1 = submitPartCheck(s, 0);
    expect(r1.outcome).toBe("correct");
    s = r1.state;
    expect(s.partIndex).toBe(1);
    expect(s.statuses[0]).toBe("done");

    // Part 2: wrong -> reteach -> wrong again -> Revise & advance to Part 3 (NO loop)
    s = openPartCheck(s);
    const reteach = {
      explanation: "Think of spinning a heavy bicycle rim versus a solid coin.",
      check: { q: "With same total energy, more spin leaves?", options: ["More speed", "Less speed", "Zero mass", "Double g"], answer: 1, why: "Energy is shared." },
    };
    const r2 = submitPartCheck(s, 0, reteach);
    expect(r2.outcome).toBe("needs_reteach");
    s = startRecheck(r2.state);
    expect(s.checkPhase).toBe("rechecking");

    const r2b = submitPartCheck(s, 0);
    expect(r2b.outcome).toBe("revise_and_next");
    s = r2b.state;
    expect(s.partIndex).toBe(2);
    expect(s.statuses[1]).toBe("revise");
    expect(s.revise).toEqual(["Energy split"]);

    // Part 3: spoken option match -> finishes lesson
    const spokenIdx = matchSpokenOption("option B", outline3.parts[2].check.options);
    expect(spokenIdx).toBe(1);
    s = openPartCheck(s);
    const r3 = submitPartCheck(s, spokenIdx!);
    expect(r3.outcome).toBe("correct");
    expect(r3.state.checkPhase).toBe("finished");
    expect(r3.state.statuses).toEqual(["done", "revise", "done"]);
    expect(r3.state.revise).toEqual(["Energy split"]);

    // Can revisit completed parts but not unvisited pending ones
    const back = jumpToVisitedPart(createSeniorSession(outline3, "q"), 2);
    expect(back.partIndex).toBe(0);
  });

  it("supports matching spoken option text", () => {
    expect(matchSpokenOption("I think it is the ring", ["Ring", "Disc", "Tie", "Neither"])).toBe(0);
    expect(matchSpokenOption("second option", ["Ring", "Disc", "Tie", "Neither"])).toBeNull();
    expect(matchSpokenOption("answer 2", ["Ring", "Disc", "Tie", "Neither"])).toBe(1);
  });
});

describe("POST /api/senior/part", () => {
  it("draws a single part and blind-verifies reteach check", async () => {
    const fn = mockFetch([]);
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              must_see: "A ring and disc side by side.",
              layout: "compare",
              title: "Ring vs Disc",
              items: [
                { id: "ring", label: "Ring", note: "I = mR^2", step: 1, color: "blue" },
                { id: "disc", label: "Disc", note: "I = mR^2/2", step: 2, color: "green" },
              ],
              links: [],
              steps: [
                { move: "see", caption: "A ring keeps all its mass at the rim." },
                { move: "why", caption: "A disc spreads mass from center to rim." },
                { move: "rule", caption: "So the ring has twice the inertia." },
                { move: "use", caption: "Higher inertia makes it harder to spin up." },
              ],
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    const drawRes = await POST(
      new Request("http://localhost/api/senior/part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "draw",
          classLevel: 11,
          lang: "en-IN",
          question: "Why does a ring roll down more slowly than a disc?",
          topic: outline3.topic,
          subject: outline3.subject,
          notation: outline3.notation,
          part: outline3.parts[0],
          partIndex: 0,
          totalParts: 3,
        }),
      }),
    );
    expect(drawRes.status).toBe(200);
    const drawData = await drawRes.json();
    expect(drawData.ok).toBe(true);
    expect(drawData.svg).toContain("<svg");
    expect(drawData.steps).toHaveLength(4);

    // Reteach mode with blind solve
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              explanation: "Imagine spinning a hollow hoop versus a solid plate.",
              check: { q: "Which resists starting rotation more?", options: ["Hoop", "Plate", "Same", "Air"], why: "Mass is farther out.", answer: 0 },
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    fn.mockImplementationOnce(async (_url, init) => {
      const q = JSON.parse(JSON.parse(String(init?.body ?? "{}")).messages[1].content);
      return new Response(JSON.stringify(chatReply(JSON.stringify({ answers: [q[0].options.indexOf("Hoop")] }))), { status: 200 });
    });

    const rtRes = await POST(
      new Request("http://localhost/api/senior/part", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "reteach",
          classLevel: 11,
          lang: "en-IN",
          topic: outline3.topic,
          subject: outline3.subject,
          notation: outline3.notation,
          part: outline3.parts[0],
          wrongAnswer: "Disc",
        }),
      }),
    );
    expect(rtRes.status).toBe(200);
    const rtData = await rtRes.json();
    expect(rtData.ok).toBe(true);
    expect(rtData.reteach.explanation).toContain("hoop");
    expect(rtData.reteach.check.options[rtData.reteach.check.answer]).toBe("Hoop");
  });
});

