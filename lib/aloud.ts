import type { LangCode } from "./langs";

/**
 * Turns written maths into words. The voice drops a minus between two numbers ("8 - 3" is heard as
 * "8 3") and small raised numbers, and reads × in English in Telugu and Tamil.
 */
type Words = { minus: string; times: string; by: string; squared: string; cubed: string; power: string; plus: string; under: string; atMost: string; atLeast: string; not: string };

const WORDS: Record<LangCode, Words> = {
  "en-IN": { minus: "minus", times: "times", by: "divided by", squared: "squared", cubed: "cubed", power: "to the power", plus: "plus", under: "root", atMost: "is at most", atLeast: "is at least", not: "is not equal to" },
  "hi-IN": { minus: "माइनस", times: "गुणा", by: "भाग", squared: "का वर्ग", cubed: "का घन", power: "की घात", plus: "प्लस", under: "वर्गमूल", atMost: "से कम या बराबर", atLeast: "से ज़्यादा या बराबर", not: "बराबर नहीं है" },
  "te-IN": { minus: "మైనస్", times: "ఇంటూ", by: "భాగించు", squared: "స్క్వేర్", cubed: "క్యూబ్", power: "పవర్", plus: "ప్లస్", under: "వర్గమూలం", atMost: "కంటే తక్కువ లేదా సమానం", atLeast: "కంటే ఎక్కువ లేదా సమానం", not: "సమానం కాదు" },
  "ta-IN": { minus: "மைனஸ்", times: "பெருக்கல்", by: "வகுத்தல்", squared: "ஸ்கொயர்", cubed: "கியூப்", power: "பவர்", plus: "பிளஸ்", under: "வர்க்கமூலம்", atMost: "விடக் குறைவு அல்லது சமம்", atLeast: "விட அதிகம் அல்லது சமம்", not: "சமம் இல்லை" },
};

const NATIVE = /[\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F]/;
const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const LOWERED = "₀₁₂₃₄₅₆₇₈₉";
/** What can stand before a minus: a number, a short name such as x, y2 or m₁, or a closing bracket. */
const left = (letters: string) => String.raw`(?:\d|\)|%|°|(?<![\p{L}\p{M}])${letters}[\d₀-₉]{0,2}|\d[a-z]|[²³])`;
const right = (letters: string) => String.raw`(?=\(|\d|√|${letters}[\d₀-₉]{0,2}(?![\p{L}\p{M}]))`;

export function aloud(text: string, lang: LangCode): string {
  // Hinglish is written in English letters, so its maths words are English too.
  const w = WORDS[lang === "en-IN" || !NATIVE.test(text) ? "en-IN" : lang];
  const maths = /[=+×÷<>≤≥]/.test(text);
  // Outside a sum, "a" and "I" are words: "The Sun - a star" has no minus.
  const letters = maths ? "[A-Za-z]" : "[B-HJ-Zb-z]";
  const [LEFT, RIGHT] = [left(letters), right(letters)];
  return text
    // F_BA is said as its letters.
    .replace(/_\(?([A-Za-z0-9]+)\)?/g, " $1")
    .replace(/→/g, ",")
    .replace(/\u2212/g, "-")
    // Charges: Na⁺, Cl⁻.
    .replace(/⁺/g, ` ${w.plus} `)
    .replace(/⁻(?![⁰¹²³⁴-⁹])/g, ` ${w.minus} `)
    // A spaced dash between two values is a minus. Between two words it is only a pause.
    .replace(new RegExp(`(${LEFT}) [-–] ?${RIGHT}`, "gu"), `$1 ${w.minus} `)
    // 8-3=5 is a sum. 6-8 and 1914-1918 are ranges, and x-axis is a word.
    .replace(new RegExp(`(?<![\\d-])(\\d{1,3}|\\)|(?<![\\p{L}\\p{M}\\d])[a-z]\\d?|\\d[a-z])-${RIGHT}`, "gu"), (all, first: string, at: number, whole: string) => {
      const next = Number(whole.slice(at + all.length).match(/^\d+(\.\d+)?/)?.[0] ?? NaN);
      const sum = maths && /^[\s\d.+\-×÷*/()a-z²³]*=/.test(whole.slice(at + all.length));
      return sum || Number.isNaN(next) || !/^\d+$/.test(first) ? `${first} ${w.minus} ` : all;
    })
    // Below zero: -5, (-3), = -2.
    .replace(new RegExp(`([(=,:;<>+×÷/*]\\s*)-\\s?${RIGHT}`, "gu"), `$1${w.minus} `)
    .replace(new RegExp(`(^|\\s)-${RIGHT}`, "gu"), `$1${w.minus} `)
    .replace(/\^\{?2\}?(?![\d.])/g, "²")
    .replace(/\^\{?3\}?(?![\d.])/g, "³")
    .replace(/²(?![⁰¹²³⁴-⁹])/g, ` ${w.squared} `)
    .replace(/³(?![⁰¹²³⁴-⁹])/g, ` ${w.cubed} `)
    .replace(/\^\(?(-?)(\w+)\)?/g, (_, sign: string, p: string) => ` ${w.power} ${sign ? `${w.minus} ` : ""}${p} `)
    .replace(/(⁻?)([⁰¹²³⁴-⁹]+)/g, (_, sign: string, p: string) => ` ${w.power} ${sign ? `${w.minus} ` : ""}${[...p].map((c) => RAISED.indexOf(c)).join("")} `)
    .replace(/[₀-₉]/g, (c) => String(LOWERED.indexOf(c)))
    .replace(/\s*×\s*/g, ` ${w.times} `)
    .replace(/(\d)\s*\*\s*(?=\d)/g, `$1 ${w.times} `)
    .replace(/\s*÷\s*/g, ` ${w.by} `)
    .replace(/√\s*/g, ` ${w.under} `)
    .replace(/\s*(?:≤|<=)\s*/g, ` ${w.atMost} `)
    .replace(/\s*(?:≥|>=)\s*/g, ` ${w.atLeast} `)
    .replace(/\s*(?:≠|!=)\s*/g, ` ${w.not} `)
    .replace(/\s+([,.;:!?।)])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
