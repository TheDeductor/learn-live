import type { LangCode } from "./langs";
import { UNIT } from "./mathtext";

/**
 * Turns written maths into words. The voice drops a minus between two numbers ("8 - 3" is heard as
 * "8 3") and small raised numbers, and reads × in English in Telugu and Tamil.
 */
type Words = {
  minus: string;
  times: string;
  by: string;
  squared: string;
  cubed: string;
  power: string;
  plus: string;
  under: string;
  atMost: string;
  atLeast: string;
  not: string;
  equals: string;
  over: string;
  less: string;
  greater: string;
};

/** Layer 1: formal/textbook mathematical terms (for reference and written display). */
export const FORMAL_TERMS: Record<LangCode, Pick<Words, "plus" | "minus" | "times" | "by" | "equals" | "squared" | "cubed" | "under">> = {
  "en-IN": { plus: "plus", minus: "minus", times: "multiplied by", by: "divided by", equals: "is equal to", squared: "squared", cubed: "cubed", under: "square root of" },
  "hi-IN": { plus: "धन", minus: "ऋण", times: "गुणा", by: "भाग", equals: "बराबर है", squared: "वर्ग", cubed: "घन", under: "वर्गमूल" },
  "te-IN": { plus: "కూడిక", minus: "తీసివేత", times: "గుణకారం", by: "భాగహారం", equals: "సమానం", squared: "వర్గం", cubed: "ఘనం", under: "వర్గమూలం" },
  "ta-IN": { plus: "கூட்டல்", minus: "கழித்தல்", times: "பெருக்கல்", by: "வகுத்தல்", equals: "சமம்", squared: "வர்க்கம்", cubed: "கனம்", under: "வர்க்கமூலம்" },
};

/** Layer 2: everyday Indian classroom words sent to Bulbul TTS. */
export const SPOKEN_TERMS: Record<LangCode, Words> = {
  "en-IN": { minus: "minus", times: "times", by: "divided by", squared: "square", cubed: "cube", power: "to the power", plus: "plus", under: "square root of", atMost: "is at most", atLeast: "is at least", not: "is not equal to", equals: "equals", over: "by", less: "less than", greater: "greater than" },
  "hi-IN": { minus: "माइनस", times: "गुना", by: "भाग", squared: "स्क्वायर", cubed: "क्यूब", power: "की घात", plus: "जमा", under: "अंडररूट", atMost: "से कम या बराबर", atLeast: "से ज़्यादा या बराबर", not: "बराबर नहीं", equals: "बराबर", over: "बटा", less: "से छोटा", greater: "से बड़ा" },
  "te-IN": { minus: "మైనస్", times: "గుణకారం", by: "భాగహారం", squared: "స్క్వేర్", cubed: "క్యూబ్", power: "ఘాతం", plus: "ప్లస్", under: "స్క్వేర్ రూట్", atMost: "కంటే తక్కువ లేదా సమానం", atLeast: "కంటే ఎక్కువ లేదా సమానం", not: "సమానం కాదు", equals: "సమానం", over: "బై", less: "కన్నా తక్కువ", greater: "కన్నా ఎక్కువ" },
  "ta-IN": { minus: "மைனஸ்", times: "பெருக்கல்", by: "வகுத்தல்", squared: "ஸ்கொயர்", cubed: "க்யூப்", power: "அடுக்கு", plus: "பிளஸ்", under: "ஸ்கொயர் ரூட்", atMost: "விடக் குறைவு அல்லது சமம்", atLeast: "விட அதிகம் அல்லது சமம்", not: "சமம் இல்லை", equals: "சமம்", over: "பை", less: "விடக் குறைவு", greater: "விட அதிகம்" },
};

/** Legacy table preserved so existing public/ready/*.json clip keys continue to match verbatim. */
const WORDS: Record<LangCode, Omit<Words, "equals" | "over" | "less" | "greater">> = {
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
    .replace(/\^\{?2\}?(?!\d|\.\d)/g, "²")
    .replace(/\^\{?3\}?(?!\d|\.\d)/g, "³")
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

/** English words that are as short as uv or mg. A dash beside one of them is only a pause. */
const SHORT_WORDS = new Set("a i an as at be by do go he if in is it me my no of on or so to up us we am all and any are but can did few for get got had has her him his how its let man may new not now off old one our out own per put ray red run say see set she six sky sun ten the too top two use was way who why yes yet you air big car cat day dog end far gas hot ice key law leaf low men sea tea try via war wet acid base cell".split(" "));
const FUNCTION = /^(?:sin|cos|tan|cot|sec|cosec|log|ln|exp|lim)/;

/** uv, 3x, θ, cos, (v, [H+], ∫x: a piece of maths and not a word. */
function isMaths(token: string): boolean {
  if (/[\d∫∂Δ√Σπ|[\]^\p{Script=Greek}]/u.test(token)) return true;
  const core = token.replace(/[^\p{L}\p{M}]/gu, "");
  if (!core) return /[()]/.test(token);
  return FUNCTION.test(core) || (/^[A-Za-z]{1,3}$/.test(core) && !SHORT_WORDS.has(core.toLowerCase()));
}

/** The signs that aloud() leaves: uv - uf, 1 - cos θ, -mg, v/u. */
function restOfSigns(text: string, w: Words): string {
  return text
    .replace(/(\S+) [-–] ?(?=(\S+))/g, (all, a: string, b: string) => (isMaths(a) && isMaths(b) ? `${a} ${w.minus} ` : all))
    .replace(/(^|[\s([=,:;+×÷*/|])[-–](?=([^\s\d-][^\s]*))/g, (all, before: string, b: string) => (isMaths(b.split(/[-+*/=]/)[0]) ? `${before}${w.minus} ` : all))
    .replace(/([)\]|²³]|(?<![\p{L}\p{M}])[A-Za-z]{1,2}|\p{Script=Greek})-(?=[([|√∫]|\d|[a-z]{1,2}(?![\p{L}\p{M}])|\p{Script=Greek}|(?:sin|cos|tan|log|ln))/gu, (all, a: string) => (/[=+×÷*/^()]/.test(text) && !SHORT_WORDS.has(a) ? `${a} ${w.minus} ` : all))
    // v/u and 1/(2a) are "by". km/h is a unit, and and/or are words.
    .replace(/([\p{L}\p{M}\d)\]]+)\/(?=([([]|[\p{L}\p{M}\d√]+))/gu, (all, a: string, b: string) => {
      const plain = /^\d+$/.test(a) && /^\d+$/.test(b);
      return plain || UNIT.test(`${a}/${b}`) || !isMaths(a) || !isMaths(b) ? all : `${a} ${w.over} `;
    });
}

const LEGACY_TO_CLASSROOM: Record<LangCode, [RegExp, string][]> = {
  "en-IN": [],
  "hi-IN": [
    [/प्लस/g, "जमा"],
    [/गुणा/g, "गुना"],
    [/का वर्ग/g, "स्क्वायर"],
    [/का घन/g, "क्यूब"],
    [/वर्गमूल/g, "अंडररूट"],
    [/बराबर नहीं है/g, "बराबर नहीं"],
  ],
  "te-IN": [
    [/ఇంటూ/g, "గుణకారం"],
    [/భాగించు/g, "భాగహారం"],
    [/పవర్/g, "ఘాతం"],
    [/వర్గమూలం/g, "స్క్వేర్ రూట్"],
  ],
  "ta-IN": [
    [/கியூப்/g, "க்யூப்"],
    [/பவர்/g, "அடுக்கு"],
    [/வர்க்கமூலம்/g, "ஸ்கொயர் ரூட்"],
  ],
};

/** About how many syllables the voice needs for one written word: "=" is "equals", and 9.8 is "nine point eight". */
export function spokenLength(word: string, lang: LangCode): number {
  const w = SPOKEN_TERMS[lang];
  const said = word
    .replace(/\^2(?!\d)|²/g, ` ${w.squared} `)
    .replace(/\^3(?!\d)|³/g, ` ${w.cubed} `)
    .replace(/\^/g, ` ${w.power} `)
    .replace(/^[-–−]|(?<=[\d)(=+/])[-–−]/g, ` ${w.minus} `)
    .replace(/=/g, ` ${w.equals} `)
    .replace(/\+/g, ` ${w.plus} `)
    .replace(/×|\*/g, ` ${w.times} `)
    .replace(/÷/g, ` ${w.by} `)
    .replace(/√/g, ` ${w.under} `)
    .replace(/\//g, ` ${w.over} `)
    .replace(/</g, ` ${w.less} `)
    .replace(/>/g, ` ${w.greater} `);
  let n = 0;
  for (const part of said.match(/\d+|[A-Za-z]+|[\p{L}\p{M}]+|\./gu) ?? []) {
    if (/^\d/.test(part)) n += part.length * 1.6;
    else if (part === ".") n += /\d\.\d/.test(word) ? 1 : 0;
    // CO, mg and x are said letter by letter.
    else if (/^(?:[A-Z]+|[A-Za-z]|[^aeiouyAEIOUY]+)$/.test(part) && /^[A-Za-z]/.test(part)) n += part.length;
    else if (/^[A-Za-z]/.test(part)) n += Math.max(1, (part.toLowerCase().replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length);
    else n += /\p{Script=Greek}/u.test(part) ? part.length * 2 : Math.max(1, (part.match(/\p{L}/gu)?.length ?? 1) - (part.match(/[\u094D\u0C4D\u0BCD]/g)?.length ?? 0));
  }
  return n;
}

/**
 * Classroom-ready TTS speech normalizer. Runs aloud() (preserving all minus, range,
 * Hinglish, ion, power, and root rules), swaps textbook words for everyday spoken terms,
 * and also converts +, =, <, >, and numeric fractions (e.g. 1/2) so Bulbul reads sums naturally.
 */
export function spokenMaths(text: string, lang: LangCode): string {
  const effectiveLang: LangCode = lang === "en-IN" || !NATIVE.test(text) ? "en-IN" : lang;
  const w = SPOKEN_TERMS[effectiveLang];
  let s = restOfSigns(aloud(text, lang), w);

  // Swap any legacy textbook terms produced by aloud() to everyday classroom terms.
  for (const [re, rep] of LEGACY_TO_CLASSROOM[effectiveLang]) {
    s = s.replace(re, rep);
  }

  // Convert bare math operators missed by aloud() (including Indic labels like "குளுக்கோஸ் + O2").
  s = s
    .replace(/\s+\+\s+(?=\S)/g, ` ${w.plus} `)
    .replace(/(\d|[A-Za-z)\]])\+(?=\d|[A-Za-z(])/g, `$1 ${w.plus} `)
    .replace(/\s*=\s*/g, ` ${w.equals} `)
    .replace(/(\d|[A-Za-z)\]])\s*<\s*(?=\d|[A-Za-z(])/g, `$1 ${w.less} `)
    .replace(/(\d|[A-Za-z)\]])\s*>\s*(?=\d|[A-Za-z(])/g, `$1 ${w.greater} `)
    // Simple numeric fractions (1/2, 3/4) while ignoring dates (12/05/2026) and units (km/h).
    .replace(/(?<![\d/])(\d{1,3})\s*\/\s*(\d{1,3})(?![\d/])/g, `$1 ${w.over} $2`);

  return s
    .replace(/\s+([,.;:!?।)])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
