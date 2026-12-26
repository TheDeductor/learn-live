import { describe, expect, it } from "vitest";
import { EXAMPLES, EXAMPLES_SHOWN } from "@/lib/examples";
import { addLesson, MAX_LESSONS, parseLessons, type PastLesson } from "@/lib/history";
import { labelsForWord } from "@/lib/voice";

const lesson = (topic: string, over: Partial<PastLesson> = {}): PastLesson => ({
  topic,
  classLevel: 7,
  lang: "en-IN",
  plan: { topic, check: { question: "q", options: ["a", "b", "c"], correct_index: 0, why: "w" } } as PastLesson["plan"],
  drawing: { kind: "text", captions: ["one"] },
  recap: null,
  score: null,
  ...over,
});

describe("past lessons", () => {
  it("keeps the newest first, without repeats, up to the limit", () => {
    let list: PastLesson[] = [];
    for (let i = 0; i < 9; i++) list = addLesson(list, lesson(`t${i}`));
    expect(list).toHaveLength(MAX_LESSONS);
    list = addLesson(list, lesson("t5"));
    expect(list.map((l) => l.topic)).toEqual(["t5", "t8", "t7", "t6", "t4", "t3"]);
  });

  it("keeps the last score when a topic is opened again", () => {
    const list = addLesson([lesson("a", { score: { right: 2, total: 3 }, recap: "r" })], lesson("a"));
    expect(list[0]).toMatchObject({ score: { right: 2, total: 3 }, recap: "r" });
  });

  it("drops anything broken in storage", () => {
    expect(parseLessons("not json")).toEqual([]);
    expect(parseLessons('{"a":1}')).toEqual([]);
    const raw = JSON.stringify([null, 4, { topic: "x" }, lesson("ok"), { ...lesson("bad"), lang: "xx" }]);
    expect(parseLessons(raw).map((l) => l.topic)).toEqual(["ok"]);
  });
});

describe("labelsForWord", () => {
  const labels = ["Sun", "Green plants", "Carbon dioxide", "पौधा"];
  it("finds the label being spoken", () => {
    const caption = "The sun helps the plant, and carbon is used.";
    expect(labelsForWord(caption, 1, labels)).toEqual([0]);
    expect(labelsForWord(caption, 4, labels)).toEqual([1]);
    expect(labelsForWord(caption, 6, labels)).toEqual([2]);
  });
  it("ignores little words and places outside the caption", () => {
    expect(labelsForWord("the and to", 0, ["the end"])).toEqual([]);
    expect(labelsForWord("one", 9, labels)).toEqual([]);
  });
});

describe("example doubts", () => {
  it("has full sets in every language", () => {
    for (const set of Object.values(EXAMPLES)) {
      expect(set.length % EXAMPLES_SHOWN).toBe(0);
      for (const e of set) for (const text of Object.values(e.text)) expect(text.length).toBeGreaterThan(5);
    }
  });
});
