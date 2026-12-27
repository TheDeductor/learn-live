import { describe, expect, it } from "vitest";
import {
  answersAgree,
  checkAntiderivative,
  checkArithmeticEquation,
  safeCompile,
  safeEvalNumber,
} from "@/lib/senior/mathcheck";
import { normalizeWorked, sameAnswer, slipsIn, unitOf, withWords, workedScene } from "@/lib/senior/worked";
import { drawingFromScene } from "@/lib/drawing";

describe("checking maths", () => {
  it("evaluates safe expressions and rejects unsafe code", () => {
    expect(safeEvalNumber("2 + 3 * 4")).toBe(14);
    expect(safeEvalNumber("1/6")).toBeCloseTo(1 / 6, 6);
    expect(safeEvalNumber("√16 + 2²")).toBe(8);
    expect(safeEvalNumber("cos(0) + ln(e)")).toBeCloseTo(2, 6);

    // Block unsafe payloads
    expect(safeCompile("import('fs')")).toBeNull();
    expect(safeCompile("constructor.constructor('return 1')()")).toBeNull();
    expect(safeCompile("x = 5")).toBeNull();
    expect(safeCompile("evaluate('1+1')")).toBeNull();
    expect(safeCompile("a; b")).toBeNull();
    expect(safeCompile("[1, 2, 3]")).toBeNull();
  });

  it("checks arithmetic equations and rejects wrong arithmetic", () => {
    expect(checkArithmeticEquation("(8 - 2) / (4 - 1) = 2").ok).toBe(true);
    expect(checkArithmeticEquation("0.059 / 2 * log10(100) = 0.059").ok).toBe(true);
    expect(checkArithmeticEquation("10 - 4 = 7").ok).toBe(false);
  });

  it("verifies antiderivatives numerically at multiple points (Test #3: x * e^x)", () => {
    const good = checkAntiderivative("x * exp(x)", "(x - 1) * exp(x)");
    expect(good.ok).toBe(true);
    expect(good.tested).toBeGreaterThanOrEqual(5);

    // Deliberate sign mistake must fail
    const bad = checkAntiderivative("x * exp(x)", "(x + 1) * exp(x)");
    expect(bad.ok).toBe(false);
  });

  it("checks agreement between equivalent symbolic expressions and numbers", () => {
    expect(answersAgree("(x - 1) * exp(x)", "x * e^x - e^x")).toBe(true);
    expect(answersAgree("1/6", "0.1667")).toBe(true);
    expect(answersAgree("1/6", "1/3")).toBe(false);
  });

  it("compares by size, so tiny numbers are not all the same", () => {
    expect(answersAgree("1.6 x 10^-19", "1.602*10^-19")).toBe(true);
    expect(answersAgree("1.6*10^-19", "9.1*10^-31")).toBe(false);
    expect(answersAgree("0.004", "0.008")).toBe(false);
    expect(answersAgree("0", "0")).toBe(true);
  });

  it("reads absolute values and a constant at the end", () => {
    expect(checkAntiderivative("1/x", "ln|x| + C").ok).toBe(true);
  });
});

describe("worked solutions", () => {
  const raw = {
    problem: "Integrate x e^x.", kind: "integral", integrand: "x*exp(x)", answer: "(x-1)*exp(x)", title: "By parts",
    lines: ["∫ x e^x dx", "= x e^x - ∫ e^x dx", "= x e^x - e^x + C", "= (x - 1)e^x + C"].map((line) => ({ line, note: "by parts", say: "We work this line out together." })),
  };
  const sum = (lines: string[], answer = "20") => ({ ...raw, kind: "number", answer, lines: lines.map((line) => ({ line, note: "", say: "Look at this line with me." })) });

  it("accepts right work and an answer in another form", () => {
    const { worked } = normalizeWorked(raw);
    expect(slipsIn(worked!)).toEqual([]);
    expect(sameAnswer(worked!, "x*exp(x) - exp(x) + 5")).toBe(true);
    expect(sameAnswer(worked!, "(x+1)*exp(x)")).toBe(false);
  });

  it("finds slips in the lines and in the integral", () => {
    expect(slipsIn(normalizeWorked({ ...raw, answer: "(x+1)*exp(x)" }).worked!)).toHaveLength(1);
    expect(slipsIn(normalizeWorked(sum(["N = 100", "0.06 - 0.02 = 0.05", "20"])).worked!)[0]).toContain("0.05");
  });

  it("tells the second solver the unit and nothing of the number", () => {
    const unit = (last: string) => unitOf(normalizeWorked(sum(["a", "b", last])).worked!);
    expect(unit("A = 1/6 square units")).toBe("square units");
    expect(unit("Ecell ≈ 1.13 V")).toBe("V");
    expect(unit("v = 3 x 10^8 m/s")).toBe("m/s");
    expect(unit("P = 1/3")).toBe("");
  });

  it("compares every root of an equation, in any order", () => {
    const { worked } = normalizeWorked(sum(["a", "b", "x = 2, 3"], "2, 3"));
    expect(["3, 2", "x = 2 or x = 3", "2", "2, 4", "-2, -3"].map((other) => sameAnswer(worked!, other))).toEqual([true, true, false, false, false]);
    expect(sameAnswer(worked!, "maximum at x = 2, minimum at x = 3")).toBeNull();
    const roots = { ...worked!, answer: "-2 + 3i, -2 - 3i" };
    expect(["-2 ± 3i", "-2-3i or -2+3i", "-2 ± 2i"].map((a) => sameAnswer(roots, a))).toEqual([true, true, false]);
  });

  it("accepts the same answer in the other unit of the last line", () => {
    const { worked } = normalizeWorked(sum(["d = 0.06*0.1827/0.9428", "divide", "d ≈ 0.01163 m = 1.163 cm"]));
    const answer = { ...worked!, answer: "0.01163" };
    expect(["1.163", "0.01163", "11.63", "2.5"].map((other) => sameAnswer(answer, other))).toEqual([true, true, false, false]);
  });

  it("takes new words, but never new numbers", () => {
    const { worked } = normalizeWorked(sum(["v = 2*10", "similar", "20 m/s"]));
    const lines = (last: string) => ["v = 2*10", "ஒத்த", last].map((line) => ({ line, note: "", say: "இதைப் பாருங்கள்." }));
    expect(withWords(worked!, { title: "வேகம்", lines: lines("20 m/s") })?.lines[1].line).toBe("ஒத்த");
    expect(withWords(worked!, { title: "வேகம்", lines: lines("30 m/s") })).toBeNull();
    expect(withWords(worked!, null)).toBeNull();
  });

  it("does not read letters on the board as numbers", () => {
    expect(slipsIn(normalizeWorked(sum(["e = 1.6*10^-19", "E = 5 * 4 = 20", "20 V"])).worked!)).toEqual([]);
  });

  it("asks for an answer that can be checked", () => {
    expect(normalizeWorked(sum(["a", "b", "c"], "twenty")).errors[0]).toContain("twenty");
    expect(normalizeWorked({ ...raw, integrand: "" }).errors[0]).toContain("integrand");
  });

  it("becomes a board with one step for each line", () => {
    const { drawing } = drawingFromScene(workedScene(normalizeWorked(raw).worked!), 12, false, "maths");
    expect(drawing?.steps).toHaveLength(4);
    expect(drawing?.wide).toBeTruthy();
  });
});
