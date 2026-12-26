import { describe, expect, it } from "vitest";
import { bandForClass, bandRule, normalizeClassLevel, paceForClass } from "@/lib/bands";

describe("normalizeClassLevel", () => {
  it("accepts whole numbers from 1 to 12", () => {
    expect(normalizeClassLevel(1)).toBe(1);
    expect(normalizeClassLevel(7)).toBe(7);
    expect(normalizeClassLevel(12)).toBe(12);
    expect(normalizeClassLevel("9")).toBe(9);
  });

  it("rejects everything else", () => {
    for (const bad of [0, 13, -1, 4.5, "", "  ", "abc", null, undefined, NaN, {}, []]) {
      expect(normalizeClassLevel(bad)).toBeNull();
    }
  });
});

describe("class bands", () => {
  it("maps classes to the three bands", () => {
    expect(bandForClass(1).id).toBe("primary");
    expect(bandForClass(5).id).toBe("primary");
    expect(bandForClass(6).id).toBe("middle");
    expect(bandForClass(8).id).toBe("middle");
    expect(bandForClass(9).id).toBe("senior");
    expect(bandForClass(12).id).toBe("senior");
  });

  it("has the step counts from the plan", () => {
    expect(bandForClass(3).stepsMin).toBe(3);
    expect(bandForClass(3).stepsMax).toBe(4);
    expect(bandForClass(7).stepsMin).toBe(4);
    expect(bandForClass(7).stepsMax).toBe(5);
    expect(bandForClass(10).stepsMin).toBe(5);
    expect(bandForClass(10).stepsMax).toBe(6);
  });

  it("gives every class its own guidance", () => {
    const rules = Array.from({ length: 12 }, (_, i) => bandRule(i + 1));
    expect(new Set(rules).size).toBe(12);
    expect(rules.join()).not.toContain("undefined");
  });

  it("speaks more slowly to younger children", () => {
    expect(paceForClass(1)).toBeLessThan(paceForClass(4));
    expect(paceForClass(4)).toBeLessThan(paceForClass(9));
  });

  it("writes a band rule for every class", () => {
    expect(bandRule(2)).toContain("Class 1-5");
    expect(bandRule(7)).toContain("Class 6-8");
    expect(bandRule(11)).toContain("Class 9-12");
  });
});
