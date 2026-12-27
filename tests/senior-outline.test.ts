import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/senior/outline/route";
import { resetRateLimits } from "@/lib/guard";
import { normalizeOutline } from "@/lib/senior/outline";
import { isShortDefinition, nudgeLevel } from "@/lib/senior/topics";
import { callBody, chatReply, mockFetch } from "./fixtures";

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

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/senior/outline", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const makePart = (title: string, visual: "diagram" | "graph" | "worked" | "process" = "diagram") => ({
  title,
  goal: `Teach ${title} clearly with assumptions.`,
  visual,
  check: {
    q: `Which statement is true about ${title}?`,
    options: ["Option one", "Option two", "Option three", "Option four"],
    why: "Because option two follows directly from the law.",
    answer: 1,
  },
});

const torqueOutline = {
  level: 1,
  reason: "Single definition with one formula.",
  topic: "Torque",
  subject: "physics",
  notation: [{ symbol: "τ", meaning: "torque", unit: "N·m" }],
  parts: [makePart("What is torque?")],
};

const rollingOutline = {
  level: 3,
  reason: "Compares rotational inertia and energy split for ring vs disc.",
  topic: "Rolling motion: ring vs disc",
  subject: "physics",
  notation: [
    { symbol: "I", meaning: "moment of inertia", unit: "kg·m^2" },
    { symbol: "v", meaning: "linear speed", unit: "m/s" },
  ],
  parts: [
    makePart("Mass distribution", "diagram"),
    makePart("Energy split", "worked"),
    makePart("Comparing accelerations", "worked"),
  ],
};

describe("Phase 1: ranker and hard-topic nudging", () => {
  it("keeps 'What is torque?' and 'What is a mole?' at level 1", () => {
    expect(isShortDefinition("What is torque?")).toBe(true);
    expect(isShortDefinition("What is a mole?")).toBe(true);
    expect(nudgeLevel("What is torque?", 2, 11, "physics").level).toBe(1);
    expect(nudgeLevel("What is a mole?", 1, 11, "chemistry").level).toBe(1);
  });

  it("nudges hard explain/derive questions from level 1 to level 2", () => {
    expect(nudgeLevel("Explain Lenz's law.", 1, 12, "physics").level).toBe(2);
    expect(nudgeLevel("Compare SN1 and SN2.", 1, 12, "chemistry").level).toBe(2);
    expect(nudgeLevel("Prove the basic proportionality theorem.", 1, 10, "maths").level).toBe(2);
  });

  it("respects shorter and more detail overrides", () => {
    expect(nudgeLevel("Explain Lenz's law.", 2, 12, "physics", "shorter").level).toBe(1);
    expect(nudgeLevel("Explain Lenz's law.", 2, 12, "physics", "more").level).toBe(3);
  });

  it("normalizes and trims parts to match level rules", () => {
    const res = normalizeOutline(torqueOutline, { question: "What is torque?", classLevel: 11 });
    expect(res.outline?.level).toBe(1);
    expect(res.outline?.parts).toHaveLength(1);
    expect(res.outline?.notation[0].unit).toBe("N·m");

    const nudged = normalizeOutline(
      { ...torqueOutline, topic: "Lenz law", parts: [makePart("Flux change")] },
      { question: "Explain Lenz's law.", classLevel: 12, chosenSubject: "physics", strictPartCount: true },
    );
    expect(nudged.outline).toBeNull();
    expect(nudged.errors[0]).toContain("level 2 needs at least 2 parts");
  });
});

describe("POST /api/senior/outline", () => {
  it("returns 404 fallback when SENIOR_MODE is off", async () => {
    delete process.env.SENIOR_MODE;
    const res = await post({ classLevel: 11, lang: "en-IN", input: "What is torque?" });
    expect(res.status).toBe(404);
    const data = await res.json();
    expect(data.fallback).toBe(true);
  });

  it("rejects classes below 10", async () => {
    const res = await post({ classLevel: 9, lang: "en-IN", input: "What is torque?" });
    expect(res.status).toBe(400);
  });

  it("returns level 1 for torque and blind-verifies check questions after shuffling", async () => {
    const fn = mockFetch([]);
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(JSON.stringify(torqueOutline))), { status: 200 }));
    fn.mockImplementationOnce(async (_url, init) => {
      const parsed = JSON.parse(String(init?.body ?? "{}"));
      const userJson = JSON.parse(parsed.messages[1].content);
      const rightIdx = userJson[0].options.indexOf("Option two");
      return new Response(JSON.stringify(chatReply(JSON.stringify({ answers: [rightIdx] }))), { status: 200 });
    });

    const res = await post({ classLevel: 11, lang: "en-IN", input: "What is torque?" });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.outline.level).toBe(1);
    expect(data.outline.parts).toHaveLength(1);
    expect(data.outline.parts[0].check.options[data.outline.parts[0].check.answer]).toBe("Option two");
    expect(fn).toHaveBeenCalledTimes(2);
    expect(callBody(fn, 1).messages).toBeDefined();
  });

  it("repairs a failed check question once and succeeds when blind solve agrees", async () => {
    const fn = mockFetch([]);
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(JSON.stringify(rollingOutline))), { status: 200 }));
    // Blind solve disagrees on index 1 (returns -1)
    fn.mockImplementationOnce(async (_url, init) => {
      const userJson = JSON.parse(JSON.parse(String(init?.body ?? "{}")).messages[1].content);
      return new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              answers: [
                userJson[0].options.indexOf("Option two"),
                -1,
                userJson[2].options.indexOf("Option two"),
              ],
            }),
          ),
        ),
        { status: 200 },
      );
    });
    // Repair call fixes index 1
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              checks: [
                {
                  index: 1,
                  q: "Which body puts more energy into rotation?",
                  options: ["Ring", "Disc", "Both zero", "Cube"],
                  why: "The ring has larger moment of inertia factor.",
                  answer: 0,
                },
              ],
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    // Recheck agrees on repaired index 1
    fn.mockImplementationOnce(async (_url, init) => {
      const userJson = JSON.parse(JSON.parse(String(init?.body ?? "{}")).messages[1].content);
      return new Response(JSON.stringify(chatReply(JSON.stringify({ answers: [userJson[0].options.indexOf("Ring")] }))), { status: 200 });
    });

    const res = await post({ classLevel: 11, lang: "en-IN", input: "Why does a ring roll down more slowly than a disc?" });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.outline.level).toBe(3);
    expect(data.outline.parts).toHaveLength(3);
    expect(data.outline.parts[1].check.q).toContain("rotation");
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it("returns fallback=true when check still fails blind solve after repair", async () => {
    const fn = mockFetch([]);
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(JSON.stringify(torqueOutline))), { status: 200 }));
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(JSON.stringify({ answers: [-1] }))), { status: 200 }));
    fn.mockImplementationOnce(async () =>
      new Response(
        JSON.stringify(
          chatReply(
            JSON.stringify({
              checks: [{ index: 0, q: "New q?", options: ["A1", "B1", "C1", "D1"], why: "Because A1.", answer: 0 }],
            }),
          ),
        ),
        { status: 200 },
      ),
    );
    fn.mockImplementationOnce(async () => new Response(JSON.stringify(chatReply(JSON.stringify({ answers: [-1] }))), { status: 200 }));

    const res = await post({ classLevel: 11, lang: "en-IN", input: "What is torque?" });
    expect(res.status).toBe(502);
    const data = await res.json();
    expect(data.fallback).toBe(true);
  });
});
