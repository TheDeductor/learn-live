import { vi } from "vitest";
import type { LessonPlan } from "@/lib/types";

export const testPlan: LessonPlan = {
  topic: "Why plants need sunlight",
  school_topic: true,
  key_points: [
    "Plants make their own food using sunlight, water and carbon dioxide.",
    "They release oxygen.",
    "The food is stored as glucose.",
  ],
  ask_first: "What do you already know about how plants get their food?",
  common_misconceptions: [
    { id: "soil_food", desc: "Thinks plants take ready-made food from the soil" },
    { id: "sun_heat", desc: "Thinks sunlight only keeps the plant warm" },
  ],
  check: {
    question: "Which gas do plants take in during photosynthesis?",
    options: ["Oxygen", "Carbon dioxide", "Nitrogen"],
    correct_index: 1,
    why: "Plants take in carbon dioxide and release oxygen.",
  },
  confidence: "solid",
};

/** A small SVG that passes every validator rule. */
export function makeSvg(opts: { steps?: number; fix?: boolean; captions?: string[] } = {}): string {
  const steps = opts.steps ?? 3;
  let groups = "";
  for (let i = 1; i <= steps; i++) {
    const fix = opts.fix && i === 2 ? ' data-fix="true"' : "";
    const caption = opts.captions?.[i - 1] ?? `Step ${i}: plants make food.`;
    groups +=
      `<g data-step="${i}" data-caption="${caption}"${fix}>` +
      `<rect x="20" y="${20 + i * 40}" width="120" height="28" stroke="#1a1a19" stroke-width="2"/>` +
      `<text x="30" y="${38 + i * 40}" font-size="14" fill="#1a1a19">Step ${i}</text>` +
      `</g>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 300" fill="none">` +
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">` +
    `<path d="M 0 0 L 10 5 L 0 10 z" fill="#1a1a19"/></marker></defs>` +
    `${groups}</svg>`
  );
}

/** Wrap text as an OpenAI-style chat completion. */
export function chatReply(content: string) {
  return { choices: [{ message: { role: "assistant", content } }] };
}

export type MockReply = { status?: number; body: unknown };

/** Stub global fetch with a queue of replies. */
export function mockFetch(replies: Array<MockReply | Error>) {
  const queue = [...replies];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void input;
    void init;
    const next = queue.shift();
    if (!next) throw new Error("mockFetch: no reply left");
    if (next instanceof Error) throw next;
    const text = typeof next.body === "string" ? next.body : JSON.stringify(next.body);
    return new Response(text, {
      status: next.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

/** JSON body of the n-th fetch call. */
export function callBody(fn: ReturnType<typeof mockFetch>, n = 0): Record<string, unknown> {
  const call = fn.mock.calls[n];
  return JSON.parse(String(call?.[1]?.body ?? "{}")) as Record<string, unknown>;
}
