import { describe, expect, it } from "vitest";
import questions from "./fixtures/senior-questions.json";
import { normalizeOutline, outlineSystemPrompt } from "@/lib/senior/outline";
import { partTask, readPartTask } from "@/lib/senior/part";
import { matchesHardTopic, nudgeLevel } from "@/lib/senior/topics";

const part = (title: string, visual = "drawing") => ({ title, visual, points: [`${title} is one thing.`, `${title} is another.`] });
const raw = (over: object = {}) => ({ level: 2, subject: "physics", notation: [{ symbol: "B", meaning: "magnetic field", unit: "T" }], parts: [part("Flux"), part("Lenz's law")], ...over });
const read = (value: unknown, question = "Explain Lenz's law.", detail?: "more") => normalizeOutline(value, { question, classLevel: 12, detail });

describe("the outline of a hard question", () => {
  it("keeps 2 to 4 parts", () => {
    expect(read(raw()).outline?.parts.map((p) => p.title)).toEqual(["Flux", "Lenz's law"]);
    expect(read(raw({ parts: [part("A"), part("B"), part("C")] })).outline?.parts).toHaveLength(2);
    expect(read(raw({ level: 3, parts: ["A", "B", "C", "D"].map((t) => part(t)) })).outline?.parts).toHaveLength(4);
  });

  it("gives an easy question one normal lesson", () => {
    expect(read(raw({ level: 1 }), "What is current?")).toEqual({ outline: null, errors: [] });
    expect(read(raw({ level: 3 }), "What is torque?")).toEqual({ outline: null, errors: [] });
  });

  it("asks again when parts are missing or broken", () => {
    expect(read(raw({ parts: [part("Only one")] })).errors).toHaveLength(1);
    expect(read(raw({ parts: [part("A"), { title: "B", visual: "drawing", points: ["one"] }] })).errors[0]).toContain("parts[1]");
    expect(read(null).errors).toHaveLength(1);
  });

  it("splits an easy question when the student asks for more", () => {
    expect(read(raw({ level: 1 }), "What is torque?", "more").outline?.parts).toHaveLength(2);
  });

  it("cleans the list of symbols", () => {
    const notation = [{ symbol: "n", meaning: "number of turns", unit: "none" }, { symbol: "n", meaning: "again" }, { symbol: "", meaning: "nothing" }];
    expect(read(raw({ notation })).outline?.notation).toEqual([{ symbol: "n", meaning: "number of turns" }]);
  });

  it("tells the planner about a request for more detail", () => {
    expect(outlineSystemPrompt(12, "en-IN", "physics", "more")).toContain("asks for more detail");
    expect(outlineSystemPrompt(12, "hi-IN", null, "normal")).toContain("Hindi");
  });
});

describe("the level of a question", () => {
  it.each(questions.map((q) => [q.question, q] as const))("%s", (_, q) => {
    const wrong = q.expectedLevels.includes(1) ? 3 : 1;
    expect(q.expectedLevels).toContain(nudgeLevel(q.question, wrong, q.subject as "physics"));
  });

  it("does not take a sum for a definition", () => {
    expect(nudgeLevel("What is the EMF when 2 Wb changes in 4 s?", 2)).toBe(2);
  });

  it("matches whole words only", () => {
    expect(matchesHardTopic("What happens during a string vibration?", "physics")).toBeNull();
    expect(matchesHardTopic("Why does a ring roll slowly?", "physics")?.subject).toBe("physics");
  });
});

describe("the task of one part", () => {
  const body = { question: "Explain Lenz's law.", part: part("Direction"), index: 1, titles: ["Flux", "Direction"], notation: [{ symbol: "B", meaning: "field" }] };

  it("draws only that part, with the shared symbols", () => {
    const text = partTask(readPartTask(body)!);
    expect(text).toContain('Draw ONLY part 2, "Direction"');
    expect(text).toContain("- B: field");
    expect(text).toContain("The other parts (Flux)");
  });

  it("refuses a part that does not exist", () => {
    expect(readPartTask({ ...body, index: 2 })).toBeNull();
    expect(readPartTask({ ...body, question: " " })).toBeNull();
    expect(readPartTask(undefined)).toBeNull();
  });
});
