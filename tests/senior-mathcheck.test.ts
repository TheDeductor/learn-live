import { describe, expect, it } from "vitest";
import {
  answersAgree,
  checkAntiderivative,
  checkArithmeticEquation,
  safeCompile,
  safeEvalNumber,
  verifyWorkedSolution,
} from "@/lib/senior/mathcheck";
import { seniorSubjectDepthRules } from "@/lib/senior/subjects";

describe("Phase 3: mathjs safe checks and subject depth rules", () => {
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

  it("flags disagreement when blind solve differs from primary solution", () => {
    const ok = verifyWorkedSolution(
      {
        hasSolution: true,
        checkKind: "antiderivative",
        integrand: "x * exp(x)",
        candidateExpr: "(x - 1) * exp(x)",
        lines: [{ stage: "Result", expr: "(x - 1)e^x + C", why: "Integration by parts." }],
        finalExpr: "(x - 1) * exp(x)",
        finalValue: "",
        unit: "",
        similarProblem: "Integrate x * e^(2x).",
      },
      { finalValue: "", finalExpr: "x * exp(x) - exp(x)", confidence: "high" },
    );
    expect(ok.verified).toBe(true);

    const mismatch = verifyWorkedSolution(
      {
        hasSolution: true,
        checkKind: "numeric",
        lines: [{ stage: "Result", expr: "E = 1.15 V", why: "Nernst equation." }],
        finalExpr: "1.15",
        finalValue: "1.15",
        unit: "V",
        similarProblem: "Try with 0.01 M.",
      },
      { finalValue: "1.05", finalExpr: "1.05", confidence: "high" },
    );
    expect(mismatch.verified).toBe(false);
  });

  it("provides subject-specific senior depth rules with locked notation", () => {
    const physics = seniorSubjectDepthRules("physics", [{ symbol: "τ", meaning: "torque", unit: "N·m" }]).join("\n");
    expect(physics).toContain("SI units");
    expect(physics).toContain("τ: torque (N·m)");
    const chem = seniorSubjectDepthRules("chemistry", []).join("\n");
    expect(chem).toContain("balanced chemical equation");
    const maths = seniorSubjectDepthRules("maths", []).join("\n");
    expect(maths).toContain("why this method");
    const bio = seniorSubjectDepthRules("biology", []).join("\n");
    expect(bio).toContain("exact NCERT/CBSE textbook terms");
  });
});

