import { describe, expect, it } from "vitest";
import { aloud } from "@/lib/aloud";

const en = (t: string) => aloud(t, "en-IN");

describe("maths read aloud", () => {
  it("says minus in sums, however it is written", () => {
    expect(en("The answer is 8 - 3 = 5.")).toBe("The answer is 8 minus 3 = 5.");
    expect(en("The answer is 8 − 3 = 5.")).toBe("The answer is 8 minus 3 = 5.");
    expect(en("So 8-3=5.")).toBe("So 8 minus 3=5.");
    expect(en("m = (8 - 2)/(4 - 1) = 2")).toBe("m = (8 minus 2)/(4 minus 1) = 2");
    expect(en("m = (y2 - y1)/(x₂ - x₁)")).toBe("m = (y2 minus y1)/(x2 minus x1)");
    expect(en("2x - 3 = 7 and x-3")).toBe("2x minus 3 = 7 and x minus 3");
  });
  it("says minus for numbers below zero", () => {
    expect(en("It is -5 degrees.")).toBe("It is minus 5 degrees.");
    expect(en("5 + (-3) = 2")).toBe("5 + (minus 3) = 2");
    expect(en("5 - (-3) = 8")).toBe("5 minus (minus 3) = 8");
    expect(en("Slope = −2")).toBe("Slope = minus 2");
  });
  it("leaves hyphens, ranges and dashes alone", () => {
    for (const same of ["A well-known fact.", "The x-axis is flat.", "Class 6-8 students", "World War 1914-1918", "in 2018-19", "The Sun - a star - is hot.", "Carbon C-14 decays."]) {
      expect(en(same)).toBe(same);
    }
  });
  it("says it in the language of the lesson", () => {
    expect(aloud("8 - 3 = 5 होता है।", "hi-IN")).toBe("8 माइनस 3 = 5 होता है।");
    expect(aloud("8 - 3 = 5 అవుతుంది.", "te-IN")).toBe("8 మైనస్ 3 = 5 అవుతుంది.");
    expect(aloud("இன்று -5 டிகிரி.", "ta-IN")).toBe("இன்று மைனஸ் 5 டிகிரி.");
    expect(aloud("3 × 4 = 12 అవుతుంది.", "te-IN")).toBe("3 ఇంటూ 4 = 12 అవుతుంది.");
    expect(aloud("8 - 3 = 5 hota hai.", "hi-IN")).toBe("8 minus 3 = 5 hota hai.");
  });
  it("says powers, roots, charges and small numbers", () => {
    expect(en("a² + b² = c²")).toBe("a squared + b squared = c squared");
    expect(en("x^2 and 10^-3 and 2⁴")).toBe("x squared and 10 to the power minus 3 and 2 to the power 4");
    expect(en("H₂O, Na⁺ and Cl⁻.")).toBe("H2O, Na plus and Cl minus.");
    expect(en("√16 = 4")).toBe("root 16 = 4");
    expect(en("0 ≤ P")).toBe("0 is at most P");
  });
});
