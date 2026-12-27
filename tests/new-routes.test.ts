import { describe, expect, it } from "vitest";
import { POST as opener } from "@/app/api/opener/route";
import { POST as point } from "@/app/api/point/route";
import { POST as teachback } from "@/app/api/teachback/route";
import { callBody, chatReply, mockFetch, testPlan } from "./fixtures";

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/x", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const reply = (value: unknown) => ({ body: chatReply(JSON.stringify(value)) });
const base = { classLevel: 7, lang: "en-IN" };

describe.each([["opener", opener], ["point", point], ["teachback", teachback]] as const)("%s route", (_, POST) => {
  it("refuses bad input and other sites without calling the model", async () => {
    const fetch = mockFetch([]);
    expect((await POST(post({ ...base, classLevel: 40 }))).status).toBe(400);
    expect((await POST(post({ ...base, lang: "fr-FR" }))).status).toBe(400);
    expect((await POST(post(base))).status).toBe(400);
    expect((await POST(post(base, { Origin: "https://elsewhere.example" }))).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("limits how often it can be called", async () => {
    mockFetch([]);
    const codes = [];
    for (let i = 0; i < 22; i++) codes.push((await POST(post(base))).status);
    expect(codes.at(-1)).toBe(429);
  });
});

describe("opener", () => {
  const good = { topic: "Leaves", school_topic: true, ask_first: "What do leaves do?", picture: ["quasar gizmo", "leaf"] };

  it("gives the question and the first picture it knows", async () => {
    mockFetch([reply(good)]);
    const data = await (await opener(post({ ...base, input: "leaves" }))).json();
    expect(data).toMatchObject({ topic: "Leaves", ask_first: "What do leaves do?", school_topic: true });
    expect(data.picture).toMatch(/^<svg/);
  });
  it("works without a picture", async () => {
    mockFetch([reply({ ...good, picture: ["quasar gizmo"] })]);
    expect((await (await opener(post({ ...base, input: "leaves" }))).json()).picture).toBeNull();
  });
  it("steps aside when the question is in the wrong language", async () => {
    mockFetch([reply(good)]);
    expect((await opener(post({ ...base, lang: "hi-IN", input: "पत्ती" }))).status).toBe(502);
  });
});

describe("point", () => {
  const parts = [{ id: "sun", label: "Sun" }, { id: "leaf", label: "Leaf" }, { id: "leaf2", label: "Leaf" }];
  const questions = [{ question: "What gives light?", why: "The Sun.", part: 0 }, { question: "Where is food made?", why: "The leaf.", part: 1 }];

  it("keeps only questions a second look answers the same way", async () => {
    const fetch = mockFetch([reply({ questions }), reply({ answers: [0, -1] })]);
    const data = await (await point(post({ ...base, plan: testPlan, parts }))).json();
    expect(data.questions).toEqual([{ question: "What gives light?", why: "The Sun.", answer: "sun" }]);
    const asked = JSON.stringify(callBody(fetch, 1));
    expect(asked).not.toContain("The Sun.");
    // The same name twice counts as one part.
    expect(asked.match(/Leaf/g)).toHaveLength(1);
  });
  it("returns none when the check gives no usable answer", async () => {
    mockFetch([reply({ questions }), reply({ answers: [0] })]);
    expect(await (await point(post({ ...base, plan: testPlan, parts }))).json()).toEqual({ questions: [] });
  });
});

describe("teachback", () => {
  const points = [1, 2, 3].map((n) => ({ student_words: n === 1 ? "plants cook" : "", covered: n === 1 }));

  it("reports each key point, and asks again when the reply does not fit", async () => {
    const fetch = mockFetch([reply({ points: [], wrong_idea: "", reply: "Hm." }), reply({ points, wrong_idea: "", reply: "Good start." })]);
    const data = await (await teachback(post({ ...base, plan: testPlan, explanation: "plants cook" }))).json();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(data.points.map((p: { covered: boolean }) => p.covered)).toEqual([true, false, false]);
    expect(data.reply).toBe("Good start.");
  });
});
