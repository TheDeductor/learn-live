import { describe, expect, it } from "vitest";
import { layoutScene, WIDE_W } from "@/lib/layout";
import { normalizePoints, normalizeQuiz, normalizeTeachback } from "@/lib/plan";
import { readMark, type Dot, type Spot } from "@/lib/point";
import type { Scene } from "@/lib/scene";

const spots: Spot[] = [
  { id: "sun", label: "Sun", boxes: [[20, 40, 80, 110]] },
  { id: "leaf", label: "Leaf", boxes: [[130, 40, 200, 120]] },
  { id: "vein", label: "Vein", boxes: [[150, 70, 170, 90]] },
  { id: "root", label: "Root", boxes: [[130, 220, 200, 270]] },
];

const ring = (x: number, y: number, rx: number, ry: number): Dot[] =>
  Array.from({ length: 30 }, (_, i) => [x + Math.cos((i / 28) * Math.PI * 2) * rx, y + Math.sin((i / 28) * Math.PI * 2) * ry]);
const line = (a: Dot, b: Dot): Dot[] => Array.from({ length: 20 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 19, a[1] + ((b[1] - a[1]) * i) / 19]);
const hit = (dots: Dot[]) => readMark(dots, spots).hit?.id ?? null;

describe("readMark", () => {
  it("reads a tap, also a little beside the part", () => {
    expect(hit([[50, 70]])).toBe("sun");
    expect(hit([[50, 125]])).toBe("sun");
    expect(hit([[160, 80]])).toBe("vein");
    expect(hit([[280, 180]])).toBeNull();
  });
  it("reads a ring, loose or tight, or around only part of the thing", () => {
    expect(hit(ring(50, 75, 40, 45))).toBe("sun");
    expect(hit(ring(50, 60, 22, 18))).toBe("sun");
    expect(hit(ring(165, 80, 45, 50))).toBe("leaf");
    expect(hit(ring(160, 80, 14, 14))).toBe("vein");
  });
  it("reads an arrow by its tip and an underline by its middle", () => {
    expect(hit(line([60, 260], [140, 240]))).toBe("root");
    expect(hit(line([130, 275], [200, 276]))).toBe("root");
  });
  it("asks again when the ring holds several parts or none", () => {
    expect(readMark(ring(110, 150, 110, 130), spots)).toEqual({ hit: null, why: "many" });
    expect(readMark(ring(290, 180, 12, 12), spots)).toEqual({ hit: null, why: "nothing" });
  });
});

describe("where each part is", () => {
  const item = {
    note: "", step: 1, color: "blue" as const, sketch: [], at: null, parts: 0, filled: 0, points: [], shape: "point" as const, x: 50,
    level: "ground" as const, value: null, count: 0, across: 0, parent: "", cells: [],
  };
  const scene: Scene = {
    layout: "flow", title: "T", x_label: "", y_label: "", wrong_idea: "", right_idea: "", links: [], backdrop: "land", range: [0, 10],
    items: [{ ...item, id: "a", label: "Seed" }, { ...item, id: "b", label: "Plant" }],
    steps: [1, 2, 3].map((n) => ({ caption: `s${n}`, highlight: "", fix: false })),
  };
  it("is given for both boards, inside the board", () => {
    for (const width of [320, WIDE_W]) {
      const found: Spot[] = [];
      layoutScene(scene, width, found);
      expect(found.map((s) => s.label)).toEqual(["Seed", "Plant"]);
      for (const [x1, y1, x2, y2] of found.flatMap((s) => s.boxes)) {
        expect(x1).toBeGreaterThanOrEqual(0);
        expect(x2).toBeLessThanOrEqual(width);
        expect(y1).toBeLessThan(y2);
        expect(y2).toBeLessThanOrEqual(300);
      }
    }
  });
});

describe("questions and explanations from the model", () => {
  const parts = [{ id: "a", label: "Leaf" }, { id: "b", label: "சூரிய ஒளி" }, { id: "c", label: "Water drop" }];
  const q = (question: string, part: number) => ({ question, part, why: "Because." });

  it("drops a question that names its own answer, repeats a part or points nowhere", () => {
    const raw = { questions: [q("Show me the leaf.", 0), q("ஒளியைக் காட்டுங்கள்", 1), q("What makes food?", 0), q("What cooks?", 0), q("Which one?", 7)] };
    expect(normalizePoints(raw, parts)).toEqual([{ question: "What makes food?", why: "Because.", answer: "a" }]);
    expect(normalizePoints(null, parts)).toEqual([]);
  });

  it("drops a quiz question the student has already had", () => {
    const one = { question: "What gives energy?", options: ["Sun", "Soil", "Air"], why: "The Sun.", correct_index: 0 };
    expect(normalizeQuiz({ questions: [one] })).toHaveLength(1);
    expect(normalizeQuiz({ questions: [one] }, ["what gives energy"])).toHaveLength(0);
  });

  it("counts a point only with the student's own words behind it", () => {
    const raw = { points: [{ student_words: "the sun", covered: true }, { student_words: "", covered: true }], wrong_idea: "", reply: "Good." };
    expect(normalizeTeachback(raw, ["A", "B"])?.points).toEqual([{ text: "A", covered: true }, { text: "B", covered: false }]);
    expect(normalizeTeachback(raw, ["A"])).toBeNull();
    expect(normalizeTeachback(null, ["A"])).toBeNull();
  });
});
