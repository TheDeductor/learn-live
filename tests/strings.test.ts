import { describe, expect, it } from "vitest";
import { examplesFor } from "@/lib/examples";
import { LANG_CODES, strayEnglish, type LangCode } from "@/lib/langs";
import { errorKeyFor, STRINGS } from "@/lib/strings";
import { SUBJECT_IDS } from "@/lib/subjects";

/** Every text in a value, with templates filled in. */
function texts(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (typeof value === "function") return [[path, String(value(2, 3))]];
  return Object.entries(value as object).flatMap(([k, v]) => texts(v, `${path}.${k}`));
}

const SCRIPT: Record<LangCode, RegExp> = {
  "hi-IN": /\p{Script=Devanagari}/u,
  "te-IN": /\p{Script=Telugu}/u,
  "ta-IN": /\p{Script=Tamil}/u,
  "en-IN": /[A-Za-z]/,
};

describe("the app's words", () => {
  it.each(LANG_CODES)("%s has every text, in its own script", (lang) => {
    const all = texts(STRINGS[lang]);
    expect(all.map(([path]) => path)).toEqual(texts(STRINGS["en-IN"]).map(([path]) => path));
    // A brand is written the same way in every language.
    expect(STRINGS[lang].app).toBe("Cap Off");
    const words = all.filter(([path]) => path !== ".app");
    for (const [path, text] of words) expect(text, path).toMatch(SCRIPT[lang]);
    // Only the maker's name stays in English.
    const left = strayEnglish(words.map(([, text]) => text), lang).filter((w) => w !== "Sarvam");
    expect(left).toEqual([]);
  });

  it("offers ideas in the chosen language", () => {
    for (const lang of LANG_CODES)
      for (let c = 1; c <= 12; c++)
        for (const subject of [null, ...SUBJECT_IDS])
          for (const idea of examplesFor(c, subject)) expect(idea.text[lang]).toMatch(SCRIPT[lang]);
  });

  it("turns server codes into messages", () => {
    expect(errorKeyFor("RATE_LIMIT")).toBe("busy");
    expect(errorKeyFor("BAD_INPUT", "pageFailed")).toBe("pageFailed");
    expect(errorKeyFor(undefined)).toBe("generic");
  });
});

describe("strayEnglish", () => {
  it("finds English words but allows formulas, units, LaTeX and short forms", () => {
    expect(strayEnglish(["पत्ती में Chlorophyll होता है", "CO2 + H2O, NaCl, DNA, 5 kg, sin x"], "hi-IN")).toEqual(["Chlorophyll"]);
    expect(strayEnglish(["मान $\\frac{1}{2} + \\sqrt{\\theta}$ और \\times है।"], "hi-IN")).toEqual([]);
    expect(strayEnglish(["Sunlight"], "en-IN")).toEqual([]);
  });
});
