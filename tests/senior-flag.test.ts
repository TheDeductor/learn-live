import { afterEach, describe, expect, it } from "vitest";
import questions from "./fixtures/senior-questions.json";
import { isSeniorEligible, isSeniorModeEnabled } from "@/lib/senior/flag";

const originalFlag = process.env.SENIOR_MODE;

afterEach(() => {
  if (originalFlag === undefined) delete process.env.SENIOR_MODE;
  else process.env.SENIOR_MODE = originalFlag;
});

describe("Phase 0: senior flag and benchmark fixture", () => {
  it("defaults off and enables only when SENIOR_MODE=1 for classes 10-12", () => {
    delete process.env.SENIOR_MODE;
    expect(isSeniorModeEnabled()).toBe(false);
    expect(isSeniorEligible(10)).toBe(false);
    expect(isSeniorEligible(12)).toBe(false);

    process.env.SENIOR_MODE = "true";
    expect(isSeniorModeEnabled()).toBe(false);

    process.env.SENIOR_MODE = "1";
    expect(isSeniorModeEnabled()).toBe(true);
    expect(isSeniorEligible(9)).toBe(false);
    expect(isSeniorEligible(1)).toBe(false);
    expect(isSeniorEligible(10)).toBe(true);
    expect(isSeniorEligible(11)).toBe(true);
    expect(isSeniorEligible(12)).toBe(true);
    expect(isSeniorEligible(13)).toBe(false);
  });

  it("contains all 14 benchmark questions with torque and mole marked as level 1", () => {
    expect(questions).toHaveLength(14);
    expect(new Set(questions.map((q) => q.id)).size).toBe(14);
    const torque = questions.find((q) => /torque/i.test(q.question));
    const mole = questions.find((q) => /mole/i.test(q.question));
    expect(torque?.expectedLevels).toEqual([1]);
    expect(mole?.expectedLevels).toEqual([1]);
  });
});
