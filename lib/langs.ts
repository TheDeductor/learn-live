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
  return `Reply in ${info.name} (${info.script} script). Keep common English technical words as they are.`;
}
