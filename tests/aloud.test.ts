import { unitsAloud } from "@/lib/speech";
import { describe, expect, it } from "vitest";
import { aloud, FORMAL_TERMS, SPOKEN_TERMS, spokenMaths } from "@/lib/aloud";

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

describe("spokenMaths (everyday Indian classroom TTS)", () => {
  it("keeps formal_terms and spoken_terms cleanly separated", () => {
    expect(FORMAL_TERMS["hi-IN"].minus).toBe("ऋण");
    expect(SPOKEN_TERMS["hi-IN"]).toMatchObject({
      plus: "जमा",
      minus: "माइनस",
      times: "गुना",
      by: "भाग",
      equals: "बराबर",
      squared: "स्क्वायर",
      under: "अंडररूट",
    });
    expect(SPOKEN_TERMS["te-IN"]).toMatchObject({ plus: "ప్లస్", minus: "మైనస్", times: "గుణకారం", equals: "సమానం" });
    expect(SPOKEN_TERMS["ta-IN"]).toMatchObject({ plus: "பிளஸ்", minus: "மைனஸ்", times: "பெருக்கல்", equals: "சமம்" });
  });

  it("reads +, -, =, ×, ÷, fractions, powers, roots, and Indic + in everyday classroom words", () => {
    expect(spokenMaths("Calculate 10 - 4 = 6 and -5.", "en-IN")).toBe("Calculate 10 minus 4 equals 6 and minus 5.");
    expect(spokenMaths("1/2 + 1/4 = 3/4", "en-IN")).toBe("1 by 2 plus 1 by 4 equals 3 by 4");
    expect(spokenMaths("Speed is 60 km/h on 12/05/2026.", "en-IN")).toBe("Speed is 60 km/h on 12/05/2026.");
    expect(spokenMaths("5 + 3 - 2 = 6 होता है।", "hi-IN")).toBe("5 जमा 3 माइनस 2 बराबर 6 होता है।");
    expect(spokenMaths("5 × 2 = 10 और √25 = 5 और 5² = 25 होता है।", "hi-IN")).toBe(
      "5 गुना 2 बराबर 10 और अंडररूट 25 बराबर 5 और 5 स्क्वायर बराबर 25 होता है।",
    );
    expect(spokenMaths("5 + 3 - 2 = 6 అవుతుంది.", "te-IN")).toBe("5 ప్లస్ 3 మైనస్ 2 సమానం 6 అవుతుంది.");
    expect(spokenMaths("3 × 4 = 12, √9 = 3 అవుతుంది.", "te-IN")).toBe("3 గుణకారం 4 సమానం 12, స్క్వేర్ రూట్ 9 సమానం 3 అవుతుంది.");
    expect(spokenMaths("CO2 + H2O → குளுக்கோஸ் + O2", "ta-IN")).toBe("CO2 பிளஸ் H2O, குளுக்கோஸ் பிளஸ் O2");
    expect(spokenMaths("5 - 3 = 2, √9 = 3 ஆகும்.", "ta-IN")).toBe("5 மைனஸ் 3 சமம் 2, ஸ்கொயர் ரூட் 9 சமம் 3 ஆகும்.");
  });

  it("says every minus and division in harder sums", () => {
    const said = (text: string, lang: "en-IN" | "hi-IN" = "en-IN") => spokenMaths(aloud(text, lang), lang);
    expect(said("vf = uv - uf")).toBe("vf equals uv minus uf");
    expect(said("F = -mg sin θ")).toBe("F equals minus mg sin θ");
    expect(said("1 - cos θ = 2 and pH = -log C")).toBe("1 minus cos θ equals 2 and pH equals minus log C");
    expect(said("ΔG = ΔH - TΔS")).toBe("ΔG equals ΔH minus TΔS");
    expect(said("1/v - 1/u = 1/f")).toBe("1 by v minus 1 by u equals 1 by f");
    expect(said("यहाँ vf = uv - uf है।", "hi-IN")).toBe("यहाँ vf बराबर uv माइनस uf है।");
    for (const same of ["The cell - its wall - is thick.", "The x-axis, at 60 km/h and 5 m/s.", "He/she sat in 1914-1918."]) expect(said(same)).toBe(same);
  });

  it("is idempotent when given output from legacy aloud()", () => {
    expect(spokenMaths(aloud("8 - 3 = 5 होता है।", "hi-IN"), "hi-IN")).toBe("8 माइनस 3 बराबर 5 होता है।");
    expect(spokenMaths(aloud("3 × 4 = 12 అవుతుంది.", "te-IN"), "te-IN")).toBe("3 గుణకారం 4 సమానం 12 అవుతుంది.");
    expect(spokenMaths(aloud("The answer is 8 - 3 = 5.", "en-IN"), "en-IN")).toBe(
      "The answer is 8 minus 3 equals 5.",
    );
  });
});

describe("units", () => {
  it("reads a unit at the end of a sentence", () => {
    expect(aloud("Take g = 10 m/s^2. Then W = 50 N.", "en-IN")).toBe("Take g = 10 m/s squared. Then W = 50 N.");
    expect(aloud("x^2.5 is not a square", "en-IN")).not.toContain("squared");
  });
  it("says metres per second in full", () => {
    expect(unitsAloud("g = 10 m/s squared, at 36 km/h.")).toBe("g = 10 metres per second squared, at 36 kilometres per hour.");
  });
});
