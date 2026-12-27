import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/quiz/route";
import { mixOptions, normalizeQuiz } from "@/lib/plan";
import { callBody, chatReply, mockFetch, testPlan } from "./fixtures";

const q = (n: number, correct_index = 0) => ({
  question: `Question ${n}?`,
  options: [`a${n}`, `b${n}`, `c${n}`],
  why: `Because ${n}.`,
  correct_index,
});
const quiz = (...list: unknown[]) => ({ body: chatReply(JSON.stringify({ questions: list })) });
const solve = (...answers: number[]) => ({ body: chatReply(JSON.stringify({ answers })) });
const post = (body: unknown) =>
  POST(new Request("http://localhost/api/quiz", { method: "POST", body: JSON.stringify(body) }));
const base = { classLevel: 7, lang: "en-IN", plan: testPlan };

// random() just under 1 keeps every option where it is.
const keepOrder = () => vi.spyOn(Math, "random").mockReturnValue(0.999);
afterEach(() => vi.restoreAllMocks());

describe("POST /api/quiz", () => {
  it("drops a question when the blind solve disagrees", async () => {
    keepOrder();
    const fn = mockFetch([quiz(q(1), q(2, 1), q(3, 2), q(4)), solve(0, 1, 0, 0)]);
    const res = await post(base);
    expect(res.status).toBe(200);
    const { questions } = await res.json();
    expect(questions.map((x: { question: string }) => x.question)).toEqual(["Question 1?", "Question 2?", "Question 4?"]);
    const blind = JSON.stringify(callBody(fn, 1).messages);
    expect(blind).not.toContain("correct_index");
    expect(blind).not.toContain("Because");
  });

  it("gives the one question that both agreed on when no better set comes", async () => {
    keepOrder();
    mockFetch([quiz(q(1), q(2), q(3)), solve(-1, -1, 0), quiz(q(1), q(2), q(3)), solve(1, 1, 1)]);
    const res = await post(base);
    expect(res.status).toBe(200);
    expect((await res.json()).questions.map((x: { question: string }) => x.question)).toEqual([q(3).question]);
  });

  it("tries again when no question agrees, then gives a clear error", async () => {
    keepOrder();
    mockFetch([quiz(q(1), q(2), q(3)), solve(-1, -1, -1), quiz(q(1), q(2), q(3)), solve(1, 1, 1)]);
    const res = await post(base);
    expect(res.status).toBe(502);
    expect((await res.json()).error.message).toContain("could not write good questions");
  });

  it("refuses bad input without calling the model", async () => {
    const fn = mockFetch([]);
    for (const bad of [{ ...base, classLevel: 0 }, { ...base, lang: "fr" }, { ...base, plan: {} }]) {
      expect((await post(bad)).status).toBe(400);
    }
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("quiz questions", () => {
  it("mixes options and keeps the right answer", () => {
    const places = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const mixed = mixOptions(q(1));
      expect(mixed.options[mixed.correct_index]).toBe("a1");
      places.add(mixed.correct_index);
    }
    expect(places.size).toBe(3);
  });

  it("leaves the order alone when the text points at a place", () => {
    for (const why of ["So option 2 is right.", "इसलिए विकल्प 2 सही है।", "Both answers (A) and this."]) {
      for (let i = 0; i < 10; i++) expect(mixOptions({ ...q(1), why }).options).toEqual(["a1", "b1", "c1"]);
    }
    expect(normalizeQuiz({ questions: [{ ...q(1), why: "Grass -> goat" }] })[0].why).toBe("Grass → goat");
  });

  it("drops broken and repeated questions", () => {
    const list = [q(1), q(1), { ...q(2), options: ["x", "x", "y"] }, { ...q(3), correct_index: 5 }, { ...q(4), why: "" }, null];
    expect(normalizeQuiz({ questions: list }).map((x) => x.question)).toEqual(["Question 1?"]);
    expect(normalizeQuiz("nope")).toEqual([]);
  });
});
