import { languageRule, langInfo, type LangCode } from "./langs";

/**
 * Many students mix languages: "bijli kaise banti hai?" or "Magnet லோகத்தை ஏன் இழுக்கிறது?".
 * The teacher then answers the same way.
 */
export type Mix = {
  /** The Indian language in the mix, which is also the voice to use. */
  lang: Exclude<LangCode, "en-IN">;
  /** roman: written in English letters. mixed: its own script, with English words among it. */
  style: MixStyle;
};
export const MIX_STYLES = ["roman", "mixed"] as const;
export type MixStyle = (typeof MIX_STYLES)[number];

export const isMixStyle = (v: unknown): v is MixStyle => MIX_STYLES.includes(v as MixStyle);

/** Everyday words that show which language is written in English letters. */
const TELLTALE: Record<Mix["lang"], Set<string>> = {
  "hi-IN": new Set("kya kaise kaisa kaisi kyu kyun kyon kyoon hai hain hota hoti hote hua mein aur nahi nahin karta karti karte karo banta banti bante matlab samjhao samjhaiye samjha batao bataiye mujhe kab kahan kaun kitna kitne kyunki lekin wala wale wali jata jati jaate raha rahi rahe hum humein aata aati chahiye".split(" ")),
  "te-IN": new Set("enduku ela emiti enti ante avutundi avuthundi untundi undi jarugutundi jaruguthundi cheppandi cheppu ekkada eppudu enta entha kavali kaavali naaku naku artham kaledu telugu lo padutundi paduthundi chestundi chesthundi vastundi vasthundi gurinchi endukante".split(" ")),
  "ta-IN": new Set("eppadi epdi yen enna endral endraal enral nadakkiradhu nadakkuthu sollunga sollungal irukku iruku irukkirathu aagum aaguthu puriyala puriyavillai enakku evvalavu eppo engu enge varuthu varudhu seiyum pannuthu pannum yaen velai seigirathu".split(" ")),
};
const SCRIPT: Record<Mix["lang"], RegExp> = { "hi-IN": /\p{Script=Devanagari}/gu, "te-IN": /\p{Script=Telugu}/gu, "ta-IN": /\p{Script=Tamil}/gu };

/** Units, functions, products of letters and formulas belong to every language, so they show no mixing: 30 cm, sin x, NaOH, dx. */
const NEUTRAL = /^(?:[mckµ]?m|mm|km|kg|mg|ml|hz|khz|mhz|pa|kpa|ev|kev|mev|mol|kj|kw|kwh|kmph|cal|kcal|rad|sec|min|hr|rs|amu|atm|ohm|sin|cos|tan|cot|cosec|log|ln|lim|max|dx|dy|dt|du|dv|uv|xy|ab|mv|mgh|uvf|vs)$/i;
const isFormula = (w: string) => /^(?:[A-Z][a-z]?)+$/.test(w) && /[A-Z].*[A-Z]/.test(w);

/** How the student writes. Null for plain writing in one language, which gets a plain answer. */
export function mixOf(text: string, lang: LangCode): Mix | null {
  const latin = text.match(/[A-Za-z]{2,}/g) ?? [];
  const small = latin.filter((w) => w !== w.toUpperCase() && !NEUTRAL.test(w) && !isFormula(w));
  const tongues = lang === "en-IN" ? (Object.keys(TELLTALE) as Mix["lang"][]) : [lang];
  const native = (code: Mix["lang"]) => text.match(SCRIPT[code])?.length ?? 0;

  for (const code of tongues) {
    if (native(code) >= 4 && small.length >= 2) return { lang: code, style: "mixed" };
  }
  if (tongues.some(native)) return null;
  const hits = tongues.map((code) => ({ code, n: small.filter((w) => TELLTALE[code].has(w.toLowerCase())).length })).sort((a, b) => b.n - a.n)[0];
  // One such word can be chance in an English sentence. Two are not.
  return hits.n >= (lang === "en-IN" ? 2 : 1) ? { lang: hits.code, style: "roman" } : null;
}

function mixRule(lang: LangCode, style: MixStyle): string {
  const { name, script } = langInfo(lang);
  const you = { "hi-IN": "aap", "te-IN": "meeru", "ta-IN": "neengal", "en-IN": "you" }[lang];
  const shared =
    "Keep the everyday English words students really say (current, force, plant, energy, table), and use the English school term for science and maths words. " +
    "Keep whole sentences in natural spoken word order. " +
    `Speak to the student with respect (${you}), never the familiar form.`;
  return style === "roman"
    ? `The student writes ${name} mixed with English in Latin letters, as friends text each other. Write EVERYTHING the same way: ${name} sentences in simple Latin spelling with English words mixed in. This covers sentences, titles, labels, notes and answer options. Never use ${script} script, and never write a full sentence in plain English. ${shared}`
    : `The student mixes ${name} and English. Write EVERYTHING the same way: ${name} in ${script} script, with the common English words left in Latin letters. This covers sentences, titles, labels, notes and answer options. Never write a full sentence in plain English. ${shared}`;
}

/** Swaps the one-language rule in a prompt for the student's own way of writing. */
export function inStyle(prompt: string, lang: LangCode, style: MixStyle | null): string {
  return style && lang !== "en-IN" ? prompt.replaceAll(`${langInfo(lang).name}. ${languageRule(lang)}`, mixRule(lang, style)) : prompt;
}

/** The style a request asks for. English lessons have none. */
export const styleFrom = (value: unknown, lang: LangCode): MixStyle | null => (lang !== "en-IN" && isMixStyle(value) ? value : null);
