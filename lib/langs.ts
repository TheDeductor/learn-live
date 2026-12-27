export const LANGS = [
  { code: "hi-IN", label: "हिंदी", name: "Hindi", script: "Devanagari" },
  { code: "te-IN", label: "తెలుగు", name: "Telugu", script: "Telugu" },
  { code: "ta-IN", label: "தமிழ்", name: "Tamil", script: "Tamil" },
  { code: "en-IN", label: "English", name: "English", script: "Latin" },
] as const;

export type LangCode = (typeof LANGS)[number]["code"];

export const LANG_CODES: LangCode[] = LANGS.map((l) => l.code);

export function isLangCode(value: unknown): value is LangCode {
  return typeof value === "string" && (LANG_CODES as string[]).includes(value);
}

export function langInfo(code: LangCode) {
  return LANGS.find((l) => l.code === code) ?? LANGS[0];
}

/** One line for prompts: which language and script the teacher must use. */
export function languageRule(code: LangCode): string {
  const info = langInfo(code);
  if (code === "en-IN") return "Reply in simple English.";
  const you = { "hi-IN": "आप, आपने, आपका", "te-IN": "మీరు, మీ", "ta-IN": "நீங்கள், உங்கள்" }[code];
  return (
    `Write every word in ${info.name}, in ${info.script} script: sentences, titles, labels, notes and answer options. ` +
    `Use the term from an Indian school textbook in ${info.name}. When only the English term is common, spell it in ${info.script} letters. ` +
    "Latin letters are only for formulas, symbols, units and short forms such as DNA or CO2, and for English examples in an English lesson. " +
    `Speak to the student with the respectful form (${you}), never the familiar one.`
  );
}

const LATIN_OK = /^(?:sin|cos|tan|log|cot|sec|max|min|mol|rad|uvf|mgh|kwh|kmph)$/i;

/** Removes LaTeX math spans and commands so strayEnglish() never flags \frac, \sqrt, etc. */
function stripLatex(text: string): string {
  return text
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$]+\$/g, " ")
    .replace(/\\\[[\s\S]*?\\\]/g, " ")
    .replace(/\\\([\s\S]*?\\\)/g, " ")
    .replace(/\\[A-Za-z]+/g, " ");
}

/** English words left in text that should be in another language. Formulas, units, LaTeX and short forms are fine. */
export function strayEnglish(texts: (string | null | undefined)[], code: LangCode): string[] {
  if (code === "en-IN") return [];
  const words = texts.flatMap((t) => (t ? stripLatex(t) : "").match(/[A-Za-z]{3,}/g) ?? []);
  return [...new Set(words.filter((w) => !/[A-Z]/.test(w.slice(1)) && !LATIN_OK.test(w)))];
}
